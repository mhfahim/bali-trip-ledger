import crypto from 'node:crypto';
import { route } from '../lib/http.js';
import { requireUser, sha256 } from '../lib/auth.js';
import { db, parseOne } from '../lib/db.js';

// The owner creates a key for the Gmail Apps Script. Only its hash is stored.
export default route({
  async GET(req) {
    await requireUser(req, 'owner');
    const r = db();
    return { hasKey: !!(await r.get('import_key_hash')), last: parseOne(await r.get('import_last')) };
  },
  async POST(req) {
    await requireUser(req, 'owner');
    const key = crypto.randomBytes(24).toString('base64url');
    await db().set('import_key_hash', sha256(key));
    return { key };
  },
});
