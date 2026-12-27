import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {handle,startHost} from './server.mjs';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import spy from './games/spy.js';
import {createSpyEngine,spyAliases} from './spy-engine.mjs';
import {createUndercoverEngine} from './undercover-engine.mjs';
import golf from './games/golf.js';
import {createGolfEngine} from './golf-engine.mjs';

function spyRoom(count=3,pick=()=>0){
  let time=1000;
  const engine=createSpyEngine({code:'123456',now:()=>time,pick});
  const ids=Array.from({length:count},(_,i)=>engine.join('คน'+i));
  function request(action,fields={}){
    const {version,roundId}=engine.state(-1);
    return {action,version,roundId,...fields};
  }
  return {...engine,ids,request,setTime:value=>{time=value}};
}

test('spy deals once, exhausts each job pool and isolates private snapshots',()=>{
  const g=spyRoom(15,n=>n-1);
  const start=g.request('start');
  assert.throws(()=>g.command('p1',start),{status:403});
  g.command(-1,start);
  g.command(-1,g.request('spyStartTimer'));
  const screen=g.state(-1);
  assert.equal(screen.askerId,'p15');
  assert.equal(screen.deadline,481000);
  assert.equal(screen.private,undefined);
  assert.doesNotMatch(JSON.stringify(screen),/"(roles|jobs|jobId|spyId|locationId|token)"/);
  const roles=g.ids.map(id=>g.state(id).private);
  assert.deepEqual(roles.pop(),{role:'spy',alias:spyAliases.at(-1),canAccuse:true,canVote:false});
  assert.ok(roles.every(r=>r.role==='civilian' && r.locationId==='office'));
  assert.equal(new Set(roles.slice(0,4).map(r=>r.jobId)).size,4);
  roles[0].jobId='changed';
  assert.equal(g.state('p1').private.jobId,'office-4');
  assert.throws(()=>g.state('unknown'),{status:403});
});

test('only the spy receives the same alias throughout a round',()=>{
  assert.ok(spyAliases.length>0);
  assert.equal(new Set(spyAliases).size,spyAliases.length);
  for(const [index,expected] of spyAliases.entries()){
    const g=spyRoom(3,n=>index%n);
    g.command(-1,g.request('start'));
    const spies=g.ids.filter(id=>g.state(id).private.role==='spy');
    assert.equal(spies.length,1);
    const [owner]=spies;
    assert.match(expected,/^สายลับ.+/);
    assert.equal(g.state(owner).private.alias,expected);
    g.command(-1,g.request('spyStartTimer'));
    assert.equal(g.state(owner).private.alias,expected);
    for(const viewer of [-1,...g.ids]){
      if(viewer!==owner)assert.ok(!JSON.stringify(g.state(viewer)).includes(expected));
    }
    const civilian=g.ids.find(id=>id!==owner);
    const {locationId}=g.state(civilian).private;
    g.command(owner,g.request('spyGuess',{locationId}));
    for(const viewer of [-1,...g.ids])assert.equal(g.state(viewer).history[0].spyAlias,expected);
  }
});

test('spy locks roster and checks turn, replay and immediate reversal',()=>{
  const g=spyRoom();
  g.command(-1,g.request('start'));
  g.command(-1,g.request('spyStartTimer'));
  const late=g.join('คนใหม่');
  assert.equal(g.state(late).private,undefined);
  assert.equal(g.state(late).players.at(-1).active,false);
  for(const targetId of ['p1',late,'missing']){
    assert.throws(()=>g.command('p1',g.request('spyAsk',{targetId})),{status:403});
  }
  const ask=g.request('spyAsk',{targetId:'p2'});
  for(const actor of [-1,late,'p3']) assert.throws(()=>g.command(actor,ask),{status:403});
  g.command('p1',ask);
  assert.throws(()=>g.command('p1',ask),{status:409});
  const answer=g.request('spyAnswer');
  assert.throws(()=>g.command('p3',answer),{status:403});
  g.command('p2',answer);
  assert.throws(()=>g.command('p2',g.request('spyAsk',{targetId:'p1'})),{status:403});
  g.leave(late);
  g.command('p2',g.request('spyAsk',{targetId:'p3'}));
  assert.equal(g.state(-1).answererId,'p3');
  assert.equal(g.state(-1).deadline,481000);
});

test('spy enforces minimum, cancellation and round identity',()=>{
  const g=spyRoom(2);
  assert.throws(()=>g.command(-1,g.request('start')),{status:400});
  g.join('สาม');
  assert.throws(()=>g.command(-1,g.request('start',{durationMinutes:0.1})),{status:400});
  g.command(-1,g.request('start',{durationMinutes:0.5}));
  assert.equal(g.state(-1).durationMinutes,0.5);
  g.command(-1,g.request('spyCancel'));
  g.command(-1,g.request('start'));
  const late=g.join('สี่');
  assert.throws(()=>g.command(late,g.request('spyCancel')),{status:403});
  g.command(-1,g.request('spyCancel'));
  g.command(-1,g.request('start'));
  assert.equal(g.state(late).private.role,'civilian');
  assert.throws(()=>g.command(-1,g.request('spyCancel',{roundId:1})),{status:409});
  g.leave('p2');
  assert.equal(g.state(-1).phase,'waiting');
  assert.equal(g.state('p1').private,undefined);
  assert.equal(g.state(-1).roundId,3);
  assert.deepEqual(g.state(-1).history,[]);
});

test('preview keeps roles untimed until the display starts the clock once',()=>{
  const g=spyRoom();
  g.command(-1,g.request('start',{durationMinutes:5}));
  const role=g.state('p2').private;
  assert.equal(role.canAccuse,false);
  g.setTime(900000);
  assert.equal(g.state(-1).deadline,null);
  assert.equal(g.state(-1).stage,'preview');
  assert.equal(g.state(g.join('late')).private,undefined);
  assert.throws(()=>g.command('p1',g.request('spyGuess',{locationId:'cafe'})),{status:403});
  assert.throws(()=>g.command('p2',g.request('spyAccuse',{targetId:'p1'})),{status:403});
  const timer=g.request('spyStartTimer');
  assert.throws(()=>g.command('p1',timer),{status:403});
  g.command(-1,timer);
  g.setTime(910000);
  assert.throws(()=>g.command(-1,timer),{status:409});
  assert.throws(()=>g.command(-1,g.request('spyStartTimer')),{status:403});
  assert.equal(g.state(-1).deadline,1200000);
  assert.deepEqual(g.state('p2').private,{...role,canAccuse:true});
});

test('group vote duration is configurable in minutes',()=>{
  const g=spyRoom();
  g.command(-1,g.request('start',{durationMinutes:0.5,voteMinutes:1.25}));
  g.command(-1,g.request('spyStartTimer'));
  g.setTime(31000);
  const vote=g.state(-1);
  assert.equal(vote.stage,'finalVote');
  assert.equal(vote.deadline,106000);
  assert.throws(()=>{
    const bad=spyRoom();
    bad.command(-1,bad.request('start',{durationMinutes:0.5,voteMinutes:12}));
  },{status:400});
});

test('spy server deadline takes precedence over answers and polling',()=>{
  for(const durationMinutes of [0.5,3,5,8,10,15]){
    const g=spyRoom();
    g.command(-1,g.request('start',{durationMinutes}));
    g.command(-1,g.request('spyStartTimer'));
    g.command('p1',g.request('spyAsk',{targetId:'p2'}));
    const answer=g.request('spyAnswer');
    const end=1000+durationMinutes*60000;
    g.setTime(end-1);
    assert.equal(g.state(-1).stage,'answering');
    g.setTime(end);
    if(durationMinutes===0.5) assert.throws(()=>g.command('p2',answer),{status:409});
    else g.setTime(end+2000);
    const state=g.state(-1);
    assert.equal(state.stage,'finalVote');
    assert.equal(state.vote.castCount,0);
    assert.equal(state.vote.eligibleCount,3);
    assert.equal(state.deadline,end+30000);
    assert.equal(state.answererId,null);
    assert.equal(g.state(-1).version,answer.version+1);
  }
});

function playingSpy(count=3){
  const g=spyRoom(count);
  g.send=(actor,action,fields)=>g.command(actor,g.request(action,fields));
  g.send(-1,'start');
  g.send(-1,'spyStartTimer');
  return g;
}

test('spy guesses score once, preserve past rounds and reject competing actions',()=>{
  const g=playingSpy();
  const guess=g.request('spyGuess',{locationId:'night-market'});
  const race=g.request('spyAccuse',{targetId:'p1'});
  assert.throws(()=>g.command('p2',guess),{status:403});
  assert.throws(()=>g.send('p1','spyGuess',{locationId:'unknown'}),{status:400});
  g.command('p1',guess);
  assert.throws(()=>g.command('p1',guess),{status:409});
  assert.throws(()=>g.command('p2',race),{status:409});
  assert.throws(()=>g.send('p1','spyGuess',{locationId:'cafe'}),{status:403});
  const end=g.state('p1');
  assert.equal(end.phase,'finished');
  assert.equal(end.stage,'revealed');
  assert.equal(end.deadline,null);
  assert.equal(end.private,undefined);
  assert.deepEqual(end.history,[{roundId:1,locationId:'night-market',spyId:'p1',
    spyAlias:spyAliases[0],winner:'spy',reason:'correctGuess',points:{p1:4,p2:0,p3:0}}]);
  end.history[0].points.p1=100;
  g.send(-1,'start');
  g.send(-1,'spyStartTimer');
  assert.equal(g.state(-1).history[0].points.p1,4);
  g.send('p1','spyAsk',{targetId:'p2'});
  g.send('p1','spyGuess',{locationId:'cafe'});
  const result=g.state(-1);
  assert.equal(result.history.length,2);
  assert.equal(result.history[1].reason,'wrongGuess');
  assert.equal(result.history[1].winner,'civilians');
  assert.deepEqual(result.players.map(p=>p.score),[4,1,1]);
  g.send(-1,'start');
  g.send(-1,'spyStartTimer');
  g.send('p2','spyAccuse',{targetId:'p1'});
  g.send(-1,'spyCancel');
  assert.deepEqual(g.state(-1).history,result.history);
  assert.deepEqual(g.state(-1).players,result.players);
});

test('abstention counts as a private response but never as approval',()=>{
  const g=playingSpy(4);
  g.send('p2','spyAccuse',{targetId:'p1'});
  assert.throws(()=>g.send('p3','spyVote'),{status:400});
  g.send('p3','spyVote',{agree:null});
  assert.deepEqual(g.state(-1).vote,{accuserId:'p2',targetId:'p1',castCount:2,eligibleCount:3});
  assert.throws(()=>g.send('p3','spyVote',{agree:true}),{status:403});
  g.send('p4','spyVote',{agree:true});
  assert.equal(g.state(-1).stage,'asking');
  assert.deepEqual(g.state(-1).history,[]);
  g.setTime(481000);
  assert.equal(g.state(-1).stage,'finalVote');
  g.send('p1','spyFinalVote',{targetId:'p2'});
  g.send('p2','spyFinalVote',{targetId:'p1'});
  g.send('p3','spyFinalVote',{targetId:null});
  g.send('p4','spyFinalVote',{targetId:null});
  assert.equal(g.state(-1).phase,'finished');
});

test('spy voting hides ballots, excludes late arrivals and retries stale votes safely',()=>{
  const g=playingSpy(4);
  const late=g.join('รอ');
  for(const targetId of [late,'p2']){
    assert.throws(()=>g.send('p2','spyAccuse',{targetId}),{status:403});
  }
  g.send('p2','spyAccuse',{targetId:'p1'});
  const yes=g.request('spyVote',{agree:true});
  for(const id of [-1,'p1','p2',late]) assert.throws(()=>g.command(id,yes),{status:403});
  assert.throws(()=>g.send('p3','spyVote',{agree:1}),{status:400});
  assert.throws(()=>g.send('p1','spyGuess',{locationId:'cafe'}),{status:403});
  g.command('p3',yes);
  assert.throws(()=>g.command('p4',{...yes,version:yes.version-1}),{status:409});
  assert.throws(()=>g.send('p3','spyVote',{agree:true}),{status:403});
  assert.equal(g.state('p3').private.canVote,false);
  assert.equal(g.state('p4').private.canVote,true);
  assert.deepEqual(g.state(late).vote,{accuserId:'p2',targetId:'p1',castCount:2,eligibleCount:3});
  const last=yes;
  g.command('p4',last);
  assert.throws(()=>g.command('p4',last),{status:409});
  const end=g.state(-1);
  assert.deepEqual(end.history,[{roundId:1,locationId:'night-market',spyId:'p1',
    winner:'civilians',reason:'caught',points:{p1:0,p2:2,p3:1,p4:1}}]);
  assert.deepEqual(end.players.map(p=>p.score),[0,2,1,1,0]);
});

test('failed vote restores the answer and remaining time before group vote',()=>{
  const g=playingSpy();
  g.send('p1','spyAsk',{targetId:'p2'});
  g.setTime(480000);
  g.send('p1','spyAccuse',{targetId:'p2'});
  g.setTime(490000);
  g.send('p3','spyVote',{agree:false});
  const resumed=g.state('p1');
  assert.equal(resumed.deadline,491000);
  assert.equal(resumed.stage,'answering');
  assert.equal(resumed.answererId,'p2');
  assert.equal(resumed.private.canAccuse,false);
  assert.throws(()=>g.send('p1','spyAccuse',{targetId:'p3'}),{status:403});
  g.setTime(491000);
  assert.equal(g.state('p1').stage,'finalVote');
  assert.throws(()=>g.send('p2','spyGuess',{locationId:'cafe'}),{status:403});
  g.send('p1','spyFinalVote',{targetId:'p2'});
  g.send('p2','spyFinalVote',{targetId:'p1'});
  g.send('p3','spyFinalVote',{targetId:'p1'});
  assert.equal(g.state(-1).history[0].reason,'caught');
});

test('spy can guess during group vote before it resolves',()=>{
  for(const locationId of ['night-market','cafe']){
    const g=playingSpy();
    g.setTime(501000);
    assert.equal(g.state(-1).stage,'finalVote');
    const accuse=g.request('spyAccuse',{targetId:'p1'});
    g.send('p1','spyGuess',{locationId});
    assert.throws(()=>g.command('p2',accuse),{status:409});
    assert.equal(g.state(-1).history[0].reason,locationId==='cafe'?'wrongGuess':'correctGuess');
  }
});

test('group vote counts plurality and ties or timeout award survival once',()=>{
  const g=spyRoom();
  g.send=(actor,action,fields)=>g.command(actor,g.request(action,fields));
  g.send(-1,'start');
  g.send(-1,'spyStartTimer');
  g.setTime(481000);
  assert.equal(g.state(-1).stage,'finalVote');
  g.send('p1','spyFinalVote',{targetId:'p3'});
  g.send('p2','spyFinalVote',{targetId:'p3'});
  assert.deepEqual(g.state(-1).vote,{castCount:2,eligibleCount:3});
  g.send('p3','spyFinalVote',{targetId:'p1'});
  assert.equal(g.state(-1).history[0].reason,'wrongAccusation');
  g.send(-1,'start');
  g.send(-1,'spyStartTimer');
  g.setTime(960999);
  assert.equal(g.state(-1).stage,'asking');
  g.setTime(961000);
  assert.equal(g.state(-1).stage,'finalVote');
  assert.equal(g.state('p1').private.canVote,true);
  g.send('p1','spyFinalVote',{targetId:null});
  assert.equal(g.state('p1').private.canVote,false);
  assert.equal(g.state('p1').vote.castCount,1);
  assert.throws(()=>g.send('p1','spyFinalVote',{targetId:'p2'}),{status:403});
  g.setTime(991000);
  assert.equal(g.state(-1).history[1].reason,'survived');
  assert.deepEqual(g.state(-1).history[1].points,{p1:2,p2:0,p3:0});
});

test('shared screen renders group vote without accusation fields',()=>{
  const source=readFileSync(new URL('./online.js',import.meta.url),'utf8');
  const start=source.indexOf("}else if(s.stage==='finalVote'){");
  const normalVote=source.indexOf('}else if(s.vote){',start);
  assert.ok(start>=0 && normalVote>start);
  const groupVoteBranch=source.slice(start,normalVote);
  assert.match(groupVoteBranch,/ทุกคนโหวตพร้อมกัน/);
  assert.match(groupVoteBranch,/s\.vote\.castCount/);
  assert.doesNotMatch(groupVoteBranch,/s\.vote\.accuserId|s\.vote\.targetId/);
  assert.match(source,/s\.stage==='finalVote' && s\.vote && !role\.canVote/);
  assert.match(source,/โหวตแล้ว · รอผลรวม/);
});

test('Spyfall renders waiting, preview and playing screens without runtime errors',()=>{
  const nodes=new Map();
  function element(){
    return {hidden:false,open:false,textContent:'',classList:{add(){},remove(){},toggle(){}},
      setAttribute(){},append(){},replaceChildren(){},querySelector(){return element()}};
  }
  const get=id=>{
    if(!nodes.has(id))nodes.set(id,element());
    return nodes.get(id);
  };
  const source=readFileSync(new URL('./online.js',import.meta.url),'utf8')
    .replace(/\}\)\(\);\s*$/, 'globalThis.renderSpyForTest=renderSpy;})();');
  const context={$:get,games:{spy},document:{createElement:element,addEventListener(){}},
    addEventListener(){},setInterval(){},setTimeout(){},sessionStorage:{getItem(){return null}},
    location:{hash:''},performance:{now:()=>0}};
  runInNewContext(source,context);
  const g=spyRoom(0);
  // The invite already exists on the display during normal rendering.
  get('invite').parentNode=get('table');
  context.renderSpyForTest(g.state(-1));
  assert.equal(get('spyCue').textContent,'รออีก 3 คน');
  assert.equal(get('spyMembers').hidden,true);
  const guest=g.join('ชั่วคราว');
  context.renderSpyForTest(g.state(-1));
  assert.equal(get('spyMembers').textContent,'ชั่วคราว');
  g.leave(guest);
  const ids=['หนึ่ง','สอง','สาม'].map(name=>g.join(name));
  context.renderSpyForTest(g.state(-1));
  assert.equal(get('spyMembers').hidden,false);
  assert.equal(get('spyMembers').textContent,'หนึ่ง · สอง · สาม');
  context.renderSpyForTest(g.state(ids[0]));
  assert.equal(get('spyMembers').hidden,true);
  assert.equal(get('members').textContent,'หนึ่ง (คุณ)　·　สอง　·　สาม');
  assert.equal(get('roomCode').textContent,g.state(-1).code);
  assert.equal(get('roomStatus').textContent,'รอเจ้าของห้องเริ่มเกม · 3 คน');
  assert.equal(get('spyBoard').hidden,true);
  context.renderSpyForTest(g.state(-1));
  assert.equal(get('begin').disabled,false);
  g.command(-1,g.request('start'));
  context.renderSpyForTest(g.state(-1));
  context.renderSpyForTest(g.state(ids[0]));
  g.command(-1,g.request('spyStartTimer'));
  context.renderSpyForTest(g.state(-1));
  context.renderSpyForTest(g.state(ids[0]));
});

test('spy catalog matches browser registration and role artwork',()=>{
  const window={games:{choice:true}};
  runInNewContext(readFileSync(new URL('./games/spy.js',import.meta.url),'utf8'),{window});
  assert.equal(window.games.choice,true);
  assert.deepEqual(JSON.parse(JSON.stringify(window.games.spy)),spy);
  assert.equal(spy.title,'เกมตายสปายฟอล');
  assert.ok(spy.locations.length>=15);
  const ids=new Set();
  const files=[];
  for(const location of spy.locations){
    assert.ok(location.jobs.length>=4);
    for(const {id,name} of [location,...location.jobs]){
      assert.match(name,/\S/);
      assert.match(id,/^[a-z0-9-]+$/);
      assert.ok(!ids.has(id),id);
      ids.add(id);
    }
    for(const job of location.jobs){
      assert.ok(job.id.startsWith(location.id+'-'));
      files.push(job.id+'.png');
    }
  }
  const root=new URL('./output/imagegen/spyfall/',import.meta.url);
  const layout=JSON.parse(readFileSync(new URL('layout.json',root),'utf8'));
  assert.deepEqual(files.sort(),layout.map(item=>item.file).sort());
  for(const file of files){
    const png=readFileSync(new URL('cropped/'+file,root));
    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',file);
  }
});
async function api(action,fields={},expected=200,fetchTitle=async()=>({ok:false})){
  const req=Object.assign(Readable.from([JSON.stringify({...fields,action})]),{
    headers:{origin:'https://play.example.org','content-type':'application/json'},method:'POST',url:'/api/room'});
  let data;
  const res={statusCode:200,setHeader(){},end(text){data=JSON.parse(text)}};
  await handle(req,res,fetchTitle);
  assert.equal(res.statusCode,expected,JSON.stringify(data));
  return data;
}
test('spy room API authenticates QR joins, turns, guesses, restart and disconnects',async()=>{
  await api('create',{mode:'spy',name:'A'},400);
  const display=await api('create',{mode:'spy',display:true});
  const {code,token}=display;
  const host={code,token};
  const stamp=({version,roundId})=>({version,roundId});
  assert.equal(display.you,-1);
  assert.equal(display.version,1);
  const invite=await api('invite',host);
  assert.equal(invite.url,'https://play.example.org/#join='+code);
  assert.ok(invite.rows.length>0);
  const join=async name=>{
    const player=await api('join',{code:new URL(invite.url).hash.slice(6),name});
    return {code,token:player.token,you:player.you};
  };
  const a=await join('A'), b=await join('B');
  await api('join',{code,name:'A'},400);
  await api('state',{code,token:'invalid',you:a.you},403);
  await api('invite',a,403);
  await api('start',{...host,...stamp(await api('state',host))},400);
  const c=await join('C');
  const players=[a,b,c];
  const waiting=await api('state',host);
  await api('start',{...b,you:-1,display:true,...stamp(waiting)},403);
  const preview=await api('start',{...host,...stamp(waiting),durationMinutes:3});
  assert.equal(preview.deadline,null);
  await api('spyStartTimer',{...b,...stamp(preview)},403);
  const started=await api('spyStartTimer',{...host,...stamp(preview)});
  assert.ok(started.deadline>started.serverNow && started.deadline-started.serverNow<=180000);
  assert.equal(started.private,undefined);
  assert.deepEqual(await api('invite',host),invite);
  const late=await join('D');
  const state=await api('state',{...late,you:a.you});
  assert.equal(state.you,late.you);
  assert.equal(state.private,undefined);
  assert.equal(state.players.at(-1).active,false);
  const views=await Promise.all(players.map(p=>api('state',p)));
  const spyIndex=views.findIndex(v=>v.private.role==='spy');
  assert.equal(views.filter(v=>v.private.role==='spy').length,1);
  assert.equal(views[spyIndex].private.locationId,undefined);
  const civilians=views.filter(v=>v.private.role==='civilian');
  const {locationId}=civilians[0].private;
  assert.ok(locationId && civilians[1].private.locationId===locationId);
  for(const view of [started,state,...views]){
    const {private:role,...shared}=view;
    assert.doesNotMatch(JSON.stringify(shared),/"(token|locationId|spyId|jobId|hand|deck|shown|roles|jobs)"/);
    for(const p of [host,...players,late])assert.ok(!JSON.stringify(view).includes(p.token));
  }
  const asker=players.find(p=>p.you===state.askerId);
  const target=players.find(p=>p!==asker);
  const ask={...asker,...stamp(state),targetId:target.you};
  await api('spyAsk',{...ask,token:late.token},403);
  const asked=await api('spyAsk',ask);
  await api('spyAsk',ask,409);
  const answered=await api('spyAnswer',{...target,...stamp(asked)});
  assert.equal(answered.askerId,target.you);
  const end=await api('spyGuess',{...players[spyIndex],...stamp(answered),locationId});
  assert.equal(end.history[0].reason,'correctGuess');
  const again=await api('start',{...host,...stamp(end)});
  assert.equal(again.roundId,2);
  assert.equal(again.history.length,1);
  assert.ok((await api('state',late)).private);
  assert.equal(again.stage,'preview');
  const timed=await api('spyStartTimer',{...host,...stamp(again)});
  const vote=await api('spyAccuse',{...a,...stamp(timed),targetId:b.you});
  await api('spyVote',{...b,...stamp(vote),agree:true},403);
  const firstVote=await api('spyVote',{...c,...stamp(vote),agree:false});
  assert.equal(firstVote.vote.castCount,2);
  await api('spyVote',{...late,...stamp(timed),agree:true},409);
  const resumed=await api('spyVote',{...late,...stamp(vote),agree:true});
  assert.equal(resumed.stage,'asking');
  const extra=await join('E');
  await api('leave',extra);
  assert.equal((await api('state',host)).phase,'playing');
  await api('leave',b);
  await api('state',b,403);
  const cancelled=await api('state',host);
  assert.equal(cancelled.phase,'waiting');
  assert.deepEqual(cancelled.history,end.history);
  assert.equal((await api('state',c)).you,c.you);
  await api('leave',host);
  await api('state',a,403);
});

test('room mode overrides forged mode and isolates card commands',async()=>{
  for(const mode of ['party','choice','spy']){
    const {code,token}=await api('create',{mode,display:true});
    const host={code,token};
    const first=await api('join',{code,name:'A'});
    for(const name of ['B','C'])await api('join',{code,name});
    const {version,roundId}=await api('state',host);
    const started=await api('start',{...host,version,roundId});
    const actions=mode==='spy'?['draw','next']:['spyAsk','spyAnswer','spyVote','spyGuess','spyAccuse','spySkip','spyCancel'];
    for(const action of actions){
      await api(action,{code,token:first.token,version:started.version,roundId:started.roundId,
        mode:mode==='spy'?'party':'spy'},400);
    }
    assert.equal((await api('state',host)).version,started.version);
    await api('leave',host);
  }
});

test('spy serves public catalog and artwork only',async()=>{
  async function get(url,status){
    const res={statusCode:200,setHeader(){},end(body){this.body=body}};
    await handle({method:'GET',url},res);
    assert.equal(res.statusCode,status,url);
    return res.body;
  }
  await get('/games/spy.js',200);
  for(const id of [...spy.locations.flatMap(l=>l.jobs.map(j=>j.id)),'spy','card-back']){
    const png=await get('/output/imagegen/spyfall/cropped/'+id+'.png',200);
    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  }
  for(const path of ['/spy-engine.mjs','/server.mjs','/output/imagegen/spyfall/layout.json'])await get(path,404);
});

for(const mode of ['party','choice','ranks'])test(mode+' private hands',async()=>{
  const a=await api('create',{mode,name:'A'});
  const code=a.code;
  const b=await api('join',{code,name:'B'});
  const host={code,token:a.token},guest={code,token:b.token};
  await api('state',{code,name:'A'},403);
  await api('state',{code,token:'invalid'},403);
  await api('start',{...guest,version:b.version},400);
  let state=await api('start',{...host,version:b.version});
  await api('join',{code,name:'C'},400);
  const count={party:60,choice:20,ranks:52}[mode];
  const hands=[[],[]];
  for(let i=0;i<count;i++){
    const j=i%2;
    const player=[host,guest][j],other=[guest,host][j];
    const version=state.version;
    await api('draw',{...other,version},403);
    state=await api('draw',{...player,version});
    await api('draw',{...player,version},409);
    hands[j].push(state.hand.at(-1));
    assert.deepEqual(state.hand,hands[j]);
    const view=await api('state',{...other,you:j});
    assert.deepEqual(view,{code,mode,version:version+1,phase:i===count-1?'finished':'playing',
      names:['A','B'],you:1-j,turn:1-j,leftCount:count-i-1,hand:hands[1-j]});
  }
  assert.equal(new Set(hands.flat()).size,count);
  state=await api('start',{...host,version:state.version});
  assert.deepEqual(state.hand,[]);
  await api('leave',host);
  await api('state',host,403);
  assert.equal((await api('state',guest)).you,0);
});

test('landing page loads the game scripts and assets',async()=>{
  async function get(url){
    let data;
    const res={statusCode:200,setHeader(){},end(body){data=body}};
    await handle({method:'GET',url},res);
    assert.equal(res.statusCode,200,url);
    return data.toString();
  }
  const html=await get('/');
  assert.doesNotMatch(html,/id="videoSlot"|<iframe/);
  assert.doesNotMatch(await get('/music.js'),/window.open/);
  assert.match(await get('/ambience.js'),/createOscillator/);
  assert.match(await get('/index.html'),/ambience\.js[^]*app\.js[^]*music\.js/);
  assert.match(html,/id="musicQueue"[^]*id="foldMusic"[^]*id="musicControls"/);
  assert.doesNotMatch(html,/openOnline|เล่นออนไลน์/);
  for(const id of ['start','screenHost','joinByCode','join','joinCode'])assert.ok(html.includes('id="'+id+'"'));
  assert.doesNotMatch(await get('/online.js'),/openOnline/);
  const scripts=[...html.matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]);
  const {runInNewContext}=await import('node:vm');
  const context={window:{}};
  for(const file of scripts){
    const source=await get('/'+file);
    if(file.startsWith('games/'))runInNewContext(source,context);
    else new Function(source);
  }
  for(const [key,count] of [['party',60],['choice',20],['ranks',52]]){
    const game=context.window.games[key];
    assert.equal(game.cards.length,count);
    assert.ok(game.rules && game.summary(game.cards).includes(String(count)));
    for(const c of game.cards)assert.ok(c.n && c.t && game.kind(c) && game.hint(c));
  }
  for(const file of ['/styles.css','/card-back.jpg'])assert.ok(await get(file));
});

test('only waiting host can generate a public room link',async()=>{
  const a=await api('create',{mode:'party',name:'Host'});
  const host={code:a.code,token:a.token};
  const {url,rows}=await api('invite',host);
  assert.equal(url,'https://play.example.org/#join='+a.code);
  assert.ok(rows.length>=21 && rows.every(row=>row.length===rows.length && /^[01]+$/.test(row)));
  assert.equal(rows[0].slice(0,7),'1111111');
  const b=await api('join',{code:new URL(url).hash.slice(6),name:'Guest'});
  await api('invite',{code:a.code,token:b.token},403);
  await api('start',{...host,version:b.version});
  await api('invite',host,403);
});

test('Mac launcher opens the bound port once, including when 3000 is taken',async()=>{
  const {EventEmitter}=await import('node:events');
  for(const occupied of [false,true]){
    const server=new EventEmitter(),opened=[];
    server.listen=(port,host)=>{
      assert.equal(host,'0.0.0.0');
      if(occupied && port===3000)return server.emit('error',{code:'EADDRINUSE'});
      server.address=()=>({port:port||41234});
      assert.equal(opened.length,0);
      server.emit('listening');
    };
    startHost(server,url=>opened.push(url),()=>{});
    assert.deepEqual(opened,['http://127.0.0.1:'+(occupied?41234:3000)+'/']);
  }
});

test('iPad waits for the current phone, shows only its reveal, and passes all 60 turns',async()=>{
  const screen=await api('create',{mode:'party',display:true});
  const {code}=screen,ipad={code,token:screen.token};
  assert.equal(screen.you,-1);
  assert.deepEqual(screen.names,[]);
  assert.ok((await api('invite',ipad)).url.endsWith(code));
  const phones=[];
  for(const name of ['Ice','Friend']){
    const member=await api('join',{code,name});
    phones.push({code,token:member.token});

  }
  const lobby=await api('state',ipad);
  await api('start',{...phones[1],version:lobby.version},400);
  let s=await api('start',{...ipad,version:lobby.version});
  const seen=new Set();
  for(let k=0;k<60;k++){
    const current=phones[k%2],other=phones[1-k%2];
    assert.equal(s.turn,k%2);
    assert.equal(s.shown,null);
    assert.equal(s.revealed,false);
    await api('draw',{...other,version:s.version},403);
    await api('draw',{...ipad,version:s.version},403);
    await api('next',{...ipad,version:s.version},403);
    const card=await api('draw',{...current,version:s.version});
    const shown=await api('state',ipad);
    assert.equal(shown.shown,card.hand.at(-1));
    assert.equal(shown.phase,'playing');
    assert.deepEqual(shown.hand,[]);
    seen.add(shown.shown);
    assert.equal((await api('state',other)).shown,null);
    await api('draw',{...current,version:shown.version},403);
    await api('next',{...other,version:shown.version},403);
    s=await api('next',{...(k%2?ipad:current),version:shown.version});
    await api('next',{...ipad,version:shown.version},409);
  }
  assert.equal(seen.size,60);
  assert.equal(s.phase,'finished');
  assert.equal(s.shown,null);
  await api('leave',ipad);
  await api('state',phones[0],403);
});

for(const [mode,count] of [['choice',1],['choice',45],['party',61]]){
  test(mode+' shared screen with '+count+' phones',async()=>{
    const room=await api('create',{mode,display:true});
    const {code}=room,screen={code,token:room.token};
    await api('start',{...screen,version:room.version},400);
    const phones=[];
    let version=room.version;
    for(let i=0;i<count;i++){
      const member=await api('join',{code,name:'Player '+i});
      phones.push({code,token:member.token});
      version=member.version;
    }
    let state=await api('start',{...screen,version});
    const size=mode==='choice'?20:60;
    const total=Math.max(size,count);
    const seen=new Set();
    for(let i=0;i<total;i++){
      if(i%size===0)seen.clear();
      const phone=phones[i%count];
      assert.equal(state.turn,i%count);
      assert.equal(state.leftCount,total-i);
      const opened=await api('draw',{...phone,version:state.version});
      const shared=await api('state',screen);
      assert.equal(shared.shown,opened.shown);
      assert.ok(opened.shown>=0 && opened.shown<size && !seen.has(opened.shown));
      seen.add(opened.shown);
      state=await api('next',{...phone,version:opened.version});
    }
    assert.equal(state.phase,'finished');
    await api('leave',screen);
  });
}

for(const mode of ['party','choice'])test(mode+' late QR joins, last reveal and round history',async()=>{
  const {code,token}=await api('create',{display:true,mode});
  const screen={code,token};
  const join=async name=>({code,token:(await api('join',{code,name})).token});
  const first=await join('A');
  const act=async(action,who)=>api(action,{...who,version:(await api('state',who)).version});
  await act('start',screen);
  assert.ok((await api('invite',screen)).url.endsWith(code));
  await api('invite',first,403);
  const second=await join('B');
  assert.equal((await api('state',screen)).turn,0);
  const expected=[];
  const total=mode==='party'?60:20;
  for(let n=0;n<total;n++){
    const who=n%2?second:first;
    const card=await act('draw',who);
    assert.equal('history' in card,false);
    expected.push({name:n%2?'B':'A',id:card.shown});
    if(n<total-1)await act('next',who);
  }
  const third=await join('C');
  const state=await api('state',screen);
  assert.deepEqual(state.history,expected);
  assert.equal(state.shown,expected.at(-1).id);
  assert.equal(state.leftCount,1);
  assert.equal(state.turn,1);
  const guest=await api('state',third);
  assert.equal(guest.shown,null);
  assert.equal('history' in guest,false);
  assert.deepEqual(guest.hand,[]);
  assert.equal((await act('next',second)).turn,2);
  const last=await act('draw',third);
  assert.equal((await act('next',third)).phase,'finished');
  await join('D');
  await api('leave',third);
  assert.deepEqual((await api('state',screen)).history.at(-1),{name:'C',id:last.shown});
  assert.deepEqual((await act('start',screen)).history,[]);
  await api('leave',screen);
});

test('only display can switch games, retaining seats and invalidating old commands',async()=>{
  const {code,token}=await api('create',{mode:'party',display:true});
  const host={code,token}, players=[];
  for(const name of ['A','B','C']){
    const joined=await api('join',{code,name});
    players.push({code,token:joined.token});
  }
  let s=await api('state',host);
  const version=s.version;
  await api('switchGame',{...players[1],mode:'spy',version},403);
  await api('switchGame',{...host,mode:'unknown',version},400);
  for(const mode of ['spy','choice','party']){
    const old=s.version;
    s=await api('switchGame',{...host,mode,version:old});
    assert.ok(s.version>old);
    assert.equal(s.mode,mode);
    assert.equal(s.phase,'waiting');
    assert.deepEqual(s.history,[]);
    assert.deepEqual(s.players?.map(p=>p.name)??s.names,['A','B','C']);
    await api('switchGame',{...host,mode:'party',version:old},409);
    s=await api('start',{...host,version:s.version,roundId:s.roundId});
    for(const [i,player] of players.entries()){
      const view=await api('state',player);
      assert.equal(view.mode,mode);
      assert.equal(view.you,s.players?.[i].id??i);
      if(mode==='spy')assert.ok(view.private);
      else assert.deepEqual(view.hand,[]);
    }
    assert.equal((await api('invite',host)).url,'https://play.example.org/#join='+code);
  }
  await api('leave',host);
});

test('direct audio links persist across games without consuming a game version',async()=>{
  const {code,token}=await api('create',{mode:'party',display:true});
  const host={code,token};
  const joined=await api('join',{code,name:'A'});
  const phone={code,token:joined.token};
  const guest={code,token:(await api('join',{code,name:'B'})).token};
  const id='song';
  for(const link of ['https://youtube.com.example/watch?v='+id,'https://youtu.be/bad','http://example.com/song.mp3','https://example.com/video.mp4','https://user:pass@example.com/a.mp3','javascript:alert(1)'])
    await api('addTrack',{...phone,link},400);
  await api('addTrack',{code,token:'bad',link:'https://example.com/song.mp3'},403);
  for(const link of ['https://example.com/song.mp3','https://example.com/song.m4a','https://example.com/song.ogg'])
    await api('addTrack',{...phone,link});
  const {music,version}=await api('state',host);
  assert.equal(version,joined.version+1);
  assert.equal(music.tracks.length,3);
  assert.deepEqual(music.tracks[0],{key:1,url:'https://example.com/song.mp3',title:id,by:'A'});
  assert.equal((await api('state',{...phone,musicRevision:music.revision})).music,undefined);
  const switched=await api('switchGame',{...host,version,mode:'spy'});
  assert.deepEqual(switched.music,music);
  await api('skipTrack',{...guest,key:1},403);
  await api('skipTrack',{...host,key:1});
  await api('skipTrack',{...host,key:1},409);
  assert.equal((await api('state',phone)).music.tracks[0].key,2);
  await api('leave',host);
});

test('direct audio titles use decoded filenames without query parameters',async()=>{
  const {code,token}=await api('create',{mode:'choice',display:true});
  const title='เพลงทดสอบ 1';
  const link='https://example.com/'+encodeURIComponent(title)+'.MP3?v=1';
  const {music}=await api('addTrack',{code,token,link});
  assert.equal(music.tracks[0].title,title);
  assert.equal(music.tracks[0].url,link);
  await api('leave',{code,token});
});

test('only the display can restore previous tracks and stale skips cannot advance them',async()=>{
  const {code,token}=await api('create',{mode:'spy',display:true});
  const host={code,token};
  const phone={code,token:(await api('join',{code,name:'A'})).token};
  const guest={code,token:(await api('join',{code,name:'B'})).token};
  const ids=['abcdefghijk','12345678901'];
  for(const id of ids)await api('addTrack',{...phone,link:'https://example.com/'+id+'.mp3'});
  const skipped=await api('skipTrack',{...host,key:1});
  const musicRevision=skipped.music.revision;
  await api('previousTrack',{...guest,musicRevision},403);
  const restored=await api('previousTrack',{...host,musicRevision});
  assert.deepEqual(restored.music.tracks.map(t=>t.title),ids);
  assert.equal(restored.music.canGoBack,false);
  await api('previousTrack',{...host,musicRevision},409);
  await api('skipTrack',{...host,key:1},409);
  await api('skipTrack',{...host,key:restored.music.tracks[0].key});
  await api('skipTrack',{...host,key:skipped.music.tracks[0].key},409);
  await api('leave',host);
});

test('shared YouTube links and direct audio coexist without affecting game versions',async()=>{
  const {code,token,version}=await api('create',{mode:'spy',display:true});
  const host={code,token},id='abcDEF_1234';
  for(const link of ['https://youtu.be/'+id+'?si=abc','https://www.youtube.com/watch?v='+id+'&list=123','https://music.youtube.com/watch?v='+id,'https://youtube.com/shorts/'+id]){
    await api('addTrack',{...host,link},200,async()=>({ok:true,json:async()=>({title:'เพลงทดสอบ'})}));
  }
  await api('addTrack',{...host,link:'https://example.com/demo.mp3'});
  const state=await api('state',host);
  assert.equal(state.version,version);
  assert.equal(state.music.tracks.length,5);
  for(const item of state.music.tracks.slice(0,4)){
    assert.equal(item.videoId,id);
    assert.equal(item.title,'เพลงทดสอบ');
  }
  assert.equal(state.music.tracks[4].title,'demo');
  await api('leave',host);
});

test('display removes players safely in card and spy rooms',async()=>{
  for(const mode of ['party','choice','spy']){
    const {code,token}=await api('create',{mode,display:true});
    const host={code,token},members=[];
    for(const name of ['A','B','C']){
      const join=await api('join',{code,name});
      members.push({code,token:join.token});
    }
    const {version,roundId}=await api('state',host);
    let s=await api('start',{...host,version,roundId});
    await api('removePlayer',{...members[1],version:s.version,targetName:'A'},403);
    await api('removePlayer',{...host,version,targetName:'A'},409);
    if(mode==='spy'){
      const late=await api('join',{code,name:'D'});
      s=await api('removePlayer',{...host,version:late.version,targetName:'D'});
      assert.equal(s.phase,'playing');
    }else s=await api('draw',{...members[0],version:s.version});
    const result=await api('removePlayer',{...host,version:s.version,targetName:'A'});
    assert.equal(result.you,-1);
    if(mode==='spy' && result.phase==='finished')assert.equal(result.history.at(-1).reason,'spyRemoved');
    else assert.equal(result.phase,'playing');
    assert.deepEqual(result.names??result.players.map(p=>p.name),['B','C']);
    await api('state',members[0],403);
    if(mode!=='spy')await api('draw',{...members[1],version:result.version});
    await api('join',{code,name:'A'});
    await api('removePlayer',{...host,version:s.version,targetName:'A'},409);
    await api('leave',host);
  }
});

test('Undercover has 50 distinct reversible Thai pairs across five categories',async()=>{
  const {wordPairs}=await import('./undercover-words.mjs');
  assert.equal(Object.keys(wordPairs).length,5);
  const pairs=new Set(),words=new Set();
  for(const group of Object.values(wordPairs)){
    assert.equal(group.length,10);
    for(const pair of group){
      assert.equal(pair.length,2);
      const normalized=pair.map(word=>{
        assert.match(word,/\p{Script=Thai}/u);
        assert.equal(word,word.trim());
        return word.normalize('NFC');
      });
      normalized.forEach(word=>words.add(word));
      pairs.add(normalized.sort().join('|'));
    }
  }
  assert.equal(pairs.size,50);
  assert.equal(words.size,100);
  const res={statusCode:200,setHeader(){},end(){}};
  await handle({method:'GET',url:'/undercover-words.mjs'},res);
  assert.equal(res.statusCode,404);
});

test('Undercover public rules register without exposing word pairs',async()=>{
  const {default:game}=await import('./games/undercover.js');
  const window={games:{spy:true}};
  runInNewContext(readFileSync(new URL('./games/undercover.js',import.meta.url),'utf8'),{window});
  assert.equal(window.games.spy,true);
  assert.deepEqual(JSON.parse(JSON.stringify(window.games.undercover)),game);
  assert.equal(game.minPlayers,3);
  assert.equal(game.minPlayersWithWhite,5);
  assert.equal(game.voteSeconds,30);
  assert.match(game.rules.join(' '),/Mr\. White/);
  assert.doesNotMatch(JSON.stringify(game),/ทะเล|สระว่ายน้ำ|wordPairs/);
});

function undercoverRoom(size,pick=()=>0,now=()=>1000){
  const engine=createUndercoverEngine({code:'ABCDEF12',initialVersion:10,pick,now});
  const ids=Array.from({length:size},(_,i)=>engine.join('คน'+i));
  function request(action,fields={}){
    const {version,roundId}=engine.state(-1);
    return {action,version,roundId,...fields};
  }
  return {...engine,ids,request,send:(actor,action,fields)=>engine.command(actor,request(action,fields))};
}

test('Undercover validates roster, display authority and settings before dealing',()=>{
  const g=undercoverRoom(2);
  assert.throws(()=>g.send(-1,'start'),{status:400});
  g.join('สาม');g.join('สี่');
  const before=g.state(-1);
  assert.throws(()=>g.send(-1,'start',{withWhite:true}),{status:400});
  assert.throws(()=>g.send(-1,'start',{withWhite:'false'}),{status:400});
  assert.throws(()=>g.send('p1','start',{you:-1}),{status:403});
  assert.deepEqual(g.state(-1),before);
  g.send(-1,'start');
  assert.throws(()=>g.send(-1,'start'),{status:400});
  assert.throws(()=>g.send('p1','startClues'),{status:403});
  assert.throws(()=>g.send(-1,'clueDone'),{status:403});
  assert.equal(g.state(-1).stage,'preview');
});

for(const [size,withWhite] of [[3,false],[5,false],[5,true],[12,true]]){
  test('Undercover private deal and complete clue order, size '+size+', white '+withWhite,()=>{
    const g=undercoverRoom(size);
    g.send(-1,'start',{withWhite});
    const screen=g.state(-1);
    assert.equal(screen.version,11+size);
    assert.equal(screen.speakerId,null);
    assert.equal('private' in screen,false);
    assert.deepEqual(new Set(screen.order),new Set(g.ids));
    const counts=new Map();
    for(const id of g.ids){
      const {private:mine,...shared}=g.state(id);
      assert.deepEqual(shared,{...screen,you:id});
      assert.deepEqual(Object.keys(mine),['word','canVote']);
      counts.set(mine.word,(counts.get(mine.word)||0)+1);
      if(mine.word)assert.ok(!JSON.stringify(screen).includes(mine.word));
    }
    assert.equal(counts.get(null)??0,Number(withWhite));
    counts.delete(null);
    assert.deepEqual([...counts.values()].sort((a,b)=>a-b),[1,size-1-Number(withWhite)]);
    const order=[...screen.order];
    screen.order.length=0;
    g.send(-1,'startClues');
    for(const [index,id] of order.entries()){
      const current=g.state(-1);
      assert.equal(current.speakerId,id);
      assert.equal(current.cluesDone,index);
      const req=g.request('clueDone');
      assert.throws(()=>g.command(order[(index+1)%size],req),{status:403});
      g.command(index%2===0?id:-1,req);
      assert.throws(()=>g.command(-1,req),{status:409});
    }
    assert.equal(g.state(-1).stage,'discussion');
    assert.equal(g.state(-1).speakerId,null);
    assert.throws(()=>g.send(-1,'clueDone'),{status:403});
  });
}

test('Undercover joins, departures, cancellation and new games protect the roster',()=>{
  const g=undercoverRoom(5);
  g.send(-1,'start',{withWhite:true});
  const original=g.state('p1');
  const late=g.join('ใหม่');
  assert.deepEqual(g.state(late).waitingIds,[late]);
  assert.ok(!('private' in g.state(late)));
  g.send(-1,'startClues');
  assert.throws(()=>g.send(late,'clueDone'),{status:403});
  g.leave(late);
  assert.throws(()=>g.state(late),{status:403});
  assert.deepEqual(g.state('p1').private,original.private);
  g.leave('p2');
  assert.equal(g.state(-1).phase,'waiting');
  assert.ok(!('private' in g.state('p1')));
  g.send(-1,'start');
  assert.notEqual(g.state('p1').private.word,original.private.word);
  assert.throws(()=>g.send(-1,'startClues',{roundId:original.roundId}),{status:409});
  assert.throws(()=>g.send('p1','cancel'),{status:403});
  g.send(-1,'cancel');
  assert.equal(g.state(-1).phase,'waiting');
});

test('Undercover reversing the pair does not change roles or speaking order',()=>{
  const run=side=>{
    const picks=[0,0,side];
    const g=undercoverRoom(3,()=>picks.shift()??0);
    g.send(-1,'start');
    return {order:g.state(-1).order,words:g.ids.map(id=>g.state(id).private.word)};
  };
  const a=run(0),b=run(1);
  assert.deepEqual(a.order,b.order);
  assert.equal(a.words[0],b.words[1]);
  assert.equal(a.words[1],b.words[0]);
  assert.equal(a.words[1],a.words[2]);
  assert.equal(b.words[1],b.words[2]);
});

test('Undercover clue deadlines advance once, reset on early pass and stop at discussion',()=>{
  let time=1000;
  const g=undercoverRoom(4,()=>0,()=>time);
  g.send(-1,'start');
  assert.equal(g.state(-1).deadline,null);
  g.send(-1,'startClues');
  const {order,deadline}=g.state(-1);
  assert.equal(deadline,16000);
  const stale=g.request('clueDone');
  time=deadline-1;
  assert.equal(g.state(order[0]).speakerId,order[0]);
  time++;
  assert.throws(()=>g.command(-1,stale),{status:409});
  assert.equal(g.state(-1).speakerId,order[1]);
  time+=2000;
  g.send(order[1],'clueDone');
  assert.equal(g.state(-1).deadline,time+15000);
  time+=30001;
  const end=g.state(-1);
  assert.equal(end.stage,'discussion');
  assert.equal(end.deadline,null);
  assert.equal(end.cluesDone,4);
});

test('Undercover validates the vote timer and uses it again in a runoff',()=>{
  for(const duration of [undefined,1,90,300]){
    let time=1000;
    const g=undercoverRoom(3,()=>0,()=>time);
    for(const voteSeconds of [0,301,1.5,'30',null]){
      assert.throws(()=>g.send(-1,'start',{voteSeconds}),{status:400});
    }
    g.send(-1,'start',{voteSeconds:duration});
    g.send(-1,'startClues');
    for(const runoff of [false,true]){
      while(g.state(-1).stage==='clue')g.send(-1,'clueDone');
      g.send(-1,'startVote',{voteSeconds:5});
      const end=time+(duration??30)*1000;
      assert.equal(g.state(-1).runoff,runoff);
      assert.equal(g.state(-1).deadline,end);
      assert.equal(g.state('p1').deadline,end);
      time=end-1;
      assert.equal(g.state(-1).stage,'vote');
      time=end;
      assert.equal(g.state(-1).stage,'clue');
    }
  }
});

test('Undercover custom clue time applies to every turn and expires on the server',()=>{
  let time=1000;
  const g=undercoverRoom(3,()=>0,()=>time);
  for(const clueSeconds of [0,301,1.5,'15',null]){
    assert.throws(()=>g.send(-1,'start',{clueSeconds}),{status:400});
  }
  g.send(-1,'start',{clueSeconds:7});
  g.send(-1,'startClues');
  const {order}=g.state(-1);
  time+=7000;
  assert.equal(g.state(-1).speakerId,order[1]);
  assert.equal(g.state(order[1]).deadline,time+7000);
  g.send(-1,'clueDone');
  assert.equal(g.state(-1).deadline,time+7000);
});

function votingRoom(size=5,withWhite=false){
  let time=1000;
  const g=undercoverRoom(size,()=>0,()=>time);
  function open(){
    if(g.state(-1).stage==='preview')g.send(-1,'startClues');
    while(g.state(-1).stage==='clue')g.send(-1,'clueDone');
    g.send(-1,'startVote');
  }
  function vote(id,targetId){
    g.send(id,'vote',{voteId:g.state(-1).voteId,targetId});
  }
  function elect(target){
    for(const id of g.state(-1).activeIds)vote(id,id===target?null:target);
  }
  g.send(-1,'start',{withWhite});
  open();
  return {...g,open,vote,elect,advance:ms=>{time+=ms}};
}

test('Undercover secret ballots reject outsiders, self, duplicate and stale votes',()=>{
  const g=votingRoom();
  const late=g.join('late');
  for(const id of [-1,late])assert.throws(()=>g.vote(id,'p1'),{status:403});
  for(const id of [late,'p1',undefined])assert.throws(()=>g.vote('p1',id),{status:400});
  const stale=g.request('vote',{voteId:1,targetId:'p1'});
  g.vote('p1','p2');
  assert.throws(()=>g.command('p3',{...stale,version:stale.version-2}),{status:409});
  assert.throws(()=>g.vote('p1',null),{status:403});
  assert.equal(g.state('p1').private.canVote,false);
  assert.equal(g.state('p2').private.canVote,true);
  const s=g.state(-1);
  assert.equal(s.castCount,1);
  assert.equal(s.eligibleCount,5);
  assert.doesNotMatch(JSON.stringify(s),/ballots|targetId|majorityWord|otherWord/);
  g.advance(30000);
  const next=g.state(-1);
  assert.deepEqual(next.eliminatedIds,['p2']);
  assert.deepEqual(next.waitingIds,[late]);
  assert.equal(next.speakerId,'p3');
  assert.equal(next.lastVote.role,'civilian');
  assert.ok(!g.state('p2').private);
  g.open();
  assert.throws(()=>g.vote('p2','p1'),{status:403});
  g.elect('p1');
  assert.deepEqual(g.state(-1).result.points,{p1:0,p2:1,p3:1,p4:1,p5:1});
});

test('Undercover ties restrict runoff candidates and rotate after repeated ties',()=>{
  const g=votingRoom(3);
  function tie(){g.vote('p1','p2');g.vote('p2','p1');g.vote('p3',null)}
  tie();
  assert.deepEqual(g.state(-1).order,['p2','p1']);
  g.advance(15000);
  assert.equal(g.state(-1).speakerId,'p1');
  g.open();
  assert.throws(()=>g.send('p3','vote',{voteId:1,targetId:'p2'}),{status:409});
  assert.throws(()=>g.vote('p1','p3'),{status:400});
  tie();
  assert.deepEqual(g.state(-1).order,['p3','p1','p2']);
  assert.equal(g.state(-1).runoff,false);
  assert.equal(g.state(-1).deadline,g.state(-1).serverNow+15000);
  g.open();
  g.elect(null);
  assert.equal(g.state(-1).order.length,3);
  g.open();
  g.advance(30000);
  assert.equal(g.state(-1).stage,'clue');
  assert.equal(g.state(-1).activeIds.length,3);
});

test('Undercover scores once, resets secret data and keeps cumulative scores',()=>{
  const g=votingRoom(3);
  g.elect('p3');
  const result=g.state(-1);
  assert.equal(result.result.winner,'undercover');
  assert.equal(result.players[0].score,2);
  result.result.points.p1=99;
  assert.equal(g.state(-1).result.points.p1,2);
  assert.throws(()=>g.vote('p2','p1'),{status:403});
  g.send(-1,'start');
  assert.equal(g.state(-1).result,undefined);
  g.open();
  g.elect('p1');
  assert.equal(g.state(-1).result.winner,'civilian');
  assert.deepEqual(g.state(-1).players.map(p=>p.score),[2,1,1]);
});

test('White gets one private guess with a server deadline',()=>{
  const g=votingRoom(5,true);
  const word=g.state('p3').private.word;
  g.elect('p2');
  assert.equal(g.state(-1).stage,'whiteGuess');
  assert.equal(g.state(-1).deadline,31000);
  assert.equal(g.state('p2').private.canGuess,true);
  assert.equal(g.state('p3').private.canGuess,undefined);
  assert.ok(!JSON.stringify(g.state(-1)).includes(word));
  assert.throws(()=>g.send('p1','whiteGuess',{word}),{status:403});
  assert.throws(()=>g.send('p2','whiteGuess',{word:' '}),{status:400});
  g.send('p2','whiteGuess',{word:' '+word+' '});
  assert.equal(g.state(-1).result.winner,'white');
  assert.equal(g.state(-1).result.points.p2,2);
  assert.throws(()=>g.send('p2','whiteGuess',{word}),{status:403});
});

test('White wrong or expired guess eliminates White and late polling honors both deadlines',()=>{
  const g=votingRoom(5,true);
  g.elect('p2');
  g.send('p2','whiteGuess',{word:'ผิด'});
  assert.deepEqual(g.state(-1).eliminatedIds,['p2']);
  g.open();g.elect('p1');
  assert.equal(g.state(-1).result.winner,'civilian');
  const h=votingRoom(5,true);
  h.vote('p1','p2');
  h.advance(60000);
  assert.deepEqual(h.state(-1).eliminatedIds,['p2']);
  assert.equal(h.state(-1).stage,'clue');
});

test('Undercover final two and departure during White guess',()=>{
  for(const [last,winner] of [['p1','civilian'],['p3','undercover']]){
    const g=votingRoom(5,true);
    for(const id of ['p5','p4']){g.elect(id);g.open()}
    g.elect(last);
    if(last==='p1'){
      assert.equal(g.state(-1).stage,'whiteGuess');
      const req=g.request('whiteGuess',{word:g.state('p3').private.word});
      g.advance(30000);
      assert.throws(()=>g.command('p2',req),{status:409});
    }
    assert.equal(g.state(-1).result.winner,winner);
  }
  const g=votingRoom(5,true);
  g.elect('p2');g.leave('p2');
  assert.equal(g.state(-1).phase,'waiting');
  assert.ok(g.state(-1).players.every(p=>!p.score));
});

test('Undercover closed votes publish totals only and spectator exits preserve play',()=>{
  const g=votingRoom();
  const late=g.join('ผู้ชม');
  g.elect('p4');
  const s=g.state(-1);
  assert.deepEqual(s.lastVote,{voteId:1,counts:{p1:0,p2:0,p3:0,p4:4,p5:0},targetId:'p4',role:'civilian'});
  s.lastVote.counts.p4=0;
  g.leave(late);
  g.leave('p4');
  assert.equal(g.state(-1).lastVote.counts.p4,4);
  g.open();
  assert.equal(g.state(-1).eligibleCount,4);
  g.elect('p1');
  assert.equal(g.state(-1).result.winner,'civilian');
});

async function undercoverTable(size){
  const {code,token}=await api('create',{mode:'undercover',display:true});
  const host={code,token},phones=new Map();
  const invite=await api('invite',host);
  assert.equal(invite.url,'https://play.example.org/#join='+code);
  assert.ok(invite.rows.length);
  async function join(name){
    const joined=await api('join',{code:new URL(invite.url).hash.slice(6),name});
    const phone={code,token:joined.token};
    phones.set(joined.you,phone);
    return phone;
  }
  for(let i=1;i<=size;i++)await join('คน'+i);
  const state=(actor=host)=>api('state',actor);
  async function send(action,actor=host,fields={},status=200){
    const {version,roundId,voteId}=await state();
    return api(action,{...actor,version,roundId,voteId,...fields},status);
  }
  async function elect(targetId){
    let s=await state();
    if(s.stage==='preview')s=await send('startClues');
    for(const id of s.order)await send('clueDone',phones.get(id));
    s=await send('startVote');
    for(const id of s.activeIds)await send('vote',phones.get(id),{targetId:id===targetId?null:targetId});
    return state();
  }
  return {host,phones,join,state,send,elect};
}

test('Undercover API accepts clue time only from the display or controller at start',async()=>{
  const {host,phones,send,state}=await undercoverTable(3);
  await send('start',phones.get('p2'),{clueSeconds:30},403);
  await send('start',host,{clueSeconds:301},400);
  await send('start',host,{clueSeconds:30});
  const s=await send('startClues',host,{clueSeconds:1});
  assert.equal(s.clueSeconds,30);
  assert.equal((await state(phones.get(s.speakerId))).deadline,s.deadline);
});

test('Undercover API authenticates the roster and isolates words, votes and observers',async()=>{
  await api('create',{mode:'undercover',name:'A'},400);
  const {host,phones,join,state,send,elect}=await undercoverTable(5);
  const first=phones.get('p1');
  const second=phones.get('p2');
  await api('state',{...host,token:'invalid'},403);
  await api('invite',first,403);
  await send('start',second,{you:-1,display:true},403);
  const preview=await send('start');
  assert.equal(preview.mode,'undercover');
  assert.equal(preview.you,-1);
  assert.ok(!preview.private);
  const words=new Map();
  for(const [id,phone] of phones){
    const view=await api('state',{...phone,you:-1,mode:'party'});
    assert.equal(view.you,id);
    assert.ok(!view.token);
    const {word}=view.private;
    assert.ok(word);
    words.set(id,word);
    const {private:mine,you,serverNow,isController,settings,...shared}=view;
    const {you:screen,serverNow:time,isController:hostCtrl,settings:hostSettings,...publicView}=preview;
    assert.deepEqual(shared,publicView);
    assert.deepEqual(mine,{word,canVote:false});
    assert.ok(!JSON.stringify(preview).includes(word));
  }
  const late=await join('ผู้ชม');
  assert.ok(!(await state(late)).private);
  assert.equal((await api('invite',host)).url,'https://play.example.org/#join='+host.code);
  await send('spyCancel',host,{},400);
  await send('draw',first,{},400);
  const odd=[...words.keys()].find(id=>[...words.values()].filter(v=>v===words.get(id)).length===1);
  const civilian=[...words.keys()].find(id=>id!==odd);
  const next=await elect(civilian);
  assert.deepEqual(next.eliminatedIds,[civilian]);
  assert.ok(!(await state(phones.get(civilian))).private);
  for(const id of next.order)await send('clueDone',phones.get(id));
  const vote=await send('startVote');
  for(const actor of [host,late,phones.get(civilian)])await send('vote',actor,{targetId:odd},403);
  const voter=vote.activeIds.find(id=>id!==odd);
  await send('vote',phones.get(voter),{targetId:odd});
  const partial=await state();
  assert.equal(partial.castCount,1);
  assert.ok(!JSON.stringify(partial).includes('ballots'));
  await send('vote',phones.get(odd),{version:vote.version-1,targetId:null},409);
  for(const id of vote.activeIds.filter(id=>id!==voter))
    await send('vote',phones.get(id),{version:vote.version,targetId:id===odd?null:odd});
  const end=await state();
  assert.equal(end.result.winner,'civilian');
  assert.equal(end.result.points[civilian],1);
  assert.equal((await send('reset')).phase,'waiting');
  assert.equal((await send('start')).activeIds.length,6);
  await api('leave',host);
  await api("state",first,403);
});

test('Undercover API handles White, cancellation, removal and reset permissions',async()=>{
  const {host,phones,join,state,send,elect}=await undercoverTable(5);
  const start=await send('start',host,{withWhite:true});
  const views=await Promise.all([...phones.values()].map(state));
  const white=views.find(v=>v.private.word===null);
  const majority=views.find(v=>views.filter(u=>u.private.word===v.private.word).length===3);
  const phone=phones.get(white.you);
  const nonController=phones.get(white.you==='p1'?'p2':white.you);
  const late=await join('ใหม่');
  await send('reset',nonController,{},403);
  await send('removePlayer',nonController,{targetName:'ใหม่'},403);
  await send('removePlayer',host,{targetName:'ใหม่',version:start.version},409);
  assert.equal((await send('removePlayer',host,{targetName:'ใหม่'})).stage,'preview');
  await api('state',late,403);
  assert.equal((await elect(white.you)).stage,'whiteGuess');
  assert.equal((await state(phone)).private.canGuess,true);
  await send('whiteGuess',phones.get(majority.you),{word:majority.private.word},403);
  assert.equal((await send('whiteGuess',phone,{word:majority.private.word})).result.winner,'white');
  await send('start');
  assert.equal((await send('reset')).phase,'waiting');
  await send('start');
  const removed=await send('removePlayer',host,{targetName:'คน1'});
  if(removed.phase==='finished')assert.equal(removed.result.winner,'civilian');
  else {
    assert.equal(removed.stage,'preview');
    assert.equal(removed.activeIds.length,4);
    await send('reset');
  }
  await api('state',phones.get('p1'),403);
  await send('start');
  await api('leave',phones.get('p2'));
  assert.equal((await state()).phase,'waiting');
  await api('leave',host);
});

test('Undercover switches both ways with every other mode without changing seats, QR or music',async()=>{
  const {host,phones,send,state}=await undercoverTable(3);
  const first=phones.get('p1');
  const second=phones.get('p2');
  const {music}=await api('addTrack',{...first,link:'https://example.org/song.mp3'});
  const invite=await api('invite',host);
  await send('switchGame',second,{mode:'party'},403);
  for(const mode of ['party','choice','spy']){
    const before=await send('start');
    const next=await send('switchGame',host,{mode});
    assert.equal(next.mode,mode);
    assert.ok(next.version>before.version);
    assert.equal(next.phase,'waiting');
    assert.deepEqual(next.music,music);
    assert.ok(!(await state(first)).private);
    const playing=await send('start');
    const back=await send('switchGame',host,{mode:'undercover'});
    assert.ok(back.version>playing.version);
    assert.equal(back.phase,'waiting');
    assert.equal(back.roundId,0);
    assert.equal(back.mode,'undercover');
    assert.deepEqual(back.music,music);
    assert.deepEqual(await api('invite',host),invite);
    assert.deepEqual(back.players.map(p=>p.name),['คน1','คน2','คน3']);
    for(const [id,phone] of phones){
      const view=await state(phone);
      assert.equal(view.you,id);
      assert.ok(!view.private&&!view.hand&&!view.token);
    }
    await send('startClues',host,{version:before.version,roundId:before.roundId},409);
  }
  await api('leave',host);
});

test('Undercover web assets serve rules but keep engine and words private',async()=>{
  for(const [url,status] of [['/games/undercover.js',200],...['cover','card-back','civilian','undercover','mr-white'].map(id=>['/output/imagegen/undercover/'+id+'.png',200]),['/undercover-engine.mjs',404],['/undercover-words.mjs',404]]){
    const res={statusCode:200,setHeader(){},end(){}};
    await handle({method:'GET',url},res);
    assert.equal(res.statusCode,status);
  }
});

test('mystery letter excludes reader and accomplice and varies thief position',async()=>{
  const {drawSuspects}=await import('./mouse-letter.mjs');
  const hours=new Map(['r','t','a','b','c'].map(id=>[id,1]));
  const round={hours,reader:'r',thief:'t',accomplice:'a'};
  for(let i=0;i<3;i++){
    const names=drawSuspects(round,n=>n===3?i:0);
    assert.equal(names[i],'t');
    assert.deepEqual(names.sort(),['b','c','t']);
  }
  hours.delete('c');
  assert.equal(drawSuspects(round),null);
});

test('mouse room authenticates and seals a letter across timed wake windows',async t=>{
  let time=Date.now();
  t.mock.method(Date,'now',()=>time);
  const created=await api('create',{mode:'mouse',display:true});
  const host={code:created.code,token:created.token};
  const phones=[];
  for(let i=0;i<5;i++) {
    const p=await api('join',{code:host.code,name:'หนู'+i});
    phones.push({code:host.code,token:p.token,id:p.you});
  }
  const stamp=s=>({roundId:s.roundId,version:s.version});
  let s=await api('state',host);
  await api('start',{...phones[1],...stamp(s)},403);
  s=await api('start',{...host,...stamp(s)});
  assert.equal(s.private,undefined);
  time+=60000;
  assert.equal((await api('state',host)).stage,'preview');
  const card=(await api('state',phones[0])).private;
  assert.ok(card.hour>=1 && card.hour<=6);
  assert.equal(card.canTake,false);
  assert.equal(card.letter,null);
  await api('startNight',{...phones[1],...stamp(s)},403);
  s=await api('startNight',{...host,...stamp(s)});
  time+=3999;
  assert.equal((await api('state',host)).stage,'sleep');
  time++;
  assert.equal((await api('state',host)).hour,1);
  const views=await Promise.all(phones.map(p=>api('state',p)));
  const readers=views.filter(v=>v.private.isReader);
  assert.equal(readers.length,1);
  assert.ok(views.every(v=>v.private.letter===null));
  const reader=phones.find(p=>p.id===readers[0].you);
  const thief=views.find(v=>v.private.isThief);
  const name=id=>s.players.find(p=>p.id===id).name;
  time+=59999;
  assert.equal((await api('state',reader)).private.letter,null);
  time++;
  s=await api('state',host);
  assert.equal(s.stage,'morning');
  assert.equal(s.private,undefined);
  const letter=(await api('state',reader)).private.letter;
  assert.equal(new Set(letter).size,3);
  assert.ok(letter.includes(name(thief.you)));
  assert.ok(!letter.includes(name(reader.id)));
  for(const p of phones){
    assert.deepEqual((await api('state',p)).private.letter,p===reader?letter:null);
  }
  await api('reset',{...host,...stamp(s)});
  assert.equal((await api('state',reader)).private,undefined);
});

test('host can disable the mystery letter independently of sleepy mouse',async()=>{
  const {createMouseEngine}=await import('./mouse-engine.mjs');
  for(const count of [4,5,7]){
    const g=createMouseEngine({pick:()=>0});
    const ids=Array.from({length:count},(_,i)=>g.join('หนู'+i));
    const send=(action,withLetter)=>{
      const {version,roundId}=g.state(-1);
      g.command(-1,{action,version,roundId,withLetter});
    };
    if(count<5){
      for(const enabled of [false,true])assert.throws(()=>send('start',enabled),{status:400});
      continue;
    }
    assert.throws(()=>send('start','false'),{status:400});
    for(const enabled of [false,true]){
      send('start',enabled);
      const cards=ids.map(id=>g.state(id).private);
      assert.equal(cards.filter(c=>c.isReader).length,Number(enabled&&count>=5));
      assert.equal(cards.filter(c=>c.extraHour).length,Number(count>=7));
      send('reset');
    }
  }
});

test('mouse display serves all six night calls and the morning announcement',async()=>{
  for(const name of ['sleep','hour-1','hour-2','hour-3','hour-4','hour-5','hour-6','morning']){
    const headers={};
    let audio;
    await handle({method:'GET',url:'/audio/mouse/'+name+'.m4a',headers:{}},{
      setHeader(key,value){headers[key]=value},
      end(data){audio=data}
    });
    assert.equal(headers['Content-Type'],'audio/mp4');
    assert.equal(audio.toString('ascii',4,8),'ftyp');
  }
});

test('mouse theft is private, votes are single-use and ties favor the thief',async()=>{
  const {createMouseEngine}=await import('./mouse-engine.mjs');
  for(const scenario of ['caught','tie','timeout','missed']){
    let time=0;
    const g=createMouseEngine({now:()=>time,pick:()=>0});
    const ids=['แดง','ฟ้า','เขียว','ขาว','ส้ม'].map(name=>g.join(name));
    function send(actor,action,targetId){
      const {roundId,version}=g.state(actor);
      g.command(actor,{action,roundId,version,targetId});
    }
    time=-4000;
    send(-1,'start');
    send(-1,'startNight');
    time=0;
    const [writer,thief,other]=ids;
    assert.equal(g.state(writer).private.isReader,true);
    assert.equal(g.state(thief).private.canTake,true);
    assert.throws(()=>send(writer,'takeCheese'),{status:403});
    if(scenario!=='missed'){
      send(thief,'takeCheese');
      assert.throws(()=>send(thief,'takeCheese'),{status:403});
      assert.equal(g.state(-1).cheesePresent,false);
      assert.equal(g.state(other).cheesePresent,undefined);
    }
    time=60000;
    send(-1,'startVote');
    if(scenario!=='missed'){
      send(writer,'vote',thief);
      assert.throws(()=>send(writer,'vote',other),{status:403});
      assert.equal(g.state(-1).result,undefined);
      if(scenario==='caught'){
        for(const id of ids.slice(1))send(id,'vote',id===thief?other:thief);
      }else if(scenario==='tie')send(thief,'vote',other);
      time+=30000;
    }
    const result=g.state(-1).result;
    assert.equal(result.caught,scenario==='caught'||scenario==='timeout');
    assert.equal(result.thief,thief);
  }
});

test('mouse solo inspection expires, recruitment switches sides without changing mail powers',async()=>{
  const {createMouseEngine}=await import('./mouse-engine.mjs');
  for(const caught of [false,true]){
    let time=0;
    const picks=[1,0,2,2,3,0,0];
    const g=createMouseEngine({now:()=>time,pick:()=>picks.shift()});
    const ids=['writer','thief','a','b','c'].map(name=>g.join(name));
    const [writer,thief,a,b,c]=ids;
    function send(actor,action,targetId,extra={}){
      const {roundId,version}=g.state(actor);
      g.command(actor,{action,roundId,version,targetId,...extra});
    }
    send(-1,'start');
    assert.throws(()=>send(thief,'inspectHour',a),{status:403});
    send(-1,'startNight');
    time=4000;
    const late=g.join('late');
    assert.throws(()=>send(thief,'recruit',writer),{status:403});
    send(thief,'takeCheese');
    for(const target of [late,thief]){
      assert.throws(()=>send(thief,'recruit',target),{status:400});
    }
    send(thief,'recruit',writer);
    assert.throws(()=>send(thief,'recruit',a),{status:403});
    assert.equal(g.state(writer).private.isAccomplice,true);
    assert.equal(g.state(writer).private.thiefName,undefined);
    assert.equal(g.state(writer).private.recruited,null);
    assert.equal(g.state(a).private.recruited,null);
    assert.equal(g.state(-1).result,undefined);
    assert.throws(()=>send(thief,'inspectHour',writer),{status:403});
    time+=10000;
    assert.equal(g.state(thief).private.inspection,null);
    assert.equal(g.state(writer).private.letter,null);
    assert.throws(()=>send(writer,'inspectHour',c),{status:403});
    time+=10000;
    assert.equal(g.state(a).private.canInspect,false);
    assert.throws(()=>send(a,'inspectHour',c),{status:403});
    time=34000;
    send(c,'inspectHour',writer);
    assert.deepEqual(g.state(c).private.inspection,{id:writer,hour:2});
    assert.throws(()=>send(c,'inspectHour',a),{status:403});
    time=64000;
    assert.equal(g.state(c).private.inspection,null);
    assert.throws(()=>send(c,'inspectHour',a),{status:403});
    send(-1,'startVote');
    assert.equal(g.state(writer).private.thiefName,'thief');
    const suspects=g.state(writer).private.letter;
    assert.equal(suspects.length,3);
    assert.ok(suspects.includes('thief'));
    assert.ok(!suspects.includes('late'));
    send(a,'vote',caught?thief:writer);
    assert.deepEqual(g.state(writer).private.letter,suspects);
    time+=30000;
    assert.deepEqual(g.state(-1).result.winners,caught?[a,b,c]:[writer,thief]);
  }
});

test('mouse host selects a validated duration for all six wake windows',async()=>{
  const {createMouseEngine}=await import('./mouse-engine.mjs');
  for(const seconds of [10,15,20,30,45,60]){
    let time=0;
    const game=createMouseEngine({now:()=>time,pick:()=>0});
    const [player]=['A','B','C','D','E'].map(name=>game.join(name));
    function send(actor,action,hourSeconds){
      const {version,roundId}=game.state(actor);
      game.command(actor,{version,roundId,action,hourSeconds});
    }
    assert.throws(()=>send(player,'start',seconds),{status:403});
    for(const invalid of [null,0,5,'15',61])assert.throws(()=>send(-1,'start',invalid),{status:400});
    send(-1,'start',seconds);
    send(-1,'startNight',60);
    time=4000;
    for(let hour=1;hour<=6;hour++){
      const end=time+seconds*1000;
      assert.equal(game.state(-1).deadline,end);
      assert.equal(game.state(player).hour,hour);
      time=end-1;
      assert.equal(game.state(player).hour,hour);
      time++;
    }
    assert.equal(game.state(-1).stage,'morning');
  }
});

test('game artwork uses cacheable WebP while room responses stay private',async()=>{
  const paths=[
    'card-back',
    ...['cover','card-back','cheese','cheese-gone','thief','letter','villager','accomplice','sleepy','guard'].map(id=>'output/imagegen/mouse/'+id),
    ...['cover','card-back','civilian','undercover','mr-white'].map(id=>'output/imagegen/undercover/'+id),
    ...['spy','card-back',...spy.locations.flatMap(l=>l.jobs.map(j=>j.id))].map(id=>'output/imagegen/spyfall/cropped/'+id),
    ...['cover','beginner','classic','pro','master','full12'].map(id=>'output/imagegen/golf/'+id)
  ];
  for(const path of paths){
    const headers={};
    let body;
    await handle({method:'GET',url:'/'+path+'.webp'},{
      setHeader(k,v){headers[k]=v},end(data){body=data}
    });
    assert.equal(headers['Content-Type'],'image/webp',path);
    assert.equal(headers['Cache-Control'],'public, max-age=86400');
    assert.equal(body.toString('ascii',0,4),'RIFF');
    assert.equal(body.toString('ascii',8,12),'WEBP');
  }
  const headers={};
  await handle({method:'GET',url:'/api/room'},{setHeader(k,v){headers[k]=v},end(){}});
  assert.equal(headers['Cache-Control'],'no-store');
});

test('20 phones can submit from one snapshot in all three voting games',async t=>{
  let time=Date.now();
  t.mock.method(Date,'now',()=>time);
  for(const mode of ['mouse','undercover','spy']){
    const {code,token}=await api('create',{mode,display:true});
    const host={code,token};
    const phones=await Promise.all(Array.from({length:20},async(_,i)=>{
      const joined=await api('join',{code,name:'คน'+i});
      return {code,token:joined.token,id:joined.you};
    }));
    const stamp=({version,roundId,voteId})=>({version,roundId,voteId});
    const state=()=>api('state',host);
    const command=async action=>api(action,{...host,...stamp(await state())});
    await command('start');
    if(mode==='mouse'){
      await command('startNight');
      time+=4000;
      const cards=await Promise.all(phones.map(p=>api('state',p)));
      const i=cards.findIndex(s=>s.private.isThief);
      time+=(cards[i].private.hour-1)*10000;
      await api('takeCheese',{...phones[i],...stamp(await state())});
      time+=60000;
      await command('startVote');
    }else if(mode==='undercover'){
      await command('startClues');
      for(const phone of phones)await command('clueDone');
      await command('startVote');
    }else{
      const asking=await command('spyStartTimer');
      const vote=await api('spyAccuse',{...phones[0],...stamp(asking),targetId:phones[1].id});
      // The accuser is counted automatically and the accused cannot vote.
      await Promise.all(phones.slice(2).map(p=>api('spyVote',{...p,...stamp(vote),agree:false})));
      const resumed=await state();
      assert.equal(resumed.stage,'asking');
      time=resumed.deadline;
    }
    const start=await state();
    assert.equal(start.stage,mode==='spy'?'finalVote':'vote');
    const action=mode==='spy'?'spyFinalVote':'vote';
    const ballot={...stamp(start),targetId:phones[0].id};
    await api(action,{...phones[1],...ballot,roundId:start.roundId-1},409);
    await api(action,{...phones[1],...ballot,version:start.version+1},409);
    if(mode==='spy')await api('spyVote',{...phones[1],...stamp(start),agree:true},403);
    await Promise.all(phones.map((p,i)=>api(action,{...p,...ballot,targetId:phones[i===0?1:0].id})));
    const end=await state();
    assert.equal(end.version,start.version+20);
    if(mode==='mouse')assert.equal(end.result.counts[phones[0].id],19);
    if(mode==='undercover')assert.equal(end.lastVote.counts[phones[0].id],19);
    if(mode==='spy')assert.equal(end.phase,'finished');
    await api(action,{...phones[1],...ballot},409);
    await api('leave',host);
  }
});

test('Spyfall rejects a previous accusation ballot during another accusation in the same round',()=>{
  const g=playingSpy(5);
  g.send('p1','spyAccuse',{targetId:'p2'});
  const ballot=g.request('spyVote',{agree:false});
  g.command('p3',ballot);
  assert.throws(()=>g.command('p3',ballot),{status:403});
  g.command('p4',ballot);
  g.command('p5',ballot);
  g.send('p2','spyAccuse',{targetId:'p1'});
  assert.throws(()=>g.command('p3',ballot),{status:409});
  assert.equal(g.state(-1).vote.castCount,1);
});

test('display presence follows authenticated polls, never changes turn or grants a removed token',async t=>{
  let time=Date.now();
  t.mock.method(Date,'now',()=>time);
  for(const mode of ['party','choice','spy','undercover','mouse']){
    const {code,token}=await api('create',{mode,display:true});
    const host={code,token,presence:true,musicRevision:0};
    const a=await api('join',{code,name:'A'});
    const b=await api('join',{code,name:'B'});
    const version=b.version;
    const phone={code,token:b.token,musicRevision:0,presence:true};
    const query={...host,since:version};
    assert.deepEqual((await api('state',query)).presence,[0,0]);
    time+=10000;
    assert.deepEqual((await api('state',query)).presence,[1,1]);
    time+=20000;
    assert.deepEqual((await api('state',query)).presence,[2,2]);
    const minimal=await api('state',{...phone,since:version});
    assert.equal(minimal.unchanged,true);
    assert.equal(minimal.presence,undefined);
    assert.ok(JSON.stringify(minimal).length<64);
    assert.deepEqual((await api('state',query)).presence,[2,0]);
    const resumed=await api('state',phone);
    assert.equal(resumed.you,b.you);
    assert.equal(resumed.version,version);
    assert.equal(resumed.presence,undefined);
    await api('removePlayer',{...host,version,targetName:'B'});
    await api('state',{...phone,since:version+1},403);
    await api('leave',host);
  }
});

test('Spyfall removal repairs questions, accusations and final votes; spy removal awards civilians',()=>{
  const g=playingSpy(7);
  g.send('p1','spyAsk',{targetId:'p2'});
  g.send('p3','spyAccuse',{targetId:'p4'});
  g.leave('p2',true);
  assert.equal(g.state(-1).vote.eligibleCount,5);
  g.leave('p4',true);
  assert.equal(g.state(-1).stage,'asking');
  assert.equal(g.state(-1).askerId,'p1');
  g.send('p1','spyAsk',{targetId:'p3'});
  g.send('p3','spyAnswer');
  g.leave('p3',true);
  assert.notEqual(g.state(-1).askerId,'p3');
  g.setTime(g.state(-1).deadline);
  g.send('p5','spyFinalVote',{targetId:'p6'});
  g.leave('p6',true);
  assert.equal(g.state('p5').private.canVote,true);
  g.leave('p1',true);
  assert.equal(g.state(-1).history[0].winner,'civilians');
  assert.equal(g.state(-1).history[0].reason,'spyRemoved');
});

test('Undercover removal skips the speaker, discards affected votes and settles remaining sides',()=>{
  const g=undercoverRoom(6);
  g.send(-1,'start');
  g.send(-1,'startClues');
  const {order}=g.state(-1);
  g.leave(order[0],true);
  assert.equal(g.state(-1).speakerId,order[1]);
  const v=votingRoom(6);
  v.vote('p2','p3');
  v.vote('p3','p1');
  v.leave('p3',true);
  assert.equal(v.state(-1).castCount,0);
  assert.equal(v.state(-1).eligibleCount,5);
  assert.ok(v.state('p2').private.canVote);
  v.leave('p1',true);
  assert.equal(v.state(-1).result.winner,'civilian');
  const w=votingRoom(6,true);
  w.elect('p2');
  assert.equal(w.state(-1).stage,'whiteGuess');
  w.leave('p2',true);
  assert.equal(w.state(-1).stage,'clue');
});

test('mouse removal preserves remaining roles and closes theft on thief removal',async()=>{
  const {createMouseEngine}=await import('./mouse-engine.mjs');
  let time=0;
  const g=createMouseEngine({pick:()=>0,now:()=>time});
  const [writer,thief,helper,a,b]=['A','B','C','D','E'].map(name=>g.join(name));
  function send(actor,action,targetId){
    const {version,roundId}=g.state(actor);
    g.command(actor,{version,roundId,action,targetId});
  }
  send(-1,'start');send(-1,'startNight');
  const before=g.state(-1);
  time=4000;
  assert.equal(g.state(-1,before.version).stage,'night');
  send(thief,'takeCheese');send(thief,'recruit',helper);
  time+=60000;
  send(-1,'startVote');
  send(writer,'vote',b);send(b,'vote',a);
  g.leave(b,true);
  assert.equal(g.state(-1).eligibleCount,4);
  assert.equal(g.state(-1).castCount,0);
  assert.ok(g.state(writer).private.canVote);
  g.leave(thief,true);
  const result=g.state(-1).result;
  assert.equal(result.thiefName,'B');
  assert.equal(result.removed,true);
  assert.deepEqual(result.winners,[writer,a]);
  g.leave(helper,true);
  assert.equal(g.state(-1).result.accompliceName,'C');
});

test('removing a previous speaker does not extend the current clue deadline',()=>{
  let time=0;
  const g=undercoverRoom(6,()=>0,()=>time);
  g.send(-1,'start');
  g.send(-1,'startClues');
  const previous=g.state(-1).speakerId;
  g.send(-1,'clueDone');
  const current=g.state(-1);
  time+=1000;
  g.leave(previous,true);
  assert.equal(g.state(-1).deadline,current.deadline);
  assert.equal(g.state(-1).speakerId,current.speakerId);
});

test('mouse display resets an active vote, preserves seats and rejects an earlier round reset',async t=>{
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  const {code,token}=await api('create',{mode:'mouse',display:true});
  const host={code,token};
  const phones=[];
  for(const name of ['A','B','C','D','E']){
    const player=await api('join',{code,name});
    phones.push({code,token:player.token,id:player.you});
  }
  const stamp=({roundId,version})=>({roundId,version});
  const command=async action=>api(action,{...host,...stamp(await api('state',host))});
  await command('start');
  await command('startNight');
  const hands=await Promise.all(phones.map(p=>api('state',p)));
  const i=hands.findIndex(s=>s.private.isThief);
  now+=4000+10000*(hands[i].private.hour-1);
  await api('takeCheese',{...phones[i],...stamp(await api('state',host))});
  now+=60000;
  const vote=await command('startVote');
  await api('reset',{...phones[1],...stamp(vote)},403);
  await api('vote',{...phones[0],...stamp(vote),targetId:phones[1].id});
  await api('reset',{...host,...stamp(vote)},409);
  const waiting=await command('reset');
  assert.equal(waiting.phase,'waiting');
  assert.equal(waiting.deadline,null);
  assert.deepEqual(waiting.players.map(p=>p.id),phones.map(p=>p.id));
  for(const phone of phones)assert.equal((await api('state',phone)).private,undefined);
  const next=await command('start');
  await api('reset',{...host,version:next.version,roundId:vote.roundId},409);
  assert.equal((await api('state',host)).stage,'preview');
  await api('leave',host);
});

test('only the thief can recruit after taking cheese and before the wake window ends',async()=>{
  const {createMouseEngine}=await import('./mouse-engine.mjs');
  let time=0;
  const game=createMouseEngine({now:()=>time,pick:()=>0});
  const [,thief,other,target]=['A','B','C','D','E'].map(name=>game.join(name));
  function send(actor,action){
    const {roundId,version}=game.state(actor);
    game.command(actor,{roundId,version,action,targetId:target});
  }
  send(-1,'start');
  assert.equal(game.state(thief).private.canRecruit,false);
  send(-1,'startNight');
  time=4000;
  assert.equal(game.state(thief).private.canRecruit,false);
  send(thief,'takeCheese');
  assert.equal(game.state(thief).private.canRecruit,true);
  assert.equal(game.state(other).private.canRecruit,false);
  assert.throws(()=>send(other,'recruit'),{status:403});
  time=14000;
  assert.equal(game.state(thief).private.canRecruit,false);
  assert.throws(()=>send(thief,'recruit'),{status:403});
});

test('mouse vote timer uses the host setting independently of wake windows',async()=>{
  const {createMouseEngine}=await import('./mouse-engine.mjs');
  for(const voteSeconds of [undefined,10,15,20,30,45,60,90,120]){
    let time=0;
    const game=createMouseEngine({now:()=>time,pick:()=>0});
    const [,thief,other]=['A','B','C','D','E'].map(name=>game.join(name));
    function send(actor,action,seconds){
      const {version,roundId}=game.state(actor);
      game.command(actor,{version,roundId,action,voteSeconds:seconds,hourSeconds:15});
    }
    for(const invalid of [0,null,11,'30',121])assert.throws(()=>send(-1,'start',invalid),{status:400});
    send(-1,'start',voteSeconds);
    send(-1,'startNight');
    time=4000;
    send(thief,'takeCheese');
    time+=90000;
    send(-1,'startVote',45);
    const end=time+(voteSeconds??30)*1000;
    assert.equal(game.state(-1).deadline,end);
    assert.equal(game.state(other).deadline,end);
    time=end-1;
    assert.equal(game.state(other).stage,'vote');
    time++;
    assert.equal(game.state(other).stage,'result');
  }
});

test('sleepy mouse wakes twice and counts for both shared hours',async()=>{
  const {createMouseEngine}=await import('./mouse-engine.mjs');
  for(const size of [6,7,10]){
    let time=0;
    const picks=[5,3,0,0,2,4,5];
    const g=createMouseEngine({now:()=>time,pick:n=>n===6&&picks.length?picks.shift():n===5?2:0});
    const ids=Array.from({length:size},(_,i)=>g.join(String(i)));
    const send=(id,action)=>{const {version,roundId}=g.state(id);g.command(id,{action,version,roundId})};
    send(-1,'start');
    const special=ids.filter(id=>g.state(id).private.extraHour);
    assert.equal(special.length,size>=7?1:0);
    if(size<7)continue;
    const [sleepy]=special;
    const role=g.state(sleepy).private;
    assert.ok(!role.isReader&&!role.isThief);
    assert.notEqual(role.hour,role.extraHour);
    assert.equal(g.state(-1).private,undefined);
    send(-1,'startNight');
    for(const hour of [role.hour,role.extraHour].sort((a,b)=>a-b)){
      time=4000+(hour-1)*10000;
      assert.equal(g.state(sleepy).private.canInspect,false);
      for(const id of ids.filter(i=>g.state(i).private.hour===hour))assert.equal(g.state(id).private.canInspect,false);
    }
  }
});

test('sleepy second wake auto-joins the thief or limits the choice to awake peers',async()=>{
  const {createMouseEngine}=await import('./mouse-engine.mjs');
  for(const scenario of ['pair','choose','timeout']){
    let time=0;
    const picks=[5,3,0,scenario==='pair'?1:3,2,4,5,0,0,0,2];
    const g=createMouseEngine({now:()=>time,pick:()=>picks.shift()??0});
    const [writer,thief,sleepy,peer]=Array.from({length:7},(_,i)=>g.join(String(i)));
    function send(id,action,targetId){
      const {version,roundId}=g.state(id);
      g.command(id,{action,version,roundId,targetId});
    }
    send(-1,'start');send(-1,'startNight');
    time=4000;
    assert.equal(g.state(sleepy).private.extraHour,4);
    assert.equal(g.state(sleepy).private.canInspect,false);
    time=34000;
    assert.equal(g.state(sleepy).private.isAccomplice,scenario==='pair');
    assert.equal(g.state(sleepy).private.thiefName,undefined);
    send(thief,'takeCheese');
    if(scenario!=='pair'){
      assert.deepEqual(g.state(thief).private.recruitIds,[sleepy,peer]);
      assert.equal(g.state(peer).private.recruitIds,undefined);
      assert.throws(()=>send(thief,'recruit',writer),{status:403});
      if(scenario==='choose')send(thief,'recruit',sleepy);
    }
    time=64000;
    assert.equal(g.state(sleepy).private.isAccomplice,true);
    assert.equal(g.state(sleepy).private.extraHour,4);
    const checkDisclosure=()=>{
      assert.equal(g.state(sleepy).private.thiefName,'1');
      for(const id of [-1,...g.state(-1).players.map(p=>p.id)]){
        if(id!==sleepy)assert.ok(!JSON.stringify(g.state(id)).includes('"thiefName"'));
      }
    };
    checkDisclosure();
    send(-1,'startVote');
    checkDisclosure();
    time+=30000;
    assert.deepEqual(g.state(-1).result.winners,[thief,sleepy]);
  }
});

test('ไพ่สั่งวง · eight phones draw two complete decks, host can resize next round',async()=>{
  const {default:game}=await import('./games/ranks.js');
  for(const suit of ['♠','♥','♦','♣']){
    assert.deepEqual(game.cards.filter(c=>c.suit===suit).map(c=>c.rank),'A 2 3 4 5 6 7 8 9 10 J Q K'.split(' '));
  }
  const {code,token}=await api('create',{mode:'ranks',display:true});
  const host={code,token},phones=[];
  for(let i=0;i<8;i++)phones.push({code,token:(await api('join',{code,name:'P'+i})).token});
  const {version}=await api('state',host);
  for(const deckCount of [0,-1,1.5,5,'2',null])await api('start',{...host,version,deckCount},400);
  await api('start',{...phones[1],version,deckCount:2},400);
  let s=await api('start',{...host,version,deckCount:2});
  const counts=Array(52).fill(0);
  for(let i=0;i<104;i++){
    assert.equal(s.leftCount,104-i);
    const card=await api('draw',{...phones[i%8],version:s.version});
    counts[card.shown]++;
    assert.equal((await api('state',host)).shown,card.shown);
    s=await api('next',{...host,version:card.version});
  }
  assert.deepEqual(counts,Array(52).fill(2));
  assert.equal(s.phase,'finished');
  for(const deckCount of [4,3,1]){
    s=await api('start',{...host,version:s.version,deckCount});
    assert.equal(s.leftCount,52*deckCount);
    s=await api('reset',{...host,version:s.version});
  }
});

test('ranks screen draws for current player only, concurrent taps share one reveal',async()=>{
  const {code,token}=await api('create',{mode:'ranks',display:true});
  const host={code,token};
  const a=await api('join',{code,name:'A'});
  const b=await api('join',{code,name:'B'});
  const first={code,token:a.token},second={code,token:b.token};
  const {version}=await api('start',{...host,version:b.version});
  await api('draw',{...second,version},403);
  const reveal=await api('draw',{...host,version});
  await api('draw',{...first,version},409);
  await api('draw',{...host,version:reveal.version},403);
  assert.equal(reveal.leftCount,51);
  assert.deepEqual(reveal.hand,[]);
  assert.deepEqual(reveal.history,[{name:'A',id:reveal.shown}]);
  assert.deepEqual((await api('state',first)).hand,[reveal.shown]);
  assert.equal((await api('state',second)).shown,null);
  const next=await api('next',{...first,version:reveal.version});
  const phone=await api('draw',{...second,version:next.version});
  await api('draw',{...host,version:next.version},409);
  assert.equal(phone.leftCount,50);
  assert.equal((await api('state',host)).shown,phone.shown);
});

test('ranks holders follow latest draw per rank on display only and clear on leave/reset',async()=>{
  const {default:game}=await import('./games/ranks.js');
  const {code,token}=await api('create',{mode:'ranks',display:true});
  const host={code,token};
  const a=await api('join',{code,name:'A'});
  const b=await api('join',{code,name:'B'});
  let s=await api('start',{...host,version:b.version});
  const expected={};
  for(let i=0;i<52;i++){
    s=await api('draw',{...host,version:s.version});
    const {rank}=game.cards[s.shown];
    if(['J','Q','K'].includes(rank))expected[rank]={name:i%2?'B':'A',id:s.shown};
    assert.deepEqual(s.holders,expected);
    if(i<51)s=await api('next',{...host,version:s.version});
  }
  assert.equal(Object.keys(expected).length,game.specialRanks.length);
  assert.ok(!('holders' in await api('state',{code,token:a.token})));
  const targetName=Object.values(expected)[0].name;
  s=await api('removePlayer',{...host,targetName,version:s.version});
  assert.ok(Object.values(s.holders).every(e=>e.name!==targetName));
  s=await api('reset',{...host,version:s.version});
  assert.ok(!s.holders);
  s=await api('start',{...host,version:s.version});
  assert.deepEqual(s.holders,{});
});

test('mouse custom role counts reserve one thief and deliver each reader a private clue',async()=>{
  const {createMouseEngine}=await import('./mouse-engine.mjs');
  let time=0;
  const game=createMouseEngine({now:()=>time,pick:()=>0});
  const players=Array.from({length:5},(_,i)=>game.join(String(i)));
  const send=(action,fields={})=>{
    const {version,roundId}=game.state(-1);
    game.command(-1,{action,version,roundId,...fields});
  };
  for(const readerCount of [-1,1.5,3]){
    assert.throws(()=>send('start',{readerCount,sleepyCount:2}),{status:400});
  }
  send('start',{readerCount:2,sleepyCount:2});
  const roles=players.map(id=>game.state(id).private);
  assert.equal(roles.filter(role=>role.isReader).length,2);
  assert.equal(roles.filter(role=>role.extraHour).length,2);
  assert.equal(roles.filter(role=>role.isThief).length,1);
  send('startNight');
  time=70000;
  for(const id of players){
    const role=game.state(id).private;
    if(role.isReader){
      assert.equal(role.letter.length,3);
      assert.ok(!role.letter.includes(String(players.indexOf(id))));
    }else assert.equal(role.letter,null);
  }
  assert.equal(game.state(-1).private,undefined);
});

test('mouse thief manually confirms each accomplice within the configured limit',async()=>{
  const {createMouseEngine}=await import('./mouse-engine.mjs');
  for(const limit of [0,1,2]){
    let time=0;
    const game=createMouseEngine({now:()=>time,pick:()=>0});
    const [reader,thief,a,b,c]=['R','T','A','B','C'].map(name=>game.join(name));
    const send=(actor,action,fields={})=>{
      const {version,roundId}=game.state(actor);
      game.command(actor,{action,version,roundId,...fields});
    };
    assert.throws(()=>send(-1,'start',{accompliceLimit:5}),{status:400});
    send(-1,'start',{accompliceLimit:limit});
    send(-1,'startNight');
    time=4000;
    send(thief,'takeCheese');
    const chosen=[a,b].slice(0,limit);
    for(const id of chosen){
      send(thief,'recruit',{targetId:id});
      assert.throws(()=>send(thief,'recruit',{targetId:id}));
      assert.equal(game.state(id).private.isAccomplice,true);
    }
    assert.throws(()=>send(thief,'recruit',{targetId:c}));
    assert.equal(game.state(c).private.recruitedIds,undefined);
    time=70000;
    assert.deepEqual(game.state(thief).private.recruitedIds,chosen);
    for(const id of chosen)assert.equal(game.state(id).private.thiefName,'T');
    if(limit===2)assert.equal(game.state(reader).private.letter,null);
    send(-1,'startVote');
    time+=60000;
    assert.deepEqual(game.state(-1).result.winners,[thief,...chosen]);
  }
});

test('guard selects once before night and privately learns about either wake at dawn',async()=>{
  const {createMouseEngine}=await import('./mouse-engine.mjs');
  for(const shared of [false,true]){
    let time=0;
    // Sleepy wakes at 2 and 1. Only the guard can share the second wake.
    const rolls=[4,1,shared?0:2,3,5];
    const g=createMouseEngine({now:()=>time,pick:n=>n===6&&rolls.length?rolls.shift():0});
    const [thief,sleepy,guard,other]=Array.from({length:5},(_,i)=>g.join(String(i)));
    const send=(actor,action,fields={})=>{
      const {version,roundId}=g.state(actor);
      g.command(actor,{action,version,roundId,...fields});
    };
    const counts={readerCount:0,sleepyCount:1,guardCount:1};
    assert.throws(()=>send(-1,'start',{...counts,guardCount:4}),{status:400});
    send(-1,'start',counts);
    assert.equal(g.state(guard).private.isGuard,true);
    assert.throws(()=>send(other,'watch',{targetId:sleepy}),{status:403});
    assert.throws(()=>send(guard,'watch',{targetId:guard}),{status:400});
    send(guard,'watch',{targetId:sleepy});
    assert.throws(()=>send(guard,'watch',{targetId:other}),{status:403});
    send(-1,'startNight');
    time=4000;
    assert.equal(g.state(guard).private.sharedWake,undefined);
    time=70000;
    assert.equal(g.state(guard).private.sharedWake,shared);
    for(const id of [-1,thief,sleepy,other]){
      assert.equal(g.state(id).private?.sharedWake,undefined);
      assert.equal(g.state(id).private?.watchedName,undefined);
    }
  }
});

test('first phone gets display controller authority, transfers on leave, and display can reassign or revoke it',async()=>{
  const created=await api('create',{mode:'ranks',display:true});
  const host={code:created.code,token:created.token};
  assert.equal(created.controllerName,null);
  assert.equal(created.isController,false);
  const p1=await api('join',{code:host.code,name:'A'});
  const p2=await api('join',{code:host.code,name:'B'});
  const p3=await api('join',{code:host.code,name:'C'});
  const a={code:host.code,token:p1.token},b={code:host.code,token:p2.token},c={code:host.code,token:p3.token};
  assert.equal(p1.isController,true);
  assert.equal(p1.controllerName,'A');
  assert.equal(p2.isController,false);
  assert.equal(p2.controllerName,'A');
  // Controller cannot reassign or revoke permissions.
  await api('setController',{...a,version:p3.version,targetName:'B'},403);
  // Display reassigns controller to B.
  let s=await api('setController',{...host,version:p3.version,targetName:'B'});
  assert.equal(s.controllerName,'B');
  assert.equal((await api('state',a)).isController,false);
  assert.equal((await api('state',b)).isController,true);
  // Display revokes controller completely: joining or leaving must not auto-grant.
  s=await api('setController',{...host,version:s.version,targetName:null});
  assert.equal(s.controllerName,null);
  assert.equal((await api('state',b)).isController,false);
  await api('updateSettings',{...a,settings:{deckCount:2}},403);
  await api('updateSettings',{...b,settings:{deckCount:2}},403);
  const p4=await api('join',{code:host.code,name:'D'});
  assert.equal(p4.isController,false);
  assert.equal(p4.controllerName,null);
  // Display assigns A again; when A leaves, room stays open and authority transfers to B.
  s=await api('setController',{...host,version:p4.version,targetName:'A'});
  assert.equal(s.controllerName,'A');
  await api('leave',a);
  const afterLeave=await api('state',host);
  assert.equal(afterLeave.controllerName,'B');
  assert.equal((await api('state',b)).isController,true);
  // Switching games keeps the controller intact.
  const switched=await api('switchGame',{...b,version:afterLeave.version,mode:'spy'});
  assert.equal(switched.mode,'spy');
  assert.equal(switched.isController,true);
  assert.equal(switched.controllerName,'B');
  assert.equal(switched.history.length,0);
  await api('leave',host);
});

test('controller phone syncs settings, controls games and music, without leaking private or display-only data',async()=>{
  const created=await api('create',{mode:'ranks',display:true});
  const host={code:created.code,token:created.token};
  const p1=await api('join',{code:host.code,name:'Ctrl'});
  const p2=await api('join',{code:host.code,name:'Guest'});
  const p3=await api('join',{code:host.code,name:'Three'});
  const ctrl={code:host.code,token:p1.token};
  const guest={code:host.code,token:p2.token};
  // Ranks settings sync and start from controller phone.
  await api('updateSettings',{...guest,settings:{deckCount:2}},403);
  await api('updateSettings',{...ctrl,settings:{deckCount:9}},400);
  const updatedRanks=await api('updateSettings',{...ctrl,settings:{deckCount:2}});
  assert.equal(updatedRanks.settings.deckCount,2);
  assert.equal((await api('state',host)).settings.deckCount,2);
  let s=await api('state',ctrl);
  const startedRanks=await api('start',{...ctrl,version:s.version});
  assert.equal(startedRanks.phase,'playing');
  assert.equal(startedRanks.leftCount,104);
  assert.equal(startedRanks.history,undefined);
  assert.equal(startedRanks.holders,undefined);
  await api('updateSettings',{...ctrl,settings:{deckCount:3}},400);
  // Controller cannot kick itself, but can kick another player and inspect presence.
  await api('removePlayer',{...ctrl,version:startedRanks.version,targetName:'Ctrl'},400);
  assert.equal((await api('state',{...ctrl,presence:true})).presence.length,3);
  // Music & ambience remote control from controller phone.
  await api('addTrack',{...guest,link:'https://example.com/a.mp3'});
  await api('addTrack',{...guest,link:'https://example.com/b.mp3'});
  await api('setMusicPlayback',{...guest,playing:true},403);
  await api('setAmbience',{...guest,enabled:false},403);
  const playRes=await api('setMusicPlayback',{...ctrl,playing:true});
  assert.equal(playRes.music.playing,true);
  const ambRes=await api('setAmbience',{...ctrl,enabled:false});
  assert.equal(ambRes.music.ambienceEnabled,false);
  const skipRes=await api('skipTrack',{...ctrl,key:playRes.music.tracks[0].key});
  assert.equal(skipRes.music.tracks[0].title,'b');
  const prevRes=await api('previousTrack',{...ctrl,musicRevision:skipRes.music.revision});
  assert.equal(prevRes.music.tracks[0].title,'a');
  const hostMusic=(await api('state',host)).music;
  assert.equal(hostMusic.playing,true);
  assert.equal(hostMusic.ambienceEnabled,false);
  // Switch to Spyfall, sync settings, start, start timer and cancel from controller phone.
  s=await api('switchGame',{...ctrl,version:startedRanks.version,mode:'spy'});
  await api('updateSettings',{...ctrl,settings:{durationMinutes:5,voteMinutes:1}});
  assert.deepEqual((await api('state',host)).settings,{durationMinutes:5,voteMinutes:1});
  const spyPreview=await api('start',{...ctrl,version:s.version,roundId:s.roundId});
  assert.equal(spyPreview.stage,'preview');
  assert.equal(spyPreview.durationMinutes,5);
  assert.equal(spyPreview.voteMinutes,1);
  assert.ok(spyPreview.private);
  assert.ok(!JSON.stringify(spyPreview).includes(p2.token));
  const spyTimed=await api('spyStartTimer',{...ctrl,version:spyPreview.version,roundId:spyPreview.roundId});
  assert.equal(spyTimed.stage,'asking');
  const spyReset=await api('reset',{...ctrl,version:spyTimed.version,roundId:spyTimed.roundId});
  assert.equal(spyReset.phase,'waiting');
  // Switch to Undercover, sync settings, start, startClues and reset from controller phone.
  s=await api('switchGame',{...ctrl,version:spyReset.version,mode:'undercover'});
  await api('updateSettings',{...ctrl,settings:{clueSeconds:25,voteSeconds:45,withWhite:false}});
  const ucPreview=await api('start',{...ctrl,version:s.version,roundId:s.roundId});
  assert.equal(ucPreview.clueSeconds,25);
  assert.equal(ucPreview.voteSeconds,45);
  assert.ok(ucPreview.private?.word);
  const ucClue=await api('startClues',{...ctrl,version:ucPreview.version,roundId:ucPreview.roundId});
  assert.equal(ucClue.stage,'clue');
  const ucReset=await api('reset',{...ctrl,version:ucClue.version,roundId:ucClue.roundId});
  assert.equal(ucReset.phase,'waiting');
  // Switch to Cheese Thief with 5 players, sync settings, start and startNight from controller phone.
  s=await api('switchGame',{...ctrl,version:ucReset.version,mode:'mouse'});
  await api('join',{code:host.code,name:'Four'});
  const p5=await api('join',{code:host.code,name:'Five'});
  await api('updateSettings',{...ctrl,settings:{hourSeconds:15,voteSeconds:45,readerCount:1,sleepyCount:0,guardCount:1,accompliceLimit:1}});
  const mousePreview=await api('start',{...ctrl,version:p5.version,roundId:s.roundId});
  assert.equal(mousePreview.stage,'preview');
  assert.equal(mousePreview.hourSeconds,15);
  assert.equal(mousePreview.voteSeconds,45);
  assert.ok(mousePreview.private?.hour>=1);
  const mouseSleep=await api('startNight',{...ctrl,version:mousePreview.version,roundId:mousePreview.roundId});
  assert.equal(mouseSleep.stage,'sleep');
  await api('leave',host);
});

test('golf catalog, 12 holes, bridges, 7 traps and deterministic 3D physics',()=>{
  const browser={};
  runInNewContext(readFileSync(new URL('./games/golf.js',import.meta.url),'utf8'),{window:browser});
  assert.equal(browser.games.golf.title,golf.title);
  assert.equal(golf.holes.length,12);
  assert.equal(golf.courses.length,6);
  assert.equal(golf.getCourseHoles('full12').length,12);
  assert.equal(golf.getCourseHoles('master').join(','),'h10,h11,h12');
  assert.equal(golf.getCourseHoles('single','h10').join(','),'h10');
  for(const h of golf.holes){
    assert.equal(golf.surfaceAt(h,h.tee.x,h.tee.z),'tee',h.id+' tee must be on tee');
    assert.equal(golf.surfaceAt(h,h.cup.x,h.cup.z),'green',h.id+' cup must be on green');
    assert.equal(h.maxStrokes,h.par*2);
    // Every bridge sits flush above terrain across its ENTIRE span x width (never sunken!)
    for(const br of (h.bridges||[])){
      const bg=golf.bridgeGeom(h,br);
      for(let i=0;i<=16;i++){
        const t=i/16, along=(t-0.5)*bg.span, deckY=golf.bridgeDeckY(h,br,t);
        for(const a of [-0.5,0,0.5]){
          const pt=bg.toWorld(a*bg.width,along);
          assert.ok(deckY>=golf.terrainElevationAt(h,pt.x,pt.z)+0.25,`${h.id} bridge sunken at t=${t}`);
        }
      }
      assert.ok(golf.bridgeDeckY(h,br,0.5)>h.waterLevel+1.8,`${h.id} bridge arch too low`);
    }
    // Every boost pad rests on solid dry ground well clear of cliffs and bridges (zero clipping!)
    for(const pad of (h.boostPads||[])){
      const rot=pad.rot||0, cs=Math.cos(rot), sn=Math.sin(rot);
      for(const sx of [-0.5,0,0.5])for(const sz of [-0.5,0,0.5]){
        const wx=pad.x+sx*pad.w*cs-sz*pad.d*sn, wz=pad.z+sx*pad.w*sn+sz*pad.d*cs;
        assert.ok(golf.terrainElevationAt(h,wx,wz)>=0.5,`${h.id} boost pad clips cliff`);
        assert.ok(!(h.bridges||[]).some(b=>golf.inShape(b,wx,wz)),`${h.id} boost pad overlaps bridge`);
      }
    }
  }
  // Deterministic flight & cup drop
  const h1=golf.holeMap.h1;
  const ang1=golf.angleToCup(h1,h1.tee);
  const simA=golf.simulateShot(h1,h1.tee,ang1,0.85,{speed:0,angle:0},'loft',0.5);
  const simB=golf.simulateShot(h1,h1.tee,ang1,0.85,{speed:0,angle:0},'loft',0.5);
  assert.deepEqual(simA.endPos,simB.endPos);
  assert.equal(simA.outcome,simB.outcome);
  // Short & medium putts on green roll responsively and hole cleanly without stalling
  for(const dist of [4,6,10]){
    const nearCup={x:h1.cup.x,z:h1.cup.z+dist};
    const putt=golf.simulateShot(h1,nearCup,golf.angleToCup(h1,nearCup),golf.estimatePower(h1,nearCup,'putt'),{speed:0,angle:0},'putt');
    assert.equal(putt.outcome,'holed',`green putt ${dist}y should hole`);
    assert.ok(putt.frames.length<=65,`green putt ${dist}y should not stall`);
  }
  // No downhill micro-hover / frozen frame tail on any of the 12 holes
  for(const h of golf.holes){
    for(const p of [0.25,0.55,0.85]){
      const s=golf.simulateShot(h,h.tee,golf.angleToCup(h,h.tee),p,h.defaultWind,'loft',0.5);
      let tail=0;
      for(let i=s.frames.length-1;i>0;i--){
        const a=s.frames[i],b=s.frames[i-1];
        if(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<0.04)tail++;
        else break;
      }
      assert.ok(s.frames.length<=210,`${h.id} p=${p} too many frames (${s.frames.length})`);
      assert.ok(tail<=6,`${h.id} p=${p} frozen tail (${tail})`);
    }
  }
  // 1. Bumper bounce includes bumperIdx for Squash & Stretch VFX
  const bump=golf.simulateShot(h1,{x:-6.5,z:16},0,0.55,{speed:0,angle:0},'putt',0);
  const bumpEv=bump.events.find(e=>e.type==='bumper');
  assert.ok(bumpEv && bumpEv.kind==='mushroom' && bumpEv.bumperIdx===0,'bumper should include mushroom bumperIdx');
  // 2. Sticky mud reduces exit distance drastically compared to fairway
  const h2=golf.holeMap.h2;
  const mudPos={x:h2.mudPatches[0].x,z:h2.mudPatches[0].z};
  assert.equal(golf.surfaceAt(h2,mudPos.x,mudPos.z),'mud');
  const mudShot=golf.simulateShot(h2,mudPos,0,0.8,{speed:0,angle:0},'loft',0);
  const fwShot=golf.simulateShot(h2,{x:0,z:30},0,0.8,{speed:0,angle:0},'loft',0);
  assert.ok(Math.hypot(mudShot.endPos.x-mudPos.x,mudShot.endPos.z-mudPos.z)<Math.hypot(fwShot.endPos.x,fwShot.endPos.z-30)*0.45);
  // 3. Boost pad fires event & accelerates ball
  const h3=golf.holeMap.h3;
  const boost=golf.simulateShot(h3,{x:-13,z:4},0,0.45,{speed:0,angle:0},'putt',0);
  assert.ok(boost.events.some(e=>e.type==='boost'),'boost pad should trigger');
  // 4. Wind fan pushes ball laterally inside corridor
  const h5=golf.holeMap.h5;
  const fan=golf.simulateShot(h5,{x:-24,z:32},0,0.5,{speed:0,angle:0},'putt',0);
  assert.ok(fan.events.some(e=>e.type==='fan'),'fan should trigger');
  assert.ok(fan.endPos.x>-10,'fan should push ball strongly right');
  // 5. Paired warp portals teleport cleanly with color + entry/exit VFX coordinates (and h11 has distinct blue vs pink portals!)
  const h6=golf.holeMap.h6;
  const warp=golf.simulateShot(h6,{x:-2,z:36},0,0.4,{speed:0,angle:0},'putt',0);
  const pEv=warp.events.find(e=>e.type==='portal');
  assert.ok(pEv && pEv.color==='#38bdf8' && pEv.fromX!==undefined && pEv.toZ<-40,'portal should emit color and from/to coords');
  assert.ok(warp.endPos.z<-40,'portal should teleport near green');
  const h11=golf.holeMap.h11;
  assert.notEqual(h11.portals[0].color,h11.portals[1].color,'h11 twin portals must have distinct colors');
  // 6. Rotating windmill opens vs blocks deterministically by shotTime
  const h10=golf.holeMap.h10;
  const wmOpen=golf.simulateShot(h10,{x:0,z:9},0,0.55,{speed:0,angle:0},'putt',0.6);
  const wmBlocked=golf.simulateShot(h10,{x:0,z:9},0,0.55,{speed:0,angle:0},'putt',0.0);
  assert.ok(wmOpen.endPos.z<0,'windmill open phase should let ball pass through');
  assert.ok(wmBlocked.endPos.z>3,'windmill blocked phase should bounce ball back');
  // 7. Moving wall opens vs blocks deterministically by shotTime
  const h8=golf.holeMap.h8;
  const mwOpen=golf.simulateShot(h8,{x:-6,z:34},0,0.65,{speed:0,angle:0},'putt',0.75);
  const mwBlocked=golf.simulateShot(h8,{x:-6,z:34},0,0.65,{speed:0,angle:0},'putt',0.0);
  assert.ok(mwOpen.endPos.z<23,'moving wall open phase should let ball pass');
  assert.ok(mwBlocked.endPos.z>24,'moving wall blocked phase should stop/bounce ball');
  // Water penalty on Island Green (h7) shooting sideways into ocean returns to start with +1 penalty
  const h7=golf.holeMap.h7;
  const splash=golf.simulateShot(h7,h7.tee,Math.PI*0.5,0.6,{speed:0,angle:0},'loft',0);
  assert.equal(splash.outcome,'water');
  assert.equal(splash.penalty,1);
  assert.deepEqual(splash.endPos,h7.tee);
  // OB penalty shooting backwards off island
  const ob=golf.simulateShot(h1,h1.tee,Math.PI,1.0,{speed:0,angle:0},'loft',0);
  assert.equal(ob.outcome,'ob');
  assert.equal(ob.penalty,1);
  assert.deepEqual(ob.endPos,h1.tee);
  // Bunker reduces shot distance compared to fairway
  const bPos={x:h1.bunkers[0].x,z:h1.bunkers[0].z};
  assert.equal(golf.surfaceAt(h1,bPos.x,bPos.z),'bunker');
  const bShot=golf.simulateShot(h1,bPos,0,0.8,{speed:0,angle:0},'loft',0);
  const fShot=golf.simulateShot(h1,h1.tee,0,0.8,{speed:0,angle:0},'loft',0);
  assert.ok(Math.hypot(bShot.endPos.x-bPos.x,bShot.endPos.z-bPos.z) < Math.hypot(fShot.endPos.x-h1.tee.x,fShot.endPos.z-h1.tee.z));
});

test('golf engine handles solo, multiplayer honors, furthest-from-hole, shotTime, max score and departures',()=>{
  const g=createGolfEngine({code:'GOLF1234'});
  const p1=g.join('หนึ่ง');
  // Starts with 1 player (solo) on single lengthened hole h1
  let s=g.state(-1);
  g.command(-1,{action:'start',version:s.version,roundId:s.roundId,courseId:'single',holeId:'h1',windMode:'off'});
  s=g.state(-1);
  assert.equal(s.phase,'playing');
  assert.equal(s.turnId,p1);
  // Screen cannot shoot; wrong power or invalid shotTime rejected
  assert.throws(()=>g.command(-1,{action:'golfShoot',version:s.version,roundId:s.roundId,angle:0,power:0.5}),{status:403});
  assert.throws(()=>g.command(p1,{action:'golfShoot',version:s.version,roundId:s.roundId,angle:0,power:2}),{status:400});
  assert.throws(()=>g.command(p1,{action:'golfShoot',version:s.version,roundId:s.roundId,angle:0,power:0.5,shotTime:-1}),{status:400});
  // Play h1 to completion in <= 3 strokes using shotTime sync
  const h1=golf.holeMap.h1;
  while(g.state(-1).stage==='aiming'){
    const cur=g.state(-1);
    const me=cur.players.find(p=>p.id===p1);
    const ang=golf.angleToCup(h1,me.ball);
    const mode=golf.defaultShotType(h1,me.ball);
    const pwr=golf.estimatePower(h1,me.ball,mode);
    g.command(p1,{action:'golfShoot',version:cur.version,roundId:cur.roundId,angle:ang,power:pwr,shotType:mode,shotTime:1.25});
  }
  s=g.state(-1);
  assert.equal(s.phase,'finished');
  assert.equal(s.lastShot.shotTime,1.25);
  assert.ok(s.players[0].total>=2 && s.players[0].total<=4,'lengthened h1 should finish in 2-4 strokes');

  // Now 2-player multiplayer test on beginner (3 holes)
  const p2=g.join('สอง');
  s=g.state(-1);
  g.command(-1,{action:'start',version:s.version,roundId:s.roundId,courseId:'beginner',windMode:'off',turnOrder:'furthest'});
  s=g.state(-1);
  assert.equal(s.turnId,p1);
  // p2 cannot shoot out of turn
  assert.throws(()=>g.command(p2,{action:'golfShoot',version:s.version,roundId:s.roundId,angle:0,power:0.5}),{status:403});
  // p1 shoots weakly (short), p2 shoots well (closer) -> p1 is furthest so p1 goes next!
  g.command(p1,{action:'golfShoot',version:s.version,roundId:s.roundId,angle:0,power:0.35,shotType:'loft'});
  s=g.state(-1);
  assert.equal(s.turnId,p2);
  g.command(p2,{action:'golfShoot',version:s.version,roundId:s.roundId,angle:0,power:0.85,shotType:'loft'});
  s=g.state(-1);
  assert.equal(s.turnId,p1);
  // Late joiner watches without entering active roster
  const p3=g.join('สาม');
  s=g.state(p3);
  assert.equal(s.players.find(p=>p.id===p3).active,false);
  // Force p1 into OB until hitting maxStrokes (Rule 21.2 cap = 6 on Par 3)
  while(g.state(-1).turnId===p1 && g.state(-1).stage==='aiming'){
    const cur=g.state(-1);
    g.command(p1,{action:'golfShoot',version:cur.version,roundId:cur.roundId,angle:Math.PI,power:1.0,shotType:'loft'});
  }
  s=g.state(-1);
  const p1State=s.players.find(p=>p.id===p1);
  assert.equal(p1State.holed,true);
  assert.equal(p1State.maxed,true);
  assert.equal(p1State.strokes,6);
  // p2 finishes hole 1 in <= 4 strokes -> p2 wins Honors on hole 2!
  assert.equal(s.turnId,p2);
  while(g.state(-1).stage==='aiming'){
    const cur=g.state(-1);
    const me=cur.players.find(p=>p.id===p2);
    const ang=golf.angleToCup(h1,me.ball);
    const mode=golf.defaultShotType(h1,me.ball);
    const pwr=golf.estimatePower(h1,me.ball,mode);
    g.command(p2,{action:'golfShoot',version:cur.version,roundId:cur.roundId,angle:ang,power:pwr,shotType:mode});
  }
  s=g.state(-1);
  assert.equal(s.stage,'holeEnd');
  g.command(-1,{action:'golfNextHole',version:s.version,roundId:s.roundId});
  s=g.state(-1);
  assert.equal(s.holeIndex,1);
  assert.equal(s.turnId,p2); // Honors!
  // Active player leaves -> remaining player takes turn cleanly
  g.leave(p2);
  s=g.state(-1);
  assert.equal(s.turnId,p1);
});

test('golf room API serves 3D web assets, syncs settings, plays shots and switches games',async()=>{
  async function get(url,status){
    const res={statusCode:200,setHeader(){},end(body){this.body=body}};
    await handle({method:'GET',url},res);
    assert.equal(res.statusCode,status,url);
    return res.body;
  }
  for(const path of ['/games/golf.js','/golf-3d.js','/golf-ui.js']){
    await get(path,200);
  }
  await get('/golf-engine.mjs',404);

  const created=await api('create',{mode:'golf',display:true});
  const host={code:created.code,token:created.token};
  const inv=await api('invite',host);
  assert.ok(inv.url.includes('#join='+host.code));
  const p1=await api('join',{code:host.code,name:'นักกอล์ฟ'});
  const ctrl={code:host.code,token:p1.token};
  // Controller phone updates course & wind settings to new Master hole h10
  const updated=await api('updateSettings',{...ctrl,settings:{courseId:'single',holeId:'h10',windMode:'off',turnOrder:'round'}});
  assert.equal(updated.settings.courseId,'single');
  assert.equal(updated.settings.holeId,'h10');
  assert.equal((await api('state',host)).settings.holeId,'h10');
  // Controller starts round
  let s=await api('state',ctrl);
  const started=await api('start',{...ctrl,version:s.version,roundId:s.roundId});
  assert.equal(started.phase,'playing');
  assert.equal(started.holeId,'h10');
  assert.equal(started.turnId,p1.you);
  // Shoot with shotTime on Master hole h10
  const h10=golf.holeMap.h10;
  const afterShot=await api('golfShoot',{...ctrl,version:started.version,roundId:started.roundId,
    angle:golf.angleToCup(h10,h10.tee),power:0.75,shotType:'loft',shotTime:2.4});
  assert.equal(afterShot.lastShot.holeId,'h10');
  assert.equal(afterShot.lastShot.actorId,p1.you);
  assert.equal(afterShot.lastShot.shotTime,2.4);
  // Switch back to party cleanly keeping seats and increasing version
  const switched=await api('switchGame',{...ctrl,version:afterShot.version,mode:'party'});
  assert.equal(switched.mode,'party');
  assert.deepEqual(switched.names,['นักกอล์ฟ']);
  await api('leave',host);
});
