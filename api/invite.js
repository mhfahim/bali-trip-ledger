import crypto from 'node:crypto';
import { route } from '../lib/http.js';
import { requireUser } from '../lib/auth.js';
import { db, parseOne } from '../lib/db.js';

// The owner's invite link. Friends open it, pick who they are and make
// their own login. Making a new link stops the old one.
export default route({
  async GET(req) {
    await requireUser(req, 'owner');
    const inv = parseOne(await db().get('invite'));
    return { code: inv?.code || null, at: inv?.at || null };
  },
  async POST(req) {
    const me = await requireUser(req, 'owner');
    const inv = { code: crypto.randomBytes(18).toString('base64url'), at: Date.now(), by: me.username };
    await db().set('invite', JSON.stringify(inv));
    return { code: inv.code, at: inv.at };
  },
  async DELETE(req) {
    await requireUser(req, 'owner');
    await db().del('invite');
    return { code: null, at: null };
  },
});
