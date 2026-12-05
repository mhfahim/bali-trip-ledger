export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; this.expose = true; }
}

export const fail = (status, message) => { throw new HttpError(status, message); };

export function route(methods) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const fn = methods[req.method];
      if (!fn) fail(405, 'Method not allowed');
      if (req.method !== 'GET' && !String(req.headers['content-type'] || '').includes('application/json')) {
        fail(415, 'Send JSON');
      }
      const out = await fn(req, res, body(req));
      if (!res.headersSent) res.status(200).json(out ?? { ok: true });
    } catch (e) {
      const status = e.status || 500;
      if (status >= 500 && !e.expose) console.error(e);
      res.status(status).json({ error: e.expose ? e.message : 'Server error' });
    }
  };
}

function body(req) {
  const b = req.body;
  if (b && typeof b === 'object') return b;
  if (typeof b === 'string' && b) { try { return JSON.parse(b); } catch { fail(400, 'Bad JSON'); } }
  return {};
}

export function clientIp(req) {
  return String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'ip').split(',')[0].trim();
}
