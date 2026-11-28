# Rangreza — ethnic wear store + admin

Node + Express + SQLite (built-in `node:sqlite`, Node 22.13+), Tailwind via CDN.

```bash
npm install
npm start            # store: http://localhost:3000   admin: http://localhost:3000/admin
npm run seed:demo    # optional: demo customers/orders (run before or after first start)
```

First run creates `data/store.db`, seeds the catalogue and prints a one-time admin password.
Pick your own with `ADMIN_EMAIL` / `ADMIN_PASSWORD` env vars before the first run.

**Admin:** dashboard, orders (status flow + shipping), inventory (stock ledger, listings), shipping, customers, offers.
**Rules:** stock is reserved when an order is placed and returned if it is cancelled; prices are always re-read from the DB at checkout.

## Deploy on Render

1. Push this folder to a GitHub repo.
2. Render dashboard → **New → Blueprint** → pick the repo (it reads `render.yaml`).
3. When prompted, enter `ADMIN_EMAIL` and `ADMIN_PASSWORD` (8+ chars). `SESSION_SECRET` is generated for you.
4. Deploy. Store: `https://<service>.onrender.com`, admin: `/admin`.

Notes
- **Persistent disk is required** for SQLite (`/var/data/store.db`), so the Blueprint uses the `starter` plan. On the free plan data is lost on each deploy/restart.
- The admin account is created only on the very first start. Changing `ADMIN_PASSWORD` later does not change it.
- Tailwind is compiled at build time (`npm run build:css`, also run on `npm install`); there is no CDN dependency.
- Health check: `/healthz`. Single instance only (SQLite + in-memory login throttle); don't scale horizontally.
- Back up `/var/data/store.db` periodically (Render disk snapshots, or download it via a one-off job).
