import { route, fail } from '../lib/http.js';
import { requireUser, listUsers, getUser, saveUser, publicUser, normUser, validUsername, checkPassword, hashPassword } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { loadMeta } from '../lib/state.js';
import { MAIN, inBook, pidIn, requireBook, setBook } from '../lib/books.js';

// Every login, with who they are in this book and whether they are in it at all.
const out = async (bid) => ({
  users: (await listUsers()).map((u) => ({ ...publicUser(u), pid: pidIn(u, bid), member: inBook(u, bid) })).sort((a, b) => a.created - b.created),
});

async function checkPid(pid, bid) {
  if (pid == null || pid === '') return null;
  const meta = await loadMeta(bid);
  if (!meta.people.some((p) => p.id === pid)) fail(400, 'Pick a person from this book');
  return pid;
}

export default route({
  async GET(req) {
    const me = await requireUser(req, 'owner');
    return out(await requireBook(me, new URL(req.url, 'http://x').searchParams.get('book')));
  },

  async POST(req, res, b) {
    const me = await requireUser(req, 'owner');
    const bid = await requireBook(me, b.book);
    const username = normUser(b.username);
    if (!validUsername(username)) fail(400, 'Username: 3 to 32 letters, numbers, dots, dashes');
    if (await getUser(username)) fail(409, 'That username is taken');
    checkPassword(b.password);
    const pid = await checkPid(b.pid, bid);
    const u = {
      username, name: String(b.name || username).trim().slice(0, 40) || username,
      role: 'editor', pid: bid === MAIN ? pid : null, books: { [bid]: pid }, ver: 1, hash: await hashPassword(b.password), created: Date.now(),
    };
    await saveUser(u);
    return out(bid);
  },

  async PATCH(req, res, b) {
    const me = await requireUser(req, 'owner');
    const bid = await requireBook(me, b.book);
    const u = await getUser(b.username);
    if (!u) fail(404, 'No such login');
    if ('name' in b) u.name = String(b.name || u.username).trim().slice(0, 40) || u.username;
    // pid: a person in this book, null for "in the book, not on the list", false for no access.
    if ('pid' in b && u.username !== me.username) setBook(u, bid, b.pid === false ? false : await checkPid(b.pid, bid));
    if (b.password) { checkPassword(b.password); u.hash = await hashPassword(b.password); u.ver = (u.ver || 1) + 1; }
    await saveUser(u);
    return out(bid);
  },

  async DELETE(req, res, b) {
    const me = await requireUser(req, 'owner');
    const bid = await requireBook(me, b.book);
    const username = normUser(b.username);
    if (username === me.username) fail(400, 'You cannot remove your own login');
    await db().hdel('users', username);
    return out(bid);
  },
});
