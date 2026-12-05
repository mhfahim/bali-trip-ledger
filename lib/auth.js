import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import crypto from 'node:crypto';
import { db, parseOne, parseVals } from './db.js';
import { fail } from './http.js';

const COOKIE = 'bl_sess';
const DAYS = 30;
export const BCRYPT_COST = 12;

let key;
async function secret() {
  if (key) return key;
  let s = process.env.AUTH_SECRET;
  if (!s) {
    // No env secret: generate one once and keep it in the database.
    const r = db();
    await r.set('auth_secret', crypto.randomBytes(48).toString('base64url'), { nx: true });
    s = await r.get('auth_secret');
  }
  return (key = new TextEncoder().encode(s));
}

export const normUser = (u) => String(u || '').trim().toLowerCase();
export const validUsername = (u) => /^[a-z0-9._-]{3,32}$/.test(u);

export function checkPassword(p) {
  if (typeof p !== 'string' || p.length < 8) fail(400, 'Password must be at least 8 characters');
  if (p.length > 72) fail(400, 'Password must be at most 72 characters');
}

export const hashPassword = (p) => bcrypt.hash(p, BCRYPT_COST);
export const verifyPassword = (p, h) => bcrypt.compare(String(p || ''), h);

export async function getUser(username) {
  return parseOne(await db().hget('users', normUser(username)));
}
export async function saveUser(u) {
  await db().hset('users', { [u.username]: JSON.stringify(u) });
}
export async function listUsers() {
  return parseVals(await db().hgetall('users'));
}
export const publicUser = (u) => ({ username: u.username, name: u.name, role: u.role, pid: u.pid || null, created: u.created });

export async function startSession(res, user) {
  const jwt = await new SignJWT({ u: user.username, v: user.ver })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${DAYS}d`)
    .sign(await secret());
  res.setHeader('Set-Cookie', `${COOKIE}=${jwt}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${DAYS * 86400}`);
}

export function endSession(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
}

function readCookie(req) {
  const m = String(req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return m ? m[1] : null;
}

// Returns the signed-in user, or null.
export async function currentUser(req) {
  const t = readCookie(req);
  if (!t) return null;
  try {
    const { payload } = await jwtVerify(t, await secret(), { algorithms: ['HS256'] });
    const u = await getUser(payload.u);
    if (!u || u.ver !== payload.v) return null; // deleted user or password changed
    return u;
  } catch { return null; }
}

const RANK = { editor: 1, owner: 2 };
export async function requireUser(req, role = 'editor') {
  const u = await currentUser(req);
  if (!u) fail(401, 'Please log in');
  if ((RANK[u.role] || 0) < RANK[role]) fail(403, 'Only the trip owner can do this');
  return u;
}

export async function rateLimit(name, max, windowSec) {
  const r = db();
  const k = `rl:${name}`;
  const n = await r.incr(k);
  if (n === 1) await r.expire(k, windowSec);
  if (n > max) fail(429, 'Too many attempts. Wait 15 minutes and try again.');
}

export function sha256(s) { return crypto.createHash('sha256').update(String(s)).digest('hex'); }
export function safeEqual(a, b) {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
