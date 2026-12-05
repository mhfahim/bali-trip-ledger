import { route, fail, clientIp } from '../lib/http.js';
import { requireUser, verifyPassword, checkPassword, hashPassword, saveUser, startSession, rateLimit } from '../lib/auth.js';

export default route({
  async POST(req, res, b) {
    const u = await requireUser(req);
    await rateLimit(`pw:${clientIp(req)}:${u.username}`, 8, 900);
    if (!(await verifyPassword(b.current, u.hash))) fail(400, 'Current password is wrong');
    checkPassword(b.next);
    u.hash = await hashPassword(b.next);
    u.ver = (u.ver || 1) + 1; // signs out other devices
    await saveUser(u);
    await startSession(res, u);
    return { ok: true };
  },
});
