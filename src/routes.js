const r = require('express').Router(), crypto = require('crypto'), Razorpay = require('razorpay');
const db = require('./db'), { auth, admin } = require('./auth');
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);
const inc = { category: true, images: { orderBy: { sort: 'asc' } } };
// Shapes a DB product into what the frontend expects
const shape = p => ({ ...p, category: p.category.slug, images: p.images.map(i => i.url) });
const rzp = process.env.RAZORPAY_KEY_ID ? new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET }) : null;

const findVoucher = async (code, userId, subtotal) => {
  if (!code) return null;
  const v = await db.voucher.findUnique({ where: { code: code.trim().toUpperCase() } });
  return v && v.active && !v.used && (!v.userId || v.userId === userId) && subtotal >= v.minTotal ? v : null;
};
// ---- Products & categories (public) ----
r.get('/categories', wrap(async (req, res) => res.json(await db.category.findMany())));
r.get('/products', wrap(async (req, res) => {
  const { category, type, q, min, max, sort } = req.query;
  const where = { ...(type && { type }), ...(category && { category: { slug: category } }), ...(q && { name: { contains: q, mode: 'insensitive' } }),
    ...((min || max) && { price: { ...(min && { gte: +min }), ...(max && { lte: +max }) } }) };
  const orderBy = { 'price-asc': { price: 'asc' }, 'price-desc': { price: 'desc' }, newest: { createdAt: 'desc' } }[sort] || { featured: 'desc' };
  res.json((await db.product.findMany({ where, orderBy, include: inc })).map(shape));
}));
r.get('/products/:id', wrap(async (req, res) => {
  const p = await db.product.findUnique({ where: { id: req.params.id }, include: inc });
  p ? res.json(shape(p)) : res.status(404).json({ error: 'Product not found' });
}));

// ---- My account: profile, orders, vouchers ----
r.get('/me', auth, wrap(async (req, res) => {
  const id = req.user.id;
  const user = await db.user.findUnique({ where: { id }, select: { id: true, name: true, email: true, createdAt: true } });
  if (!user) return res.status(401).json({ error: 'Please log in to continue' });
  const [orders, vouchers] = await Promise.all([
    db.order.findMany({ where: { userId: id }, include: { items: true }, orderBy: { createdAt: 'desc' } }),
    db.voucher.findMany({ where: { active: true, OR: [{ userId: id }, { userId: null }] }, orderBy: { createdAt: 'desc' } })]);
  res.json({ user, orders, vouchers });
}));
r.post('/voucher/check', auth, wrap(async (req, res) => {
  const v = await findVoucher(req.body.code, req.user.id, +req.body.total || 0);
  if (!v) return res.status(400).json({ error: 'Voucher is invalid, already used, or your bag is below its minimum' });
  res.json({ code: v.code, percent: v.percent, discount: Math.floor(req.body.total * v.percent / 100) });
}));
// ---- Saved cart & wishlist (synced from the browser when logged in) ----
r.get('/me/saved', auth, wrap(async (req, res) => {
  const [cart, wish] = await Promise.all([db.cartItem.findMany({ where: { userId: req.user.id } }), db.wishlistItem.findMany({ where: { userId: req.user.id } })]);
  res.json({ cart: cart.map(c => ({ id: c.productId, qty: c.qty })), wish: wish.map(w => w.productId) });
}));
r.put('/me/saved', auth, wrap(async (req, res) => {
  const userId = req.user.id, { cart = [], wish = [] } = req.body;
  await db.$transaction([db.cartItem.deleteMany({ where: { userId } }), db.wishlistItem.deleteMany({ where: { userId } }),
    db.cartItem.createMany({ data: cart.map(c => ({ userId, productId: c.id, qty: c.qty })), skipDuplicates: true }),
    db.wishlistItem.createMany({ data: wish.map(productId => ({ userId, productId })), skipDuplicates: true })]);
  res.json({ ok: true });
}));

// ---- Orders & Razorpay test payment ----
r.post('/orders', auth, wrap(async (req, res) => {
  const { items, address: a } = req.body;
  if (!items?.length) return res.status(400).json({ error: 'Your bag is empty' });
  if (!a?.name || !a.line || !a.city || !/^\d{10}$/.test(a.phone || '') || !/^\d{6}$/.test(a.pincode || ''))
    return res.status(400).json({ error: 'Fill in name, address, city, a 10-digit phone and a 6-digit pincode' });
  const products = await db.product.findMany({ where: { id: { in: items.map(i => i.id) } } });
  const lines = items.map(i => { const p = products.find(x => x.id === i.id); return p && { productId: p.id, name: p.name, price: p.price, qty: Math.max(1, +i.qty || 1) }; });
  if (lines.includes(undefined)) return res.status(400).json({ error: 'A product in your bag no longer exists' });
  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const v = await findVoucher(req.body.voucher, req.user.id, subtotal);
  if (req.body.voucher && !v) return res.status(400).json({ error: 'Voucher is invalid, already used, or your bag is below its minimum' });
  const discount = v ? Math.floor(subtotal * v.percent / 100) : 0, total = subtotal - discount;
  const order = await db.order.create({ data: { userId: req.user.id, total, discount, voucherCode: v?.code, shipName: a.name, shipPhone: a.phone, shipLine: a.line, shipCity: a.city, shipPincode: a.pincode, items: { create: lines } } });
  if (v?.userId) await db.voucher.update({ where: { id: v.id }, data: { used: true } });
  if (!rzp) return res.json({ order: await db.order.update({ where: { id: order.id }, data: { status: 'paid', paymentId: 'sim_' + Date.now() } }) });
  const ro = await rzp.orders.create({ amount: total * 100, currency: 'INR', receipt: order.id });
  await db.order.update({ where: { id: order.id }, data: { rzpOrderId: ro.id } });
  res.json({ order, rzp: { key: process.env.RAZORPAY_KEY_ID, orderId: ro.id, amount: ro.amount } });
}));
r.post('/orders/:id/verify', auth, wrap(async (req, res) => {
  const { razorpay_order_id: o, razorpay_payment_id: p, razorpay_signature: s } = req.body;
  const ok = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET).update(o + '|' + p).digest('hex') === s;
  if (!ok) return res.status(400).json({ error: 'Payment could not be verified' });
  res.json(await db.order.update({ where: { id: req.params.id }, data: { status: 'paid', paymentId: p } }));
}));
r.get('/orders/mine', auth, wrap(async (req, res) => res.json(await db.order.findMany({ where: { userId: req.user.id }, include: { items: true }, orderBy: { createdAt: 'desc' } }))));

// ---- Admin ----
const A = [auth, admin];
const productData = async b => ({ name: b.name, description: b.description || '', price: +b.price, purity: b.purity, weight: b.weight, stock: +b.stock || 0, type: b.type || 'necklace', featured: !!b.featured,
  category: { connect: { slug: b.category } } });
r.post('/admin/products', A, wrap(async (req, res) => res.json(await db.product.create({ data: { ...(await productData(req.body)), images: { create: (req.body.images || []).map((url, sort) => ({ url, sort })) } } }))));
r.put('/admin/products/:id', A, wrap(async (req, res) => {
  await db.productImage.deleteMany({ where: { productId: req.params.id } });
  res.json(await db.product.update({ where: { id: req.params.id }, data: { ...(await productData(req.body)), images: { create: (req.body.images || []).map((url, sort) => ({ url, sort })) } } }));
}));
r.delete('/admin/products/:id', A, wrap(async (req, res) => { await db.product.delete({ where: { id: req.params.id } }); res.json({ ok: true }); }));
r.post('/admin/upload', A, wrap(async (req, res) => { // body: { name, data: "data:image/jpeg;base64,..." }
  const [, type, b64] = req.body.data.match(/^data:(.+);base64,(.+)$/) || [];
  if (!type?.startsWith('image/')) return res.status(400).json({ error: 'Upload a JPG, PNG or WebP image' });
  const file = Date.now() + '-' + req.body.name.replace(/[^\w.]/g, '');
  const up = await fetch(`${process.env.SUPABASE_URL}/storage/v1/object/products/${file}`, { method: 'POST', body: Buffer.from(b64, 'base64'),
    headers: { Authorization: 'Bearer ' + process.env.SUPABASE_SERVICE_KEY, 'Content-Type': type } });
  if (!up.ok) return res.status(500).json({ error: 'Image upload failed: ' + await up.text() });
  res.json({ url: `${process.env.SUPABASE_URL}/storage/v1/object/public/products/${file}` });
}));
r.get('/admin/vouchers', A, wrap(async (req, res) => res.json(await db.voucher.findMany({ include: { user: { select: { name: true } } }, orderBy: { createdAt: 'desc' } }))));
r.post('/admin/vouchers', A, wrap(async (req, res) => {
  const { code, percent, minTotal } = req.body;
  if (!code || !(+percent > 0 && +percent <= 90)) return res.status(400).json({ error: 'Enter a code and a discount between 1 and 90' });
  res.json(await db.voucher.create({ data: { code: code.trim().toUpperCase(), percent: +percent, minTotal: +minTotal || 0 } }));
}));
r.delete('/admin/vouchers/:id', A, wrap(async (req, res) => { await db.voucher.delete({ where: { id: +req.params.id } }); res.json({ ok: true }); }));
r.get('/admin/orders', A, wrap(async (req, res) => res.json(await db.order.findMany({ include: { items: true, user: { select: { name: true, email: true } } }, orderBy: { createdAt: 'desc' } }))));
r.put('/admin/orders/:id/status', A, wrap(async (req, res) => res.json(await db.order.update({ where: { id: req.params.id }, data: { status: req.body.status } }))));
r.get('/admin/customers', A, wrap(async (req, res) => res.json(await db.user.findMany({ where: { role: 'customer' }, select: { id: true, name: true, email: true, createdAt: true, _count: { select: { orders: true } } } }))));
r.get('/admin/report', A, wrap(async (req, res) => {
  const items = await db.orderItem.findMany({ where: { order: { status: { notIn: ['pending', 'cancelled'] } } }, include: { product: { include: { category: true } }, order: true } });
  const byCategory = {}, byDay = {}; let revenue = 0; const orders = new Set();
  for (const i of items) { const v = i.price * i.qty; revenue += v; orders.add(i.orderId);
    const c = i.product?.category.name || 'Removed'; byCategory[c] = (byCategory[c] || 0) + v;
    const d = i.order.createdAt.toISOString().slice(0, 10); byDay[d] = (byDay[d] || 0) + v; }
  res.json({ revenue, orders: orders.size, customers: await db.user.count({ where: { role: 'customer' } }), products: await db.product.count(), byCategory, byDay });
}));
module.exports = r;
