import game from './games/sumo.js';

function check(ok,message,status=400){
  if(!ok)throw Object.assign(new Error(message),{status});
}
export function createSumoEngine({code,initialVersion=1,now=Date.now,random=Math.random}={}){
  const players=[];
  let version=initialVersion,roundId=0,phase='waiting',next=1;
  let endingAt=0, fighters=[],start=0,time=0,radius=7,item=null,spawn=0,order=[];
  const distance=p=>Math.hypot(p.x,p.z);
  const alive=()=>fighters.filter(p=>p.alive);
  const size=p=>p.big>time?1.06:.72;
  function finish(){
    const left=alive().sort((a,b)=>distance(a)-distance(b));
    if(left.length)order.unshift(...left);
    else order.unshift({name:'เสมอ',id:null});
    phase='finished';endingAt=0;
    version++;
  }
  function power(p){
    if(item.kind==='big')p.big=time+5500;
    if(item.kind==='shield')p.shield=time+4500;
    for(const q of alive()){
      if(p===q||q.shield>time)continue;
      if(item.kind==='ice')q.ice=time+3000;
      if(item.kind==='bomb'){
        const x=q.x-p.x,z=q.z-p.z,d=Math.hypot(x,z);
        if(d>0&&d<5){q.vx+=x/d*17;q.vz+=z/d*17}
      }
    }
    item=null;
  }
  function collide(a,b){
    if(Math.abs(a.y-b.y)>1.1)return;
    const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);
    const overlap=size(a)+size(b)-d;
    if(overlap<=0)return;
    const x=d?dx/d:1,z=d?dz/d:0;
    const impact=Math.max(0,(a.vx-b.vx)*x+(a.vz-b.vz)*z);
    const impulse=impact*.94+1.4;
    for(const [p,sign] of [[a,-1],[b,1]]){
      const push=sign*impulse*(p.shield>time?.1:p.big>time?.48:1);
      p.x+=sign*x*overlap/2;p.z+=sign*z*overlap/2;
      p.vx+=push*x;p.vz+=push*z;
    }
  }
  function step(){
    radius=7-5.4*Math.max(0,(time-start-10000)/65000);
    if(time>=spawn){
      const angle=random()*Math.PI*2,r=random()*radius*.6;
      item={x:r*Math.cos(angle),z:r*Math.sin(angle),kind:['big','shield','bomb','ice'][Math.floor(random()*4)]};
      spawn=time+8500;
    }
    const group=alive();
    for(const p of group){
      if(time-p.last>350)p.dx=p.dz=0;
      const grip=p.ice>time?.026:p.y>0?.045:.115;
      p.vx+=(p.dx*5-p.vx)*grip;p.vz+=(p.dz*5-p.vz)*grip;
      p.x+=p.vx*.02;p.z+=p.vz*.02;
      p.y=Math.max(0,p.y+(p.vy-=.48)*.02);
      if(!p.y)p.vy=0;
      if(item&&Math.hypot(p.x-item.x,p.z-item.z)<size(p)+.36)power(p);
    }
    group.forEach((a,i)=>{for(let j=i+1;j<group.length;j++)collide(a,group[j])});
    for(const p of group)if(!p.y&&distance(p)>radius){
      p.fellAt=time;
      p.alive=false;order.unshift(p);
    }
    if(alive().length<=1||time>=start+75000){
      const lastFall=Math.max(...fighters.map(p=>p.fellAt??0));
      if(lastFall&&lastFall+1400>time)endingAt=lastFall+1400;
      else finish();
    }
  }
  function tick(){
    const t=now();
    while(phase==='playing'&&!endingAt&&time+20<=t){time+=20;step()}
    if(endingAt&&t>=endingAt)finish();
    return t;
  }
  function command(actor,r){
    const t=tick();
    check(r.version===version,'สถานะเปลี่ยนแล้ว',409);
    if(r.action==='sumoMove'){
      const p=fighters.find(f=>f.id===actor);
      check(phase==='playing'&&r.roundId===roundId,'รอบเปลี่ยนแล้ว',409);
      check(!endingAt&&p?.alive,'ไม่ได้อยู่ในสนาม',403);
      check(Number.isFinite(r.x)&&Number.isFinite(r.z)&&Math.hypot(r.x,r.z)<=1.001,'ทิศทางไม่ถูกต้อง');
      if(t<start)return;
      p.dx=r.x;p.dz=r.z;p.last=t;
      if(r.jump&&!p.y&&t>=p.jump){p.vy=9.6;p.jump=t+1500}
      if(r.dash&&t>=p.dash){
        const moving=Math.hypot(r.x,r.z)>.1;
        const x=moving?r.x:-p.x,z=moving?r.z:-p.z,d=Math.hypot(x,z)||1;
        p.vx=x/d*21;p.vz=z/d*21;p.dash=t+2300;
      }
      return;
    }
    check(actor===-1,'เฉพาะผู้คุมเกม',403);
    if(r.action==='reset'){
      endingAt=0;fighters=[];order=[];phase='waiting';item=null;version++;return;
    }
    check(r.action==='start'&&phase!=='playing','เริ่มไม่ได้');
    check(players.length>=game.minPlayers,'ต้องมีอย่างน้อย 2 คน');
    start=time=t+3000;spawn=start+3500;radius=7;item=null;order=[];
    fighters=players.map((p,i)=>{
      const angle=i*2*Math.PI/players.length;
      return {...p,x:4.6*Math.cos(angle),z:4.6*Math.sin(angle),y:0,alive:true,
        dx:0,dz:0,vx:0,vz:0,vy:0,last:0,dash:0,jump:0,ice:0,big:0,shield:0};
    });
    phase='playing';version++;roundId=version;
  }
  return {
    command,
    join(name){
      tick();check(players.length<game.maxPlayers,'สนามเต็ม 12 คนแล้ว');
      const id='p'+next++;
      const color=Array.from({length:12},(_,i)=>i).find(c=>!players.some(p=>p.color===c));
      players.push({id,name,color});version++;return id;
    },
    leave(id){
      tick();
      const i=players.findIndex(p=>p.id===id);
      check(i>=0,'ไม่พบผู้เล่น',403);
      players.splice(i,1);version++;
      const p=fighters.find(p=>p.id===id);
      if(phase==='playing'&&!endingAt&&p?.alive){
        p.alive=false;order.unshift(p);
        if(alive().length<=1)finish();
      }
    },
    state(you){
      const serverNow=tick();
      return {mode:'sumo',code,display:true,you,serverNow,phase,version,roundId,players:players.map(p=>({...p})),
        start,radius,item,endingAt,order:order.map(({name,id,color})=>({name,id,color})),
        fighters:fighters.map(({name,id,color,x,y,z,alive,fellAt,dash,jump,big,shield,ice})=>
          ({name,id,color,x,y,z,alive,fellAt,dash,jump,big,shield,ice}))};
    }
  };
}
