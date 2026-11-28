const path = require('path');
const express = require('express');
const compression = require('compression');
const { seed } = require('./db');
const { HttpError } = require('./orders');

const seeded = seed();
const app = express();
const PORT = process.env.PORT || 3000;
const PROD = process.env.NODE_ENV === 'production';

// Render (and most PaaS) terminate TLS at a proxy: trust it so req.ip, req.secure and secure cookies work.
app.set('trust proxy', 1);

app.disable('x-powered-by');
app.get('/healthz', (_req, res) => res.type('text').send('ok')); // Render health check (before any other middleware)
app.use(compression());
app.use(express.json({ limit: '100kb' }));

// Basic hardening headers; admin API responses must never be cached.
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' });
  if (PROD) res.set('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  if (req.path.startsWith('/api/admin')) res.set('Cache-Control', 'no-store');
  next();
});

// Reject cross-site state-changing requests (defence in depth alongside SameSite=Strict cookies).
app.use('/api', (req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.get('origin');
    if (origin && new URL(origin).host !== req.get('host')) return res.status(403).json({ error: 'Cross-origin request blocked.' });
  }
  next();
});

app.use('/api/admin', require('./routes/admin'));
app.use('/api', require('./routes/shop'));
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

// Images are immutable-ish (long cache); HTML/CSS/JS use short caching so deploys show up quickly.
app.use(express.static(path.join(__dirname, '..', 'public'), {
  maxAge: PROD ? '5m' : 0,
  setHeaders: (res, file) => { if (PROD && /[\\/]images[\\/]/.test(file)) res.set('Cache-Control', 'public, max-age=604800'); },
}));
app.get('/admin', (_req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'admin', 'index.html')));

app.use((err, _req, res, _next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong.' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Rangreza store  → http://localhost:${PORT}`);
  console.log(`Admin panel     → http://localhost:${PORT}/admin`);
  if (seeded.admin) {
    console.log('\nFirst run: admin account created');
    console.log(`  email:    ${seeded.admin.email}`);
    console.log(`  password: ${seeded.admin.password}   (change via ADMIN_PASSWORD env before first run to pick your own)\n`);
  }
});
