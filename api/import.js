import { route, fail } from '../lib/http.js';
import { sha256, safeEqual } from '../lib/auth.js';
import { db, parseVals } from '../lib/db.js';
import { parseBankEmail } from '../lib/parse.js';
import { loadMeta } from '../lib/state.js';
import { autoAdd, autoBook, cancel, chargeFor, reversalFor } from '../lib/auto.js';

const hoursApart = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 36e5;

// Called by the Google Apps Script with the import key. Accepts only the
// three bank senders; everything else is dropped. A purchase the bank confirmed
// goes into the book the owner chose, or waits for review. An OTP is not a purchase,
// so it is skipped, and a reversal takes back the charge it belongs to.
export default route({
  async POST(req, res, b) {
    const r = db();
    const auth = String(req.headers.authorization || '');
    const stored = await r.get('import_key_hash');
    if (!stored || !auth.startsWith('Bearer ') || !safeEqual(sha256(auth.slice(7)), stored)) fail(401, 'Bad import key');
    const items = Array.isArray(b.items) ? b.items.slice(0, 200) : [];
    const inbox = parseVals(await r.hgetall('inbox'));
    const gone = (await r.hgetall('inbox_gone')) || {};
    const auto = await autoBook(r);
    const meta = auto && await loadMeta(auto.bid);
    let added = 0; let read = 0;
    const found = [];
    for (const m of items) {
      if (!m || !/^[A-Za-z0-9_-]{1,64}$/.test(String(m.id))) continue;
      const t = parseBankEmail({ from: String(m.from || ''), subject: String(m.subject || '').slice(0, 300), text: String(m.text || '').slice(0, 20000), date: String(m.date || '') });
      if (t && t.amt > 0) found.push({ id: `g_${m.id}`, ...t });
    }
    // Oldest first, so a charge is there before its reversal.
    found.sort((x, y) => ((x.date || '') < (y.date || '') ? -1 : 1));
    for (const t of found) {
      read++;
      if (t.kind === 'otp' || t.id in gone || inbox.some((o) => o.id === t.id)) continue;
      let item = { ...t, status: ['purchase', 'cash', 'other'].includes(t.tx) ? 'new' : 'ignored', eid: null, dupOf: null, found: Date.now() };
      // OTP mails used to be saved: the alert for the same charge takes over from one still waiting.
      const twin = t.bank === 'ebl' && t.tx === 'purchase' && inbox.find((o) => o.kind === 'otp' && o.amt === t.amt
        && o.cur === t.cur && o.status !== 'ignored' && o.date && t.date && hoursApart(o.date, t.date) < 2);
      if (twin) {
        if (twin.status === 'new') {
          twin.status = 'ignored'; twin.dupOf = t.id;
          await r.hset('inbox', { [twin.id]: JSON.stringify(twin) });
        } else { item.status = 'ignored'; item.dupOf = twin.id; }
      }
      const undone = t.tx !== 'reversal' && reversalFor(inbox, item);
      const charge = t.tx === 'reversal' && chargeFor(inbox, item);
      if (charge) item.revOf = charge.id;
      if (!undone) item = await autoAdd(r, auto, meta, item);
      if (!(await r.hsetnx('inbox', item.id, JSON.stringify(item)))) continue;
      added++; inbox.push(item);
      if (charge) await cancel(r, inbox, charge, item.id);
      if (undone) {
        undone.revOf = item.id;
        await r.hset('inbox', { [undone.id]: JSON.stringify(undone) });
        await cancel(r, inbox, item, undone.id);
      }
    }
    const last = { at: Date.now(), sent: items.length, read, added, v: Number(b.v) || 1 };
    await r.set('import_last', JSON.stringify(last));
    return last;
  },
});
