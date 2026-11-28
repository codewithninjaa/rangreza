const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { db, verifyPassword } = require('./db');

// Session secret: env var, else persisted file so logins survive restarts.
const secretFile = path.join(__dirname, '..', 'data', '.session-secret');
if (process.env.NODE_ENV === 'production' && !process.env.SESSION_SECRET) console.warn('WARNING: set SESSION_SECRET in production; falling back to a file that may not persist.');
const SECRET = process.env.SESSION_SECRET || (() => {
  try { return fs.readFileSync(secretFile, 'utf8'); } catch {
    const s = crypto.randomBytes(32).toString('hex'); fs.writeFileSync(secretFile, s, { mode: 0o600 }); return s;
  }
})();
const COOKIE = 'rg_admin';
const TTL_MS = 8 * 60 * 60 * 1000;

const sign = (v) => crypto.createHmac('sha256', SECRET).update(v).digest('base64url');
function makeToken(adminId) {
  const body = Buffer.from(JSON.stringify({ id: adminId, exp: Date.now() + TTL_MS })).toString('base64url');
  return `${body}.${sign(body)}`;
}
function readToken(token) {
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const good = Buffer.from(sign(body)), got = Buffer.from(sig);
  if (good.length !== got.length || !crypto.timingSafeEqual(good, got)) return null;
  const p = JSON.parse(Buffer.from(body, 'base64url').toString());
  return p.exp > Date.now() ? p : null;
}
const cookies = (req) => Object.fromEntries((req.headers.cookie || '').split(';').filter(Boolean).map((c) => {
  const i = c.indexOf('='); return [c.slice(0, i).trim(), decodeURIComponent(c.slice(i + 1))];
}));

// Naive in-memory login throttle: 8 failures / 15 min per IP.
const fails = new Map();
function throttled(ip) {
  const f = (fails.get(ip) || []).filter((t) => Date.now() - t < 15 * 60e3);
  fails.set(ip, f);
  return f.length >= 8;
}

function login(req, res) {
  const ip = req.ip;
  if (throttled(ip)) return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
  const { email, password } = req.body || {};
  const admin = typeof email === 'string' && db.prepare('SELECT * FROM admins WHERE email = ?').get(email.trim().toLowerCase());
  if (!admin || typeof password !== 'string' || !verifyPassword(password, admin.password_hash)) {
    fails.get(ip).push(Date.now());
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  res.cookie(COOKIE, makeToken(admin.id), { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', maxAge: TTL_MS });
  res.json({ id: admin.id, name: admin.name, email: admin.email });
}
const logout = (_req, res) => { res.clearCookie(COOKIE); res.json({ ok: true }); };

function requireAdmin(req, res, next) {
  const p = readToken(cookies(req)[COOKIE]);
  const admin = p && db.prepare('SELECT id,name,email FROM admins WHERE id = ?').get(p.id);
  if (!admin) return res.status(401).json({ error: 'Not signed in.' });
  req.admin = admin; next();
}
module.exports = { login, logout, requireAdmin };
