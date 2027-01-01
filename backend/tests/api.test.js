import { digest, reconcileVoids } from '../src/play.js';
import { financialSnapshot, verifyRestore } from '../src/financialBackup.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { configuration } from '../src/config.js';

let db, mongo, app;
const origin = 'http://localhost:3000';
const env = { NODE_ENV: 'development', CLIENT_ORIGINS: origin, GOOGLE_CLIENT_ID: 'fixture',
  JWT_ACCESS_SECRET: 'x'.repeat(48), MONGODB_URI: 'mongodb://localhost/gzt_accounts_dev' };
const post = (path, body = {}, token = '') => request(app).post('/api/' + path)
  .set('Origin', origin).set('Authorization', 'Bearer ' + token).send(body);
const login = async () => (await post('auth/mock', { id: crypto.randomUUID() }).expect(200)).body.access;
const order = (token, item, revision = 0, earned = 0, actionId = crypto.randomUUID()) =>
  post('dev/order', { actionId, revision, item, earned }, token);
const get = (path, token) => request(app).get('/api/' + path).set('Authorization', 'Bearer ' + token);
before(async () => {
  mongo = await MongoMemoryReplSet.create({ binary: { version: '7.0.24', downloadDir: process.cwd() + '/.cache' },
    replSet: { count: 1, storageEngine: 'wiredTiger' } });
  db = await mongoose.createConnection(mongo.getUri('gzt_accounts_dev')).asPromise();
  app = await createApp(db, configuration(env), console, {
    async verifyIdToken({ idToken }) {
      if (idToken !== 'valid') throw new Error();
      return { getPayload: () => ({ sub: 'verified' }) };
    }
  });
});
after(async () => { await db?.close(); await mongo?.stop(); });

test('no guest, preference or gameplay endpoints and no gameplay collection', async () => {
  for (const route of ['auth/guest','game/checkpoint','save']) await post(route).expect(404);
  await request(app).get('/api/save').expect(404);
  assert.equal(await db.db.collection('players').countDocuments(), 0);
  assert.ok(!(await db.db.listCollections().toArray()).some(c => c.name === 'game_states'));
});

test('Google verifies identity and refresh rotates without granting mock access', async () => {
  await post('auth/google', { idToken: 'invalid' }).expect(401);
  const first = await post('auth/google', { idToken: 'valid' }).expect(200);
  const cookie = first.headers['set-cookie'][0].split(';')[0];
  await post('auth/refresh').set('Cookie', cookie).expect(200);
  await post('auth/refresh').set('Cookie', cookie).expect(401);
  await get('wallet', first.body.access).expect(401);
  const next = await post('auth/google', { idToken: 'valid' }).expect(200);
  assert.equal(next.body.playerId, first.body.playerId);
  await post('dev/order', {}, next.body.access).expect(403);
});

test('mixed chest charge, crash retry and replay return exactly the same grant', async () => {
  const token = await login();
  const item = { kind: 'chest', type: 'spare', index: 1, misses: 0 };
  await order(token, item).expect(409);
  await order(token, { kind: 'product', id: 'diamonds_100' }).expect(200);
  const key = crypto.randomUUID();
  const first = await order(token, item, 1, 25, key).expect(200);
  const second = await order(token, item, 1, 25, key).expect(200);
  assert.deepEqual(first.body, second.body);
  assert.ok(first.body.grant.reward.id);
  assert.equal((await get('wallet', token)).body.purchased, 50);
  assert.deepEqual((await get('grants?after=1', token)).body, [{ grant: first.body.grant, revision: 2 }]);
  await order(token, item, 1, 20, key).expect(409);
  assert.equal(await db.db.collection('financial_ledger').countDocuments(), 2);
});

test('parallel spends cannot overdraw and unsupported products cannot be purchased', async () => {
  const token = await login();
  await order(token, { kind: 'product', id: 'monthly_membership' }).expect(400);
  await order(token, { kind: 'product', id: 'diamonds_100' }).expect(200);
  const responses = await Promise.all([1,2].map(() => order(token, { kind: 'exchange', quantity: 100 }, 1)));
  assert.deepEqual(responses.map(r => r.status).sort(), [200,409]);
  assert.equal((await get('wallet', token)).body.purchased, 0);
});

test('test and production reject mock routes and real checkout configuration', async () => {
  for (const NODE_ENV of ['test','production']) {
    const config = configuration({ ...env, NODE_ENV, MONGODB_URI: 'mongodb://localhost/gzt_accounts_' + (NODE_ENV === 'test' ? 'test' : 'prod'), CLIENT_ORIGINS: 'https://example.org' });
    const isolated = db.useDb('gzt_' + NODE_ENV);
    const locked = await createApp(isolated, config, console);
    for (const path of ['auth/mock','dev/order']) {
      await request(locked).post('/api/' + path).set('Origin', config.CLIENT_ORIGINS).send({}).expect(404);
    }
  }
  assert.throws(() => configuration({ ...env, BILLING_MODE: 'live' }));
});

test('financial backup restores without session credentials and rejects inconsistent balances', async () => {
  const snapshot = await financialSnapshot(db);
  assert.doesNotMatch(snapshot, /refreshHash|"session"/);
  const restored = db.useDb('gzt_restore_check');
  await verifyRestore(restored, snapshot);
  assert.ok(await restored.db.collection('paid_grants').countDocuments() > 0);
  await assert.rejects(verifyRestore(restored, snapshot), /empty/);
  const bad = JSON.parse(snapshot);
  bad.data.purchased_wallets[0].purchased++;
  const isolated = db.useDb('gzt_restore_invalid');
  await assert.rejects(verifyRestore(isolated, JSON.stringify(bad)), /mismatch/);
  assert.equal(await isolated.db.collection('paid_grants').countDocuments(), 0);
});

test('testing billing enforces tester, token ownership, durable grants, recovery and support permissions', async () => {
  const options = { ...env, APP_ENV: 'testing', NODE_ENV: 'production', CLIENT_ORIGINS: 'https://localhost',
    MONGODB_URI: 'mongodb://localhost/gzt_accounts_test', BILLING_MODE: 'google', PAID_STORE_ENABLED: 'true',
    GOOGLE_PLAY_PACKAGE_NAME: 'com.gamingzonetycoon.app', TEST_GOOGLE_SUB_ALLOWLIST: 'tester,other',
    GOOGLE_SERVICE_ACCOUNT_EMAIL: 'fixture', GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: 'fixture',
    PURCHASE_ACCOUNT_HASH_SECRET: 'k'.repeat(32), PURCHASE_TOKEN_ENCRYPTION_KEY: 'a'.repeat(64),
    ADMIN_ALLOWED_ORIGIN: 'https://admin.example', ADMIN_GOOGLE_SUB_ALLOWLIST: 'agent' };
  assert.throws(() => configuration({ ...options, APP_ENV: 'production', MONGODB_URI: 'mongodb://localhost/gzt_accounts_prod' }));
  const isolated = db.useDb('gzt_accounts_test');
  let account, attempts = 0, acknowledged = 0;
  const server = await createApp(isolated, configuration(options), { error() {} }, {
    async verifyIdToken({ idToken }) { return { getPayload: () => ({ sub: idToken }) }; }
  }, async (id, token, action) => {
    if (action === 'consume' && ++attempts === 1) throw new Error('Temporary provider outage');
    if (action === 'acknowledge') acknowledged++;
    return { productId: id, purchaseState: token === 'pending1' ? 2 : 0,
      purchaseType: token === 'realcash' ? undefined : 0,
      obfuscatedExternalAccountId: token === 'badowner' ? 'wrong' : account };
  });
  const send = (path, body, access = '') => request(server).post('/api/' + path)
    .set('Origin', options.CLIENT_ORIGINS).set('Authorization', 'Bearer ' + access).send(body);
  await send('auth/google', { idToken: 'unknown' }).expect(403);
  await send('auth/mock', {}).expect(404);
  const { access, playerId } = (await send('auth/google', { idToken: 'tester' }).expect(200)).body;
  const id = 'diamonds_100';
  account = (await send('play/intent', { id }, access).expect(200)).body.account;
  const verify = (token, who = access) => send('play/verify', { id, token }, who);
  await verify('pending1').expect(202);
  await verify('realcash').expect(403);
  await verify('badowner').expect(403);
  const orders = isolated.db.collection('play_orders');
  assert.equal(await orders.countDocuments(), 0);
  const retry = await verify('testtoken');
  assert.ok(retry.status >= 500);
  assert.notEqual((await orders.findOne()).token, 'testtoken');
  await verify('testtoken').expect(200);
  await verify('testtoken').expect(200);
  assert.equal(attempts, 2);
  assert.equal((await orders.findOne()).token, undefined);
  const other = (await send('auth/google', { idToken: 'other' }).expect(200)).body.access;
  await verify('testtoken', other).expect(403);
  const spend = item => send('wallet/spend', { item, earned: 0, actionId: crypto.randomUUID(), revision: 1 }, access);
  await spend({ kind: 'product', id }).expect(403);
  await spend({ kind: 'upgrade', quantity: 15 }).expect(200);
  await send('play/verify', { id: 'premium_pass', token: 'passfixture' }, access).expect(200);
  assert.equal(acknowledged, 1);
  const lookup = idToken => request(server).post('/api/support/lookup')
    .set('Origin', options.ADMIN_ALLOWED_ORIGIN).set('x-player-id', playerId).send({ idToken });
  await request(server).get('/support/').expect(200);
  await request(server).get('/support/client').expect(200, { client: 'fixture' });
  await lookup('tester').expect(403);
  const summary = (await lookup('agent').expect(200)).body;
  assert.equal(summary.transactions.length, 3);
  assert.equal(summary.transactions[1].balance, 85);
  assert.ok(!JSON.stringify(summary).includes('testtoken'));
});

test('voided order reconciliation follows page tokens and uses only token digests', async () => {
  const keys = [];
  await reconcileVoids(async page => page ? { voidedPurchases: [{ purchaseToken: 'second' }] } :
    { voidedPurchases: [{ purchaseToken: 'first' }], tokenPagination: { nextPageToken: 'next' } },
    async key => keys.push(key));
  assert.deepEqual(keys, [digest('first'), digest('second')]);
  await assert.rejects(() => reconcileVoids(async () => ({ tokenPagination: { nextPageToken: 'same' } }), async () => {}));
});
