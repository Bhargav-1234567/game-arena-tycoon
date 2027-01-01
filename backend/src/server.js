import mongoose from 'mongoose';
import pino from 'pino';
import { loadConfiguration } from './environment.js';
import { createApp } from './app.js';

const log = pino();
try {
  const config = loadConfiguration();
  const db = await mongoose.createConnection(config.MONGODB_URI, {
    serverSelectionTimeoutMS: 8000, bufferCommands: false
  }).asPromise();
  const topology = await db.db.admin().command({ hello: 1 });
  if (!topology.setName && topology.msg !== 'isdbgrid') throw new Error('Transactions require a replica set.');
  const app = await createApp(db, config, log);
  const local = ['127.0.0.1', 'localhost'].includes(db.host);
  const server = app.listen(config.PORT, local ? '127.0.0.1' : '0.0.0.0', () => log.info({ port: config.PORT }, 'Game API ready'));
  const stop = () => server.close(() => void db.close());
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
} catch {
  log.fatal('Startup failed. Check environment, database connectivity and indexes.');
  process.exit(1);
}
