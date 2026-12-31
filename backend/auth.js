// auth.js — staff sign-in. A correct PIN returns a random token; every route that
// is not on the PUBLIC list below needs it as "Authorization: Bearer <token>".
const crypto = require('crypto');
const { ah, httpError } = require('./util');

const PIN       = process.env.VENDOR_PIN || '1234';
const TTL_MS    = 12 * 60 * 60 * 1000;   // one working day
const MAX_FAILS = 5;
const LOCK_MS   = 60 * 1000;

if (!process.env.VENDOR_PIN) console.warn('VENDOR_PIN is not set in .env: using the default 1234. Change it before sharing the app.');

// ponytail: in memory, so a restart signs staff out; move to a table if there is ever >1 server
const sessions = new Map();   // token → expiry time
const fails    = new Map();   // ip → { n, until }

const sha = s => crypto.createHash('sha256').update(String(s)).digest();

function login(req, res) {
  const now = Date.now();
  const f = fails.get(req.ip);
  if (f && f.until > now) throw httpError(429, 'Too many wrong PINs. Try again in a minute.');

  if (!crypto.timingSafeEqual(sha(req.body?.pin ?? ''), sha(PIN))) {
    const n = (f && !f.until ? f.n : 0) + 1;
    fails.set(req.ip, { n, until: n >= MAX_FAILS ? now + LOCK_MS : 0 });
    throw httpError(401, 'Invalid Vendor PIN');
  }
  fails.delete(req.ip);
  for (const [t, exp] of sessions) if (exp < now) sessions.delete(t);
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, now + TTL_MS);
  res.json({ token });
}

const tokenOf = req => (req.get('authorization') || '').replace(/^Bearer /, '');

function logout(req, res) {
  sessions.delete(tokenOf(req));
  res.json({ message: 'Signed out' });
}

// What students can use without signing in. Everything else is staff-only by default.
const PUBLIC = [
  ['GET',  /^\/(health|config|categories)$/],
  ['GET',  /^\/menu(\/|$)/],
  ['GET',  /^\/orders\/live$/],
  ['POST', /^\/orders$/],
  ['POST', /^\/customers\/(lookup|register)$/],
  ['POST', /^\/auth\/vendor$/],
];

function guard(req, _res, next) {
  const token = tokenOf(req);
  req.isVendor = (sessions.get(token) || 0) > Date.now();
  // Never quietly downgrade an expired session to guest data; the client retries as a guest.
  if (token && !req.isVendor) return next(httpError(401, 'Your session ended. Please sign in again.'));
  if (req.isVendor || PUBLIC.some(([m, re]) => m === req.method && re.test(req.path))) return next();
  next(httpError(401, 'Staff sign-in required'));
}

module.exports = { guard, login: ah(async (req, res) => login(req, res)), logout };
