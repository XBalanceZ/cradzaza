import {randomInt} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {attackers,beginNight,prepare,removeSeats,resolveExams,examine,vote,resolveAttack,inspect,selectEvidence,privateNight} from './dm-night.mjs';
import dm from './games/dm.js';

const evidence=JSON.parse(readFileSync(new URL('./output/imagegen/dm/evidence/index.json',import.meta.url)));


function check(ok,message,status=400){
  if(!ok)throw Object.assign(new Error(message),{status});
}

export function dmSettings(n,patch){
  check(typeof patch?.auto==='boolean','เลือกวิธีจัดบทบาท');
  const minutes=patch.discussionMinutes===undefined?3:patch.discussionMinutes;
  check([1,2,3,4,5,10].includes(minutes),'เวลาอภิปรายไม่ถูกต้อง');
  const timer=minutes===3?{}:{discussionMinutes:minutes};
  const seconds=patch.killSeconds===undefined?10:patch.killSeconds;
  check([5,10,15,20,30,60].includes(seconds),'เวลาเลือกเหยื่อไม่ถูกต้อง');
  if(seconds!==10)timer.killSeconds=seconds;
  if(patch.auto)return {auto:true,...timer};
  const counts=patch.counts;
  check(counts && typeof counts==='object' && !Array.isArray(counts),'ระบุจำนวนบทบาท');
  for(const [id,value] of Object.entries(counts)){
    check(Object.hasOwn(dm.roles,id)&&Number.isInteger(value)&&value>=0&&value<=30,'จำนวนบทบาทไม่ถูกต้อง');
  }
  const settings={auto:false,...timer,counts:{...counts}};
  const {error}=dm.plan(n,settings);
  check(!error,error);
  return settings;
}

export function createDmEngine({code,initialVersion=1,pick=randomInt,now=Date.now}){
  const seats=new Map();
  let version=initialVersion,next=1,roundId=0,round=null;
  function checkOutcome(){
    if(!round?.night||!['clue','evidenceReady','verdict','examine'].includes(round.stage))return;
    const alive=[...round.alive].map(id=>round.roles.get(id));
    const red=alive.filter(id=>Object.hasOwn(dm.killers,id)).length;
    const blue=alive.length-red;
    let reason;
    if(!alive.length&&!round.verdict&&round.night.hits.some(h=>round.roles.get(h.victim)==='hostage')){
      reason='explosion';
      round.verdict={reason:'empty'};
    }else if(!alive.some(id=>attackers.has(id)))reason='noKillers';
    else if(!blue)reason='noCitizens';
    else if(red>=blue)reason='parity';
    else return;

    // Keep the final roster intact even if someone leaves the results screen.
    const roster=Array.from(round.roles,([id,role])=>({id,number:round.numbers.get(id),name:seats.get(id),role,alive:round.alive.has(id)}));
    const history=[...round.history,round.night].map(n=>({
      cards:n.cards.map(c=>c.id),lost:n.lost,removed:n.removed??[],
      hits:n.hits.map(h=>({victim:h.victim,attacker:h.attacker,clues:h.ids??[]})),
      decoys:n.decoys
    }));
    round.result={winner:reason==='noKillers'?'citizens':'killers',reason,red,blue,roster,history};
    round.stage='finished';
  }

  function openInvestigation(){
    check(round?.stage==='evidenceReady','ยังไม่พร้อมเปิดหลักฐานหรือเปิดแล้ว',409);
    const night=round.night;
    const selected=new Set([...night.truths.map(c=>c.id),...night.decoys]);
    const board=night.cards.filter(card=>selected.has(card.id));
    for(const card of night.truths)if(!board.includes(card))board.push(card);
    for(let i=board.length-1;i>0;i--){
      const j=pick(i+1);
      [board[i],board[j]]=[board[j],board[i]];
    }
    night.board=board;
    round.stage='discussion';
    round.skipVote={id:version+1,voters:new Set(),required:Math.floor(round.alive.size/2)+1};
    round.deadline=now()+round.minutes*60000;
  }

  function openBallot(){
    check(['discussionEnd','defense'].includes(round?.stage),'ยังเปิดโหวตไม่ได้',409);
    const second=round.stage==='defense';
    round.stage='ballot';
    round.ballot={id:version+1,number:second?2:1,votes:new Map(),
      total:round.alive.size,required:Math.floor(round.alive.size/2)+1};
  }

  function castBallot(actor,targetId){
    const ballot=round.ballot;
    check(round.alive.has(actor),'ไม่มีสิทธิ์โหวต',403);
    check(!ballot.votes.has(actor),'โหวตแล้ว',409);
    check(targetId===null||(round.alive.has(targetId)&&targetId!==actor),'เลือกผู้เล่นคนอื่นที่ยังอยู่');
    ballot.votes.set(actor,targetId);
    if(ballot.votes.size!==ballot.total)return;

    const counts=new Map();
    for(const target of ballot.votes.values()){
      if(target!==null)counts.set(target,(counts.get(target)??0)+1);
    }
    const high=Math.max(0,...counts.values());
    const leaders=[...counts.keys()].filter(id=>counts.get(id)===high);
    const result={number:ballot.number,required:ballot.required,high};
    round.ballot=null;
    if(leaders.length>1)result.reason='tie';
    else if(high<ballot.required)result.reason='minority';
    else if(ballot.number===1){
      round.accused=leaders[0];
      round.stage='defense';
      return;
    }else if(leaders[0]!==round.accused)result.reason='changed';
    else{
      result.reason='removed';
      result.removedId=round.accused;
      result.role=round.roles.get(round.accused);
      result.removedIds=removeSeats(round,[round.accused]);
    }
    round.night.removed=result.removedIds??[];
    round.verdict=result;
    resolveExams(round,'verdict');
  }

  function guideCue(){
    if(!round)return null;
    const n=round.night;
    switch(round.stage){
      case 'preview': return 'flow/preview';
      case 'sleep': return 'flow/sleep';
      case 'prepare': return round.roles.get(n.setup[0])==='soulmate'?'flow/pair':'flow/guard';
      case 'night': return n.hadSetup?'flow/afterSetup':'flow/night';
      case 'secondAttack': return 'flow/secondAttack';
      case 'clue': {
        const hit=n.hits.find(h=>!h.ids);
        return hit?'flow/victim'+round.numbers.get(hit.victim):'clue';
      }
      case 'inspect': return round.roles.get(n.readers[0])==='mastermind'?'flow/master':'flow/detect';
      case 'decoy': return n.decoyCount===1?'flow/decoyOne':'flow/decoy';
      case 'examine': return 'flow/examine';
      case 'discussion': return round.minutes===3?'flow/discussion':'flow/discussion'+round.minutes;
      case 'ballot': return round.ballot?.number===2?'finalVote':'ballot';
      default: return round.stage;
    }
  }

  function startAttackClock(){
    if(['night','secondAttack'].includes(round?.stage)&&round.deadline==null){
      round.attackVersion=version+1;
      round.deadline=now()+round.killSeconds*1000;
    }
  }

  function afterAction(){
    startAttackClock();
    checkOutcome();
    if(round?.stage==='evidenceReady')openInvestigation();
    if(round?.stage==='verdict'&&!round.night.handedOff){
      round.leader=round.night.hits[0]?.victim??round.leader;
      round.night.handedOff=true;
      round.deadline=now()+5000;
    }
    version++;
  }

  function tick(){
    const time=now();
    if(round?.stage==='verdict'&&time>=round.deadline){
      round.history.push(round.night);
      round.night=null;
      round.verdict=null;
      round.accused=null;
      round.stage='sleep';
      round.deadline=time+5000;
      version++;
    }
    if(round?.stage==='sleep'&&time>=round.deadline){
      delete round.deadline;
      beginNight(round,dm,evidence,pick);
      startAttackClock();
      checkOutcome();
      if(round?.stage==='evidenceReady')openInvestigation();
      version++;
    }
    if(['night','secondAttack'].includes(round?.stage)&&time>=round.deadline){
      resolveAttack(round,pick);
      afterAction();
    }
    if(round?.stage==='discussion'&&time>=round.deadline){
      round.stage='discussionEnd';
      delete round.skipVote;
      delete round.deadline;
      version++;
    }
    return time;
  }

  return {
    guideSeats(){return [...round.roles.keys()]},
    join(name){
      check(seats.size<dm.maxPlayers,'ห้องเบาะแสมรณะรับได้สูงสุด 30 คน');
      seats.set(next,name);
      version++;
      return next++;
    },
    leave(id){
      check(seats.delete(id),'ไม่พบผู้เล่น');
      if(!round?.result&&round?.roles.has(id))round=null;
      version++;
    },
    state(you,since){
      check(you===-1||seats.has(you),'ไม่พบผู้เล่น',403);
      const serverNow=tick();
      if(since===version)return {code,version,you,display:true,unchanged:true,serverNow};
      const role=round?.roles.get(you);
      const night=round?.night;
      const personal=role&&!round.result?privateNight(round,you):null;
      const skip=round?.skipVote;
      if(skip&&role&&round.alive.has(you))personal.canSkip=!skip.voters.has(you);
      const ballot=round?.ballot;
      if(ballot&&role)personal.canVote=round.alive.has(you)&&!ballot.votes.has(you);
      return {mode:'dm',code,version,you,display:true,roundId,serverNow,
        ...(round&&!round.result?{leaderId:round.leader,guideStep:round.guideStep,guideCue:guideCue()}:{}),
        ...(round?.stage==='preview'?{readyCount:round.ready.size,readyTotal:round.roles.size}:{}),
        ...(round?.stage==='clue'&&night?.hits.find(h=>!h.ids)?{clueNumber:round.numbers.get(night.hits.find(h=>!h.ids).victim)}:{}),
        ...(skip?{skipVote:{id:skip.id,received:skip.voters.size,required:skip.required}}:{}),
        ...(ballot?{voteId:ballot.id,ballot:{number:ballot.number,received:ballot.votes.size,
          total:ballot.total,required:ballot.required}}:{}),
        ...(round?.accused?{accusedId:round.accused}:{}),
        ...(round?.verdict?{verdict:round.verdict}:{}),
        ...(round?.deadline?{deadline:round.deadline}:{}),
        phase:round?.result?'finished':round?'playing':'waiting',stage:round?.stage??null,
        players:Array.from(seats,([id,name])=>({id,name,active:round?.alive.has(id)??false})),
        ...(night?.board?{victimId:night.hits[0]?.victim,lostIds:night.lost}:{}),
        ...(night?.reports.length?{reports:night.reports}:{}),
        ...(round?{nightNumber:round.history.length+(night?1:0)}:{}),
        ...(round?.result?{result:round.result}:night?{evidence:night.board??night.cards}:{}),
        ...(personal?{private:personal}:{})};
    },
    command(actor,{action,version:expected,targetId,cardIds,voteId,cardId,attackStage,nightNumber},settings,leader){
      if(action==='dmReady'){
        tick();
        check(round?.stage==='preview'&&Number.isInteger(expected)&&
          expected>=round.previewVersion&&expected<=version,'หมดช่วงยืนยันไพ่แล้ว',409);
        check(round.roles.has(actor),'ไม่มีสิทธิ์ยืนยันไพ่',403);
        check(!round.ready.has(actor),'ยืนยันไพ่แล้ว',409);
        round.ready.add(actor);
        afterAction();
        return;
      }
      if(action==='dmSkipDiscussion'){
        tick();
        const skip=round?.skipVote;
        check(round?.stage==='discussion'&&skip&&voteId===skip.id&&Number.isInteger(expected)&&
          expected>=skip.id&&expected<=version,'หมดช่วงโหวตข้ามแล้ว',409);
        check(round.alive.has(actor),'ไม่มีสิทธิ์โหวตข้าม',403);
        check(!skip.voters.has(actor),'โหวตข้ามแล้ว',409);
        skip.voters.add(actor);
        if(skip.voters.size>=skip.required){
          delete round.deadline;
          delete round.skipVote;
          round.stage='discussionEnd';
          openBallot();
        }
        afterAction();
        return;
      }
      if(action==='dmVote'){
        // Other votes advance the room version without invalidating this ballot.
        check(round?.stage==='ballot'&&voteId===round.ballot.id&&Number.isInteger(expected)&&
          expected>=voteId&&expected<=version,'รอบโหวตเปลี่ยนแล้ว',409);
        castBallot(actor,targetId);
        afterAction();
        return;
      }
      const leading=actor===round?.leader&&['startNight','dmInvestigate','dmOpenVote'].includes(action);
      check(leading||['dmVictim','dmClue','dmDecoys','dmPrepare','dmInspect','dmExamine'].includes(action)||actor===-1,'เฉพาะจอกลางหรือผู้คุมจอกลาง',403);
      tick();
      // Other attackers can submit concurrently for the same timed target.
      const sameAttack=action==='dmVictim'&&['night','secondAttack'].includes(round?.stage)&&
        attackStage===round.stage&&nightNumber===round.history.length+1&&
        Number.isInteger(expected)&&expected>=round.attackVersion&&expected<=version;
      check(version===expected||sameAttack,'สถานะห้องเปลี่ยนแล้ว',409);
      const previousStage=round?.stage;
      if(action==='dmLeader'){
        check(round&&!round.result&&round.roles.has(targetId),'เลือกผู้เล่นที่ร่วมเกมนี้');
        round.leader=targetId;
      }else if(action==='startNight'){
        check(round?.stage==='preview'&&round.ready.size===round.roles.size,'รอทุกคนกดพร้อม',409);
        round.stage='sleep';
        round.deadline=now()+5000;
      }
      else if(action==='dmPrepare')prepare(round,actor,targetId);
      else if(action==='dmInspect')inspect(round,actor);
      else if(action==='dmExamine')examine(round,actor,cardId);
      else if(action==='dmOpenVote')openBallot();
      else if(action==='dmInvestigate')openInvestigation();
      else if(action==='dmVictim')vote(round,actor,targetId,pick);
      else if(action==='dmClue'||action==='dmDecoys')selectEvidence(round,actor,action==='dmClue',cardIds);
      else if(action==='reset'){
        check(round,'ยังไม่ได้เริ่มเกม');
        round=null;
      }else{
        check(action==='start','คำสั่งไม่ถูกต้อง');
        check(!round,'แจกบทบาทไปแล้ว',409);
        const {counts,civilian,error}=dm.plan(seats.size,settings);
        check(!error,error);
        const deck=Array(civilian).fill('civilian');
        for(const [role,count] of Object.entries(counts))deck.push(...Array(count).fill(role));
        for(let i=deck.length-1;i>0;i--){
          const j=pick(i+1);
          [deck[i],deck[j]]=[deck[j],deck[i]];
        }
        // The deal belongs to the game, independent of its night and stage.
        const seatIds=[...seats.keys()];
        round={stage:'preview',killSeconds:settings.killSeconds??10,minutes:settings.discussionMinutes??3,previewVersion:version+1,ready:new Set(),
          numbers:new Map(seatIds.map((id,i)=>[id,i+1])),
          guideStep:0,leader:leader??seatIds[0],pool:evidence.slice(),history:[],pairs:new Map(),
          alive:new Set(seatIds),roles:new Map(seatIds.map((id,i)=>[id,deck[i]]))};
        roundId++;
      }
      if(round&&round.stage===previousStage&&['dmPrepare','dmClue','dmInspect','dmExamine'].includes(action)){
        round.guideStep++;
      }
      afterAction();
    }
  };
}
