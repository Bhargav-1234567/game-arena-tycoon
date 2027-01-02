import { initializeIndex } from './startupDiagnostics.js';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { parse } from 'cookie';
import { rateLimit } from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { z } from 'zod';
import mongoose from 'mongoose';
import { installCommerce } from './commerce.js';
import { configureRenderProxy } from './renderProxy.js';
import { installNotifications } from './notifications.js';

const hash = token => createHash('sha256').update(token).digest('hex');
const duration = 30 * 86400000;
const issuer = 'gaming-zone-api';
const audience = 'gaming-zone-game';
const reject = (res, code, error) => res.status(code).json({ error });
const profile = p => ({ playerId: p.id, linked: !p.googleSub.startsWith('dev:') });

export async function createApp(db, config, log, google = new OAuth2Client(), provider) {
  const Player = db.model('Player', new mongoose.Schema({
    googleSub: { type: String, unique: true, required: true },
    session: { type: String, required: true },
    refreshHash: { type: String, unique: true, sparse: true },
    expires: Date
  }, { timestamps: true }));
  await initializeIndex('players', () => Player.init());
  const app = express();
  if (config.RENDER === 'true' && config.APP_ENV !== 'development') configureRenderProxy(app, log);
  const allowed = (list, id) => !!id && !!list?.split(',').map(s => s.trim()).includes(id);
  const secure = config.NODE_ENV !== 'development';
  const cookieName = secure ? '__Host-gzt' : 'gzt';
  const cookieOptions = { httpOnly: true, secure, sameSite: secure ? 'none' : 'lax', path: '/' };
  app.disable('x-powered-by');
  app.use(helmet(), cors({ origin: config.origins, credentials: true }));
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (req.method !== 'GET' && req.path !== '/api/play/notifications' && (!config.origins.includes(req.get('origin')) || !req.is('application/json'))) {
      return reject(res, 403, 'origin_or_content_type');
    }
    next();
  });
  app.get('/health', (_req, res) => res.sendStatus(db.readyState === 1 ? 204 : 503));
  const sandbox = config.NODE_ENV === 'development' && db.name === 'gzt_accounts_dev' &&
    ['127.0.0.1', 'localhost'].includes(db.host);
  app.use('/api', rateLimit({ windowMs: 60000, limit: 180 }));
  app.use('/api', express.json({ limit: '12kb' }));
  app.use('/api/auth', rateLimit({ windowMs: 60000, limit: 30 }));
  const issue = async (res, filter, create = false) => {
    const token = randomBytes(48).toString('base64url');
    const fields = { refreshHash: hash(token), session: randomUUID(), expires: new Date(Date.now() + duration) };
    const player = await Player.findOneAndUpdate(filter, { $set: fields }, { new: true, upsert: create });
    if (!player) return reject(res, 401, 'session_expired');
    const access = jwt.sign({ sid: player.session }, config.JWT_ACCESS_SECRET,
      { subject: player.id, issuer, audience, expiresIn: '15m', algorithm: 'HS256' });
    res.cookie(cookieName, token, { ...cookieOptions, maxAge: duration });
    res.json({ access, ...profile(player) });
  };
  const authenticate = async (req, res, next) => {
    let claims;
    try {
      const header = req.get('authorization') ?? '';
      if (!header.startsWith('Bearer ')) throw new Error();
      claims = jwt.verify(header.slice(7), config.JWT_ACCESS_SECRET, { algorithms: ['HS256'], issuer, audience });
    } catch { return reject(res, 401, 'invalid_access'); }
    req.owner = { _id: claims.sub, session: claims.sid, expires: { $gt: new Date() } };
    req.player = await Player.findOne(req.owner);
    if (!req.player) return reject(res, 401, 'session_expired');
    next();
  };
  if (sandbox) app.post('/api/auth/mock', (req, res) => {
    const { id } = z.strictObject({ id: z.string().uuid() }).parse(req.body);
    return issue(res, { googleSub: 'dev:' + id }, true);
  });
  app.post('/api/auth/refresh', (req, res) => {
    const token = parse(req.headers.cookie ?? '')[cookieName];
    if (!token) return reject(res, 401, 'session_expired');
    return issue(res, { refreshHash: hash(token), expires: { $gt: new Date() } });
  });
  app.post('/api/auth/logout', authenticate, async (req, res) => {
    await Player.updateOne(req.owner, { $unset: { refreshHash: 1, expires: 1, session: 1 } });
    res.clearCookie(cookieName, cookieOptions).sendStatus(204);
  });
  const identity = async (req, res, next) => {
    if (!config.GOOGLE_CLIENT_ID) return reject(res, 503, 'google_unavailable');
    const { idToken } = z.strictObject({ idToken: z.string().min(1).max(8192) }).parse(req.body);
    try {
      const ticket = await google.verifyIdToken({ idToken, audience: config.GOOGLE_CLIENT_ID });
      req.subject = ticket.getPayload()?.sub;
      if (!req.subject) throw new Error();
    } catch { return reject(res, 401, 'invalid_google_token'); }
    next();
  };
  app.post('/api/auth/google', identity, (req, res) => {
    if (config.APP_ENV === 'testing' && !allowed(config.TEST_GOOGLE_SUB_ALLOWLIST, req.subject)) return res.sendStatus(403);
    return issue(res, { googleSub: req.subject }, true);
  });
  if (config.ADMIN_ALLOWED_ORIGIN && config.ADMIN_GOOGLE_SUB_ALLOWLIST && config.GOOGLE_CLIENT_ID) {
    app.use('/support', (_req, res, next) => {
      res.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
      res.set('Content-Security-Policy', "default-src 'self'; script-src 'self' https://accounts.google.com; frame-src https://accounts.google.com; connect-src 'self' https://accounts.google.com; style-src 'self' https://accounts.google.com 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'");
      next();
    });
    app.get('/support/client', (_req, res) => res.json({ client: config.GOOGLE_CLIENT_ID }));
    app.use('/support', express.static(fileURLToPath(new URL('../support/', import.meta.url))));
  }
  app.post('/api/support/lookup', identity, async (req, res) => {
    if (!config.ADMIN_ALLOWED_ORIGIN || req.get('origin') !== config.ADMIN_ALLOWED_ORIGIN ||
        !allowed(config.ADMIN_GOOGLE_SUB_ALLOWLIST, req.subject)) return res.sendStatus(403);
    const id = z.string().regex(/^[a-f0-9]{24}$/).parse(req.get('x-player-id'));
    const user = await Player.findById(id).select('_id createdAt');
    if (!user) return res.sendStatus(404);
    const wallet = await db.db.collection('purchased_wallets').findOne({ _id: id });
    const transactions = await db.db.collection('financial_ledger').find({ owner: id })
      .project({ _id: 0, product: 1, credit: 1, debit: 1, balance: 1, createdAt: 1, revision: 1 }).sort({ revision: -1 }).limit(50).toArray();
    res.json({ id, createdAt: user.createdAt, purchased: wallet?.purchased ?? 0, owned: wallet?.owned ?? [],
      review: !!wallet?.review, transactions });
  });
  app.get('/api/player/profile', authenticate, (req, res) => res.json(profile(req.player)));
  const onPurchase = await installCommerce(app, db, authenticate, sandbox, config, provider);
  installNotifications(app, config, log, google, onPurchase);
  app.use((err, req, res, _next) => {
    if (err instanceof z.ZodError || err.type === 'entity.parse.failed') return reject(res, 400, 'invalid_request');
    if (err.status === 413) return reject(res, 413, 'too_large');
    if (err.code === 11000) return reject(res, 409, 'account_in_use');
    log.error({ method: req.method, path: req.route?.path }, 'API request failed');
    reject(res, 503, 'unavailable');
  });
  return app;
}
