// All state here is server-only. Only privateNight() projects actions to a seat.
export const attackers=new Set(['killer','professional','mass']);
const role=(game,id)=>game.roles.get(id);
function check(ok,message,status=400){
  if(!ok)throw Object.assign(new Error(message),{status});
}
function owner(actor,id){
  check(actor===id,'ไม่มีสิทธิ์ทำรายการนี้',403);
}

export function beginNight(game,dm,evidence,pick){
  check(game?.stage==='sleep','ยังไม่ถึงช่วงเริ่มกลางคืน',409);
  const living=[...game.alive];
  const voters=living.filter(id=>attackers.has(role(game,id)));
  const targets=living.filter(id=>!Object.hasOwn(dm.killers,role(game,id)));
  check(voters.length&&targets.length,'ไม่มีฝ่ายตรงข้ามเหลืออยู่');
  // Exhaust the pool before refilling. Even at the boundary exclude last night.
  const last=new Set(game.history.at(-1)?.cards.map(c=>c.id));
  const cards=[];
  while(cards.length<9){
    if(!game.pool.length)game.pool=evidence.filter(c=>!last.has(c.id)&&!cards.includes(c));
    cards.push(game.pool.splice(pick(game.pool.length),1)[0]);
  }
  const byRole=name=>living.filter(id=>role(game,id)===name);
  const setup=[...byRole('soulmate').filter(id=>!game.pairs.has(id)),...byRole('jarvis')];
  game.night={cards,votes:new Map(),voters,targets,guarded:new Set(),shots:[],hits:[],lost:[],
    setup,hadSetup:setup.length>0,
    maxShots:byRole('mass').length?2:1,decoyCount:byRole('professional').length?3:2,
    truths:[],decoys:[],reports:[],examiners:[]};
  if(game.skip){
    game.skip=false;
    game.stage='evidenceReady';
  }else advanceSetup(game);
}

function options(game,id){
  return [...game.alive].filter(p=>p!==id&&(role(game,id)!=='soulmate'||!game.pairs.has(p)));
}
function advanceSetup(game){
  const queue=game.night.setup;
  while(queue.length&&((role(game,queue[0])==='soulmate'&&game.pairs.has(queue[0]))||!options(game,queue[0]).length))queue.shift();
  game.stage=queue.length?'prepare':'night';
}
export function prepare(game,actor,target){
  check(game?.stage==='prepare','หมดช่วงเตรียมตัว',409);
  const n=game.night;
  owner(actor,n.setup[0]);
  const pair=role(game,actor)==='soulmate';
  check((!pair&&target===null)||options(game,actor).includes(target),'เลือกผู้เล่นคนอื่นที่ยังอยู่');
  if(pair){
    game.pairs.set(actor,target);
    game.pairs.set(target,actor);
  }else if(target!==null)n.guarded.add(target);
  n.setup.shift();
  advanceSetup(game);
}

// Direct attacks resolve together. Blast neighbours use the seating before this
// wave, then linked deaths propagate once. Indirect deaths do not trigger kills.
export function removeSeats(game,ids,murder=false){
  const living=[...game.alive],lost=new Set(ids);
  for(const id of ids){
    if(murder&&role(game,id)==='hostage'){
      const i=living.indexOf(id);
      lost.add(living[(i+living.length-1)%living.length]);
      lost.add(living[(i+1)%living.length]);
    }
  }
  for(const id of lost){
    const partner=game.pairs.get(id);
    if(game.alive.has(partner))lost.add(partner);
  }
  for(const id of lost){
    if(!game.alive.delete(id))continue;
    if(role(game,id)==='forensic'&&game.history.at(-1)?.board.length)game.night.examiners.push(id);
  }
  return [...lost];
}

export function resolveExams(game,next){
  game.afterExam=next;
  game.stage=game.night.examiners.length?'examine':next;
}

export function examine(game,actor,cardId){
  const n=game?.night;
  check(game?.stage==='examine'||game?.stage==='confirmEvidence','ไม่ใช่ช่วงตรวจหลักฐาน',409);
  const last=game.history.at(-1);
  if(game.stage==='examine'){
    owner(actor,n.examiners[0]);
    if(cardId!==null){
      const card=last.board.find(c=>c.id===cardId);
      check(card,'เลือกภาพจากการสอบสวนครั้งก่อน');
      const hit=last.hits.find(h=>h.ids.includes(cardId));
      n.exam={card,real:!!hit,witness:(hit??last.hits[0]).victim};
      game.stage='confirmEvidence';
      return;
    }
  }else{
    owner(actor,n.exam.witness);
    const {card,real}=n.exam;
    n.reports.push({card,real});
    n.exam=null;
  }
  n.examiners.shift();
  resolveExams(game,game.afterExam);
}

export function vote(game,actor,target,pick){
  check(game?.stage==='night'||game?.stage==='secondAttack','หมดเวลาเลือกเหยื่อแล้ว',409);
  const n=game.night;
  check(n.voters.includes(actor),'ไม่มีสิทธิ์เลือกเหยื่อ',403);
  check(!n.votes.has(actor),'เลือกเหยื่อไปแล้ว',409);
  check(n.targets.includes(target)&&game.alive.has(target),'เลือกผู้เล่นที่ยังอยู่ฝ่ายประชาชน');
  n.votes.set(actor,target);
  if(n.votes.size===n.voters.length)resolveAttack(game,pick);
}

export function resolveAttack(game,pick){
  const n=game.night;
  delete game.deadline;
  if(n.votes.size){
    const tally=new Map();
    for(const choice of n.votes.values())tally.set(choice,(tally.get(choice)||0)+1);
    const high=Math.max(...tally.values());
    const tied=n.targets.filter(id=>tally.get(id)===high);
    const victim=tied[pick(tied.length)];
    const candidates=n.voters.filter(id=>n.votes.get(id)===victim);
    const attacker=candidates[pick(candidates.length)];
    n.shots.push(victim);
    if(!n.guarded.has(victim))n.hits.push({victim,attacker});
    n.targets=n.targets.filter(id=>id!==victim);
  }
  if(game.stage==='night'&&n.maxShots>1&&n.targets.length){
    n.votes.clear();
    game.stage='secondAttack';
    return;
  }
  n.lost=removeSeats(game,n.hits.map(h=>h.victim),true);
  for(const hit of n.hits){
    const name=role(game,hit.victim);
    if(name==='boxer')game.skip=true;
    if(name==='star')n.decoyCount=1;
  }
  n.readers=['mastermind','detective'].flatMap(name=>[...game.alive].filter(id=>role(game,id)===name));
  resolveExams(game,n.hits.length&&game.alive.size?'clue':'evidenceReady');
}

function poolFor(game,actor){
  const cards=new Map(game.night.cards.map(c=>[c.id,c]));
  if(role(game,actor)==='collector'){
    for(const night of game.history)for(const card of night.board)cards.set(card.id,card);
  }
  return [...cards.values()];
}
function advanceClues(game){
  const n=game.night;
  game.stage=n.readers.length?'inspect':n.decoyCount?'decoy':'evidenceReady';
}
export function inspect(game,actor){
  check(game?.stage==='inspect','หมดช่วงดูภาพจริง',409);
  owner(actor,game.night.readers[0]);
  game.night.readers.shift();
  advanceClues(game);
}
export function selectEvidence(game,actor,real,ids){
  check(game?.stage===(real?'clue':'decoy'),'ไม่ใช่ช่วงเลือกหลักฐานนี้',409);
  const n=game.night,hit=n.hits.find(h=>!h.ids);
  owner(actor,real?hit.victim:n.hits[0].attacker);
  const required=real?(role(game,actor)==='noble'?2:1):n.decoyCount;
  check(Array.isArray(ids)&&ids.length===required&&new Set(ids).size===required,'เลือกภาพไม่ซ้ำกัน '+required+' ใบ');
  const pool=real?poolFor(game,actor):n.cards;
  check(ids.every(id=>pool.some(c=>c.id===id)&&!n.truths.some(c=>c.id===id)),'เลือกภาพที่ยังว่างเท่านั้น');
  if(real){
    hit.ids=ids.slice();
    n.truths.push(...pool.filter(c=>ids.includes(c.id)));
    if(n.hits.some(h=>!h.ids))return;
    advanceClues(game);
  }else{
    n.decoys=ids.slice();
    game.stage='evidenceReady';
  }
}

export function privateNight(game,you){
  const n=game.night,personal={role:role(game,you),number:game.numbers.get(you)};
  if(game.stage==='preview'){
    personal.ready=game.ready.has(you);
    personal.canReady=!personal.ready;
  }
  if(game.stage==='discussion'&&personal.role==='assistant'&&game.alive.has(you)){
    personal.killers=[...game.alive].filter(id=>attackers.has(role(game,id)))
      .map(id=>({id,number:game.numbers.get(id)}));
  }
  if(game.pairs.has(you))personal.partnerId=game.pairs.get(you);
  if(!n)return personal;
  if(game.stage==='prepare'&&n.setup[0]===you)personal.options=options(game,you);
  if(['night','secondAttack'].includes(game.stage)&&n.voters.includes(you)){
    if(n.votes.has(you))personal.voted=true;
    else personal.targets=n.targets.slice();
  }
  if(game.stage==='clue'){
    const hit=n.hits.find(h=>!h.ids);
    if(hit.victim===you){
      personal.attackerId=hit.attacker;
      personal.limit=personal.role==='noble'?2:1;
      personal.pool=poolFor(game,you).filter(c=>!n.truths.some(t=>t.id===c.id));
    }
  }
  if(game.stage==='inspect'&&n.readers[0]===you)personal.inspect=n.truths;
  if(game.stage==='decoy'&&n.hits[0].attacker===you){
    personal.truth=n.truths[0].id;
    personal.realCards=n.truths;
    personal.limit=n.decoyCount;
  }
  if(game.stage==='examine'&&n.examiners[0]===you)personal.previous=game.history.at(-1).board;
  if(game.stage==='confirmEvidence'&&n.exam.witness===you)personal.exam=n.exam;
  return personal;
}
