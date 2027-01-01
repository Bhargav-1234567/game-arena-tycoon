import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';

export async function localReplica(cache, dbPath = join(cache, 'gzt-accounts-v1'), port = 27127) {
  mkdirSync(dbPath, { recursive: true });
  return MongoMemoryReplSet.create({
    binary: { version: '7.0.24', downloadDir: cache },
    replSet: { count: 1, name: 'gzt_local', storageEngine: 'wiredTiger' },
    instanceOpts: [{ dbPath, port }]
  });
}
