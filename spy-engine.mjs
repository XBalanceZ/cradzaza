import { matchesRound } from './round-version.mjs';
import { randomInt } from 'node:crypto';
import spy from './games/spy.js';

export const spyAliases = Object.freeze([
  'สายลับหนองกี่', 'สายลับกระโทก', 'สายลับอุดร', 'สายลับท่าช้าง', 'สายลับด่านเกวียน',
  'สายลับหนองปรือ', 'สายลับเถิน', 'สายลับแดกหมา', 'สายลับA7', 'สายลับโพธิ์กลาง'
]);

function check(ok, status = 403) {
  if (!ok) throw Object.assign(new Error(status === 409 ? 'สถานะเปลี่ยนแล้ว' : 'คำสั่งไม่ถูกต้อง'), { status });
}

// The room adapter authenticates tokens and supplies the actor separately.
// Never take the actor or the display sentinel (-1) from a request body.
export function createSpyEngine({ code, initialVersion = 1, now = Date.now, pick = randomInt } = {}) {
  const members = new Map();
  const history = [];
  let phase = 'waiting';
  let nextId = 1, version = initialVersion, roundId = 0, round = null;

  function finish(reason) {
    const { spyId, locationId, roles, vote } = round;
    const civilians = reason === 'spyRemoved' || reason === 'caught' || reason === 'wrongGuess';
    const points = {};
    for (const id of roles.keys()) {
      let value = 0;
      if (civilians && id !== spyId) value = reason === 'caught' && id === vote?.accuserId ? 2 : 1;
      if (!civilians && id === spyId) value = reason === 'survived' ? 2 : 4;
      points[id] = value;
      members.get(id).score += value;
    }
    history.push({
      roundId, locationId, spyId,
      ...(!civilians ? { spyAlias: roles.get(spyId).alias } : {}),
      ...(reason === 'spyRemoved' ? { spyName: members.get(spyId).name } : {}), winner: civilians ? 'civilians' : 'spy', reason, points
    });
    round = null;
    phase = 'finished';
  }

  function cancel() {
    round = null;
    phase = 'waiting';
  }

  function startFinalVote(time) {
    Object.assign(round, {
      stage: 'finalVote', deadline: time + round.voteMinutes * 60000,
      askerId: null, answererId: null, blockedId: null,
      vote: { openedVersion: version + 1, ballots: new Map() }
    });
  }

  function discussing() {
    return round?.stage === 'asking' || round?.stage === 'answering';
  }

  function canAccuse(id) {
    return round?.roles.has(id) && discussing() && !round.accusedBy.has(id);
  }

  function canVote(id) {
    return ['voting', 'finalVote'].includes(round?.stage) && round.roles.has(id) &&
      !round.vote.ballots.has(id) &&
      (round.stage === 'finalVote' || id !== round.vote.targetId);
  }

  function resolveFinalVote() {
    const counts = new Map();
    for (const targetId of round.vote.ballots.values()) {
      if (targetId) counts.set(targetId, (counts.get(targetId) || 0) + 1);
    }
    const best = Math.max(0, ...counts.values());
    const leaders = [...counts].filter(([, count]) => count === best && count > 0);
    if (leaders.length !== 1) return finish('survived');
    const [targetId] = leaders[0];
    return finish(targetId === round.spyId ? 'caught' : 'wrongAccusation');
  }

  function resolveVote(time) {
    const { ballots, targetId, previous, remaining } = round.vote;
    if (ballots.size === round.roles.size - 1 && [...ballots.values()].every(value => value === true)) {
      return finish(targetId === round.spyId ? 'caught' : 'wrongAccusation');
    }
    round.vote = null;
    round.stage = previous;
    round.deadline = time + remaining;
  }

  function tick() {
    const time = now();
    // Anchor each transition to its deadline even after a long polling gap.
    while (round && round.deadline !== null && time >= round.deadline) {
      if (round.stage === 'voting') resolveVote(round.deadline);
      else if (round.stage === 'finalVote') resolveFinalVote();
      else startFinalVote(round.deadline);
      version++;
    }
    return time;
  }

  function join(name) {
    check(typeof name === 'string' && name.trim(), 400);
    tick();
    const id = 'p' + nextId++;
    members.set(id, { id, name: name.trim(), score: 0 });
    version++;
    return id;
  }

  function kick(id, time) {
    round.roles.delete(id);
    if (id === round.spyId) return finish('spyRemoved');
    if (round.roles.size === 1) return finish('survived');
    const vote = round.vote;
    if (vote) {
      vote.ballots.delete(id);
      for (const [v, target] of vote.ballots) if (target === id) vote.ballots.delete(v);
      if (round.stage === 'finalVote') {
        if (vote.ballots.size === round.roles.size) resolveFinalVote();
        return;
      }
      if (id === vote.accuserId || id === vote.targetId) {
        round.stage = vote.previous;
        round.deadline = time + vote.remaining;
        round.vote = null;
      } else if (vote.ballots.size === round.roles.size - 1) {
        resolveVote(time);
        if (!round) return;
      }
    }
    if (round.roles.size === 2 || round.blockedId === id) round.blockedId = null;
    if (round.askerId === id || round.answererId === id) {
      if (round.askerId === id) round.askerId = round.answererId ?? round.roles.keys().next().value;
      round.answererId = round.blockedId = null;
      if (round.vote) round.vote.previous = 'asking';
      else round.stage = 'asking';
    }
  }

  function leave(id, removed = false) {
    check(members.has(id));
    const time = tick();
    if (round?.roles.has(id)) {
      if (removed) kick(id, time);
      else cancel();
    }
    members.delete(id);
    version++;
  }

  function start(minutes = 8, voteMinutes = 0.5) {
    check(!round && members.size >= 3, 400);
    check(Number.isFinite(minutes) && minutes >= 0.5 && minutes <= 60, 400);
    check(Number.isFinite(voteMinutes) && voteMinutes >= 0.1 && voteMinutes <= 10, 400);
    const ids = [...members.keys()];
    const location = spy.locations[pick(spy.locations.length)];
    const spyId = ids[pick(ids.length)];
    const roles = new Map();
    const pool = [];
    for (const id of ids) {
      if (id === spyId) {
        roles.set(id, { role: 'spy', alias: spyAliases[pick(spyAliases.length)] });
        continue;
      }
      if (!pool.length) pool.push(...location.jobs);
      const [job] = pool.splice(pick(pool.length), 1);
      roles.set(id, { role: 'civilian', locationId: location.id, jobId: job.id, job: job.name });
    }
    round = {
      roles, spyId, locationId: location.id, stage: 'preview', minutes, voteMinutes,
      accusedBy: new Set(), vote: null,
      deadline: null, askerId: null,
      answererId: null, blockedId: null
    };
    phase = 'playing';
    roundId++;
  }

  function command(actor, request) {
    check(actor === -1 || members.has(actor));
    const time = tick();
    const ballot = (request.action === 'spyVote' && round?.stage === 'voting') ||
      (request.action === 'spyFinalVote' && round?.stage === 'finalVote');
    check(matchesRound(request, roundId, version, ballot ? round.vote.openedVersion : undefined), 409);
    const { action, targetId } = request;
    switch (action) {
      case 'start':
        check(actor === -1);
        start(request.durationMinutes, request.voteMinutes);
        break;
      case 'spyStartTimer':
        check(actor === -1 && round?.stage === 'preview');
        round.askerId = [...round.roles.keys()][pick(round.roles.size)];
        round.stage = 'asking';
        round.deadline = time + round.minutes * 60000;
        break;
      case 'spyAsk':
        check(round?.stage === 'asking' && actor === round.askerId);
        check(round.roles.has(targetId) && targetId !== actor && targetId !== round.blockedId);
        round.answererId = targetId;
        round.stage = 'answering';
        break;
      case 'spyAnswer':
        check(round?.stage === 'answering' && actor === round.answererId);
        round.blockedId = round.roles.size > 2 ? round.askerId : null;
        round.askerId = actor;
        round.answererId = null;
        round.stage = 'asking';
        break;
      case 'spyAccuse':
        check(canAccuse(actor) && actor !== targetId && round.roles.has(targetId));
        if (discussing()) round.accusedBy.add(actor);
        round.vote = {
          openedVersion: version + 1, accuserId: actor, targetId, ballots: new Map([[actor, true]]),
          previous: round.stage, remaining: round.deadline - time
        };
        round.stage = 'voting';
        round.deadline = time + 30000;
        break;
      case 'spyVote':
        check(round?.stage === 'voting' && canVote(actor));
        check(typeof request.agree === 'boolean' || request.agree === null, 400);
        round.vote.ballots.set(actor, request.agree);
        if (round.vote.ballots.size === round.roles.size - 1) resolveVote(time);
        break;
      case 'spyFinalVote':
        check(round?.stage === 'finalVote' && canVote(actor));
        check(Object.hasOwn(request, 'targetId') && (targetId === null || (round.roles.has(targetId) && targetId !== actor)), 400);
        round.vote.ballots.set(actor, targetId);
        if (round.vote.ballots.size === round.roles.size) resolveFinalVote();
        break;
      case 'spyGuess':
        check((discussing() || round?.stage === 'finalVote') && actor === round.spyId);
        check(spy.locations.some(location => location.id === request.locationId), 400);
        finish(request.locationId === round.locationId ? 'correctGuess' : 'wrongGuess');
        break;
      case 'spyCancel':
        check(actor === -1);
        cancel();
        break;
      default:
        check(false, 400);
    }
    version++;
  }

  function state(actor, since) {
    check(actor === -1 || members.has(actor));
    const serverNow = tick();
    // Advance expired timers before considering an unchanged response.
    if (since === version) return { code, display: true, you: actor, version, serverNow, unchanged: true };
    const role = round?.roles.get(actor);
    const vote = round?.vote;
    return {
      mode: 'spy', code, display: true, you: actor, version, roundId, serverNow,
      phase, stage: round?.stage ?? (phase === 'finished' ? 'revealed' : null),
      ...(round?.stage === 'preview' ? { durationMinutes: round.minutes, voteMinutes: round.voteMinutes } : {}),
      deadline: round?.deadline ?? null, askerId: round?.askerId ?? null,
      answererId: round?.answererId ?? null, blockedId: round?.blockedId ?? null,
      history: structuredClone(history),
      vote: vote ? (round.stage === 'finalVote' ? { castCount: vote.ballots.size, eligibleCount: round.roles.size } :
        {
          accuserId: vote.accuserId, targetId: vote.targetId,
          castCount: vote.ballots.size, eligibleCount: round.roles.size - 1
        }) : null,
      players: [...members.values()].map(({ id, name, score }) => ({
        id, name, score, active: round?.roles.has(id) ?? false
      })),
      locations: spy.locations.map(({ id, name }) => ({ id, name })),
      ...(role ? { private: { ...role, canAccuse: canAccuse(actor), canVote: canVote(actor) } } : {})
    };
  }

  return { join, leave, command, state };
}
