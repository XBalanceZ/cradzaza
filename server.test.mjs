import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {handle,startHost} from './server.mjs';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import spy from './games/spy.js';
import {createSpyEngine} from './spy-engine.mjs';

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
  assert.deepEqual(roles.pop(),{role:'spy',canAccuse:true,canVote:false});
  assert.ok(roles.every(r=>r.role==='civilian' && r.locationId==='office'));
  assert.equal(new Set(roles.slice(0,4).map(r=>r.jobId)).size,4);
  roles[0].jobId='changed';
  assert.equal(g.state('p1').private.jobId,'office-4');
  assert.throws(()=>g.state('unknown'),{status:403});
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
    winner:'spy',reason:'correctGuess',points:{p1:4,p2:0,p3:0}}]);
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
  assert.throws(()=>g.command('p4',yes),{status:409});
  assert.throws(()=>g.send('p3','spyVote',{agree:true}),{status:403});
  assert.equal(g.state('p3').private.canVote,false);
  assert.equal(g.state('p4').private.canVote,true);
  assert.deepEqual(g.state(late).vote,{accuserId:'p2',targetId:'p1',castCount:2,eligibleCount:3});
  const last=g.request('spyVote',{agree:true});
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
  await api('start',{...a,you:-1,display:true,...stamp(waiting)},403);
  const preview=await api('start',{...host,...stamp(waiting),durationMinutes:3});
  assert.equal(preview.deadline,null);
  await api('spyStartTimer',{...a,...stamp(preview)},403);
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
  await api('spyVote',{...late,...stamp(vote),agree:true},409);
  const resumed=await api('spyVote',{...late,...stamp(firstVote),agree:true});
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

for(const mode of ['party','choice'])test(mode+' private hands',async()=>{
  const a=await api('create',{mode,name:'A'});
  const code=a.code;
  const b=await api('join',{code,name:'B'});
  const host={code,token:a.token},guest={code,token:b.token};
  await api('state',{code,name:'A'},403);
  await api('state',{code,token:'invalid'},403);
  await api('start',{...guest,version:b.version},400);
  let state=await api('start',{...host,version:b.version});
  await api('join',{code,name:'C'},400);
  const count=mode==='party'?60:20;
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
  assert.match(html,/id="musicQueue"[^]*id="foldMusic"[^]*id="musicControls"/);
  assert.doesNotMatch(html,/openOnline|เล่นออนไลน์/);
  for(const id of ['start','screenHost','join','joinCode'])assert.ok(html.includes('id="'+id+'"'));
  assert.doesNotMatch(await get('/online.js'),/openOnline/);
  const scripts=[...html.matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]);
  const {runInNewContext}=await import('node:vm');
  const context={window:{}};
  for(const file of scripts){
    const source=await get('/'+file);
    if(file.startsWith('games/'))runInNewContext(source,context);
    else new Function(source);
  }
  for(const [key,count] of [['party',60],['choice',20]]){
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
  await api('start',{...phones[0],version:lobby.version},400);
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
  await api('switchGame',{...players[0],mode:'spy',version},403);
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
  const id='song';
  for(const link of ['https://youtube.com.example/watch?v='+id,'https://youtu.be/bad','http://example.com/song.mp3','https://example.com/video.mp4','https://user:pass@example.com/a.mp3','javascript:alert(1)'])
    await api('addTrack',{...phone,link},400);
  await api('addTrack',{code,token:'bad',link:'https://example.com/song.mp3'},403);
  for(const link of ['https://example.com/song.mp3','https://example.com/song.m4a','https://example.com/song.ogg'])
    await api('addTrack',{...phone,link});
  const {music,version}=await api('state',host);
  assert.equal(version,joined.version);
  assert.equal(music.tracks.length,3);
  assert.deepEqual(music.tracks[0],{key:1,url:'https://example.com/song.mp3',title:id,by:'A'});
  assert.equal((await api('state',{...phone,musicRevision:music.revision})).music,undefined);
  const switched=await api('switchGame',{...host,version,mode:'spy'});
  assert.deepEqual(switched.music,music);
  await api('skipTrack',{...phone,key:1},403);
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
  const ids=['abcdefghijk','12345678901'];
  for(const id of ids)await api('addTrack',{...phone,link:'https://example.com/'+id+'.mp3'});
  const skipped=await api('skipTrack',{...host,key:1});
  const musicRevision=skipped.music.revision;
  await api('previousTrack',{...phone,musicRevision},403);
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
