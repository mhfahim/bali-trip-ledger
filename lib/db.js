import { Redis } from '@upstash/redis';

let client;

// In-memory stand-in used only by the local dev server and tests.
function mockRedis() {
  const kv = new Map();
  const h = (k) => { if (!kv.has(k)) kv.set(k, new Map()); return kv.get(k); };
  return {
    async get(k) { const v = kv.get(k); return typeof v === 'string' ? v : null; },
    async set(k, v, o = {}) { if (o.nx && kv.has(k)) return null; kv.set(k, String(v)); return 'OK'; },
    async del(k) { return kv.delete(k) ? 1 : 0; },
    async incr(k) { const n = Number(kv.get(k) || 0) + 1; kv.set(k, String(n)); return n; },
    async expire() { return 1; },
    async hget(k, f) { return kv.has(k) ? (h(k).get(f) ?? null) : null; },
    async hset(k, obj) { const m = h(k); for (const [f, v] of Object.entries(obj)) m.set(f, String(v)); return 1; },
    async hsetnx(k, f, v) { const m = h(k); if (m.has(f)) return 0; m.set(f, String(v)); return 1; },
    async hdel(k, ...fs) { const m = h(k); let n = 0; for (const f of fs) n += m.delete(f) ? 1 : 0; return n; },
    // Same shape Upstash returns with automaticDeserialization off: a flat [field, value, ...] array.
    async hgetall(k) { return kv.has(k) ? [...h(k)].flat() : []; },
    async hlen(k) { return kv.has(k) ? h(k).size : 0; },
  };
}

// Upstash returns HGETALL as [field, value, field, value, ...] when it does
// not decode replies; turn that into { field: value } (or null when empty).
function pairs(x) {
  if (!Array.isArray(x)) return x && Object.keys(x).length ? x : null;
  if (!x.length) return null;
  const o = {};
  for (let i = 0; i + 1 < x.length; i += 2) o[x[i]] = x[i + 1];
  return o;
}

function normalize(r) {
  return new Proxy(r, {
    get(t, prop) {
      if (prop === 'hgetall') return async (k) => pairs(await t.hgetall(k));
      const v = t[prop];
      return typeof v === 'function' ? v.bind(t) : v;
    },
  });
}

export function db() {
  if (client) return client;
  if (process.env.MOCK_REDIS) return (client = normalize(mockRedis()));
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    const e = new Error('Database not connected. In Vercel, open Storage, add Upstash for Redis to this project, then redeploy.');
    e.status = 500; e.expose = true; throw e;
  }
  client = normalize(new Redis({ url, token, automaticDeserialization: false }));
  return client;
}

export const parseVals = (o) => (o ? Object.values(o).map((s) => (typeof s === 'string' ? JSON.parse(s) : s)) : []);
export const parseOne = (s) => (s == null ? null : typeof s === 'string' ? JSON.parse(s) : s);
