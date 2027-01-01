import { test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { mkdtempSync } from 'node:fs';
import { resolve } from 'node:path';
import { localReplica } from '../src/localReplica.js';

test('a persistent single-node replica keeps committed data across restart', async () => {
  const cache = resolve('.cache');
  const path = mkdtempSync(resolve(cache, 'restart-'));
  let port;
  for (let i = 0; i < 2; i++) {
    const set = await localReplica(cache, path, port ?? 0);
    let db;
    try {
      db = await mongoose.createConnection(set.getUri('gzt_restart')).asPromise();
      port = db.port;
      const ledger = db.db.collection('financial_ledger');
      if (!i) await db.transaction(session => ledger.insertOne({ _id: 'fixture', credit: 100 }, { session }));
      else assert.equal((await ledger.findOne({ _id: 'fixture' })).credit, 100);
    } finally {
      await db?.close();
      await set.stop({ doCleanup: i === 1, force: i === 1 });
    }
  }
});
