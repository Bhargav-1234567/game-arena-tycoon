// Development only. Start from the game root with npm run dev:online.
import { createServer, loadEnv } from 'vite';
import { existsSync, readFileSync } from 'node:fs';
import { parseArgs, parseEnv } from 'node:util';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer as createSocket } from 'node:net';
import { resolve } from 'node:path';
import { localReplica } from './localReplica.js';
import mongoose from 'mongoose';
import { configuration } from './config.js';
import { createApp } from './app.js';

if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') throw new Error('Local development only');
const { values } = parseArgs({ options: {
  host: { type: 'string', default: '127.0.0.1' },
  port: { type: 'string', default: '3000' },
  strictPort: { type: 'boolean' }
} });
const port = Number(values.port);
if (!['127.0.0.1', 'localhost'].includes(values.host) || !Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('Use localhost or 127.0.0.1 and a valid port for the local game.');
}
// Keep private server variables out of Vite's environment.
const env = existsSync('backend/.env') ? parseEnv(readFileSync('backend/.env', 'utf8')) : {};
if (env.NODE_ENV && env.NODE_ENV !== 'development') throw new Error('Use a development backend/.env.');
const frontend = loadEnv('development', process.cwd());
const prefix = frontend.VITE_GAME_API || '/local-game';
if (prefix !== '/local-game') throw new Error('Local mode requires VITE_GAME_API=/local-game. Use vite directly for a standalone API.');
let apiPort = Number(env.PORT || 4000);
// Refuse duplicate launches before MongoDB tries to lock a running database.
const probe = createSocket();
try {
  probe.listen(apiPort, '127.0.0.1');
  await once(probe, 'listening');
} catch (error) {
  if (error.code !== 'EADDRINUSE') throw error;
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  apiPort = probe.address().port;
  console.warn('Configured local API port busy. Proxying to loopback port', apiPort);
} finally {
  probe.close();
}
let db, api, vite, replica;
async function close() {
  await vite?.close();
  api?.close();
  await db?.close();
  await replica?.stop({ doCleanup: false });
}
try {
  replica = await localReplica(resolve('backend/.cache'));
  const config = configuration({
    ...env, NODE_ENV: 'development', PORT: apiPort, MONGODB_URI: replica.getUri('gzt_accounts_dev'),
    JWT_ACCESS_SECRET: env.JWT_ACCESS_SECRET || randomBytes(48).toString('hex'),
    CLIENT_ORIGINS: [env.CLIENT_ORIGINS, 'http://127.0.0.1:' + port, 'http://localhost:' + port].filter(Boolean).join(','),
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || env.GOOGLE_CLIENT_ID
  });
  db = await mongoose.createConnection(config.MONGODB_URI, { serverSelectionTimeoutMS: 5000 }).asPromise();
  console.log('Development data in MongoDB', db.host, db.port, db.name);
  const app = await createApp(db, config, console);
  api = app.listen(config.PORT, '127.0.0.1');
  await once(api, 'listening');
  process.env.VITE_GAME_API = prefix;
  if (config.GOOGLE_CLIENT_ID) process.env.VITE_GOOGLE_CLIENT_ID = config.GOOGLE_CLIENT_ID;
  vite = await createServer({ server: {
    host: values.host, port, strictPort: true,
    proxy: { [prefix + '/']: {
      target: 'http://127.0.0.1:' + config.PORT,
      rewrite: path => path.slice(prefix.length)
    } }
  } });
  await vite.listen();
  vite.printUrls();
  process.once('SIGINT', close);
  process.once('SIGTERM', close);
} catch (error) {
  await close();
  throw error;
}
