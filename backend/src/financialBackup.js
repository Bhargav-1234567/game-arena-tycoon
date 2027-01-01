import mongoose from 'mongoose';
import { writeFile } from 'node:fs/promises';

const collections = ['players', 'purchased_wallets', 'paid_grants', 'financial_ledger', 'play_orders'];
const { EJSON } = mongoose.mongo.BSON;

// Use a consistent snapshot and exclude login credentials and session state.
export async function financialSnapshot(db) {
  return db.transaction(async session => {
    const data = {};
    for (const name of collections) {
      const projection = name === 'players' ? { googleSub: 1, createdAt: 1 } : {};
      data[name] = await db.db.collection(name).find({}, { session, projection }).toArray();
    }
    return EJSON.stringify({ version: 1, database: db.name, createdAt: new Date(), data });
  }, { readConcern: { level: 'snapshot' } });
}

// Restoration is limited to a new, isolated verification database.
export async function verifyRestore(db, source) {
  if (!/^gzt_restore_[a-z0-9]+$/.test(db.name)) throw new Error('Use an isolated restore database.');
  const { version, data } = EJSON.parse(source);
  if (version !== 1 || !collections.every(key => Array.isArray(data?.[key]))) throw new Error('Invalid backup.');
  await db.transaction(async session => {
    for (const name of collections) {
      const collection = db.db.collection(name);
      if (await collection.findOne({}, { session })) throw new Error('Restore database must be empty.');
      if (data[name].length) await collection.insertMany(data[name], { session });
    }
    for (const wallet of data.purchased_wallets) {
      const entries = data.financial_ledger.filter(row => row.owner === wallet._id).sort((a,b) => a.revision - b.revision);
      const grants = new Map(data.paid_grants.filter(row => row.owner === wallet._id).map(row => [row._id, row]));
      let balance = 0;
      for (const [i, row] of entries.entries()) {
        balance += row.credit - row.debit;
        const receipt = grants.get(row._id);
        if (row.revision !== i + 1 || balance !== row.balance || balance < 0 ||
            receipt?.revision !== row.revision || receipt.grant.credit !== row.credit ||
            receipt.grant.debit !== row.debit) throw new Error('Ledger mismatch.');
      }
      if (!data.players.some(player => String(player._id) === wallet._id) ||
          balance !== wallet.purchased || entries.length !== wallet.revision || grants.size !== wallet.revision) {
        throw new Error('Wallet mismatch.');
      }
    }
    const revisions = data.purchased_wallets.reduce((n, wallet) => n + wallet.revision, 0);
    if (revisions !== data.financial_ledger.length || revisions !== data.paid_grants.length) throw new Error('Orphan payment.');
  });
}

export async function writeFinancialBackup(db, path) {
  await writeFile(path, await financialSnapshot(db), { flag: 'wx', mode: 0o600 });
}
