import { SaveManager, validateSave } from './SaveManager.ts';

export interface CloudSlot { owner: string; revision: string; data: string }
export interface BackupProvider {
  read(owner: string): Promise<CloudSlot | null>;
  write(owner: string, expectedRevision: string | null, data: string): Promise<void>;
}

// The provider owns revision checks. Never resolve concurrent edits by timestamp.
export class CloudBackup {
  private readonly save: SaveManager;
  private readonly provider: BackupProvider;

  constructor(save: SaveManager, provider: BackupProvider) {
    this.save = save;
    this.provider = provider;
  }

  async compare() {
    const owner = this.save.key;
    const local = this.save.hasSave() ? this.save.exportSnapshot() : null;
    const remote = await this.provider.read(owner);
    if (remote && remote.owner !== owner) throw new Error('Backup belongs to another account.');
    const describe = (data: string | null) => {
      if (!data) return 'No save';
      const state = JSON.parse(data);
      validateSave(state);
      if (state.workshop.store?.pendingOrder) throw new Error('Recover pending purchases first.');
      return 'Day ' + state.economy.day + ' · ' + new Date(state.timestamp).toLocaleString();
    };
    return {
      local: describe(local), remote: describe(remote?.data ?? null),
      upload: async () => {
        if (!local || this.save.exportSnapshot() !== local) throw new Error('Check current progress first.');
        await this.provider.write(owner, remote?.revision ?? null, local);
      },
      restore: async () => {
        if (!remote) throw new Error('No backup found.');
        if ((await this.provider.read(owner))?.revision !== remote.revision) throw new Error('Backup changed. Compare again.');
        this.save.importSnapshot(remote.data, local);
      }
    };
  }
}

// Device-only simulator for the Play Games Saved Games adapter.
export function developmentBackup(): CloudBackup {
  if (import.meta.env?.MODE !== 'development') throw new Error('Simulator disabled.');
  const read = async (owner: string): Promise<CloudSlot | null> =>
    JSON.parse(localStorage.getItem('mock-cloud:' + owner) ?? 'null');
  return new CloudBackup(SaveManager.getInstance(), {
    read,
    write: async (owner, expected, data) => {
      await navigator.locks.request('mock-cloud:' + owner, async () => {
        if (((await read(owner))?.revision ?? null) !== expected) throw new Error('Backup changed. Compare again.');
        localStorage.setItem('mock-cloud:' + owner, JSON.stringify({ owner, revision: crypto.randomUUID(), data }));
      });
    }
  });
}
