import { registerPlugin } from '@capacitor/core';
import { CloudBackup } from './CloudBackup.ts';
import { gamePrompt } from '../ui/GamePrompt.ts';
import { SaveManager, validateSave } from './SaveManager.ts';
import { onlineAccount } from './OnlineAccount.ts';

export const identity = registerPlugin<{
  signIn(options: { clientId: string }): Promise<{ idToken: string }>;
  snapshot(options: { slot: string; data?: string; expected?: string; choice?: string; conflictId?: string }): Promise<{ data: string; revision: string; conflictId?: string; first?: string; second?: string }>;
}>('GameIdentity');

export async function playBackup(): Promise<CloudBackup> {
  await onlineAccount.verifyProfile();
  const save = SaveManager.getInstance();
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(save.key));
  const slot = 'gz_' + Array.from(new Uint8Array(digest).slice(0,20), n => n.toString(16).padStart(2,'0')).join('');
  return new CloudBackup(save, {
    async read() {
      let result = await identity.snapshot({ slot });
      if (result.conflictId) {
        const versions = [result.first!, result.second!].map(raw => {
          try {
            const entry = JSON.parse(raw);
            if (entry.owner !== save.key) throw new Error();
            const state = JSON.parse(entry.data);
            validateSave(state);
            if (state.workshop.store?.pendingOrder) throw new Error();
            return { raw, label: 'Day ' + state.economy.day + ' · ' + new Date(state.timestamp).toLocaleString() };
          } catch { return { raw: '', label: 'Unavailable' }; }
        });
        let chosen = '';
        for (const [index, version] of versions.entries()) {
          if (version.raw && await gamePrompt({
            title: 'Keep cloud copy ' + (index + 1) + '?',
            message: versions.map((v, i) => (i + 1) + '. ' + v.label).join(' / ') +
              '. This replaces the other cloud copy. Your device save stays unchanged.',
            action: 'Keep copy ' + (index + 1), cancel: index ? 'Cancel' : 'Next option'
          })) { chosen = version.raw; break; }
        }
        if (!chosen) throw new Error('No cloud version selected.');
        await identity.snapshot({ slot, choice: chosen, conflictId: result.conflictId });
        result = await identity.snapshot({ slot });
        if (result.conflictId || result.data !== chosen) throw new Error('Cloud changed. Compare again.');
      }
      const { data, revision } = result;
      if (!data) return null;
      const envelope = JSON.parse(data);
      if (envelope.owner !== save.key || typeof envelope.data !== 'string') throw new Error('Wrong profile or damaged backup.');
      return { owner: envelope.owner, data: envelope.data, revision };
    },
    async write(owner, revision, data) {
      const result = await identity.snapshot({ slot, expected: revision ?? '', data: JSON.stringify({ owner, data }) });
      if (result?.conflictId) throw new Error('Cloud changed. Compare again.');
    }
  });
}
