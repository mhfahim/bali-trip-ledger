import { route, fail } from '../lib/http.js';
import { requireUser, listUsers, getUser, saveUser, publicUser, normUser, validUsername, checkPassword, hashPassword } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { loadMeta } from '../lib/state.js';

const out = async () => ({ users: (await listUsers()).map(publicUser).sort((a, b) => a.created - b.created) });

async function checkPid(pid) {
  if (pid == null || pid === '') return null;
  const meta = await loadMeta();
  if (!meta.people.some((p) => p.id === pid)) fail(400, 'Pick a person from the trip');
  return pid;
}

export default route({
  async GET(req) { await requireUser(req, 'owner'); return out(); },

  async POST(req, res, b) {
    await requireUser(req, 'owner');
    const username = normUser(b.username);
    if (!validUsername(username)) fail(400, 'Username: 3 to 32 letters, numbers, dots, dashes');
    if (await getUser(username)) fail(409, 'That username is taken');
    checkPassword(b.password);
    const u = {
      username, name: String(b.name || username).trim().slice(0, 40) || username,
      role: 'editor', pid: await checkPid(b.pid), ver: 1, hash: await hashPassword(b.password), created: Date.now(),
    };
    await saveUser(u);
    return out();
  },

  async PATCH(req, res, b) {
    const me = await requireUser(req, 'owner');
    const u = await getUser(b.username);
    if (!u) fail(404, 'No such login');
    if ('name' in b) u.name = String(b.name || u.username).trim().slice(0, 40) || u.username;
    if ('pid' in b && u.username !== me.username) u.pid = await checkPid(b.pid);
    if (b.password) { checkPassword(b.password); u.hash = await hashPassword(b.password); u.ver = (u.ver || 1) + 1; }
    await saveUser(u);
    return out();
  },

  async DELETE(req, res, b) {
    const me = await requireUser(req, 'owner');
    const username = normUser(b.username);
    if (username === me.username) fail(400, 'You cannot remove your own login');
    await db().hdel('users', username);
    return out();
  },
});
