import {matchesRound} from './round-version.mjs';
import {randomInt} from 'node:crypto';
import {drawSuspects} from './mouse-letter.mjs';

import mouse from './games/mouse.js';
function requireRound(condition, message, status = 403) {
  if (!condition) throw Object.assign(new Error(message), {status});
}

export function createMouseEngine({code, initialVersion = 1, now = Date.now, pick = randomInt}) {
  const players = new Map();
  let version = initialVersion, nextId = 1, roundId = 0, round;
  function finishVote(removed=false) {
    const counts = Object.fromEntries([...round.hours.keys()].map(id => [id, 0]));
    for (const id of round.votes.values()) counts[id]++;
    const highest = Math.max(...Object.values(counts));
    const leaders = Object.keys(counts).filter(id => highest && counts[id] === highest);
    const caught = removed || leaders.length === 1 && leaders[0] === round.thief;
    const thiefWon = round.stolen && !caught;
    const winners = [...round.hours.keys()].filter(id =>
      (id === round.thief || round.accomplices.has(id)) === thiefWon);
    const [first] = round.accomplices;
    round.result = {counts, removed, thiefName:players.get(round.thief), accompliceName:players.get(first), thief:round.thief, accomplice:first ?? null, accomplices:[...round.accomplices], caught, stolen:round.stolen, winners};
  }
  function tick() {
    const time = now();
    if (round?.voteEnd && !round.result && time >= round.voteEnd) {
      finishVote();
      version++;
    }
    if (round && !round.result && round.start !== null) {
      const hour = Math.min(7, 1 + Math.floor((time - round.start) / round.hourLength));
      if (hour > round.hour) {
        for (const watch of round.guards.values()) {
          if (!watch || !round.hours.has(watch.target)) continue;
          for (const wake of [round.hours.get(watch.target), round.extraHours.get(watch.target)]) {
            if (wake > round.hour && wake <= hour) {
              watch.shared ||= awakeWith(watch.target,wake).length > 0;
              watch.observed = true;
            }
          }
        }
        const theftHour = round.hours.get(round.thief);
        if (round.legacyRecruit && !round.accomplices.size && round.hour <= theftHour && hour >= theftHour) {
          const peers = awakeWith(round.thief);
          if (peers.length === 1) round.accomplices.add(peers[0]);
          else if (round.stolen && hour > theftHour && peers.length > 1) {
            round.accomplices.add(peers[pick(peers.length)]);
          }
        }
        if (hour === 7) for (const reader of round.readers) {
          round.letters.set(reader, drawSuspects({...round, reader},pick)?.map(id => players.get(id)));
        }
        round.hour = hour;
        version++;
      }
    }
    return time;
  }
  function join(name) {
    const id = 'p' + nextId++;
    players.set(id, name);
    version++;
    return id;
  }
  function leave(id,removed=false) {
    tick();
    if (round?.hours.has(id) && !round.result) {
      if (!removed) round = undefined;
      else {
        round.hours.delete(id);
        round.votes.delete(id);
        for (const [v,target] of round.votes) if (target===id) round.votes.delete(v);
        if (id===round.thief) finishVote(true);
        else if (round.hours.size===1 || (round.voteEnd && round.votes.size===round.hours.size)) finishVote();
      }
    }
    players.delete(id);
    version++;
  }
  function awakeWith(actor, hour = round.hours.get(actor)) {
    return [...round.hours.keys()].filter(id => id !== actor &&
      (round.hours.get(id) === hour || round.extraHours.get(id) === hour));
  }
  function recruitTargets() {
    const peers = awakeWith(round.thief);
    const candidates = peers.length ? peers : [...round.hours.keys()].filter(id => id !== round.thief);
    return candidates.filter(id => !round.accomplices.has(id));
  }
  function canInspect(actor) {
    if (round.guards.has(actor) || round.extraHours.has(actor) || actor === round.thief || round.readers.has(actor)) return false;
    return round.hours.size > 1 && round.hours.get(actor) === round.hour &&
      !round.inspections.has(actor) && awakeWith(actor).length === 0;
  }
  function canRecruit(actor) {
    return round.hours.size > 1 && actor === round.thief && round.stolen &&
      round.accomplices.size < round.accompliceLimit && round.hours.get(actor) === round.hour && recruitTargets().length > 0;
  }
  function command(actor, request) {
    const time = tick();
    const voting = request.action === 'vote' && round?.voteEnd && !round.result;
    requireRound(matchesRound(request, roundId, version, voting ? round.voteVersion : undefined), 'สถานะห้องเปลี่ยนแล้ว', 409);
    requireRound(!round?.result || request.action==='reset','จบรอบแล้ว');
    if (request.action === 'start') {
      requireRound(actor === -1 && !round, 'เฉพาะจอกลางในห้องรอ');
      requireRound(players.size >= mouse.minPlayers, 'ต้องมีผู้เล่นอย่างน้อย '+mouse.minPlayers+' คน', 400);
      const ids = [...players.keys()];
      const seconds = request.hourSeconds === undefined ? mouse.durations[0] : request.hourSeconds;
      requireRound(mouse.durations.includes(seconds), 'เวลาแต่ละช่วงไม่ถูกต้อง', 400);
      const voteSeconds = request.voteSeconds === undefined ? mouse.defaultVoteSeconds : request.voteSeconds;
      requireRound(mouse.voteDurations.includes(voteSeconds), 'เวลาโหวตไม่ถูกต้อง', 400);
      const withLetter = request.withLetter === undefined ? true : request.withLetter;
      requireRound(typeof withLetter === 'boolean', 'ตัวเลือกจดหมายไม่ถูกต้อง', 400);
      const readerCount = request.readerCount === undefined ? Number(withLetter) : request.readerCount;
      const sleepyCount = request.sleepyCount === undefined ? Number(ids.length >= 7) : request.sleepyCount;
      const guardCount = request.guardCount === undefined ? 0 : request.guardCount;
      requireRound([readerCount,sleepyCount,guardCount].every(n => Number.isInteger(n) && n >= 0) &&
        readerCount + sleepyCount + guardCount <= ids.length - 1, 'จำนวนบทบาทต้องพอดีกับผู้เล่นและเหลือที่ให้หนูขโมย 1 คน', 400);
      const accompliceLimit = request.accompliceLimit === undefined ? 1 : request.accompliceLimit;
      requireRound(Number.isInteger(accompliceLimit) && accompliceLimit >= 0 && accompliceLimit < ids.length, 'จำนวนลูกสมุนไม่ถูกต้อง', 400);
      round = {voteSeconds, hourLength:seconds * 1000, start:null, hour:0, hours:new Map(ids.map(id => [id, 1 + pick(6)])),
        guards:new Map(), readers:new Set(), letters:new Map(), extraHours:new Map(), inspections:new Map(), accomplices:new Set(), accompliceLimit, legacyRecruit:request.accompliceLimit === undefined};
      const drawPlayer = () => ids.splice(pick(ids.length),1)[0];
      for (let i = 0; i < readerCount; i++) round.readers.add(drawPlayer());
      round.thief = drawPlayer();
      for (let i = 0; i < sleepyCount; i++) {
        const id = drawPlayer();
        const first = round.hours.get(id);
        const second = 1 + pick(5);
        round.extraHours.set(id, second >= first ? second + 1 : second);
      }
      for (let i = 0; i < guardCount; i++) round.guards.set(drawPlayer(),null);
      round.stolen = false;
      round.votes = new Map();
      roundId++;
    } else if (request.action === 'watch') {
      requireRound(round?.start === null && round.guards.get(actor) === null, 'ให้หนูยามเลือกก่อนนอนเพียงครั้งเดียว');
      requireRound(actor !== request.targetId && round.hours.has(request.targetId), 'เลือกเพื่อนในรอบนี้', 400);
      round.guards.set(actor,{target:request.targetId, name:players.get(request.targetId), observed:false, shared:false});
    } else if (request.action === 'startNight') {
      requireRound(actor === -1 && round?.start === null, 'ให้จอกลางเริ่มหลังดูการ์ด');
      round.start = time + 4000;
    } else if (request.action === 'reset') {
      requireRound(actor === -1, 'เฉพาะจอกลาง');
      round = undefined;
    } else if (request.action === 'takeCheese') {
      requireRound(round && actor === round.thief && !round.stolen &&
        round.hours.get(actor) === round.hour, 'หยิบชีสไม่ได้');
      round.stolen = true;
    } else if (request.action === 'inspectHour' || request.action === 'recruit') {
      const inspect = request.action === 'inspectHour';
      requireRound(round && (inspect ? canInspect(actor) : canRecruit(actor)), 'ใช้สิทธิ์นี้ไม่ได้');
      requireRound(actor !== request.targetId && round.hours.has(request.targetId), 'เลือกเพื่อนในรอบนี้', 400);
      if (inspect) round.inspections.set(actor, request.targetId);
      else {
        requireRound(recruitTargets().includes(request.targetId), 'เลือกได้เฉพาะคนที่ตื่นพร้อมกัน');
        round.accomplices.add(request.targetId);
      }
    } else if (request.action === 'startVote') {
      requireRound(actor === -1 && round?.hour === 7 && !round.voteEnd && !round.result, 'เปิดโหวตไม่ได้');
      if (!round.stolen) finishVote();
      else {
        round.voteVersion = version + 1;
        round.voteEnd = time + round.voteSeconds * 1000;
      }
    } else if (request.action === 'vote') {
      requireRound(round?.voteEnd && !round.result && round.hours.has(actor) &&
        !round.votes.has(actor), 'ลงคะแนนไม่ได้');
      requireRound(actor !== request.targetId && round.hours.has(request.targetId), 'เลือกเพื่อนในรอบนี้', 400);
      round.votes.set(actor, request.targetId);
      if (round.votes.size === round.hours.size) finishVote();
    } else {
      requireRound(false, 'คำสั่งไม่ถูกต้อง', 400);
    }
    version++;
  }
  function state(actor,since) {
    const serverNow=tick();
    // Advance expired timers before considering an unchanged response.
    if(since===version)return {code,display:true,you:actor,version,serverNow,unchanged:true};
    const night = round && !round.result && round.hour >= 1 && round.hour <= 6;
    const view = {mode:'mouse', code, display:true, you:actor, version, roundId, serverNow,
      phase:round ? 'playing' : 'waiting', stage:round ? (night ? 'night' : 'morning') : null,
      hour:night ? round.hour : null, deadline:night ? round.start + round.hour * round.hourLength : null,
      players:[...players].map(([id,name]) => ({id,name,active:round?.hours.has(id) ?? false}))};
    if (round) {
      view.voteSeconds = round.voteSeconds;
      view.hourSeconds = round.hourLength / 1000;
      if (round.hour === 0) {
        view.stage = round.start === null ? 'preview' : 'sleep';
        view.deadline = round.start;
      }
      if (actor === -1 || !night) view.cheesePresent = !round.stolen;
      if (round.result) {
        view.deadline = null;
        view.phase = 'finished';
        view.stage = 'result';
        view.result = structuredClone(round.result);
      } else if (round.voteEnd) {
        view.stage = 'vote';
        view.deadline = round.voteEnd;
        view.castCount = round.votes.size;
        view.eligibleCount = round.hours.size;
      }
    }
    if (round?.hours.has(actor) && !round.result) {
      const hour = round.hours.get(actor);
      const isReader = round.readers.has(actor);
      const target = round.inspections.get(actor);
      const watch = round.guards.get(actor);
      view.private = {
        ...(round.guards.has(actor) ? {isGuard:true, watchedName:watch?.name ?? null} : {}),
        ...(watch && round.hour === 7 ? {sharedWake:watch.observed ? watch.shared : null} : {}),
        ...(round.extraHours.has(actor) ? {extraHour:round.extraHours.get(actor)} : {}),
        ...(canRecruit(actor) ? {recruitIds:recruitTargets()} : {}),
        isAccomplice:round.accomplices.has(actor),
        ...(round.accomplices.has(actor) && round.hour === 7 ? {thiefName:players.get(round.thief)} : {}),
        ...(actor === round.thief ? {recruitedIds:[...round.accomplices], accompliceLimit:round.accompliceLimit} : {}),
        recruited:actor === round.thief ? [...round.accomplices].find(id => players.has(id)) ?? null : null,
        canRecruit:canRecruit(actor), canInspect:canInspect(actor),
        inspection:target && players.has(target) && hour === round.hour ? {id:target,hour:round.hours.get(target)} : null,
        hour, isReader, isThief:actor === round.thief,
        canTake:actor === round.thief && hour === round.hour && !round.stolen,
        canVote:view.stage === 'vote' && !round.votes.has(actor),
        letter:round.letters.get(actor) ? [...round.letters.get(actor)] : null};
    }
    return view;
  }
  return {join, leave, command, state};
}
