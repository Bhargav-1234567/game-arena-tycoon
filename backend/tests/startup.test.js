import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { configuration } from '../src/config.js';
import { initializeIndex, startupDiagnostic } from '../src/startupDiagnostics.js';

const secret = 'DO_NOT_LOG_THIS';
const uri = 'mongodb://user:' + secret + '@localhost/gzt_accounts_dev';
const env = { NODE_ENV: 'development', APP_ENV: 'development', CLIENT_ORIGINS: 'http://localhost:3000',
  MONGODB_URI: uri, JWT_ACCESS_SECRET: secret.repeat(4) };
function diagnostic(stage, error) {
  const entry = startupDiagnostic(stage, error);
  assert.doesNotMatch(JSON.stringify(entry), /DO_NOT_LOG_THIS|mongodb:|BEGIN PRIVATE KEY|Bearer /);
  assert.ok(entry.name && entry.message && entry.code !== undefined);
  return entry;
}

test('server startup reports invalid environment names without logging values or stack traces', () => {
  const child = spawnSync(process.execPath, ['--experimental-strip-types', 'src/server.js'], {
    cwd: new URL('../', import.meta.url), encoding: 'utf8', timeout: 10000,
    env: { ...process.env, ...env, PORT: secret, JWT_ACCESS_SECRET: secret, BILLING_MODE: secret,
      GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----' + secret }
  });
  assert.equal(child.status, 1);
  assert.doesNotMatch(child.stdout + child.stderr, /DO_NOT_LOG_THIS|mongodb:|BEGIN PRIVATE KEY|Bearer /);
  const entry = JSON.parse(child.stdout.trim());
  assert.equal(entry.stage, 'environment');
  assert.equal(entry.name, 'ZodError');
  assert.equal(entry.code, 'INVALID_CONFIGURATION');
  assert.deepEqual(entry.variables.sort(), ['BILLING_MODE', 'JWT_ACCESS_SECRET', 'PORT']);
});

test('custom environment rules identify invalid keys without including values', () => {
  for (const key of ['CLIENT_ORIGINS', 'ADMIN_ALLOWED_ORIGIN', 'MONGODB_URI']) {
    assert.throws(() => configuration({ ...env, [key]: key === 'MONGODB_URI' ? uri + secret : secret }),
      error => diagnostic('environment', error).variables.includes(key));
  }
  assert.throws(() => configuration({ ...env, BILLING_MODE: 'google' }), error =>
    diagnostic('environment', error).variables.includes('GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY'));
});

test('driver errors distinguish network and nested authentication failures', () => {
  const error = Object.assign(new Error(uri), { name: 'MongooseServerSelectionError',
    cause: Object.assign(new Error('Bearer ' + secret), { code: 'ECONNREFUSED' }) });
  assert.equal(diagnostic('connection', error).code, 'ECONNREFUSED');
  const auth = { name: 'MongoServerError', code: 18, message: uri };
  error.reason = { servers: new Map([[uri, { error: auth }]]) };
  const entry = diagnostic('connection', error);
  assert.equal(entry.stage, 'authentication');
  assert.equal(entry.name, 'MongoServerError');
  assert.equal(entry.code, 18);
});

test('replica, index and listener failures are distinct and redact raw exception fields', async () => {
  assert.equal(diagnostic('replica', { code: 'REPLICA_SET_REQUIRED', message: uri }).stage, 'replica');
  await assert.rejects(initializeIndex('players', () => {
    throw Object.assign(new Error(uri), { code: 11000, keyValue: { token: secret } });
  }), error => {
    const entry = diagnostic('server', error);
    return entry.stage === 'indexes' && entry.collection === 'players' && entry.code === 11000;
  });
  assert.equal(diagnostic('server', { code: 'EADDRINUSE', message: secret }).code, 'EADDRINUSE');
  assert.equal(diagnostic('server', { name: secret, code: secret, message: secret }).code, 'UNKNOWN');
});
