import crypto from 'node:crypto';
import { route, fail, clientIp } from '../lib/http.js';
import { db, parseOne } from '../lib/db.js';
import { MAIN, key, bookOfCode, inBook, pidIn, setBook } from '../lib/books.js';
import { checkPassword, currentUser, hashPassword, listUsers, normUser, validUsername, getUser, saveUser, startSession, publicUser, rateLimit, safeEqual } from '../lib/auth.js';
import { loadMeta, freezeEveryone } from '../lib/state.js';

async function checkCode(req, code) {
  await rateLimit(`join:${clientIp(req)}`, 40, 900);
  const bid = bookOfCode(code);
  const inv = parseOne(await db().get(key(bid, 'invite')));
  if (!inv?.code || !safeEqual(String(code || ''), inv.code)) fail(403, 'This invite link is not valid any more. Ask for a new one.');
  return bid;
}

async function roster(bid) {
  const [meta, users] = await Promise.all([loadMeta(bid), listUsers()]);
  const taken = new Set(users.filter((u) => inBook(u, bid)).map((u) => pidIn(u, bid)).filter(Boolean));
  return { meta, people: meta.people.map((p) => ({ id: p.id, name: p.name, taken: taken.has(p.id) })) };
}

// A friend joins a book from the owner's invite link: with a new login, or with
// the one they are already logged in with.
export default route({
  async GET(req) {
    const code = new URL(req.url, 'http://x').searchParams.get('code');
    const bid = await checkCode(req, code);
    const [{ meta, people }, me] = await Promise.all([roster(bid), currentUser(req)]);
    return { book: bid, name: meta.trip?.name || 'the book', people, me: me ? { name: me.name, member: inBook(me, bid) } : null };
  },

  async POST(req, res, b) {
    const bid = await checkCode(req, b.code);
    const me = await currentUser(req);
    if (me && inBook(me, bid)) return { user: publicUser(me), book: bid };
    const username = me ? me.username : normUser(b.username);
    if (!me) {
      if (!validUsername(username)) fail(400, 'Username: 3 to 32 letters, numbers, dots, dashes');
      if (await getUser(username)) fail(409, 'That username is taken');
      checkPassword(b.password);
    }
    const { meta, people } = await roster(bid);
    let pid = b.pid ? String(b.pid) : '';
    let name;
    if (pid) {
      const p = people.find((x) => x.id === pid);
      if (!p) fail(400, 'Pick your name from the list');
      if (p.taken) fail(409, `${p.name} already has a login. Ask the owner if that is wrong.`);
      name = p.name;
    } else {
      name = String(b.name || (me ? me.name : '')).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 40);
      if (!name) fail(400, 'Type your name');
      if (meta.people.length >= 30) fail(400, 'This group is full');
      pid = 'p' + crypto.randomBytes(5).toString('hex');
      await freezeEveryone(meta.people.map((p) => p.id), bid);
      meta.people.push({ id: pid, name });
      await db().set(key(bid, 'meta'), JSON.stringify(meta));
    }
    if (me) {
      setBook(me, bid, pid);
      await saveUser(me);
      return { user: publicUser(me), book: bid };
    }
    const user = { username, name, role: 'editor', pid: bid === MAIN ? pid : null, books: { [bid]: pid }, ver: 1, hash: await hashPassword(b.password), created: Date.now() };
    await saveUser(user);
    await startSession(res, user);
    return { user: publicUser(user), book: bid };
  },
});
