import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {handle} from './server.mjs';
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
