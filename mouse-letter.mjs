import {randomInt} from 'node:crypto';

// Draw once at dawn, after the thief has finished recruiting.
export function drawSuspects({hours,reader,thief,accomplice,accomplices},pick=randomInt) {
  if (!hours.has(reader)) return null;
  const pool=[...hours.keys()].filter(id=>id!==reader && id!==thief && id!==accomplice && !accomplices?.has(id));
  // Removals can leave too few innocents. Never narrow the clue to one or two names.
  if (pool.length<2) return null;
  const draw=()=>pool.splice(pick(pool.length),1)[0];
  const suspects=[draw(),draw()];
  suspects.splice(pick(3),0,thief);
  return suspects;
}
