import { existsSync } from 'node:fs';
import { configuration } from './config.js';

export function loadConfiguration() {
  const file = ['testing','production'].includes(process.env.APP_ENV) ? '.env.' + process.env.APP_ENV : '.env';
  if (existsSync(file)) process.loadEnvFile(file);
  return configuration(process.env);
}
