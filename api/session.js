import { route } from '../lib/http.js';
import { currentUser, publicUser } from '../lib/auth.js';
import { db } from '../lib/db.js';

export default route({
  async GET(req) {
    const u = await currentUser(req);
    if (u) return { user: publicUser(u) };
    const n = await db().hlen('users');
    return { user: null, setup: n === 0 };
  },
});
