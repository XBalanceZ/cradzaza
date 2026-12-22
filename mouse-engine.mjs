import {randomInt} from 'node:crypto';
import {createMouseLetter} from './mouse-letter.mjs';

const hourLength = 10000;
function requireRound(condition, message, status = 403) {
  if (!condition) throw Object.assign(new Error(message), {status});
}

export function createMouseEngine({code, initialVersion = 1, now = Date.now, pick = randomInt}) {
  const players = new Map();
  let version = initialVersion, nextId = 1, roundId = 0, round;
  function finishVote() {
    const counts = Object.fromEntries([...round.hours.keys()].map(id => [id, 0]));
    for (const id of round.votes.values()) counts[id]++;
    const highest = Math.max(...Object.values(counts));
    const leaders = Object.keys(counts).filter(id => highest && counts[id] === highest);
    const caught = leaders.length === 1 && leaders[0] === round.thief;
    const thiefWon = round.stolen && !caught;
    const winners = [...round.hours.keys()].filter(id =>
      (id === round.thief || id === round.accomplice) === thiefWon);
    round.result = {counts, thief:round.thief, accomplice:round.accomplice, caught, stolen:round.stolen, winners};
  }
  function tick() {
    const time = now();
    if (round?.voteEnd && !round.result && time >= round.voteEnd) {
      finishVote();
      version++;
    }
    if (round && round.start !== null) {
      const hour = Math.min(7, 1 + Math.floor((time - round.start) / hourLength));
      if (hour > round.hour) {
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
  function leave(id) {
    if (round?.hours.has(id)) round = undefined;
    players.delete(id);
    version++;
  }
  function canInspect(actor) {
    return round.hours.size > 1 && round.hours.get(actor) === round.hour &&
      !round.inspections.has(actor) && [...round.hours.values()].filter(h => h === round.hour).length === 1;
  }
  function canRecruit(actor) {
    return round.hours.size > 1 && actor === round.thief && round.stolen &&
      !round.accomplice && round.hours.get(actor) === round.hour;
  }
  function command(actor, request) {
    const time = tick();
    requireRound(request.version === version && request.roundId === roundId, 'สถานะห้องเปลี่ยนแล้ว', 409);
    if (request.action === 'start') {
      requireRound(actor === -1 && !round, 'เฉพาะจอกลางในห้องรอ');
      requireRound(players.size > 0, 'รอผู้เล่น', 400);
      const ids = [...players.keys()];
      round = {start:null, hour:0, hours:new Map(ids.map(id => [id, 1 + pick(6)])),
        mail:createMouseLetter(ids, pick), sent:false, inspections:new Map(), accomplice:null};
      const candidates = ids.filter(id => !round.mail.isAuthor(id));
      round.thief = candidates[pick(candidates.length)];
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
      else round.accomplice = request.targetId;
    } else if (request.action === 'startVote') {
      requireRound(actor === -1 && round?.hour === 7 && !round.voteEnd && !round.result, 'เปิดโหวตไม่ได้');
      if (!round.stolen) finishVote();
      else round.voteEnd = time + 30000;
    } else if (request.action === 'vote') {
      requireRound(round?.voteEnd && !round.result && round.hours.has(actor) &&
        !round.votes.has(actor), 'ลงคะแนนไม่ได้');
      requireRound(actor !== request.targetId && round.hours.has(request.targetId), 'เลือกเพื่อนในรอบนี้', 400);
      round.votes.set(actor, request.targetId);
      if (round.votes.size === round.hours.size) finishVote();
    } else if (request.action === 'sendLetter') {
      requireRound(round && round.hours.get(actor) === round.hour, 'ส่งได้เฉพาะช่วงที่ตื่น');
      requireRound(round.mail.send(actor, request.recipient, request.text, true), 'ส่งจดหมายไม่ได้');
      round.sent = true;
    } else {
      requireRound(false, 'คำสั่งไม่ถูกต้อง', 400);
    }
    version++;
  }
  function state(actor) {
    const serverNow = tick();
    const night = round && round.hour >= 1 && round.hour <= 6;
    const view = {mode:'mouse', code, display:true, you:actor, version, roundId, serverNow,
      phase:round ? 'playing' : 'waiting', stage:round ? (night ? 'night' : 'morning') : null,
      hour:night ? round.hour : null, deadline:night ? round.start + round.hour * hourLength : null,
      players:[...players].map(([id,name]) => ({id,name,active:round?.hours.has(id) ?? false}))};
    if (round) {
      if (round.hour === 0) {
        view.stage = round.start === null ? 'preview' : 'sleep';
        view.deadline = round.start;
      }
      if (actor === -1 || !night) view.cheesePresent = !round.stolen;
      if (round.result) {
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
    if (round?.hours.has(actor)) {
      const hour = round.hours.get(actor);
      const isAuthor = round.mail.isAuthor(actor);
      const target = round.inspections.get(actor);
      view.private = {
        isAccomplice:actor === round.accomplice,
        recruited:actor === round.thief ? round.accomplice : null,
        canRecruit:canRecruit(actor), canInspect:canInspect(actor),
        inspection:target && hour === round.hour ? {id:target,hour:round.hours.get(target)} : null,
        hour, isAuthor, sent:isAuthor && round.sent, isThief:actor === round.thief,
        canTake:actor === round.thief && hour === round.hour && !round.stolen,
        canVote:view.stage === 'vote' && !round.votes.has(actor), canSend:isAuthor && !round.sent && hour === round.hour,
        letter:round.mail.read(actor, !night)};
    }
    return view;
  }
  return {join, leave, command, state};
}
