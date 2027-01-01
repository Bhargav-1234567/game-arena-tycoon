import { initializeIndex } from './startupDiagnostics.js';
import { GoogleAuth, OAuth2Client } from 'google-auth-library';
import { createHash, createHmac, createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { TEST_PRODUCTS } from '../../src/data/PremiumStore.ts';

export const digest = token => createHash('sha256').update(token).digest('hex');
export const accountHash = (config, owner) => createHmac('sha256', config.PURCHASE_ACCOUNT_HASH_SECRET)
  .update(config.APP_ENV + ':' + owner).digest('hex');

function encrypt(config, token) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(config.PURCHASE_TOKEN_ENCRYPTION_KEY, 'hex'), iv);
  const data = Buffer.concat([cipher.update(token), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}

function decrypt(config, value) {
  const bytes = Buffer.from(value, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', Buffer.from(config.PURCHASE_TOKEN_ENCRYPTION_KEY, 'hex'), bytes.subarray(0,12));
  decipher.setAuthTag(bytes.subarray(12,28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString();
}

export function publisher(config) {
  const auth = new GoogleAuth({
    credentials: { client_email: config.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      private_key: config.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY.replaceAll('\\n','\n') },
    scopes: ['https://www.googleapis.com/auth/androidpublisher']
  });
  const read = async (id, token, action = '') => {
    const base = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/';
    const url = base + config.GOOGLE_PLAY_PACKAGE_NAME + '/purchases/products/' + encodeURIComponent(id) +
      '/tokens/' + encodeURIComponent(token) + (action ? ':' + action : '');
    const client = await auth.getClient();
    return (await client.request({ url, timeout: 10000, method: action ? 'POST' : 'GET',
      ...(action === 'acknowledge' ? { data: {} } : {}) })).data;
  };
  read.voided = async page => {
    const client = await auth.getClient();
    const url = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/' +
      config.GOOGLE_PLAY_PACKAGE_NAME + '/purchases/voidedpurchases';
    return (await client.request({ url, timeout: 10000, params: page ? { token: page } : {} })).data;
  };
  return read;
}

// The provider's default lookback is 30 days. Unknown tokens never create records.
export async function reconcileVoids(read, review) {
  let page;
  const visited = new Set();
  do {
    if (visited.has(page)) throw new Error('Repeated Play page');
    visited.add(page);
    const result = await read(page);
    for (const entry of result.voidedPurchases ?? []) {
      if (entry.purchaseToken) await review(digest(entry.purchaseToken));
    }
    page = result.tokenPagination?.nextPageToken;
  } while (page);
}

export function checkPlay(record, id, account) {
  if (!Object.hasOwn(TEST_PRODUCTS, id) || record.purchaseType !== 0 ||
      record.obfuscatedExternalAccountId !== account || (record.quantity ?? 1) !== 1 ||
      (record.productId && record.productId !== id)) return 'invalid';
  if (record.purchaseState === 2) return 'pending';
  if (record.purchaseState === 1) return 'cancelled';
  return record.purchaseState === 0 ? 'purchased' : 'invalid';
}

export async function installPlay(app, db, authenticate, config, commit, provider = publisher(config)) {
  const orders = db.db.collection('play_orders');
  const wallets = db.db.collection('purchased_wallets');
  await initializeIndex('play_orders', () => orders.createIndex({ status: 1, updated: 1 }));
  const item = z.string().refine(value => Object.hasOwn(TEST_PRODUCTS, value));
  const tester = (req, res, next) => config.TEST_GOOGLE_SUB_ALLOWLIST.split(',').map(x => x.trim())
    .includes(req.player.googleSub) ? next() : res.sendStatus(403);
  app.post('/api/play/intent', authenticate, tester, async (req, res) => {
    if (config.PAID_STORE_ENABLED !== 'true') return res.sendStatus(403);
    const { id } = z.strictObject({ id: item }).parse(req.body);
    const wallet = await wallets.findOne({ _id: req.player.id });
    if (wallet?.review || wallet?.owned.includes(id)) return res.status(409).json({ error: 'already_owned' });
    res.json({ account: accountHash(config, req.player.id) });
  });

  async function review(key) {
    await db.transaction(async session => {
      const row = await orders.findOne({ _id: key }, { session });
      if (!row || row.status === 'refund_review') return;
      await orders.updateOne({ _id: key }, { $set: { status: 'refund_review', updated: new Date() } }, { session });
      await wallets.updateOne({ _id: row.owner }, { $set: { review: true } }, { session });
    });
  }

  async function finalize(row) {
    const token = decrypt(config, row.token);
    if (digest(token) !== row._id) throw new Error('Invalid receipt');
    const record = await provider(row.id, token);
    const state = checkPlay(record, row.id, accountHash(config, row.owner));
    if (state === 'cancelled') return review(row._id);
    if (state !== 'purchased') throw new Error('Unverified order');
    if (row.id.startsWith('diamonds_')) {
      if (record.consumptionState !== 1) await provider(row.id, token, 'consume');
    } else if (record.acknowledgementState !== 1) await provider(row.id, token, 'acknowledge');
    await orders.updateOne({ _id: row._id, status: 'granted' }, {
      $set: { status: 'finalized', updated: new Date() }, $unset: { token: 1 }
    });
  }

  app.post('/api/play/verify', authenticate, tester, async (req, res) => {
    const { id, token } = z.strictObject({ id: item, token: z.string().min(8).max(4096) }).parse(req.body);
    const owner = req.player.id;
    const key = digest(token);
    const previous = await orders.findOne({ _id: key });
    if (previous && (previous.owner !== owner || previous.id !== id)) return res.sendStatus(403);
    if (!previous) {
      const record = await provider(id, token);
      const state = checkPlay(record, id, accountHash(config, owner));
      if (state === 'pending') return res.status(202).json({ status: state });
      if (state !== 'purchased' || record.consumptionState === 1) return res.sendStatus(403);
      const order = { actionId: 'play-' + key, item: { kind: 'product', id }, earned: 0 };
      const result = await commit(owner, order, { _id: key, id, owner, token: encrypt(config, token),
        status: 'granted', updated: new Date() });
      if (typeof result === 'string') return res.status(409).json({ error: result });
    }
    const row = await orders.findOne({ _id: key });
    if (row.status === 'granted') await finalize(row);
    res.json({ status: (await orders.findOne({ _id: key })).status });
  });

  if (provider.voided) {
    let running = false;
    const scan = async () => {
      if (running || db.readyState !== 1) return;
      running = true;
      try { await reconcileVoids(provider.voided, review); }
      catch { console.warn('Play voided purchase check failed. Verify Publisher permissions.'); }
      finally { running = false; }
    };
    const schedule = setInterval(scan, 6 * 3600000);
    schedule.unref();
    db.once('close', () => clearInterval(schedule));
    void scan();
  }
  const timer = setInterval(async () => {
    if (db.readyState !== 1) return;
    try {
      const rows = await orders.find({ status: 'granted' }).sort({ updated: 1 }).limit(20).toArray();
      for (const row of rows) {
        try { await finalize(row); }
        catch { await orders.updateOne({ _id: row._id }, { $set: { updated: new Date() } }); }
      }
    } catch { console.warn('Play reconciliation deferred'); }
  }, 60000);
  timer.unref();
  db.once('close', () => clearInterval(timer));

  if (config.GOOGLE_PUBSUB_AUDIENCE && config.GOOGLE_PUBSUB_PUSH_SERVICE_ACCOUNT) {
    const oauth = new OAuth2Client();
    app.post('/api/play/notifications', async (req, res) => {
      try {
        const ticket = await oauth.verifyIdToken({ audience: config.GOOGLE_PUBSUB_AUDIENCE,
          idToken: (req.get('authorization') ?? '').replace(/^Bearer /, '') });
        const claims = ticket.getPayload();
        if (!claims.email_verified || claims.email !== config.GOOGLE_PUBSUB_PUSH_SERVICE_ACCOUNT) throw new Error();
      } catch { return res.sendStatus(403); }
      const event = JSON.parse(Buffer.from(req.body.message.data, 'base64').toString());
      if (event.packageName !== config.GOOGLE_PLAY_PACKAGE_NAME) return res.sendStatus(403);
      const notice = event.voidedPurchaseNotification ?? event.oneTimeProductNotification;
      if (notice?.purchaseToken) {
        const key = digest(notice.purchaseToken);
        const row = await orders.findOne({ _id: key });
        if (row && event.voidedPurchaseNotification) await review(key);
        else if (row) {
          const data = await provider(row.id, notice.purchaseToken);
          if (data.purchaseState === 1) await review(key);
        }
      }
      res.sendStatus(204);
    });
  }
}
