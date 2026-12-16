require('dotenv').config();
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User, Customer, Invoice, Expense, Payment } = require('./models');
const { authMiddleware, getJwtSecret } = require('./auth');
const { assertValid, sanitizeExpense } = require('./validation');

const app = express();
const PORT = Number(process.env.API_PORT || process.env.PORT || 3001);
const dbConnectTimeoutMs = Number(process.env.MONGO_SERVER_SELECTION_TIMEOUT_MS || 5000);
const isProduction = process.env.NODE_ENV === 'production';
const allowedOrigins = (process.env.CORS_ORIGIN || '')
  .split(',').map((origin) => origin.trim()).filter(Boolean);

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) throw new Error('PORT must be a valid TCP port');
if (isProduction && !process.env.MONGO_URI) throw new Error('MONGO_URI must be set in production');
getJwtSecret();

app.disable('x-powered-by');
if (process.env.TRUST_PROXY === 'true') app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  next();
});
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  const origin = req.get('origin');
  const protocol = process.env.VERCEL === '1' ? 'https' : req.protocol;
  if (!origin || origin === protocol + '://' + req.get('host')) return next();
  if (!allowedOrigins.includes(origin)) return res.status(403).json({ error: 'Origin denied' });
  return cors({ origin: true, allowedHeaders: ['Content-Type', 'Authorization'] })(req, res, next);
});
app.use(express.json({ limit: '100kb' }));

const loginAttempts = new Map();
function limitLogin(req, res, next) {
  const key = (req.path.includes('password') ? 'recovery:' : 'login:') + (req.ip || 'unknown');
  const now = Date.now();
  const current = loginAttempts.get(key) || { count: 0, startedAt: now };
  if (now - current.startedAt > 15 * 60 * 1000) Object.assign(current, { count: 0, startedAt: now });
  current.count += 1;
  loginAttempts.set(key, current);
  if (current.count > 10) return res.status(429).json({ error: 'Too many authentication attempts. Try again later.' });
  return next();
}

const signupConflict = 'This email may already be registered. Sign in or use another email address.';
const publicUser = (user) => ({ id: user._id.toString(), businessName: user.businessName });
const publicRecord = (record) => {
  const object = record.toObject ? record.toObject() : record;
  const { _id, __v, userId, ...safe } = object;
  return safe;
};

app.get(['/health', '/api/health'], async (req, res) => {
  try {
    await connectDb();
    await mongoose.connection.db.command({ ping: 1 }, { timeoutMS: 3000 });
    const topology = await mongoose.connection.db.command({ hello: 1 });
    if (!topology.setName && topology.msg !== 'isdbgrid') throw new Error('Transactions require a replica set');
    res.json({ status: 'ok' });
  } catch (error) {
    // Never log connection strings or driver messages containing hostnames.
    console.error('Database readiness failed', error.name, error.code, error.cause?.code);
    res.status(503).json({ status: 'unavailable' });
  }
});

require('./recovery')(app, connectDb, limitLogin);

app.use('/api', async (req, res, next) => {
  if (req.path === '/auth/login' || req.path === '/auth/register') return next();
  authMiddleware(req, res, async () => {
    try {
      await connectDb();
      const account = await User.findById(req.userId, 'sessionVersion');
      if (!account || (account.sessionVersion ?? 0) !== req.sessionVersion)
        return res.status(401).json({ error: 'Invalid or expired token' });
    }
    catch { return res.status(503).json({ error: 'Database unavailable' }); }
    next();
  });
});

app.post('/api/auth/register', limitLogin, async (req, res, next) => {
  try {
    const { businessName, email, password } = req.body || {};
    assertValid(typeof businessName === 'string' && businessName.trim().length >= 2 && businessName.trim().length <= 120, 'Business name must be 2 to 120 characters');
    assertValid(typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && email.trim().length <= 254, 'A valid email is required');
    assertValid(typeof password === 'string' && password.length >= 12 && password.length <= 128, 'Password must be 12 to 128 characters');
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedBusinessName = businessName.trim();
    await connectDb();
    const existingUser = await User.exists({ email: normalizedEmail });
    if (existingUser) return res.status(409).json({ error: signupConflict });
    const user = await User.create({ businessName: normalizedBusinessName, email: normalizedEmail, password: await bcrypt.hash(password, 12) });
    const token = jwt.sign({ userId: user._id.toString(), sessionVersion: user.sessionVersion ?? 0 }, getJwtSecret(), { expiresIn: '7d', issuer: 'hisabdar', audience: 'hisabdar-web' });
    return res.status(201).json({ token, ...publicUser(user) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: signupConflict });
    return next(error);
  }
});

app.post('/api/auth/login', limitLogin, async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    assertValid(typeof email === 'string' && typeof password === 'string', 'Email and password are required');
    await connectDb();
    const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+password');
    if (!user || !(await bcrypt.compare(password, user.password))) return res.status(401).json({ error: 'Invalid email or password' });
    const token = jwt.sign({ userId: user._id.toString(), sessionVersion: user.sessionVersion ?? 0 }, getJwtSecret(), { expiresIn: '7d', issuer: 'hisabdar', audience: 'hisabdar-web' });
    return res.json({ token, ...publicUser(user) });
  } catch (error) { return next(error); }
});

// All accounting records are scoped to the authenticated business. IDs and totals are server-owned.
require('./mail/routes')(app);
require('./books')(app,publicRecord);
app.get('/api/customers', async (req, res, next) => { try { res.json((await Customer.find({ userId: req.userId }).sort({ createdAt: -1 })).map(publicRecord)); } catch (error) { next(error); } });

app.get('/api/invoices', async (req, res, next) => { try { res.json((await Invoice.find({ userId: req.userId }).sort({ date: -1, createdAt: -1 })).map(publicRecord)); } catch (error) { next(error); } });

app.get('/api/expenses', async (req, res, next) => { try { res.json((await Expense.find({ userId: req.userId }).sort({ date: -1, createdAt: -1 })).map(publicRecord)); } catch (error) { next(error); } });
app.post('/api/expenses', async (req, res, next) => { try { const expense = await Expense.create({ ...sanitizeExpense(req.body), id: crypto.randomUUID(), userId: req.userId }); res.status(201).json(publicRecord(expense)); } catch (error) { next(error); } });
app.put('/api/expenses/:id', async (req, res, next) => { try { const expense = await Expense.findOneAndUpdate({ id: req.params.id, userId: req.userId }, sanitizeExpense(req.body, { partial: true }), { returnDocument: 'after', runValidators: true }); if (!expense) return res.status(404).json({ error: 'Expense not found' }); return res.json(publicRecord(expense)); } catch (error) { return next(error); } });
app.delete('/api/expenses/:id', async (req, res, next) => { try { const expense = await Expense.findOneAndDelete({ id: req.params.id, userId: req.userId }); if (!expense) return res.status(404).json({ error: 'Expense not found' }); return res.status(204).send(); } catch (error) { return next(error); } });

app.get('/api/payments', async (req, res, next) => { try { res.json((await Payment.find({ userId: req.userId }).sort({ date: -1, createdAt: -1 })).map(publicRecord)); } catch (error) { next(error); } });

app.post('/api/ai/generate', async (req, res, next) => {
  try {
    const { prompt } = req.body || {};
    assertValid(typeof prompt === 'string' && prompt.length > 0 && prompt.length <= 2000, 'Invalid AI request');
    if (!process.env.GEMINI_API_KEY) return res.status(503).json({ error: 'AI assistance is not configured' });
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }), signal: AbortSignal.timeout(15000) });
    if (!response.ok) return res.status(502).json({ error: 'AI assistance is temporarily unavailable' });
    const body = await response.json();
    const text = body.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return res.status(502).json({ error: 'AI assistance returned an empty response' });
    return res.json({ text });
  } catch (error) { return next(error); }
});

app.use((req, res) => res.status(404).json({ error: 'Route not found' }));
app.use((error, req, res, next) => {
  if (error.name === 'MongooseServerSelectionError' || error.name === 'MongoServerSelectionError')
    return res.status(503).json({ error: 'Database unavailable' });
  if (error.code === 11000) return res.status(409).json({ error: 'A record with that value already exists' });
  const status = error.statusCode || (error.name === 'ValidationError' || error.name === 'CastError' ? 400 : 500);
  if (status >= 500) console.error('API operation failed',status);
  return res.status(status).json({ error: status >= 500 ? 'Internal server error' : error.message });
});

let connectionPromise;
async function connectDb() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!connectionPromise) {
    connectionPromise = mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hisabdar', { serverSelectionTimeoutMS: dbConnectTimeoutMs })
      .finally(() => {
        connectionPromise = undefined;
      });
  }
  return connectionPromise;
}

async function start() {
  await connectDb();
  const server = app.listen(PORT, () => console.log(`Hisabdar API listening on port ${PORT}`));
  const shutdown = async (signal) => { console.log(`${signal} received; shutting down`); server.close(async () => { await mongoose.disconnect(); process.exit(0); }); };
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}

if (require.main === module) start().catch((error) => { console.error('Unable to start API:', error.message); process.exit(1); });
module.exports = { app, connectDb, start };
