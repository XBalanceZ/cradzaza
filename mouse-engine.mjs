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
      (id === round.thief || id === round.accomplice) === thiefWon);
    round.result = {counts, removed, thiefName:players.get(round.thief), accompliceName:players.get(round.accomplice), thief:round.thief, accomplice:round.accomplice, caught, stolen:round.stolen, winners};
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
        const theftHour = round.hours.get(round.thief);
        if (!round.accomplice && round.hour <= theftHour && hour >= theftHour) {
          const peers = awakeWith(round.thief);
          if (peers.length === 1) round.accomplice = peers[0];
          else if (round.stolen && hour > theftHour && peers.length > 1) {
            round.accomplice = peers[pick(peers.length)];
          }
        }
        if (hour === 7 && round.reader) {
          round.letter = drawSuspects(round,pick)?.map(id => players.get(id)) ?? null;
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
  function awakeWith(actor) {
    const hour = round.hours.get(actor);
    return [...round.hours.keys()].filter(id => id !== actor &&
      (round.hours.get(id) === hour || (id === round.sleepy && round.extraHour === hour)));
  }
  function recruitTargets() {
    const peers = awakeWith(round.thief);
    return peers.length ? peers : [...round.hours.keys()].filter(id => id !== round.thief);
  }
  function canInspect(actor) {
    if (actor === round.sleepy || actor === round.thief || actor === round.reader) return false;
    return round.hours.size > 1 && round.hours.get(actor) === round.hour &&
      !round.inspections.has(actor) && awakeWith(actor).length === 0;
  }
  function canRecruit(actor) {
    return round.hours.size > 1 && actor === round.thief && round.stolen &&
      !round.accomplice && round.hours.get(actor) === round.hour;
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
      round = {voteSeconds, hourLength:seconds * 1000, start:null, hour:0, hours:new Map(ids.map(id => [id, 1 + pick(6)])),
        reader:withLetter && ids.length >= 5 ? ids[pick(ids.length)] : null, inspections:new Map(), accomplice:null};
      const candidates = ids.filter(id => id !== round.reader);
      round.thief = candidates[pick(candidates.length)];
      if (ids.length >= 7) {
        const eligible = candidates.filter(id => id !== round.thief);
        round.sleepy = eligible[pick(eligible.length)];
        const first = round.hours.get(round.sleepy);
        const second = 1 + pick(5);
        round.extraHour = second >= first ? second + 1 : second;
      }
      round.stolen = false;
      round.votes = new Map();
      roundId++;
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
        round.accomplice = request.targetId;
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
      const isReader = actor === round.reader;
      const target = round.inspections.get(actor);
      view.private = {
        ...(actor === round.sleepy ? {extraHour:round.extraHour} : {}),
        ...(canRecruit(actor) ? {recruitIds:recruitTargets()} : {}),
        isAccomplice:actor === round.accomplice,
        ...(actor === round.accomplice && round.hour === 7 ? {thiefName:players.get(round.thief)} : {}),
        recruited:actor === round.thief && players.has(round.accomplice) ? round.accomplice : null,
        canRecruit:canRecruit(actor), canInspect:canInspect(actor),
        inspection:target && players.has(target) && hour === round.hour ? {id:target,hour:round.hours.get(target)} : null,
        hour, isReader, isThief:actor === round.thief,
        canTake:actor === round.thief && hour === round.hour && !round.stolen,
        canVote:view.stage === 'vote' && !round.votes.has(actor),
        letter:isReader && round.letter ? [...round.letter] : null};
    }
    return view;
  }
  return {join, leave, command, state};
}
