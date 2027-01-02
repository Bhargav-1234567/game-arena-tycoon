import { loadEnv } from 'vite';
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { buildProfile } from './buildProfile.mjs';
import { configuration } from '../backend/src/config.js';

const mode = process.argv[2];
if (!['testing','production'].includes(mode)) throw new Error('Expected testing or production');
const env = loadEnv(mode, process.cwd(), ['VITE_', 'ANDROID_']);
const path = 'backend/.env.' + mode;
const backend = { ...(existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {}), ...process.env };
const problems = [];
function check(group, values, names) {
  const missing = names.filter(name => !values[name]?.trim());
  if (missing.length) problems.push(group + ' missing ' + missing.join(', '));
}
check('Client', env, ['VITE_GAME_API','VITE_GOOGLE_CLIENT_ID','VITE_PGS_GAME_ID','VITE_SUPPORT_EMAIL','VITE_PRIVACY_POLICY_URL','VITE_TERMS_URL']);
check('Upload', env, ['ANDROID_VERSION_CODE','ANDROID_KEYSTORE_PATH','ANDROID_KEY_ALIAS',
  ...(process.platform === 'win32' && env.ANDROID_KEYSTORE_DPAPI_PATH ? [] : ['ANDROID_KEYSTORE_PASSWORD','ANDROID_KEY_PASSWORD'])]);
if (env.ANDROID_KEYSTORE_DPAPI_PATH && !existsSync(env.ANDROID_KEYSTORE_DPAPI_PATH)) problems.push('Protected upload password file missing');
if (env.ANDROID_KEYSTORE_PATH && !existsSync(env.ANDROID_KEYSTORE_PATH)) problems.push('Upload key file missing');
if (env.ANDROID_VERSION_CODE && !/^[1-9][0-9]*$/.test(env.ANDROID_VERSION_CODE)) problems.push('Invalid ANDROID_VERSION_CODE');
check('Server', backend, ['MONGODB_URI','JWT_ACCESS_SECRET','GOOGLE_CLIENT_ID','ADMIN_ALLOWED_ORIGIN','ADMIN_GOOGLE_SUB_ALLOWLIST','FINANCIAL_BACKUP_PATH']);
if (/^mongodb:\/\/(localhost|127\.0\.0\.1)[:/]/.test(backend.MONGODB_URI || '')) console.log('Local replica selected. Use a separate hosted replica for deployment.');
if (mode === 'testing') {
  check('Play tests', backend, ['TEST_GOOGLE_SUB_ALLOWLIST','GOOGLE_SERVICE_ACCOUNT_EMAIL','GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY',
    'PURCHASE_ACCOUNT_HASH_SECRET','PURCHASE_TOKEN_ENCRYPTION_KEY','GOOGLE_PUBSUB_AUDIENCE','GOOGLE_PUBSUB_PUSH_SERVICE_ACCOUNT']);
  if (env.VITE_BILLING_MODE !== 'google' || env.VITE_PAID_STORE_ENABLED !== 'true') problems.push('Client test checkout is off');
  if (backend.BILLING_MODE !== 'google' || backend.PAID_STORE_ENABLED !== 'true') problems.push('Server test checkout is off');
  if (env.VITE_ADS_MODE !== 'test') problems.push('Test ads are off');
} else {
  console.log('Live checkout and monthly membership are locked.');
  if (env.VITE_ADS_MODE !== 'live') console.log('Live ads are off.');
}
if (backend.APP_ENV !== mode || !backend.CLIENT_ORIGINS?.split(',').map(x => x.trim()).includes('https://localhost')) problems.push('Check APP_ENV and Android CLIENT_ORIGINS');
if (env.VITE_GOOGLE_CLIENT_ID !== backend.GOOGLE_CLIENT_ID) problems.push('OAuth web client IDs differ');
try { buildProfile(mode, env); } catch { problems.push('Client configuration failed validation'); }
try { configuration(backend); } catch { problems.push('Server configuration failed validation'); }
for (const problem of problems) console.error('- ' + problem);
if (problems.length) process.exitCode = 1;
else console.log('Configuration checks passed. Provider access and device behavior still require testing.');
