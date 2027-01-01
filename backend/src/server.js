import { once } from 'node:events';
import mongoose from 'mongoose';
import pino from 'pino';
import { loadConfiguration } from './environment.js';
import { createApp } from './app.js';
import { startupDiagnostic } from './startupDiagnostics.js';

const log = pino();
let stage = 'environment';
try {
  const config = loadConfiguration();
  stage = 'connection';
  const db = await mongoose.createConnection(config.MONGODB_URI, {
    serverSelectionTimeoutMS: 8000, bufferCommands: false
  }).asPromise();
  stage = 'replica';
  const topology = await db.db.admin().command({ hello: 1 });
  if (!topology.setName && topology.msg !== 'isdbgrid') {
    throw Object.assign(new Error('Transactions require a replica set.'), { code: 'REPLICA_SET_REQUIRED' });
  }
  stage = 'server';
  const app = await createApp(db, config, log);
  const local = ['127.0.0.1', 'localhost'].includes(db.host);
  const server = app.listen(config.PORT, local ? '127.0.0.1' : '0.0.0.0');
  await once(server, 'listening');
  log.info({ port: config.PORT }, 'Game API ready');
  const stop = () => server.close(() => void db.close());
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
} catch (error) {
  log.fatal(startupDiagnostic(stage, error), 'Game API startup failed');
  process.exit(1);
}
