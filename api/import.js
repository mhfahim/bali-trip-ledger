import { route, fail } from '../lib/http.js';
import { sha256, safeEqual } from '../lib/auth.js';
import { db, parseVals } from '../lib/db.js';
import { parseBankEmail } from '../lib/parse.js';

const hoursApart = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 36e5;

// Called by the Google Apps Script with the import key. Accepts only the
// three bank senders; everything else is dropped. Each charge becomes a
// notification to review; nothing is added to the ledger by itself.
export default route({
  async POST(req, res, b) {
    const r = db();
    const auth = String(req.headers.authorization || '');
    const stored = await r.get('import_key_hash');
    if (!stored || !auth.startsWith('Bearer ') || !safeEqual(sha256(auth.slice(7)), stored)) fail(401, 'Bad import key');
    const items = Array.isArray(b.items) ? b.items.slice(0, 200) : [];
    const inbox = parseVals(await r.hgetall('inbox'));
    const gone = (await r.hgetall('inbox_gone')) || {};
    let added = 0; let read = 0;
    for (const m of items) {
      if (!m || !/^[A-Za-z0-9_-]{1,64}$/.test(String(m.id))) continue;
      const t = parseBankEmail({ from: String(m.from || ''), subject: String(m.subject || '').slice(0, 300), text: String(m.text || '').slice(0, 20000), date: String(m.date || '') });
      if (!t || !(t.amt > 0)) continue;
      read++;
      const id = `g_${m.id}`;
      if (id in gone || inbox.some((o) => o.id === id)) continue;
      const item = { id, ...t, status: 'new', eid: null, dupOf: null, found: Date.now() };
      // EBL can send an OTP mail and a transaction alert for one charge: keep one.
      const twin = t.bank === 'ebl' && inbox.find((o) => o.bank === 'ebl' && o.kind !== t.kind && o.amt === t.amt
        && o.cur === t.cur && o.status !== 'ignored' && o.date && t.date && hoursApart(o.date, t.date) < 2);
      if (twin) {
        if (twin.status === 'new' && t.kind === 'alert') {
          await r.hset('inbox', { [twin.id]: JSON.stringify({ ...twin, status: 'ignored', dupOf: id }) });
          twin.status = 'ignored';
        } else { item.status = 'ignored'; item.dupOf = twin.id; }
      }
      if (await r.hsetnx('inbox', id, JSON.stringify(item))) { added++; inbox.push(item); }
    }
    const last = { at: Date.now(), sent: items.length, read, added };
    await r.set('import_last', JSON.stringify(last));
    return last;
  },
});
