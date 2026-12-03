// Storage: one Upstash Redis database (free tier), reached over its REST API.
// Vercel's Upstash integration sets KV_REST_API_URL / KV_REST_API_TOKEN;
// a direct Upstash setup uses UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN. Either works.
//
// Keys
//   rr:training               hash  id -> graded clip (shared training lessons)
//   rr:refs                   hash  refId -> { id, name, created }
//   rr:games:<refId>          hash  gameId -> game
//   rr:clips:<refId>:<gameId> hash  clipId -> saved call
//   rr:frames:<clipId>        string JSON array of small replay frames
import seed from './seed-training.js';

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const KEY = 'rr:training';

export const storeReady = () => Boolean(URL_ && TOKEN);

export async function redis(cmd) {
  if (!storeReady()) throw new Error('Storage is not set up yet (see README, step 4).');
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  const j = await r.json();
  if (j.error) throw new Error('Storage error: ' + j.error);
  return j.result;
}

// Several commands in one round trip.
export async function redisPipe(cmds) {
  if (!cmds.length) return [];
  if (!storeReady()) throw new Error('Storage is not set up yet (see README, step 4).');
  const r = await fetch(URL_.replace(/\/$/, '') + '/pipeline', {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify(cmds),
  });
  const j = await r.json();
  if (!Array.isArray(j)) throw new Error('Storage error: ' + (j.error || 'bad reply'));
  return j.map(x => {
    if (x.error) throw new Error('Storage error: ' + x.error);
    return x.result;
  });
}

// HGETALL reply is a flat [field, value, field, value, ...] list of JSON strings.
export function parseHash(flat) {
  const out = [];
  for (let i = 0; i < (flat || []).length; i += 2) {
    try { out.push(JSON.parse(flat[i + 1])); } catch { /* skip bad row */ }
  }
  return out;
}

/* ---------- training ---------- */
export async function allRows() {
  const flat = (await redis(['HGETALL', KEY])) || [];
  if (flat.length === 0) {
    // First run: load the examples graded before the move.
    for (const row of seed) await redis(['HSET', KEY, row.id, JSON.stringify(row)]);
    return seed.slice();
  }
  return parseHash(flat);
}
export async function getRow(id) {
  const v = await redis(['HGET', KEY, id]);
  return v ? JSON.parse(v) : null;
}
export async function putRow(row) { await redis(['HSET', KEY, row.id, JSON.stringify(row)]); }
export async function deleteRow(id) { await redis(['HDEL', KEY, id]); }
