// Order / stock / offer business rules, shared by storefront and admin routes.
const { db, tx } = require('./db');

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const FREE_SHIPPING_OVER = 2999, SHIPPING_FEE = 99;

const TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['packed', 'cancelled'],
  packed: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [], cancelled: [],
};

/** Returns {offer, discount}; throws HttpError(400) with a user-facing reason if not applicable. */
function evaluateOffer(code, subtotal) {
  const offer = db.prepare('SELECT * FROM offers WHERE code = ?').get(String(code).trim().toUpperCase());
  const now = new Date().toISOString().slice(0, 10);
  if (!offer || !offer.active) throw new HttpError(400, 'This code is not valid.');
  if (offer.starts_at && now < offer.starts_at) throw new HttpError(400, 'This offer has not started yet.');
  if (offer.ends_at && now > offer.ends_at) throw new HttpError(400, 'This offer has expired.');
  if (offer.usage_limit != null && offer.used_count >= offer.usage_limit) throw new HttpError(400, 'This offer is fully redeemed.');
  if (subtotal < offer.min_order) throw new HttpError(400, `Add ₹${offer.min_order - subtotal} more to use ${offer.code}.`);
  let discount = offer.type === 'percent' ? Math.floor(subtotal * offer.value / 100) : offer.value;
  if (offer.max_discount) discount = Math.min(discount, offer.max_discount);
  return { offer, discount: Math.min(discount, subtotal) };
}

function adjustStock(productId, delta, reason, note, ref) {
  const p = db.prepare('SELECT stock FROM products WHERE id = ?').get(productId);
  if (!p) throw new HttpError(404, 'Product not found.');
  if (p.stock + delta < 0) throw new HttpError(409, 'Stock cannot go below zero.');
  db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(delta, productId);
  db.prepare('INSERT INTO stock_movements (product_id,delta,reason,note,ref) VALUES (?,?,?,?,?)').run(productId, delta, reason, note || null, ref || null);
}

function createOrder({ customer, items, couponCode, paymentMethod }) {
  const c = customer || {};
  for (const f of ['name', 'email', 'phone', 'address', 'city', 'pincode'])
    if (!c[f] || !String(c[f]).trim()) throw new HttpError(400, `Please provide ${f}.`);
  if (!/^\S+@\S+\.\S+$/.test(c.email)) throw new HttpError(400, 'Please provide a valid email.');
  if (!/^\d{6}$/.test(String(c.pincode))) throw new HttpError(400, 'Pincode must be 6 digits.');
  if (!Array.isArray(items) || !items.length) throw new HttpError(400, 'Your bag is empty.');

  return tx(() => {
    const email = c.email.trim().toLowerCase();
    let cust = db.prepare('SELECT * FROM customers WHERE email = ?').get(email);
    if (cust?.blocked) throw new HttpError(403, 'This account cannot place orders.');
    if (cust) {
      db.prepare('UPDATE customers SET name=?,phone=?,address=?,city=?,pincode=? WHERE id=?')
        .run(c.name.trim(), c.phone.trim(), c.address.trim(), c.city.trim(), String(c.pincode), cust.id);
    } else {
      cust = { id: db.prepare('INSERT INTO customers (name,email,phone,address,city,pincode) VALUES (?,?,?,?,?,?)')
        .run(c.name.trim(), email, c.phone.trim(), c.address.trim(), c.city.trim(), String(c.pincode)).lastInsertRowid };
    }

    // Merge duplicate lines; validate against live DB prices (never trust client prices).
    const merged = new Map();
    for (const it of items) {
      const qty = Number(it.qty), id = Number(it.id);
      if (!Number.isInteger(id) || !Number.isInteger(qty) || qty < 1 || qty > 20) throw new HttpError(400, 'Invalid item in bag.');
      merged.set(id, (merged.get(id) || 0) + qty);
    }
    const lines = [];
    for (const [id, qty] of merged) {
      const p = db.prepare('SELECT * FROM products WHERE id = ? AND active = 1').get(id);
      if (!p) throw new HttpError(409, 'An item in your bag is no longer available.');
      if (p.stock < qty) throw new HttpError(409, p.stock ? `Only ${p.stock} left of ${p.name}.` : `${p.name} is out of stock.`);
      lines.push({ p, qty });
    }
    const subtotal = lines.reduce((s, l) => s + l.p.price * l.qty, 0);
    let discount = 0, offerCode = null;
    if (couponCode) {
      const r = evaluateOffer(couponCode, subtotal);
      discount = r.discount; offerCode = r.offer.code;
      db.prepare('UPDATE offers SET used_count = used_count + 1 WHERE id = ?').run(r.offer.id);
    }
    const shipping = subtotal - discount >= FREE_SHIPPING_OVER ? 0 : SHIPPING_FEE;
    const total = subtotal - discount + shipping;
    const number = 'RG' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 1296).toString(36).toUpperCase().padStart(2, '0');

    const oid = db.prepare(`INSERT INTO orders (number,customer_id,subtotal,discount,shipping_fee,total,offer_code,payment_method,ship_name,ship_phone,ship_address,ship_city,ship_pincode)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(number, cust.id, subtotal, discount, shipping, total, offerCode,
      paymentMethod === 'upi' ? 'upi' : 'cod', c.name.trim(), c.phone.trim(), c.address.trim(), c.city.trim(), String(c.pincode)).lastInsertRowid;
    for (const { p, qty } of lines) {
      db.prepare('INSERT INTO order_items (order_id,product_id,name,price,qty) VALUES (?,?,?,?,?)').run(oid, p.id, p.name, p.price, qty);
      adjustStock(p.id, -qty, 'sale', null, number);
    }
    db.prepare('INSERT INTO order_events (order_id,status,note) VALUES (?,?,?)').run(oid, 'pending', 'Order placed');
    return { id: oid, number, subtotal, discount, shipping, total };
  });
}

function setOrderStatus(orderId, next, note) {
  return tx(() => {
    const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    if (!o) throw new HttpError(404, 'Order not found.');
    if (!(TRANSITIONS[o.status] || []).includes(next)) throw new HttpError(409, `Cannot move an order from ${o.status} to ${next}.`);
    if (next === 'cancelled') {
      for (const it of db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId)) adjustStock(it.product_id, it.qty, 'cancel_restock', null, o.number);
      if (o.offer_code) db.prepare('UPDATE offers SET used_count = MAX(used_count - 1, 0) WHERE code = ?').run(o.offer_code);
    }
    db.prepare("UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?").run(next, orderId);
    db.prepare('INSERT INTO order_events (order_id,status,note) VALUES (?,?,?)').run(orderId, next, note || null);
  });
}

/** Create a shipment (moves order to shipped) or update an existing one (delivered closes the order). */
function upsertShipment(orderId, { carrier, tracking_no, status, eta, note }) {
  return tx(() => {
    const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    if (!o) throw new HttpError(404, 'Order not found.');
    if (!carrier || !String(carrier).trim()) throw new HttpError(400, 'Carrier is required.');
    const existing = db.prepare('SELECT * FROM shipments WHERE order_id = ?').get(orderId);
    if (!existing) {
      if (!['confirmed', 'packed'].includes(o.status)) throw new HttpError(409, 'Only confirmed or packed orders can be shipped.');
      db.prepare("INSERT INTO shipments (order_id,carrier,tracking_no,status,eta,shipped_at,note) VALUES (?,?,?,?,?,datetime('now'),?)")
        .run(orderId, carrier.trim(), tracking_no || null, status || 'picked_up', eta || null, note || null);
      if (o.status === 'confirmed') setOrderStatus(orderId, 'packed', 'Packed for dispatch');
      setOrderStatus(orderId, 'shipped', `Shipped via ${carrier.trim()}${tracking_no ? ' · ' + tracking_no : ''}`);
    } else {
      const st = status || existing.status;
      db.prepare("UPDATE shipments SET carrier=?,tracking_no=?,status=?,eta=?,note=?,delivered_at=CASE WHEN ?='delivered' THEN datetime('now') ELSE delivered_at END WHERE id=?")
        .run(carrier.trim(), tracking_no || null, st, eta || null, note || null, st, existing.id);
      if (st === 'delivered' && o.status === 'shipped') setOrderStatus(orderId, 'delivered', 'Delivered');
    }
    return db.prepare('SELECT * FROM shipments WHERE order_id = ?').get(orderId);
  });
}
module.exports = { HttpError, TRANSITIONS, evaluateOffer, adjustStock, createOrder, setOrderStatus, upsertShipment, FREE_SHIPPING_OVER, SHIPPING_FEE };
