import { route, fail, clientIp } from '../lib/http.js';
import { db } from '../lib/db.js';
import { checkPassword, hashPassword, normUser, validUsername, startSession, publicUser, rateLimit, safeEqual, listUsers, saveUser } from '../lib/auth.js';
import { defaultMeta } from '../lib/state.js';
import { seed } from '../lib/seed.js';

// Owner forgot their password: the SETUP_CODE env var proves they run the app.
// Sets a new owner password and logs out every old owner session.
async function resetOwner(req, res, b) {
  await rateLimit(`reset:${clientIp(req)}`, 5, 900);
  const code = process.env.SETUP_CODE;
  if (!code) fail(500, 'Add a SETUP_CODE environment variable in Vercel, redeploy, then try again.');
  if (!safeEqual(String(b.code || ''), code)) fail(403, 'Setup code is wrong');
  const owner = (await listUsers()).find((u) => u.role === 'owner');
  if (!owner) fail(409, 'This app has no owner yet. Set it up instead.');
  checkPassword(b.password);
  owner.hash = await hashPassword(b.password);
  owner.ver = (owner.ver || 1) + 1;
  await saveUser(owner);
  await startSession(res, owner);
  return { user: publicUser(owner) };
}

// First run: creates the owner account. Needs the SETUP_CODE env var.
// With { reset: true } it resets the owner's password instead.
export default route({
  async POST(req, res, b) {
    if (b.reset) return resetOwner(req, res, b);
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
    const meta = b.seed ? defaultMeta(name) : { ...defaultMeta(name), trip: { name: 'Daily', from: '', to: '' }, kind: 'daily', cur: 'BDT', curs: ['BDT', 'USD'] };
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
