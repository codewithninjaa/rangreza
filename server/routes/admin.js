const express = require('express');
const { db, tx } = require('../db');
const auth = require('../auth');
const O = require('../orders');
const { HttpError } = O;

const router = express.Router();
const wrap = (fn) => (req, res, next) => { try { fn(req, res, next); } catch (e) { next(e); } };
const like = (q) => `%${String(q).replace(/[%_]/g, '\\$&')}%`;
const int = (v, d = 0) => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : d);

router.post('/login', auth.login);
router.post('/logout', auth.logout);
router.use(auth.requireAdmin);
router.get('/me', (req, res) => res.json(req.admin));

/* ---------------- Dashboard ---------------- */
router.get('/dashboard', wrap((_req, res) => {
  const one = (sql, ...a) => db.prepare(sql).get(...a);
  const kpis = {
    revenue: one("SELECT COALESCE(SUM(total),0) v FROM orders WHERE status != 'cancelled'").v,
    revenueToday: one("SELECT COALESCE(SUM(total),0) v FROM orders WHERE status != 'cancelled' AND date(created_at) = date('now')").v,
    orders: one('SELECT COUNT(*) v FROM orders').v,
    pending: one("SELECT COUNT(*) v FROM orders WHERE status IN ('pending','confirmed','packed')").v,
    inTransit: one("SELECT COUNT(*) v FROM orders WHERE status = 'shipped'").v,
    customers: one('SELECT COUNT(*) v FROM customers').v,
    lowStock: one('SELECT COUNT(*) v FROM products WHERE active = 1 AND stock > 0 AND stock <= low_stock_threshold').v,
    outOfStock: one('SELECT COUNT(*) v FROM products WHERE active = 1 AND stock = 0').v,
    stockValue: one('SELECT COALESCE(SUM(stock*price),0) v FROM products WHERE active = 1').v,
  };
  const byStatus = db.prepare('SELECT status, COUNT(*) n FROM orders GROUP BY status').all();
  const daily = db.prepare(`SELECT date(created_at) d, SUM(total) revenue, COUNT(*) orders FROM orders
    WHERE status != 'cancelled' AND date(created_at) >= date('now','-6 day') GROUP BY d ORDER BY d`).all();
  const recent = db.prepare(`SELECT o.id,o.number,o.status,o.total,o.created_at,c.name customer FROM orders o JOIN customers c ON c.id=o.customer_id ORDER BY o.id DESC LIMIT 6`).all();
  const lowStock = db.prepare(`SELECT id,name,sku,stock,low_stock_threshold,image FROM products WHERE active = 1 AND stock <= low_stock_threshold ORDER BY stock, name LIMIT 8`).all();
  const top = db.prepare(`SELECT i.name, SUM(i.qty) qty, SUM(i.qty*i.price) revenue FROM order_items i JOIN orders o ON o.id=i.order_id
    WHERE o.status != 'cancelled' GROUP BY i.product_id ORDER BY qty DESC LIMIT 5`).all();
  res.json({ kpis, byStatus, daily, recent, lowStock, top });
}));

/* ---------------- Products / inventory ---------------- */
router.get('/categories', (_req, res) => res.json(db.prepare('SELECT * FROM categories').all()));

router.get('/products', wrap((req, res) => {
  const { q, category, stock, active } = req.query;
  const where = [], args = [];
  if (q) { where.push("(p.name LIKE ? ESCAPE '\\' OR p.sku LIKE ? ESCAPE '\\')"); args.push(like(q), like(q)); }
  if (category) { where.push('p.category_id = ?'); args.push(category); }
  if (stock === 'low') where.push('p.stock > 0 AND p.stock <= p.low_stock_threshold');
  if (stock === 'out') where.push('p.stock = 0');
  if (active === '0' || active === '1') { where.push('p.active = ?'); args.push(int(active)); }
  res.json(db.prepare(`SELECT p.*, c.name category_name FROM products p JOIN categories c ON c.id = p.category_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY p.id`).all(...args));
}));

function cleanProduct(b, partial = false) {
  const out = {};
  const need = (k, v) => { if (!partial || k in b) out[k] = v; };
  if (!partial || 'name' in b) { if (!String(b.name || '').trim()) throw new HttpError(400, 'Name is required.'); out.name = b.name.trim(); }
  if (!partial || 'sku' in b) { if (!/^[A-Za-z0-9_-]{3,32}$/.test(b.sku || '')) throw new HttpError(400, 'SKU must be 3–32 letters, numbers, - or _.'); out.sku = b.sku.toUpperCase(); }
  if (!partial || 'category_id' in b) {
    if (!db.prepare('SELECT 1 FROM categories WHERE id = ?').get(b.category_id)) throw new HttpError(400, 'Choose a valid category.');
    out.category_id = b.category_id;
  }
  for (const k of ['price', 'mrp', 'low_stock_threshold']) if (!partial || k in b) {
    const n = Number(k === 'low_stock_threshold' && (b[k] === undefined || b[k] === '') ? 5 : b[k]); if (!Number.isInteger(n) || n < 0) throw new HttpError(400, `${k.replace(/_/g, ' ')} must be a whole number ≥ 0.`); out[k] = n;
  }
  need('fabric', (b.fabric || '').trim() || null);
  need('image', (b.image || '').trim() || null);
  if (!partial || 'tag' in b) { if (b.tag && !['new', 'sale', 'bestseller'].includes(b.tag)) throw new HttpError(400, 'Invalid tag.'); out.tag = b.tag || null; }
  if ('active' in b) out.active = b.active ? 1 : 0;
  if (out.price != null && out.mrp != null && out.price > out.mrp) throw new HttpError(400, 'Price cannot exceed MRP.');
  return out;
}
const isUnique = (e) => /UNIQUE/i.test(e.message);

router.post('/products', wrap((req, res) => {
  const p = cleanProduct(req.body); const stock = int(req.body.stock);
  if (stock < 0) throw new HttpError(400, 'Opening stock cannot be negative.');
  try {
    const id = tx(() => {
      const r = db.prepare(`INSERT INTO products (sku,name,category_id,fabric,image,price,mrp,stock,low_stock_threshold,tag,active)
        VALUES (@sku,@name,@category_id,@fabric,@image,@price,@mrp,@stock,@low_stock_threshold,@tag,1)`).run({ ...p, stock });
      if (stock) db.prepare("INSERT INTO stock_movements (product_id,delta,reason,note) VALUES (?,?,'initial','Opening stock')").run(r.lastInsertRowid, stock);
      return r.lastInsertRowid;
    });
    res.status(201).json(db.prepare('SELECT * FROM products WHERE id = ?').get(id));
  } catch (e) { if (isUnique(e)) throw new HttpError(409, 'That SKU already exists.'); throw e; }
}));

router.put('/products/:id', wrap((req, res) => {
  const id = int(req.params.id);
  if (!db.prepare('SELECT 1 FROM products WHERE id = ?').get(id)) throw new HttpError(404, 'Product not found.');
  const p = cleanProduct(req.body, true);
  const keys = Object.keys(p); if (!keys.length) throw new HttpError(400, 'Nothing to update.');
  try {
    db.prepare(`UPDATE products SET ${keys.map((k) => `${k} = @${k}`).join(', ')} WHERE id = @id`).run({ ...p, id });
  } catch (e) { if (isUnique(e)) throw new HttpError(409, 'That SKU already exists.'); throw e; }
  res.json(db.prepare('SELECT * FROM products WHERE id = ?').get(id));
}));

// Stock adjustments go through the ledger: receive / correction / damaged / return
router.post('/products/:id/stock', wrap((req, res) => {
  const id = int(req.params.id), delta = Number(req.body.delta);
  const reason = ['restock', 'correction', 'damaged', 'return'].includes(req.body.reason) ? req.body.reason : null;
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 100000) throw new HttpError(400, 'Enter a non-zero whole number.');
  if (!reason) throw new HttpError(400, 'Choose a reason.');
  tx(() => O.adjustStock(id, delta, reason, (req.body.note || '').slice(0, 200), null));
  res.json(db.prepare('SELECT id,stock FROM products WHERE id = ?').get(id));
}));

router.get('/products/:id/movements', wrap((req, res) => res.json(
  db.prepare('SELECT * FROM stock_movements WHERE product_id = ? ORDER BY id DESC LIMIT 50').all(int(req.params.id)))));

/* ---------------- Orders ---------------- */
router.get('/orders', wrap((req, res) => {
  const { status, q } = req.query; const where = [], args = [];
  if (status) { where.push('o.status = ?'); args.push(status); }
  if (q) { where.push("(o.number LIKE ? ESCAPE '\\' OR c.name LIKE ? ESCAPE '\\' OR c.email LIKE ? ESCAPE '\\')"); args.push(like(q), like(q), like(q)); }
  res.json(db.prepare(`SELECT o.*, c.name customer, c.email,
      (SELECT SUM(qty) FROM order_items WHERE order_id = o.id) items, s.carrier, s.tracking_no, s.status shipment_status
    FROM orders o JOIN customers c ON c.id = o.customer_id LEFT JOIN shipments s ON s.order_id = o.id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY o.id DESC LIMIT 200`).all(...args));
}));

router.get('/orders/:id', wrap((req, res) => {
  const id = int(req.params.id);
  const order = db.prepare('SELECT o.*, c.name customer, c.email FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.id = ?').get(id);
  if (!order) throw new HttpError(404, 'Order not found.');
  res.json({
    ...order,
    items: db.prepare('SELECT i.*, p.image, p.sku FROM order_items i JOIN products p ON p.id = i.product_id WHERE order_id = ?').all(id),
    events: db.prepare('SELECT * FROM order_events WHERE order_id = ? ORDER BY id').all(id),
    shipment: db.prepare('SELECT * FROM shipments WHERE order_id = ?').get(id) || null,
    next: O.TRANSITIONS[order.status],
  });
}));

router.post('/orders/:id/status', wrap((req, res) => {
  O.setOrderStatus(int(req.params.id), req.body.status, (req.body.note || '').slice(0, 200));
  res.json({ ok: true });
}));

router.put('/orders/:id/shipment', wrap((req, res) => {
  const b = req.body || {};
  if (b.status && !['label_created', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered', 'returned'].includes(b.status)) throw new HttpError(400, 'Invalid shipment status.');
  res.json(O.upsertShipment(int(req.params.id), b));
}));

/* ---------------- Shipping overview ---------------- */
router.get('/shipments', wrap((req, res) => {
  const { status } = req.query;
  res.json(db.prepare(`SELECT s.*, o.number, o.ship_name, o.ship_city, o.ship_pincode, o.status order_status
    FROM shipments s JOIN orders o ON o.id = s.order_id ${status ? 'WHERE s.status = ?' : ''} ORDER BY s.id DESC`).all(...(status ? [status] : [])));
}));
// Orders ready to ship (confirmed/packed, no shipment yet)
router.get('/ready-to-ship', wrap((_req, res) => res.json(db.prepare(`SELECT o.id,o.number,o.status,o.ship_name,o.ship_city,o.ship_pincode,o.total,o.created_at
  FROM orders o LEFT JOIN shipments s ON s.order_id = o.id WHERE o.status IN ('confirmed','packed') AND s.id IS NULL ORDER BY o.id`).all())));

/* ---------------- Customers ---------------- */
router.get('/customers', wrap((req, res) => {
  const { q } = req.query;
  res.json(db.prepare(`SELECT c.*, COUNT(o.id) orders, COALESCE(SUM(CASE WHEN o.status != 'cancelled' THEN o.total END),0) spent, MAX(o.created_at) last_order
    FROM customers c LEFT JOIN orders o ON o.customer_id = c.id
    ${q ? "WHERE c.name LIKE ? ESCAPE '\\' OR c.email LIKE ? ESCAPE '\\' OR c.phone LIKE ? ESCAPE '\\'" : ''} GROUP BY c.id ORDER BY spent DESC`).all(...(q ? [like(q), like(q), like(q)] : [])));
}));
router.get('/customers/:id', wrap((req, res) => {
  const id = int(req.params.id);
  const c = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  if (!c) throw new HttpError(404, 'Customer not found.');
  res.json({ ...c, orders: db.prepare('SELECT id,number,status,total,created_at FROM orders WHERE customer_id = ? ORDER BY id DESC').all(id) });
}));
router.put('/customers/:id/block', wrap((req, res) => {
  const r = db.prepare('UPDATE customers SET blocked = ? WHERE id = ?').run(req.body.blocked ? 1 : 0, int(req.params.id));
  if (!r.changes) throw new HttpError(404, 'Customer not found.');
  res.json({ ok: true });
}));

/* ---------------- Offers ---------------- */
function cleanOffer(b) {
  const code = String(b.code || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{3,20}$/.test(code)) throw new HttpError(400, 'Code must be 3–20 letters/numbers.');
  if (!['percent', 'flat'].includes(b.type)) throw new HttpError(400, 'Choose percent or flat.');
  const value = int(b.value);
  if (value < 1 || (b.type === 'percent' && value > 90)) throw new HttpError(400, b.type === 'percent' ? 'Percent must be 1–90.' : 'Value must be at least ₹1.');
  const date = (d) => { if (!d) return null; if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new HttpError(400, 'Dates must be YYYY-MM-DD.'); return d; };
  const starts_at = date(b.starts_at), ends_at = date(b.ends_at);
  if (starts_at && ends_at && ends_at < starts_at) throw new HttpError(400, 'End date is before start date.');
  return { code, description: (b.description || '').slice(0, 120) || null, type: b.type, value, min_order: Math.max(0, int(b.min_order)),
    max_discount: b.max_discount ? int(b.max_discount) : null, starts_at, ends_at, usage_limit: b.usage_limit ? int(b.usage_limit) : null, active: b.active === false || b.active === 0 ? 0 : 1 };
}
router.get('/offers', (_req, res) => res.json(db.prepare('SELECT * FROM offers ORDER BY active DESC, id DESC').all()));
router.post('/offers', wrap((req, res) => {
  const o = cleanOffer(req.body);
  try {
    const r = db.prepare(`INSERT INTO offers (code,description,type,value,min_order,max_discount,starts_at,ends_at,usage_limit,active)
      VALUES (@code,@description,@type,@value,@min_order,@max_discount,@starts_at,@ends_at,@usage_limit,@active)`).run(o);
    res.status(201).json(db.prepare('SELECT * FROM offers WHERE id = ?').get(r.lastInsertRowid));
  } catch (e) { if (isUnique(e)) throw new HttpError(409, 'That code already exists.'); throw e; }
}));
router.put('/offers/:id', wrap((req, res) => {
  const id = int(req.params.id), o = cleanOffer(req.body);
  try {
    const r = db.prepare(`UPDATE offers SET code=@code,description=@description,type=@type,value=@value,min_order=@min_order,max_discount=@max_discount,
      starts_at=@starts_at,ends_at=@ends_at,usage_limit=@usage_limit,active=@active WHERE id=@id`).run({ ...o, id });
    if (!r.changes) throw new HttpError(404, 'Offer not found.');
  } catch (e) { if (isUnique(e)) throw new HttpError(409, 'That code already exists.'); throw e; }
  res.json(db.prepare('SELECT * FROM offers WHERE id = ?').get(id));
}));
router.delete('/offers/:id', wrap((req, res) => {
  const id = int(req.params.id), o = db.prepare('SELECT * FROM offers WHERE id = ?').get(id);
  if (!o) throw new HttpError(404, 'Offer not found.');
  if (o.used_count > 0) { db.prepare('UPDATE offers SET active = 0 WHERE id = ?').run(id); return res.json({ ok: true, deactivated: true }); }
  db.prepare('DELETE FROM offers WHERE id = ?').run(id); res.json({ ok: true });
}));

module.exports = router;
