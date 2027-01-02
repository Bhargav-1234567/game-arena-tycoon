import { z } from 'zod';

const schema = z.object({
  RENDER: z.string().optional(),
  NODE_ENV: z.enum(['production', 'development', 'test']),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\/.+/),
  JWT_ACCESS_SECRET: z.string().min(32),
  GOOGLE_CLIENT_ID: z.string().optional(),
  CLIENT_ORIGINS: z.string().min(1),
  APP_ENV: z.enum(['development','testing','production']).optional(),
  PAID_STORE_ENABLED: z.enum(['true','false']).default('false'),
  BILLING_MODE: z.enum(['disabled','google']).default('disabled'),
  GOOGLE_PLAY_PACKAGE_NAME: z.string().optional(),
  GOOGLE_SERVICE_ACCOUNT_EMAIL: z.string().optional(),
  GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: z.string().optional(),
  GOOGLE_PUBSUB_AUDIENCE: z.string().optional(),
  GOOGLE_PUBSUB_PUSH_SERVICE_ACCOUNT: z.string().optional(),
  PURCHASE_ACCOUNT_HASH_SECRET: z.string().optional(),
  PURCHASE_TOKEN_ENCRYPTION_KEY: z.string().optional(),
  ADMIN_GOOGLE_SUB_ALLOWLIST: z.string().optional(),
  ADMIN_ALLOWED_ORIGIN: z.string().optional(),
  TEST_GOOGLE_SUB_ALLOWLIST: z.string().optional(),
  FINANCIAL_BACKUP_PATH: z.string().optional(),
});

export const environmentKeys = new Set(Object.keys(schema.shape));

class ConfigurationError extends Error {
  constructor(message, ...variables) {
    super(message);
    this.name = 'ConfigurationError';
    this.variables = variables;
  }
}

function parseOrigin(value, key) {
  try { return new URL(value); }
  catch { throw new ConfigurationError('Invalid origin URL', key); }
}

export function configuration(env) {
  const config = schema.parse(env);
  config.APP_ENV ??= config.NODE_ENV === 'test' ? 'testing' : config.NODE_ENV;
  if ((config.APP_ENV === 'development') !== (config.NODE_ENV === 'development') ||
      (config.APP_ENV === 'production' && config.NODE_ENV !== 'production')) throw new ConfigurationError('Environment mismatch', 'APP_ENV', 'NODE_ENV');
  if (config.PAID_STORE_ENABLED === 'true' && config.BILLING_MODE !== 'google') throw new ConfigurationError('Store disabled', 'PAID_STORE_ENABLED', 'BILLING_MODE');
  if (config.BILLING_MODE === 'google') {
    const checks = {
      APP_ENV: config.APP_ENV === 'testing',
      GOOGLE_CLIENT_ID: config.GOOGLE_CLIENT_ID,
      TEST_GOOGLE_SUB_ALLOWLIST: config.TEST_GOOGLE_SUB_ALLOWLIST?.trim(),
      GOOGLE_PLAY_PACKAGE_NAME: config.GOOGLE_PLAY_PACKAGE_NAME === 'com.gamingzonetycoon.app',
      GOOGLE_SERVICE_ACCOUNT_EMAIL: config.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: config.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY,
      PURCHASE_ACCOUNT_HASH_SECRET: config.PURCHASE_ACCOUNT_HASH_SECRET?.length >= 32,
      PURCHASE_TOKEN_ENCRYPTION_KEY: /^[a-f0-9]{64}$/i.test(config.PURCHASE_TOKEN_ENCRYPTION_KEY ?? '')
    };
    const invalid = Object.keys(checks).filter(key => !checks[key]);
    if (invalid.length) throw new ConfigurationError('Test billing configuration incomplete or unsafe', ...invalid);
  }
  const database = config.MONGODB_URI.split('?')[0].split('/').at(-1);
  const names = { development: 'gzt_accounts_dev', testing: 'gzt_accounts_test', production: 'gzt_accounts_prod' };
  if (database !== names[config.APP_ENV]) throw new ConfigurationError('Account database does not match the environment.', 'MONGODB_URI', 'APP_ENV');
  const origins = config.CLIENT_ORIGINS.split(',').map(s => s.trim());
  for (const origin of origins) {
    const url = parseOrigin(origin, 'CLIENT_ORIGINS');
    if (url.origin !== origin || (url.protocol !== 'https:' &&
      (config.NODE_ENV !== 'development' || url.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(url.hostname)))) {
      throw new ConfigurationError('Invalid client origin', 'CLIENT_ORIGINS');
    }
  }
  if (config.ADMIN_ALLOWED_ORIGIN) {
    const url = parseOrigin(config.ADMIN_ALLOWED_ORIGIN, 'ADMIN_ALLOWED_ORIGIN');
    if (url.protocol !== 'https:' || url.origin !== config.ADMIN_ALLOWED_ORIGIN) throw new ConfigurationError('Invalid admin origin', 'ADMIN_ALLOWED_ORIGIN');
    origins.push(url.origin);
  }
  return { ...config, origins };
}
