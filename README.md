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

## Deploy on Render (free instance, demo only)

1. Push this folder to a GitHub repo.
2. Render dashboard → **New → Blueprint** → pick the repo (it reads `render.yaml`, `plan: free`).
3. When prompted, enter `ADMIN_EMAIL` and `ADMIN_PASSWORD` (8+ chars). `SESSION_SECRET` is generated for you.
4. Deploy. Store: your service's `onrender.com` URL, admin: `/admin`.

Without a Blueprint: **New → Web Service**, choose the **Free** compute plan, build `npm ci`, start `npm start`,
health check `/healthz`, and add the environment variables listed in `render.yaml`.

### Free plan limits ([docs](https://render.com/docs/free))
- **Data is not kept.** The SQLite file is erased on every redeploy, restart or spin-down. Orders, customers, stock changes, new products and offers are lost; the starter catalogue and admin login are re-created on the next start.
- Spins down after **15 minutes** without traffic; the next visit takes **about a minute** to load.
- **750 instance hours** per workspace per month, shared by all free web services; bandwidth and build minutes are limited too.
- No persistent disk, shell/SSH, one-off jobs or scaling; outbound SMTP ports 25/465/587 are blocked (relevant if you add order emails).
- Render says not to use free instances for production.

### Before taking real orders
Switch to a paid plan and keep the database on a persistent disk. In `render.yaml` set `plan: 0.5c-512mb` (or larger), remove `EPHEMERAL_STORAGE`, add `DB_FILE=/var/data/store.db`, and add:

```yaml
    disk:
      name: store-data
      mountPath: /var/data
      sizeGB: 1
```

Then back up the database regularly. Keep a single instance (SQLite + in-memory login throttle).
(Render's free Postgres is not a long-term substitute: it expires 30 days after creation and has no backups.)

Tailwind is compiled during install (`npm run build:css`), so there is no CDN dependency.
