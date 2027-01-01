import { z } from 'zod';

export function configuration(env) {
  const config = z.object({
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
  }).parse(env);
  config.APP_ENV ??= config.NODE_ENV === 'test' ? 'testing' : config.NODE_ENV;
  if ((config.APP_ENV === 'development') !== (config.NODE_ENV === 'development') ||
      (config.APP_ENV === 'production' && config.NODE_ENV !== 'production')) throw new Error('Environment mismatch');
  if (config.PAID_STORE_ENABLED === 'true' && config.BILLING_MODE !== 'google') throw new Error('Store disabled');
  if (config.BILLING_MODE === 'google' && (config.APP_ENV !== 'testing' || !config.GOOGLE_CLIENT_ID ||
      !config.TEST_GOOGLE_SUB_ALLOWLIST?.trim() || config.GOOGLE_PLAY_PACKAGE_NAME !== 'com.gamingzonetycoon.app' ||
      !config.GOOGLE_SERVICE_ACCOUNT_EMAIL || !config.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY ||
      !(config.PURCHASE_ACCOUNT_HASH_SECRET?.length >= 32) ||
      !/^[a-f0-9]{64}$/i.test(config.PURCHASE_TOKEN_ENCRYPTION_KEY ?? ''))) throw new Error('Test billing configuration incomplete or unsafe');
  const database = config.MONGODB_URI.split('?')[0].split('/').at(-1);
  const names = { development: 'gzt_accounts_dev', testing: 'gzt_accounts_test', production: 'gzt_accounts_prod' };
  if (database !== names[config.APP_ENV]) throw new Error('Account database does not match the environment.');
  const origins = config.CLIENT_ORIGINS.split(',').map(s => s.trim());
  for (const origin of origins) {
    const url = new URL(origin);
    if (url.origin !== origin || (url.protocol !== 'https:' &&
      (config.NODE_ENV !== 'development' || url.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(url.hostname)))) {
      throw new Error('Invalid client origin');
    }
  }
  if (config.ADMIN_ALLOWED_ORIGIN) {
    const url = new URL(config.ADMIN_ALLOWED_ORIGIN);
    if (url.protocol !== 'https:' || url.origin !== config.ADMIN_ALLOWED_ORIGIN) throw new Error('Invalid admin origin');
    origins.push(url.origin);
  }
  return { ...config, origins };
}
