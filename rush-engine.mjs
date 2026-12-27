import game from './games/rush.js';
function check(ok,status=400){
  if(!ok)throw Object.assign(new Error(status===409?'รอบเปลี่ยนแล้ว':'ตรวจจำนวนผู้เล่นและสิทธิ์ในห้อง'),{status});
}
export function createRushEngine({code,initialVersion=1,now=Date.now,random=Math.random}={}){
  let version=initialVersion,roundId=0,next=1,phase='waiting',stage='',time,start,deadline;
  let fighters=[],order=[],tiles=[],target,n,level,colors;
  const players=[],alive=()=>fighters.filter(p=>p.alive);
  function shuffle(a){
    for(let i=a.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  }
  function board(){
    level++;shift=0;
    target=Math.floor(random()*colors);
    tiles=shuffle(Array.from({length:n*n},(_,i)=>i%colors));
    if(level>=7)tiles=tiles.map((c,i)=>c===target&&i!==tiles.indexOf(target)&&random()<.3?(c+1)%colors:c);
    stage='run';
    deadline=time+Math.max(2,6-Math.floor((level-1)/3))*1000;
  }
  let shift=0;
  const row=p=>Math.floor((p.z+n)/2);
  const localX=p=>p.x-(row(p)%2?shift:-shift);
  const tile=p=>Math.abs(localX(p))>=n?-1:row(p)*n+Math.floor((localX(p)+n)/2);
  const offset=p=>Math.hypot(localX(p)-2*Math.floor(localX(p)/2)-1,p.z-2*Math.floor(p.z/2)-1);
  function finish(){
    const left=alive().sort((a,b)=>offset(a)-offset(b));
    if(left.length)order.unshift(...left);
    else order.unshift({id:null,name:'เสมอ'});
    phase='finished';version++;
  }
  function step(){
    if(stage==='drop'){
      if(time>=deadline){
        if(alive().length<=1||level>=15)finish();
        else board();
      }
      return;
    }
    if(level>=10)shift=.72*Math.cos((deadline-time)*.003);
    const group=alive();
    for(const p of group){
      const grip=level>=4&&tile(p)%5===0?.04:.19;
      for(const axis of ['x','z']){
        const v='v'+axis;
        p[v]+=((time-p.last<350?p['d'+axis]*7:0)-p[v])*grip;
        p[axis]=Math.max(-n+.01,Math.min(n-.01,p[axis]+p[v]*.02));
      }
    }
    if(time>=deadline){
      stage='drop';deadline=time+1500;
      for(const p of group){
        p.vx=p.vz=p.dx=p.dz=0;
        if(tiles[tile(p)]!==target){p.alive=false;p.fellAt=time;order.unshift(p)}
      }
    }
  }
  function tick(){
    const t=now();
    while(phase==='playing'&&time+20<=t){time+=20;step()}
    return t;
  }
  function command(actor,r){
    const t=tick();
    check(version===r.version,409);
    if(r.action==='sumoMove'){
      check(phase==='playing'&&roundId===r.roundId,409);
      const p=fighters.find(q=>q.id===actor);
      check(p?.alive,403);
      check(Number.isFinite(r.x)&&Number.isFinite(r.z)&&Math.hypot(r.x,r.z)<=1.001);
      if(t<start||stage!=='run'||r.level!==level)return;
      p.dx=r.x;p.dz=r.z;p.last=t;
      if(r.dash&&t>=p.dash){
        p.dash=t+3000;
        for(const q of alive()){
          if(q===p)continue;
          const x=q.x-p.x,z=q.z-p.z,d=Math.hypot(x,z);
          if(d<2.7){q.vx=d?x/d*23:23;q.vz=d?z/d*23:0}
        }
      }
      return;
    }
    check(actor===-1,403);
    if(r.action==='reset'){phase='waiting';fighters=[];order=[];version++;return}
    check(r.action==='start'&&phase!=='playing'&&players.length>=2);
    const tier=[4,8,16,24,30].findIndex(m=>players.length<=m);
    n=6+tier*2;colors=[4,5,6,6,7][tier];
    const slots=shuffle(Array.from({length:n*n},(_,i)=>i));
    fighters=players.map((p,i)=>({...p,num:i+1,x:2*(slots[i]%n)+1-n,z:2*Math.floor(slots[i]/n)+1-n,
      color:i%12,y:0,vx:0,vz:0,dx:0,dz:0,last:0,alive:true,dash:0}));
    phase='playing';roundId=++version;start=time=t+3000;order=[];level=0;board();
  }
  const summary=({id,name,color})=>({id,name,color});
  return {command,
    join(name){tick();check(players.length<game.maxPlayers);const id='r'+next++;players.push({id,name});version++;return id},
    leave(id){
      tick();const i=players.findIndex(p=>p.id===id);check(i>=0,403);players.splice(i,1);version++;
      const p=fighters.find(p=>p.id===id);
      if(phase==='playing'&&p?.alive){p.alive=false;order.unshift(p);if(alive().length<=1)finish()}
    },
    state(you){
      const serverNow=tick();
      return {mode:'rush',code,display:true,you,serverNow,version,roundId,phase,stage,start,deadline,n,tiles,target,level,shift,
        players:players.map(summary),order:order.map(summary),
        fighters:fighters.map(({vx,vz,dx,dz,last,...p})=>p)};
    }
  };
}
