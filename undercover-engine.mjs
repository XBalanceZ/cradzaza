import {matchesRound} from './round-version.mjs';
import {randomInt} from 'node:crypto';
import game from './games/undercover.js';
import {wordPairs} from './undercover-words.mjs';

function check(ok,status=403){
  if(!ok)throw Object.assign(new Error(status===409?'สถานะห้องเปลี่ยนแล้ว':'คำสั่งไม่ถูกต้อง'),{status});
}

// The room adapter supplies the authenticated actor. Only the display is -1.
export function createUndercoverEngine({code,initialVersion=1,pick=randomInt,now=Date.now}={}){
  const members=new Map();
  let version=initialVersion,roundId=0,nextId=1,round=null,lastCategory;

  let outcome=null;

  function join(name){
    tick();
    check(typeof name==='string' && name.trim() && name.length<=20,400);
    const id='p'+nextId++;
    members.set(id,{id,name:name.trim(),score:0});
    version++;
    return id;
  }

  function kick(id,time){
    round.active.delete(id);
    round.roster.delete(id);
    round.cycle=round.cycle.filter(p=>p!==id);
    const undercover=round.active.has(round.undercoverId);
    const white=round.active.has(round.whiteId);
    if(!undercover&&!white)return finish('civilian');
    if(round.active.size===1)return finish(undercover?'undercover':'white');
    if(round.active.size===2){
      if(undercover)return finish('undercover');
      if(round.stage!=='whiteGuess')guessStage(time);
    }
    const wasSpeaker=speaker()===id;
    const index=round.order.indexOf(id);
    if(index>=0){
      round.order.splice(index,1);
      if(index<round.index)round.index--;
    }
    if(round.stage==='whiteGuess'){
      if(!white)nextCycle(time);
      return;
    }
    if(!round.order.length)return nextCycle(time);
    if(wasSpeaker){
      if(round.index<round.order.length)startClue(time);
      else {round.stage='discussion';round.deadline=null}
    }
    if(round.stage==='vote'){
      round.ballots.delete(id);
      for(const [v,target] of round.ballots)if(target===id)round.ballots.delete(v);
      if(round.ballots.size===round.active.size)resolveVote(time);
    }
  }

  function leave(id,removed=false){
    check(members.has(id));
    const time=tick();
    if(round?.active.has(id)){
      if(removed)kick(id,time);
      else round=null;
    }
    members.delete(id);
    version++;
  }

  function start(withWhite=false,clueSeconds=game.clueSeconds,voteSeconds=game.voteSeconds){
    check(Number.isInteger(voteSeconds) && voteSeconds>=1 && voteSeconds<=300,400);
    check(Number.isInteger(clueSeconds) && clueSeconds>=1 && clueSeconds<=300,400);
    check(!round && typeof withWhite==='boolean',400);
    check(members.size>=(withWhite?game.minPlayersWithWhite:game.minPlayers),400);
    const categories=Object.keys(wordPairs).filter(key=>key!==lastCategory);
    lastCategory=categories[pick(categories.length)];
    const pairs=wordPairs[lastCategory];
    const pair=pairs[pick(pairs.length)],side=pick(2);
    const order=[...members.keys()];
    // Role selection is independent of the public speaking order.
    const candidates=[...order];
    const [undercoverId]=candidates.splice(pick(candidates.length),1);
    const whiteId=withWhite?candidates[pick(candidates.length)]:null;
    for(let i=order.length-1;i>0;i--){
      const j=pick(i+1);
      [order[i],order[j]]=[order[j],order[i]];
    }
    outcome=null;
    round={clueSeconds,voteSeconds,roster:new Map([...members].map(([id,p])=>[id,p.name])),
      cycle:[...order],voteId:0,runoff:false,deadline:null,lastVote:null,
      stage:'preview',active:new Set(members.keys()),order,index:0,
      undercoverId,whiteId,majorityWord:pair[side],otherWord:pair[1-side]};
    roundId++;
  }

  function speaker(){
    return round?.stage==='clue'?round.order[round.index]:null;
  }

  function role(id){
    return id===round.whiteId?'white':id===round.undercoverId?'undercover':'civilian';
  }

  function finish(winner){
    const points={},roles={};
    for(const [id] of round.roster){
      roles[id]=role(id);
      points[id]=roles[id]===winner?game.points[winner]:0;
      if(members.has(id))members.get(id).score+=points[id];
    }
    outcome={winner,points,roles,names:Object.fromEntries(round.roster),
      majorityWord:round.majorityWord,otherWord:round.otherWord,lastVote:round.lastVote};
    round=null;
  }

  function guessStage(time){
    round.stage='whiteGuess';
    round.deadline=time+30000;
  }

  function startClue(time){
    round.stage='clue';
    round.deadline=time+round.clueSeconds*1000;
  }

  function advanceClue(time){
    if(++round.index<round.order.length)return startClue(time);
    round.stage='discussion';
    round.deadline=null;
  }

  function nextCycle(time){
    const cycle=round.cycle;
    cycle.push(cycle.shift());
    round.cycle=cycle.filter(id=>round.active.has(id));
    Object.assign(round,{order:[...round.cycle],index:0,runoff:false});
    startClue(time);
  }

  function eliminate(id,time){
    round.active.delete(id);
    const undercover=round.active.has(round.undercoverId);
    const white=round.active.has(round.whiteId);
    if(!undercover&&!white)return finish('civilian');
    if(round.active.size===2){
      if(undercover)return finish('undercover');
      return guessStage(time);
    }
    nextCycle(time);
  }

  function resolveVote(time){
    const counts=new Map(round.order.map(id=>[id,0]));
    for(const id of round.ballots.values()){
      if(id!==null)counts.set(id,counts.get(id)+1);
    }
    const best=Math.max(...counts.values());
    const leaders=round.order.filter(id=>counts.get(id)===best);
    round.lastVote={voteId:round.voteId,counts:Object.fromEntries(counts)};
    round.ballots=null;
    round.deadline=null;
    if(leaders.length===1){
      const id=leaders[0];
      Object.assign(round.lastVote,{targetId:id,role:role(id)});
      if(id===round.whiteId)return guessStage(time);
      return eliminate(id,time);
    }
    if(round.runoff)return nextCycle(time);
    // With zero votes every active player gets one more clue.
    Object.assign(round,{order:leaders,index:0,runoff:true});
    startClue(time);
  }

  function tick(){
    const time=now();
    while(round && round.deadline!==null && time>=round.deadline){
      if(round.stage==='clue')advanceClue(round.deadline);
      else if(round.stage==='vote')resolveVote(round.deadline);
      else eliminate(round.whiteId,round.deadline);
      version++;
    }
    return time;
  }

  function canVote(actor){
    return round?.stage==='vote' && round.active.has(actor) && !round.ballots.has(actor);
  }

  function command(actor,request){
    check(actor===-1||members.has(actor));
    const time=tick();
    const voting=request.action==='vote' && round?.stage==='vote';
    check(matchesRound(request,roundId,version,voting?round.voteVersion:undefined),409);
    switch(request.action){
      case 'start':
        check(actor===-1);
        start(request.withWhite,request.clueSeconds,request.voteSeconds);
        break;
      case 'startClues':
        check(actor===-1 && round?.stage==='preview');
        startClue(time);
        break;
      case 'clueDone':
        check(round?.stage==='clue' && (actor===-1||actor===speaker()));
        advanceClue(time);
        break;
      case 'startVote':
        check(actor===-1 && round?.stage==='discussion');
        round.stage='vote';
        round.voteId++;
        round.voteVersion=version+1;
        round.ballots=new Map();
        round.deadline=time+round.voteSeconds*1000;
        break;
      case 'vote': {
        check(canVote(actor));
        check(request.voteId===round.voteId,409);
        const {targetId}=request;
        check(targetId===null || (targetId!==actor && round.order.includes(targetId)),400);
        round.ballots.set(actor,targetId);
        if(round.ballots.size===round.active.size)resolveVote(time);
        break;
      }
      case 'whiteGuess':
        check(round?.stage==='whiteGuess' && actor===round.whiteId);
        check(typeof request.word==='string' && request.word.trim(),400);
        if(request.word.trim().normalize('NFC')===round.majorityWord.normalize('NFC'))finish('white');
        else eliminate(actor,time);
        break;
      case 'reset':
        check(actor===-1);
        round=null;
        outcome=null;
        break;
      case 'cancel':
        check(actor===-1 && round);
        round=null;
        break;
      default:check(false,400);
    }
    version++;
  }

  function state(actor,since){
    check(actor===-1||members.has(actor));
    const serverNow=tick();
    // Advance expired timers before considering an unchanged response.
    if(since===version)return {code,display:true,you:actor,version,serverNow,unchanged:true};
    const players=[...members.values()].map(p=>({...p,active:round?.active.has(p.id)??false}));
    const result={mode:'undercover',code,display:true,you:actor,version,roundId,
      phase:round?'playing':outcome?'finished':'waiting',stage:round?.stage??(outcome?'revealed':null),players,
      serverNow,voteSeconds:round?.voteSeconds??game.voteSeconds,clueSeconds:round?.clueSeconds??game.clueSeconds,deadline:round?.deadline??null,voteId:round?.voteId??0,runoff:round?.runoff??false,
      lastVote:structuredClone(round?.lastVote??outcome?.lastVote??null),
      ...(outcome?{result:structuredClone(outcome)}:{}),
      activeIds:round?[...round.active]:[],eliminatedIds:round?[...round.roster.keys()].filter(id=>!round.active.has(id)):[],
      waitingIds:round?players.filter(p=>!round.roster.has(p.id)).map(p=>p.id):[],
      order:round?[...round.order]:[],speakerId:speaker(),cluesDone:round?.index??0};
    if(round?.stage==='vote'){
      result.castCount=round.ballots.size;
      result.eligibleCount=round.active.size;
      result.candidateIds=[...round.order];
    }
    if(round?.active.has(actor)){
      const word=actor===round.whiteId?null:
        actor===round.undercoverId?round.otherWord:round.majorityWord;
      result.private={word,canVote:canVote(actor)};
      if(round.stage==='whiteGuess' && actor===round.whiteId)result.private.canGuess=true;
    }
    return result;
  }
  return {join,leave,command,state};
}
