// Optional: fills the DB with demo customers/orders so the admin panel has something to show.
// Usage: npm run seed:demo   (safe to run once; skips if orders already exist)
const { db, seed } = require('./db');
const O = require('./orders');
seed();
if (db.prepare('SELECT 1 FROM orders LIMIT 1').get()) { console.log('Orders already exist — skipping.'); process.exit(0); }

const people = [
  ['Ananya Sharma', 'ananya@example.com', '9810011122', '12 Lotus Apartments, Vasant Kunj', 'New Delhi', '110070'],
  ['Meera Iyer', 'meera@example.com', '9845022233', '48 Temple Road, Mylapore', 'Chennai', '600004'],
  ['Pooja Patel', 'pooja@example.com', '9898033344', '7 Garden View, Navrangpura', 'Ahmedabad', '380009'],
  ['Riya Banerjee', 'riya@example.com', '9830044455', '22 Park Street', 'Kolkata', '700016'],
  ['Simran Kaur', 'simran@example.com', '9876055566', '5 Model Town', 'Ludhiana', '141002'],
];
const mk = (p) => ({ name: p[0], email: p[1], phone: p[2], address: p[3], city: p[4], pincode: p[5] });
const plan = [
  [0, [[1, 1], [15, 2]], 'FESTIVE10', 'delivered'],
  [1, [[6, 1]], null, 'shipped'],
  [2, [[9, 1], [10, 1]], 'FESTIVE10', 'packed'],
  [3, [[11, 2], [13, 1]], null, 'confirmed'],
  [4, [[2, 1]], 'WELCOME500', 'pending'],
  [0, [[16, 1]], null, 'pending'],
  [1, [[14, 1], [17, 1]], null, 'cancelled'],
  [3, [[3, 1]], null, 'delivered'],
];
for (const [pi, items, code, target] of plan) {
  const r = O.createOrder({ customer: mk(people[pi]), items: items.map(([id, qty]) => ({ id, qty })), couponCode: code, paymentMethod: pi % 2 ? 'upi' : 'cod' });
  const path = { pending: [], confirmed: ['confirmed'], packed: ['confirmed', 'packed'], shipped: ['confirmed', 'packed'], delivered: ['confirmed', 'packed'], cancelled: ['cancelled'] }[target];
  path.forEach((s) => O.setOrderStatus(r.id, s));
  if (target === 'shipped') O.upsertShipment(r.id, { carrier: 'Delhivery', tracking_no: 'DLV' + (100000 + r.id), status: 'in_transit', eta: '2026-11-24' });
  if (target === 'delivered') { O.upsertShipment(r.id, { carrier: 'Blue Dart', tracking_no: 'BD' + (500000 + r.id), status: 'picked_up' }); O.upsertShipment(r.id, { carrier: 'Blue Dart', tracking_no: 'BD' + (500000 + r.id), status: 'delivered' }); }
}
console.log('Demo data added.');
