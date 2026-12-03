// Refs -> schedule -> game -> calls.
//   GET    /api/data?type=all                          -> { refs, games: {refId: [game]}, counts: {"refId:gameId": n} }
//   GET    /api/data?type=clips&ref=R&game=G           -> { clips }   (without replay frames)
//   GET    /api/data?type=frames&id=C                  -> { frames }
//   POST   /api/data {type:'ref', name}                -> { id }
//   POST   /api/data {type:'game', ref, id?, t1, t2, s1, s2, date, time, level, loc} -> { id }
//   POST   /api/data {type:'clip', ref, game, call, ctype, why, rule, confidence, moment, thumb, name, frames} -> { id }
//   DELETE /api/data?type=ref&id=R | type=game&ref=R&id=G | type=clip&ref=R&game=G&id=C
// Adding is open to everyone. If COACH_CODE is set, deleting needs the header x-coach-code to match.
import { redis, redisPipe, parseHash } from '../lib/store.js';

const CALLS = ['foul', 'offensive_foul', 'travel', 'no_foul', 'good_no_call'];
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const okId = v => typeof v === 'string' && /^[a-z0-9]{4,40}$/i.test(v);
const newId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const num = v => (v === null || v === '' || v === undefined || !Number.isFinite(Number(v)) ? null : Math.max(0, Math.min(300, Math.round(Number(v)))));
const img = (v, n) => { const s = str(v, n); return s.startsWith('data:image/jpeg') ? s : ''; };

async function all() {
  const refs = parseHash(await redis(['HGETALL', 'rr:refs']));
  const gameHashes = await redisPipe(refs.map(r => ['HGETALL', 'rr:games:' + r.id]));
  const games = {};
  const countCmds = [], countKeys = [];
  refs.forEach((r, i) => {
    games[r.id] = parseHash(gameHashes[i]);
    for (const g of games[r.id]) { countCmds.push(['HLEN', `rr:clips:${r.id}:${g.id}`]); countKeys.push(`${r.id}:${g.id}`); }
  });
  const lens = await redisPipe(countCmds);
  const counts = {};
  countKeys.forEach((k, i) => { counts[k] = Number(lens[i]) || 0; });
  return { refs, games, counts };
}

export default async function handler(req, res) {
  try {
    const q = req.query || {};

    if (req.method === 'GET') {
      if (q.type === 'all') return res.status(200).json(await all());
      if (q.type === 'clips') {
        if (!okId(q.ref) || !okId(q.game)) return res.status(400).json({ error: 'Bad folder.' });
        return res.status(200).json({ clips: parseHash(await redis(['HGETALL', `rr:clips:${q.ref}:${q.game}`])) });
      }
      if (q.type === 'frames') {
        if (!okId(q.id)) return res.status(400).json({ error: 'Bad id.' });
        const v = await redis(['GET', 'rr:frames:' + q.id]);
        return res.status(200).json({ frames: v ? JSON.parse(v) : [] });
      }
      return res.status(400).json({ error: 'Unknown request.' });
    }

    if (req.method === 'POST') {
      const b = req.body || {};
      if (b.type === 'ref') {
        const name = str(b.name, 40).trim();
        if (!name) return res.status(400).json({ error: 'Enter a name.' });
        const id = newId('r');
        await redis(['HSET', 'rr:refs', id, JSON.stringify({ id, name, created: Date.now() })]);
        return res.status(200).json({ id });
      }
      if (b.type === 'game') {
        if (!okId(b.ref) || !(await redis(['HEXISTS', 'rr:refs', b.ref]))) return res.status(400).json({ error: 'That ref folder no longer exists.' });
        const id = okId(b.id) ? b.id : newId('g');
        const old = await redis(['HGET', 'rr:games:' + b.ref, id]);
        const g = {
          id, t1: str(b.t1, 30).trim(), t2: str(b.t2, 30).trim(), date: str(b.date, 10), time: str(b.time, 5),
          level: str(b.level, 40), loc: str(b.loc, 60), s1: num(b.s1), s2: num(b.s2),
          created: old ? JSON.parse(old).created : Date.now(),
        };
        if (!g.t1 || !g.t2 || !/^\d{4}-\d{2}-\d{2}$/.test(g.date)) return res.status(400).json({ error: 'Add both teams and a date.' });
        if ((g.s1 === null) !== (g.s2 === null)) { g.s1 = null; g.s2 = null; }
        await redis(['HSET', 'rr:games:' + b.ref, id, JSON.stringify(g)]);
        return res.status(200).json({ id });
      }
      if (b.type === 'clip') {
        if (!okId(b.ref) || !okId(b.game) || !(await redis(['HEXISTS', 'rr:games:' + b.ref, b.game]))) return res.status(400).json({ error: 'That game folder no longer exists.' });
        const id = newId('c');
        const clip = {
          id, at: Date.now(), call: CALLS.includes(b.call) ? b.call : null, ctype: str(b.ctype, 60), why: str(b.why, 600),
          rule: str(b.rule, 80), confidence: str(b.confidence, 10), moment: Number.isFinite(b.moment) ? b.moment : null,
          thumb: img(b.thumb, 40000), name: str(b.name, 80),
        };
        const frames = (Array.isArray(b.frames) ? b.frames.slice(0, 16) : [])
          .map(f => ({ t: Number(f?.t) || 0, d: img(f?.d, 60000) })).filter(f => f.d);
        await redisPipe([
          ['HSET', `rr:clips:${b.ref}:${b.game}`, id, JSON.stringify(clip)],
          ['SET', 'rr:frames:' + id, JSON.stringify(frames)],
        ]);
        return res.status(200).json({ id });
      }
      return res.status(400).json({ error: 'Unknown request.' });
    }

    if (req.method === 'DELETE') {
      const need = process.env.COACH_CODE;
      if (need && req.headers['x-coach-code'] !== need) return res.status(401).json({ error: 'Wrong coach code.' });
      const clipIds = async (rid, gid) => parseHash(await redis(['HGETALL', `rr:clips:${rid}:${gid}`])).map(c => c.id);
      if (q.type === 'clip') {
        if (!okId(q.ref) || !okId(q.game) || !okId(q.id)) return res.status(400).json({ error: 'Bad id.' });
        await redisPipe([['HDEL', `rr:clips:${q.ref}:${q.game}`, q.id], ['DEL', 'rr:frames:' + q.id]]);
        return res.status(200).json({ ok: true });
      }
      if (q.type === 'game') {
        if (!okId(q.ref) || !okId(q.id)) return res.status(400).json({ error: 'Bad id.' });
        const ids = await clipIds(q.ref, q.id);
        await redisPipe([...ids.map(c => ['DEL', 'rr:frames:' + c]), ['DEL', `rr:clips:${q.ref}:${q.id}`], ['HDEL', 'rr:games:' + q.ref, q.id]]);
        return res.status(200).json({ ok: true });
      }
      if (q.type === 'ref') {
        if (!okId(q.id)) return res.status(400).json({ error: 'Bad id.' });
        const games = parseHash(await redis(['HGETALL', 'rr:games:' + q.id]));
        const cmds = [];
        for (const g of games) {
          for (const c of await clipIds(q.id, g.id)) cmds.push(['DEL', 'rr:frames:' + c]);
          cmds.push(['DEL', `rr:clips:${q.id}:${g.id}`]);
        }
        cmds.push(['DEL', 'rr:games:' + q.id], ['HDEL', 'rr:refs', q.id]);
        await redisPipe(cmds);
        return res.status(200).json({ ok: true });
      }
      return res.status(400).json({ error: 'Unknown request.' });
    }

    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
