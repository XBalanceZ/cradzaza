import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {handle,startHost} from './server.mjs';
async function api(action,fields={},expected=200){
  const req=Object.assign(Readable.from([JSON.stringify({...fields,action})]),{
    headers:{origin:'https://play.example.org','content-type':'application/json'},method:'POST',url:'/api/room'});
  let data;
  const res={statusCode:200,setHeader(){},end(text){data=JSON.parse(text)}};
  await handle(req,res);
  assert.equal(res.statusCode,expected,JSON.stringify(data));
  return data;
}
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
