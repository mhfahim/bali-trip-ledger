import crypto from 'node:crypto';
import { route, fail, clientIp } from '../lib/http.js';
import { db, parseOne } from '../lib/db.js';
import { checkPassword, hashPassword, listUsers, normUser, validUsername, getUser, saveUser, startSession, publicUser, rateLimit, safeEqual } from '../lib/auth.js';
import { loadMeta, freezeEveryone } from '../lib/state.js';

async function checkCode(req, code) {
  await rateLimit(`join:${clientIp(req)}`, 40, 900);
  const inv = parseOne(await db().get('invite'));
  if (!inv?.code || !safeEqual(String(code || ''), inv.code)) fail(403, 'This invite link is not valid any more. Ask for a new one.');
}

async function roster() {
  const [meta, users] = await Promise.all([loadMeta(), listUsers()]);
  const taken = new Set(users.map((u) => u.pid).filter(Boolean));
  return { meta, people: meta.people.map((p) => ({ id: p.id, name: p.name, taken: taken.has(p.id) })) };
}

// A friend joins the group from the owner's invite link.
export default route({
  async GET(req) {
    const code = new URL(req.url, 'http://x').searchParams.get('code');
    await checkCode(req, code);
    const { meta, people } = await roster();
    return { trip: meta.trip?.name || 'Trip', people };
  },

  async POST(req, res, b) {
    await checkCode(req, b.code);
    const username = normUser(b.username);
    if (!validUsername(username)) fail(400, 'Username: 3 to 32 letters, numbers, dots, dashes');
    if (await getUser(username)) fail(409, 'That username is taken');
    checkPassword(b.password);
    const { meta, people } = await roster();
    let pid = b.pid ? String(b.pid) : '';
    let name;
    if (pid) {
      const p = people.find((x) => x.id === pid);
      if (!p) fail(400, 'Pick your name from the list');
      if (p.taken) fail(409, `${p.name} already has a login. Ask the trip owner if that is wrong.`);
      name = p.name;
    } else {
      name = String(b.name || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 40);
      if (!name) fail(400, 'Type your name');
      if (meta.people.length >= 30) fail(400, 'This group is full');
      pid = 'p' + crypto.randomBytes(5).toString('hex');
      await freezeEveryone(meta.people.map((p) => p.id));
      meta.people.push({ id: pid, name });
      await db().set('meta', JSON.stringify(meta));
    }
    const user = { username, name, role: 'editor', pid, ver: 1, hash: await hashPassword(b.password), created: Date.now() };
    await saveUser(user);
    await startSession(res, user);
    return { user: publicUser(user) };
  },
});
