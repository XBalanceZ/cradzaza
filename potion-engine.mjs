import game from './games/potion.js';

function check(ok,status=400){
  if(!ok) throw Object.assign(new Error(status===403?'ไม่มีสิทธิ์เล่นตานี้':status===409?'ตานี้ปิดรับไพ่แล้ว':'ตรวจการ์ด จำนวนคน หรือการตั้งค่า'),{status});
}
export function potionSettings(input={}){
  return Object.fromEntries(Object.entries(game.options).map(([key,[, ...values]])=>{
    const value=input[key]??values[0];
    check(values.includes(value));
    return [key,value];
  }));
}

export function createPotionEngine({code,initialVersion=1,now=Date.now,random=Math.random}={}){
  let version=initialVersion,next=1,roundId=0,turn=0,gameNumber=0,phase='waiting',stage='',deadline=0;
  let config=potionSettings(),level=0,limit=null,queue=[],log=[],current;
  const players=[],spells=Object.keys(game.spells);
  const active=()=>players.filter(p=>p.shots!==null);
  const index=n=>Math.floor(random()*n);
  function resetPot(){
    limit=25+index(16);
    level=0;
  }
  function draw(){
    if(config.magic==='เปิด'&&random()<.16) return {spell:spells[index(spells.length)]};
    return {value:[1,2,3,4,5,7][index(6)]};
  }
  function finish(){
    phase='finished';stage='';deadline=0;current=null;queue=[];version++;
  }
  function dealGame(t){
    for(const p of players){
      p.shots??=0;
      p.drawSlot=null;
      p.hand=Array.from({length:config.size},draw);
    }
    resetPot();
    queue=[];
    turn=0;
    gameNumber++;
    roundId=++version;
    begin(t);
  }
  function begin(t){
    if(!queue.length){
      queue=active();
      for(let i=queue.length-1;i>0;i--){
        const j=index(i+1);
        [queue[i],queue[j]]=[queue[j],queue[i]];
      }
      // A player who fills the pot should always pass it to someone else.
      if(queue[0]===current){
        const j=1+index(queue.length-1);
        [queue[0],queue[j]]=[queue[j],queue[0]];
      }
    }
    current=queue.shift();
    turn++;
    stage='choose';
    deadline=t+config.seconds*1000;
    version++;
  }
  function reveal(t,result){
    log.unshift({gameNumber,turn,name:current.name,...result});
    log.length=Math.min(log.length,20);
    stage='reveal';
    if(result.exploded){
      phase='finished';
      deadline=0;
    } else deadline=t+1700;
    version++;
  }
  function brew(t,slot,auto=false){
    const card=current.hand[slot],before=level;
    let value=card.value,exploded=false;
    if(card.spell==='clear') level=0;
    else if(card.spell==='heal') level=Math.max(0,before-4);
    else {
      if(card.spell==='wild') value=index(8)+1;
      level+=value;
      if(level>limit){
        exploded=true;
        current.shots++;
      }
    }
    if(!exploded){
      current.hand[slot]=draw();
      current.drawSlot=slot;
    }
    reveal(t,{auto,spell:card.spell,before,value,after:level,limit,exploded});
  }
  function tick(){
    const t=now();
    if(phase==='playing'&&t>=deadline){
      if(stage==='choose') brew(t,index(current.hand.length),true);
      else begin(t);
    }
    return t;
  }
  function command(actor,r){
    const t=tick();
    if(r.action==='brew'){
      const p=players.find(q=>q.id===actor);
      check(p&&p===current,403);
      check(stage==='choose'&&r.roundId===roundId&&r.turn===turn&&r.version===version,409);
      check(Number.isInteger(r.slot)&&p.hand[r.slot]);
      check(r.pot===undefined||r.pot===0);
      brew(t,r.slot);
      return;
    }
    check(actor===-1,403);
    check(r.version===version,409);
    if(r.action==='reset'){
      phase='waiting';stage='';deadline=turn=gameNumber=0;queue=[];log=[];level=0;limit=null;current=null;
      for(const p of players) Object.assign(p,{shots:null,hand:[]});
      version++;
      return;
    }
    check(r.action==='start'&&phase!=='playing'&&players.length>=2);
    if(phase==='waiting')config=potionSettings(r);
    phase='playing';
    dealGame(t);
  }
  return {command,
    join(name){
      tick();check(players.length<game.maxPlayers);
      const id='w'+next++;
      players.push({id,name,shots:null,hand:[]});version++;return id;
    },
    leave(id){
      const t=tick(),i=players.findIndex(p=>p.id===id);
      check(i>=0,403);
      players.splice(i,1);queue=queue.filter(p=>p.id!==id);version++;
      if(phase==='playing'&&active().length<2) finish();
      else if(stage==='choose'&&current.id===id) begin(t);
    },
    state(you){
      const serverNow=tick();
      return {mode:'potion',code,display:true,you,serverNow,version,roundId,phase,stage,turn,deadline,config,
        level,gameNumber,limit,log:[...log],actor:current?.id,
        players:players.map(({id,name,shots})=>({id,name,shots})),
        ...(stage==='choose'&&current.id===you?{private:{drawSlot:current.drawSlot,cards:current.hand.map(c=>({...c}))}}:{})};
    }
  };
}
