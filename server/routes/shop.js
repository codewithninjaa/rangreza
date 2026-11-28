const express = require('express');
const { db } = require('../db');
const O = require('../orders');
const credits = require('../../data/credits.json');

const router = express.Router();
const wrap = (fn) => (req, res, next) => { try { fn(req, res, next); } catch (e) { next(e); } };

router.get('/categories', (_req, res) => res.json(db.prepare('SELECT * FROM categories').all()));

// Public product list: only active items; exposes stock status, not exact counts above the low-stock threshold.
router.get('/products', wrap((req, res) => {
  const { category, sort, q } = req.query;
  const where = ['active = 1'], args = [];
  if (category && category !== 'all') { where.push('category_id = ?'); args.push(category); }
  if (q) { where.push("(name || ' ' || COALESCE(fabric,'') || ' ' || category_id) LIKE ? ESCAPE '\\'"); args.push(`%${String(q).replace(/[%_]/g, '\\$&')}%`); }
  const order = { 'price-asc': 'price ASC', 'price-desc': 'price DESC', rating: 'rating DESC' }[sort] || 'id ASC';
  const rows = db.prepare(`SELECT id,name,category_id category,fabric,price,mrp,tag,rating,image,stock,low_stock_threshold FROM products WHERE ${where.join(' AND ')} ORDER BY ${order}`).all(...args);
  res.json(rows.map(({ stock, low_stock_threshold, ...p }) => ({
    ...p, inStock: stock > 0, maxQty: Math.min(stock, 10), lowStock: stock > 0 && stock <= low_stock_threshold ? stock : null,
  })));
}));

router.post('/coupons/validate', wrap((req, res) => {
  const subtotal = Math.max(0, Math.trunc(Number(req.body.subtotal) || 0));
  const { offer, discount } = O.evaluateOffer(req.body.code || '', subtotal);
  res.json({ code: offer.code, description: offer.description, discount });
}));

router.post('/orders', wrap((req, res) => res.status(201).json(O.createOrder(req.body || {}))));

router.get('/credits', (_req, res) => res.json(credits));
router.get('/config', (_req, res) => res.json({ freeShippingOver: O.FREE_SHIPPING_OVER, shippingFee: O.SHIPPING_FEE, ephemeralStorage: process.env.EPHEMERAL_STORAGE === 'true' }));

module.exports = router;
