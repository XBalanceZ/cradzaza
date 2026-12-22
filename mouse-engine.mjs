import {randomInt} from 'node:crypto';
import {createMouseLetter} from './mouse-letter.mjs';

const hourLength = 10000;
function requireRound(condition, message, status = 403) {
  if (!condition) throw Object.assign(new Error(message), {status});
}

export function createMouseEngine({code, initialVersion = 1, now = Date.now, pick = randomInt}) {
  const players = new Map();
  let version = initialVersion, nextId = 1, roundId = 0, round;
  function tick() {
    const time = now();
    if (round) {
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
  function command(actor, request) {
    const time = tick();
    requireRound(request.version === version && request.roundId === roundId, 'สถานะห้องเปลี่ยนแล้ว', 409);
    if (request.action === 'start') {
      requireRound(actor === -1 && !round, 'เฉพาะจอกลางในห้องรอ');
      requireRound(players.size > 0, 'รอผู้เล่น', 400);
      const ids = [...players.keys()];
      round = {start:time, hour:1, hours:new Map(ids.map(id => [id, 1 + pick(6)])),
        mail:createMouseLetter(ids, pick), sent:false};
      roundId++;
    } else if (request.action === 'reset') {
      requireRound(actor === -1, 'เฉพาะจอกลาง');
      round = undefined;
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
    const night = round && round.hour <= 6;
    const view = {mode:'mouse', code, display:true, you:actor, version, roundId, serverNow,
      phase:round ? 'playing' : 'waiting', stage:round ? (night ? 'night' : 'morning') : null,
      hour:night ? round.hour : null, deadline:night ? round.start + round.hour * hourLength : null,
      players:[...players].map(([id,name]) => ({id,name,active:round?.hours.has(id) ?? false}))};
    if (round?.hours.has(actor)) {
      const hour = round.hours.get(actor);
      const isAuthor = round.mail.isAuthor(actor);
      view.private = {hour, isAuthor, canSend:isAuthor && !round.sent && hour === round.hour,
        letter:round.mail.read(actor, !night)};
    }
    return view;
  }
  return {join, leave, command, state};
}
