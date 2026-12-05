import { route, fail, clientIp } from '../lib/http.js';
import { db } from '../lib/db.js';
import { checkPassword, hashPassword, normUser, validUsername, startSession, publicUser, rateLimit, safeEqual } from '../lib/auth.js';
import { defaultMeta } from '../lib/state.js';
import { seed } from '../lib/seed.js';

// First run only: creates the owner account. Needs the SETUP_CODE env var.
export default route({
  async POST(req, res, b) {
    const r = db();
    await rateLimit(`setup:${clientIp(req)}`, 10, 900);
    if ((await r.hlen('users')) > 0) fail(409, 'This app is already set up. Log in instead.');
    const code = process.env.SETUP_CODE;
    if (!code) fail(500, 'Add a SETUP_CODE environment variable in Vercel, redeploy, then try again.');
    if (!safeEqual(String(b.code || ''), code)) fail(403, 'Setup code is wrong');
    const username = normUser(b.username);
    if (!validUsername(username)) fail(400, 'Username: 3 to 32 letters, numbers, dots, dashes');
    checkPassword(b.password);
    const name = String(b.name || username).trim().slice(0, 40) || username;
    if (!(await r.set('setup_lock', '1', { nx: true }))) fail(409, 'Setup already in progress');
    const user = { username, name, role: 'owner', pid: 'me', ver: 1, hash: await hashPassword(b.password), created: Date.now() };
    await r.hset('users', { [username]: JSON.stringify(user) });
    const meta = defaultMeta(name);
    if (b.seed) {
      const s = seed(name);
      meta.people = s.people;
      await r.hset('entries', Object.fromEntries(s.entries.map((e) => [e.id, JSON.stringify(e)])));
    }
    await r.set('meta', JSON.stringify(meta));
    await startSession(res, user);
    return { user: publicUser(user) };
  },
});
