// SQLite via Node's built-in node:sqlite (no native build step needed).
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'store.db');
fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
const db = new DatabaseSync(DB_FILE);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, password_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, hi TEXT, image TEXT
);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sku TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category_id TEXT NOT NULL REFERENCES categories(id),
  fabric TEXT, image TEXT,
  price INTEGER NOT NULL CHECK (price >= 0),
  mrp INTEGER NOT NULL CHECK (mrp >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 5,
  tag TEXT, rating REAL DEFAULT 4.5,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS stock_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id),
  delta INTEGER NOT NULL, reason TEXT NOT NULL, note TEXT, ref TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, phone TEXT,
  address TEXT, city TEXT, pincode TEXT,
  blocked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS offers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL, description TEXT,
  type TEXT NOT NULL CHECK (type IN ('percent','flat')),
  value INTEGER NOT NULL CHECK (value > 0),
  min_order INTEGER NOT NULL DEFAULT 0,
  max_discount INTEGER,
  starts_at TEXT, ends_at TEXT,
  usage_limit INTEGER, used_count INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT UNIQUE NOT NULL,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','confirmed','packed','shipped','delivered','cancelled')),
  subtotal INTEGER NOT NULL, discount INTEGER NOT NULL DEFAULT 0,
  shipping_fee INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL,
  offer_code TEXT, payment_method TEXT NOT NULL DEFAULT 'cod',
  ship_name TEXT, ship_phone TEXT, ship_address TEXT, ship_city TEXT, ship_pincode TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id),
  name TEXT NOT NULL, price INTEGER NOT NULL, qty INTEGER NOT NULL CHECK (qty > 0)
);
CREATE TABLE IF NOT EXISTS order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS shipments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  carrier TEXT NOT NULL, tracking_no TEXT,
  status TEXT NOT NULL DEFAULT 'label_created'
    CHECK (status IN ('label_created','picked_up','in_transit','out_for_delivery','delivered','returned')),
  eta TEXT, shipped_at TEXT, delivered_at TEXT, note TEXT
);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_moves_product ON stock_movements(product_id);
`);

/** Run fn inside a transaction; rolls back on any throw. */
let txDepth = 0;
function tx(fn) {
  // Re-entrant: the outermost call is a real transaction, nested calls use savepoints.
  const sp = `sp${txDepth}`;
  db.exec(txDepth === 0 ? 'BEGIN IMMEDIATE' : `SAVEPOINT ${sp}`);
  txDepth++;
  try {
    const r = fn();
    txDepth--; db.exec(txDepth === 0 ? 'COMMIT' : `RELEASE ${sp}`);
    return r;
  } catch (e) {
    txDepth--; db.exec(txDepth === 0 ? 'ROLLBACK' : `ROLLBACK TO ${sp}; RELEASE ${sp}`);
    throw e;
  }
}

/* ---------- password hashing (scrypt) ---------- */
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(pw, salt, 64).toString('hex')}`;
}
function verifyPassword(pw, stored) {
  const [salt, hash] = stored.split(':');
  const a = Buffer.from(hash, 'hex'), b = crypto.scryptSync(pw, salt, 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ---------- seed (only when empty) ---------- */
function seed() {
  const seedInfo = {};
  if (!db.prepare('SELECT 1 FROM admins LIMIT 1').get()) {
    if (process.env.NODE_ENV === 'production' && !(process.env.ADMIN_PASSWORD || '').trim())
      throw new Error('Set ADMIN_PASSWORD (and optionally ADMIN_EMAIL) before first start in production.');
    if (process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.length < 8) throw new Error('ADMIN_PASSWORD must be at least 8 characters.');
    const email = (process.env.ADMIN_EMAIL || 'owner@rangreza.local').trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD || crypto.randomBytes(6).toString('base64url');
    db.prepare('INSERT INTO admins (email,name,password_hash) VALUES (?,?,?)').run(email, 'Store Owner', hashPassword(password));
    seedInfo.admin = { email, password: process.env.ADMIN_PASSWORD ? '(from ADMIN_PASSWORD)' : password };
  }
  if (!db.prepare('SELECT 1 FROM products LIMIT 1').get()) {
    const catalog = require('../data/products.json');
    tx(() => {
      const insCat = db.prepare('INSERT INTO categories (id,name,hi,image) VALUES (?,?,?,?)');
      catalog.categories.forEach((c) => insCat.run(c.id, c.name, c.hi, `/images/${c.image}.jpg`));
      const insP = db.prepare(`INSERT INTO products (sku,name,category_id,fabric,image,price,mrp,stock,low_stock_threshold,tag,rating)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
      const insM = db.prepare('INSERT INTO stock_movements (product_id,delta,reason,note) VALUES (?,?,?,?)');
      catalog.products.forEach((p, i) => {
        const stock = [14, 3, 22, 0, 9, 4, 7, 12, 18, 6, 30, 2, 15, 11, 25, 8, 5][i] ?? 10;
        const sku = `RG-${p.category.slice(0, 3).toUpperCase()}-${String(p.id).padStart(3, '0')}`;
        const r = insP.run(sku, p.name, p.category, p.fabric, `/images/${p.image}.jpg`, p.price, p.mrp, stock, 5, p.tag, p.rating);
        if (stock) insM.run(r.lastInsertRowid, stock, 'initial', 'Opening stock');
      });
      db.prepare(`INSERT INTO offers (code,description,type,value,min_order,max_discount,usage_limit,active)
        VALUES ('FESTIVE10','10% off the festive edit','percent',10,2000,1500,NULL,1),
               ('WELCOME500','Flat ₹500 off your first order','flat',500,3000,NULL,200,1)`).run();
    });
    seedInfo.products = catalog.products.length;
  }
  return seedInfo;
}

module.exports = { db, tx, seed, hashPassword, verifyPassword };
