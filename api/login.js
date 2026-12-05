import { route, fail, clientIp } from '../lib/http.js';
import { getUser, verifyPassword, hashPassword, startSession, publicUser, rateLimit, normUser } from '../lib/auth.js';

// A throwaway hash so unknown usernames take as long as wrong passwords.
let dummy;

export default route({
  async POST(req, res, b) {
    const username = normUser(b.username);
    await rateLimit(`login:${clientIp(req)}:${username}`, 8, 900);
    const u = await getUser(username);
    const ok = await verifyPassword(b.password, u ? u.hash : (dummy ||= await hashPassword('not-a-real-password')));
    if (!u || !ok) fail(401, 'Wrong username or password');
    await startSession(res, u);
    return { user: publicUser(u) };
  },
});
