import mongoose from 'mongoose';
import { writeFinancialBackup } from './financialBackup.js';
import { loadConfiguration } from './environment.js';

const config = loadConfiguration();
if (!config.FINANCIAL_BACKUP_PATH) throw new Error('Set FINANCIAL_BACKUP_PATH on protected, encrypted storage.');
const db = await mongoose.createConnection(config.MONGODB_URI, { serverSelectionTimeoutMS: 5000 }).asPromise();
try {
  await writeFinancialBackup(db, config.FINANCIAL_BACKUP_PATH);
} finally {
  await db.close();
}
