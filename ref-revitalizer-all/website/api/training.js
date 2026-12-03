// GET    /api/training          -> { rows }
// POST   /api/training  {row}   -> save or update one graded clip
// DELETE /api/training?id=...   -> remove one
// If COACH_CODE is set, saving and deleting need the header x-coach-code to match.
import { allRows, getRow, putRow, deleteRow } from '../lib/store.js';

const CALLS = ['foul', 'offensive_foul', 'travel', 'no_foul', 'good_no_call'];
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') return res.status(200).json({ rows: await allRows() });

    const need = process.env.COACH_CODE;
    if (need && req.headers['x-coach-code'] !== need) return res.status(401).json({ error: 'Wrong coach code.' });

    if (req.method === 'POST') {
      const b = req.body || {};
      const id = str(b.id, 40);
      if (!/^[a-z0-9]+$/i.test(id)) return res.status(400).json({ error: 'Bad id.' });
      const old = (await getRow(id)) || {};
      const row = { ...old, id };
      if (b.at !== undefined) row.at = Number(b.at) || Date.now();
      if (!row.at) row.at = Date.now();
      if (b.ai !== undefined) row.ai = CALLS.includes(b.ai) ? b.ai : 'none';
      if (b.correct !== undefined) row.correct = CALLS.includes(b.correct) ? b.correct : old.correct;
      if (b.type !== undefined) row.type = str(b.type, 60);
      if (b.why !== undefined) row.why = str(b.why, 600);
      if (b.note !== undefined) row.note = str(b.note, 500);
      if (b.thumb !== undefined) row.thumb = str(b.thumb, 40000).startsWith('data:image/jpeg') ? str(b.thumb, 40000) : '';
      await putRow(row);
      return res.status(200).json({ ok: true });
    }

    if (req.method === 'DELETE') {
      const id = str(req.query.id, 40);
      if (!id) return res.status(400).json({ error: 'Missing id.' });
      await deleteRow(id);
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
