import { route, fail } from '../lib/http.js';
import { sha256, safeEqual } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { parseBankEmail } from '../lib/parse.js';

// Called by the Google Apps Script with the import key. Accepts only the
// three bank senders; everything else is dropped. Never changes entries.
export default route({
  async POST(req, res, b) {
    const r = db();
    const auth = String(req.headers.authorization || '');
    const stored = await r.get('import_key_hash');
    if (!stored || !auth.startsWith('Bearer ') || !safeEqual(sha256(auth.slice(7)), stored)) fail(401, 'Bad import key');
    const items = Array.isArray(b.items) ? b.items.slice(0, 200) : [];
    let added = 0; let read = 0;
    for (const m of items) {
      if (!m || !/^[A-Za-z0-9_-]{1,64}$/.test(String(m.id))) continue;
      const t = parseBankEmail({ from: String(m.from || ''), subject: String(m.subject || '').slice(0, 300), text: String(m.text || '').slice(0, 20000), date: String(m.date || '') });
      if (!t || !(t.amt > 0)) continue;
      read++;
      const id = `g_${m.id}`;
      added += await r.hsetnx('inbox', id, JSON.stringify({ id, ...t, status: 'new', eid: null, found: Date.now() }));
    }
    const last = { at: Date.now(), sent: items.length, read, added };
    await r.set('import_last', JSON.stringify(last));
    return last;
  },
});
