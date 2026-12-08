import { route, fail } from '../lib/http.js';
import { requireUser } from '../lib/auth.js';
import { db, parseOne } from '../lib/db.js';
import { loadMeta, loadState, cleanEntry, cleanPay, cleanMeta, freezeEveryone } from '../lib/state.js';

// Every change goes through here as a small operation, so two people
// editing at once never overwrite each other's work.
export default route({
  async POST(req, res, b) {
    const user = await requireUser(req);
    const ops = Array.isArray(b.ops) ? b.ops.slice(0, 50) : fail(400, 'No changes sent');
    const r = db();
    let meta = await loadMeta();
    const setInbox = async (iid, patch) => {
      const it = parseOne(await r.hget('inbox', String(iid)));
      if (it) await r.hset('inbox', { [it.id]: JSON.stringify({ ...it, ...patch }) });
    };
    for (const o of ops) {
      switch (o?.t) {
        case 'entry.put': {
          const e = cleanEntry(o.e, meta);
          if (e.card === 'ebl' && !e.rate) e.rate = meta.rates.eblBdt || null; // billed at the rate of the day
          const prev = parseOne(await r.hget('entries', e.id));
          e.by = prev?.by || user.username;
          e.editedBy = user.username;
          e.at = Date.now();
          await r.hset('entries', { [e.id]: JSON.stringify(e) });
          if (prev?.src && prev.src !== e.src) await setInbox(prev.src, { status: 'new', eid: null });
          if (e.src) await setInbox(e.src, { status: 'added', eid: e.id });
          break;
        }
        case 'entry.del': {
          const prev = parseOne(await r.hget('entries', String(o.id)));
          await r.hdel('entries', String(o.id));
          if (prev?.src) await setInbox(prev.src, { status: 'new', eid: null });
          break;
        }
        case 'pay.put': {
          const p = cleanPay(o.p, meta);
          p.by = user.username; p.at = Date.now();
          await r.hset('pays', { [p.id]: JSON.stringify(p) });
          break;
        }
        case 'pay.del': await r.hdel('pays', String(o.id)); break;
        case 'inbox.set': {
          if (user.role !== 'owner') fail(403, 'Only the trip owner reviews card notifications');
          if (!['new', 'ignored'].includes(o.status)) fail(400, 'Bad status');
          await setInbox(o.id, { status: o.status, eid: null });
          break;
        }
        case 'inbox.del': {
          // Gone for good: remembered so the Gmail sync never brings it back.
          if (user.role !== 'owner') fail(403, 'Only the trip owner reviews card notifications');
          const ids = (Array.isArray(o.ids) ? o.ids : [o.id]).map(String).filter((x) => /^[A-Za-z0-9_-]{1,64}$/.test(x)).slice(0, 500);
          for (const iid of ids) {
            const it = parseOne(await r.hget('inbox', iid));
            if (!it || it.status === 'added') continue; // saved expenses keep their source
            await r.hdel('inbox', iid);
            await r.hset('inbox_gone', { [iid]: String(Date.now()) });
          }
          break;
        }
        case 'meta.put': {
          if (user.role !== 'owner') fail(403, 'Only the trip owner can change people and rates');
          const before = meta.people.map((p) => p.id);
          meta = cleanMeta(o.m || {}, meta);
          if (meta.people.some((p) => !before.includes(p.id))) await freezeEveryone(before);
          await r.set('meta', JSON.stringify(meta));
          break;
        }
        default: fail(400, 'Unknown change');
      }
    }
    return loadState(user);
  },
});
