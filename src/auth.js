const router = require('express').Router(), bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken');
const db = require('./db');
const sign = u => jwt.sign({ id: u.id, role: u.role, name: u.name }, process.env.JWT_SECRET, { expiresIn: '7d' });
const pub = u => ({ id: u.id, name: u.name, email: u.email, role: u.role });

router.post('/register', async (req, res, next) => { try {
  const { name, email, password } = req.body;
  if (!name || !/^\S+@\S+\.\S+$/.test(email || '') || (password || '').length < 6)
    return res.status(400).json({ error: 'Enter a name, a valid email and a password of at least 6 characters' });
  if (await db.user.findUnique({ where: { email: email.toLowerCase() } })) return res.status(409).json({ error: 'This email is already registered' });
  const u = await db.user.create({ data: { name, email: email.toLowerCase(), password: await bcrypt.hash(password, 10) } });
  await db.voucher.create({ data: { code: 'WELCOME-' + Math.random().toString(36).slice(2, 7).toUpperCase(), percent: 10, minTotal: 5000, userId: u.id } });
  res.json({ token: sign(u), user: pub(u) });
} catch (e) { next(e); } });

router.post('/login', async (req, res, next) => { try {
  const u = await db.user.findUnique({ where: { email: (req.body.email || '').toLowerCase() } });
  if (!u || !(await bcrypt.compare(req.body.password || '', u.password)))
    return res.status(401).json({ error: 'Email or password is incorrect' });
  res.json({ token: sign(u), user: pub(u) });
} catch (e) { next(e); } });

// Middleware: checks the token like a security guard checks an ID card
const auth = (req, res, next) => {
  try { req.user = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), process.env.JWT_SECRET); next(); }
  catch { res.status(401).json({ error: 'Please log in to continue' }); }
};
const admin = (req, res, next) => req.user.role === 'admin' ? next() : res.status(403).json({ error: 'Admins only' });
module.exports = { router, auth, admin };
