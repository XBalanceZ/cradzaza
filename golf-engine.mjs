import {matchesRound} from './round-version.mjs';
import golf from './games/golf.js';

function requireGolf(condition, message, status = 403) {
  if (!condition) throw Object.assign(new Error(message), {status});
}

function round4(n) {
  return Math.round(n * 10000) / 10000;
}

const validCourses = new Set([...golf.courses.map(c => c.id), 'full9']);
const validWinds = new Set(golf.windModes.map(w => w.id));
const validOrders = new Set(golf.turnOrders.map(o => o.id));

export function createGolfEngine({code, initialVersion = 1}) {
  const players = new Map();
  let version = initialVersion;
  let nextId = 1;
  let roundId = 0;
  let round = null;

  function setupHole(index) {
    const holeId = round.holeIds[index];
    const hole = golf.holeMap[holeId];
    round.holeIndex = index;
    round.holeId = holeId;
    round.wind = golf.resolveWind(hole, round.windMode);
    round.stage = 'aiming';
    round.lastShot = null;
    round.holeState = new Map();
    for (const id of round.teeOrder) {
      round.holeState.set(id, {
        ball: {x: hole.tee.x, z: hole.tee.z},
        strokes: 0,
        holed: false,
        maxed: false
      });
    }
    round.turnId = round.teeOrder[0] ?? null;
  }

  function pickNextTurn(justShotId) {
    const hole = golf.holeMap[round.holeId];
    const unfinished = round.teeOrder.filter(id => {
      const st = round.holeState.get(id);
      return st && !st.holed;
    });
    if (!unfinished.length) {
      round.turnId = null;
      return;
    }
    if (round.turnOrder === 'round') {
      const idx = round.teeOrder.indexOf(justShotId);
      for (let step = 1; step <= round.teeOrder.length; step++) {
        const cand = round.teeOrder[(idx + step) % round.teeOrder.length];
        if (unfinished.includes(cand)) {
          round.turnId = cand;
          return;
        }
      }
      round.turnId = unfinished[0];
      return;
    }
    // Standard USGA order: everyone tees off in honors order first, then furthest from the hole plays next.
    const notTeed = unfinished.find(id => round.holeState.get(id).strokes === 0);
    if (notTeed) {
      round.turnId = notTeed;
      return;
    }
    let bestId = unfinished[0];
    let bestDist = -1;
    for (const id of unfinished) {
      const d = golf.distanceToCup(hole, round.holeState.get(id).ball);
      if (d > bestDist + 0.01) {
        bestDist = d;
        bestId = id;
      }
    }
    round.turnId = bestId;
  }

  function finishHole() {
    const hole = golf.holeMap[round.holeId];
    const holeScores = {};
    for (const id of round.roster) {
      const st = round.holeState.get(id);
      const strokes = st ? st.strokes : hole.maxStrokes;
      holeScores[id] = strokes;
      const list = round.scores.get(id);
      list.push({holeId: hole.id, par: hole.par, strokes, diff: strokes - hole.par, maxed: !!st?.maxed});
      round.totals.set(id, (round.totals.get(id) || 0) + strokes);
    }
    round.completedPar += hole.par;
    round.turnId = null;

    // Honors for next hole: lowest score on the completed hole tees off first; ties keep previous tee order.
    const prevOrder = [...round.teeOrder];
    round.nextTeeOrder = [...round.roster].sort((a, b) => {
      const sa = holeScores[a] ?? 99;
      const sb = holeScores[b] ?? 99;
      if (sa !== sb) return sa - sb;
      return prevOrder.indexOf(a) - prevOrder.indexOf(b);
    });

    if (round.holeIndex + 1 >= round.holeIds.length) {
      round.stage = 'finished';
    } else {
      round.stage = 'holeEnd';
    }
  }

  function join(name) {
    const id = 'p' + nextId++;
    const color = golf.playerColors[(nextId - 2) % golf.playerColors.length];
    players.set(id, {id, name, color});
    version++;
    return id;
  }

  function leave(id) {
    if (!players.has(id)) return;
    players.delete(id);
    if (round) {
      const idx = round.roster.indexOf(id);
      if (idx >= 0) {
        round.roster.splice(idx, 1);
        round.teeOrder = round.teeOrder.filter(x => x !== id);
        if (round.nextTeeOrder) round.nextTeeOrder = round.nextTeeOrder.filter(x => x !== id);
        round.holeState.delete(id);
        round.scores.delete(id);
        round.totals.delete(id);
        if (!round.roster.length) {
          round = null;
        } else if (round.stage === 'aiming') {
          const allDone = round.roster.every(pid => round.holeState.get(pid)?.holed);
          if (allDone) finishHole();
          else if (round.turnId === id) pickNextTurn(id);
        }
      }
    }
    version++;
  }

  function command(actor, request) {
    requireGolf(matchesRound(request, roundId, version), 'สถานะห้องเปลี่ยนแล้ว', 409);
    const {action} = request;

    if (action === 'reset') {
      requireGolf(actor === -1, 'เฉพาะจอกลางหรือผู้คุมจอกลาง');
      round = null;
      version++;
      return;
    }

    if (action === 'start') {
      requireGolf(actor === -1, 'เฉพาะจอกลางหรือผู้คุมจอกลาง');
      requireGolf(!round || round.stage === 'finished', 'เกมกำลังดำเนินอยู่', 400);
      requireGolf(players.size >= golf.minPlayers, 'ต้องมีผู้เล่นอย่างน้อย ' + golf.minPlayers + ' คน', 400);

      const courseId = request.courseId ?? 'beginner';
      const holeId = request.holeId ?? 'h1';
      const windMode = request.windMode ?? 'auto';
      const turnOrder = request.turnOrder ?? 'furthest';

      requireGolf(validCourses.has(courseId), 'คอร์สกอล์ฟไม่ถูกต้อง', 400);
      requireGolf(!!golf.holeMap[holeId], 'หลุมกอล์ฟไม่ถูกต้อง', 400);
      requireGolf(validWinds.has(windMode), 'โหมดลมไม่ถูกต้อง', 400);
      requireGolf(validOrders.has(turnOrder), 'รูปแบบลำดับคิวไม่ถูกต้อง', 400);

      const holeIds = golf.getCourseHoles(courseId, holeId);
      const roster = [...players.keys()];
      roundId++;
      round = {
        courseId,
        singleHoleId: holeId,
        windMode,
        turnOrder,
        holeIds,
        holeIndex: 0,
        holeId: holeIds[0],
        wind: {speed: 0, angle: 0},
        stage: 'aiming',
        roster,
        teeOrder: [...roster],
        nextTeeOrder: [...roster],
        holeState: new Map(),
        scores: new Map(roster.map(id => [id, []])),
        totals: new Map(roster.map(id => [id, 0])),
        completedPar: 0,
        shotSeq: 0,
        lastShot: null,
        turnId: null
      };
      setupHole(0);
      version++;
      return;
    }

    if (action === 'golfShoot') {
      requireGolf(round && round.stage === 'aiming', 'ยังไม่พร้อมตีลูก', 400);
      requireGolf(actor === round.turnId, 'ยังไม่ถึงตาคุณ', 403);

      const angle = Number(request.angle);
      const power = Number(request.power);
      const shotType = request.shotType;
      const rawTime = request.shotTime === undefined ? 0 : Number(request.shotTime);

      requireGolf(Number.isFinite(angle) && Math.abs(angle) <= 1000, 'มุมเล็งไม่ถูกต้อง', 400);
      requireGolf(Number.isFinite(power) && power >= 0.05 && power <= 1, 'ความแรงต้องอยู่ระหว่าง 5%–100%', 400);
      requireGolf(shotType === undefined || shotType === 'loft' || shotType === 'putt', 'ประเภทการตีไม่ถูกต้อง', 400);
      requireGolf(Number.isFinite(rawTime) && rawTime >= 0 && rawTime <= 100000, 'เวลาช็อตไม่ถูกต้อง', 400);

      const shotTime = Math.round((rawTime % 3600) * 1000) / 1000;
      const hole = golf.holeMap[round.holeId];
      const st = round.holeState.get(actor);
      const sim = golf.simulateShot(hole, st.ball, angle, power, round.wind, shotType, shotTime);

      st.strokes += 1 + sim.penalty;
      let maxed = false;
      if (sim.outcome === 'holed') {
        st.holed = true;
        st.ball = sim.endPos;
      } else if (st.strokes >= hole.maxStrokes) {
        st.strokes = hole.maxStrokes;
        st.holed = true;
        st.maxed = true;
        maxed = true;
        st.ball = sim.endPos;
      } else {
        st.ball = sim.endPos;
      }

      round.lastShot = {
        seq: ++round.shotSeq,
        holeId: hole.id,
        holeIndex: round.holeIndex,
        actorId: actor,
        actorName: players.get(actor)?.name ?? actor,
        startPos: sim.startPos,
        endPos: sim.endPos,
        impactPos: sim.impactPos,
        angle: round4(angle),
        power: round4(power),
        shotType: sim.shotType,
        shotTime,
        wind: round.wind,
        outcome: sim.outcome,
        penalty: sim.penalty,
        surface: sim.surface,
        strokes: st.strokes,
        maxed,
        label: st.holed ? golf.scoreName(st.strokes, hole.par) : null
      };

      const allDone = round.roster.every(id => round.holeState.get(id)?.holed);
      if (allDone) finishHole();
      else pickNextTurn(actor);

      version++;
      return;
    }

    if (action === 'golfNextHole') {
      requireGolf(actor === -1, 'เฉพาะจอกลางหรือผู้คุมจอกลาง', 403);
      requireGolf(round && round.stage === 'holeEnd', 'ยังไม่จบหลุมปัจจุบัน', 400);
      round.teeOrder = [...round.nextTeeOrder];
      setupHole(round.holeIndex + 1);
      version++;
      return;
    }

    requireGolf(false, 'คำสั่งไม่ถูกต้อง', 400);
  }

  function state(actor, since) {
    requireGolf(actor === -1 || players.has(actor), 'ห้องหมดอายุหรือไม่มีสิทธิ์เข้าห้อง', 403);
    if (since === version) {
      return {unchanged: true, code, version, you: actor, display: true};
    }

    const phase = !round ? 'waiting' : round.stage === 'finished' ? 'finished' : 'playing';
    const playerList = [...players.values()].map(p => {
      const active = !!round && round.roster.includes(p.id);
      const st = active ? round.holeState.get(p.id) : null;
      return {
        id: p.id,
        name: p.name,
        color: p.color,
        active,
        ball: st ? {...st.ball} : null,
        strokes: st ? st.strokes : 0,
        holed: st ? st.holed : false,
        maxed: st ? !!st.maxed : false,
        scores: active ? round.scores.get(p.id).map(s => ({...s})) : [],
        total: active ? round.totals.get(p.id) || 0 : 0
      };
    });

    const base = {
      code,
      mode: 'golf',
      display: true,
      version,
      roundId,
      phase,
      stage: round ? round.stage : 'waiting',
      you: actor,
      names: playerList.map(p => p.name),
      players: playerList
    };

    if (!round) return base;

    const totalPar = round.holeIds.reduce((sum, id) => sum + golf.holeMap[id].par, 0);
    return {
      ...base,
      courseId: round.courseId,
      singleHoleId: round.singleHoleId,
      windMode: round.windMode,
      turnOrder: round.turnOrder,
      holeIds: [...round.holeIds],
      holeIndex: round.holeIndex,
      holeId: round.holeId,
      wind: {...round.wind},
      turnId: round.turnId,
      completedPar: round.completedPar,
      totalPar,
      lastShot: round.lastShot ? {...round.lastShot} : null
    };
  }

  return {join, leave, command, state};
}
