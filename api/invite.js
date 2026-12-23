import crypto from 'node:crypto';
import { route } from '../lib/http.js';
import { requireUser } from '../lib/auth.js';
import { db, parseOne } from '../lib/db.js';
import { key, requireBook, MAIN } from '../lib/books.js';

const bookOf = (req, user) => requireBook(user, new URL(req.url, 'http://x').searchParams.get('book'));

// The owner's invite link, one per book. Friends open it, pick who they are and make
// their own login. Making a new link stops the old one.
export default route({
  async GET(req) {
    const bid = await bookOf(req, await requireUser(req, 'owner'));
    const inv = parseOne(await db().get(key(bid, 'invite')));
    return { code: inv?.code || null, at: inv?.at || null };
  },
  async POST(req) {
    const me = await requireUser(req, 'owner');
    const bid = await bookOf(req, me);
    const inv = { code: (bid === MAIN ? '' : `${bid}-`) + crypto.randomBytes(18).toString('base64url'), at: Date.now(), by: me.username };
    await db().set(key(bid, 'invite'), JSON.stringify(inv));
    return { code: inv.code, at: inv.at };
  },
  async DELETE(req) {
    const bid = await bookOf(req, await requireUser(req, 'owner'));
    await db().del(key(bid, 'invite'));
    return { code: null, at: null };
  },
});
