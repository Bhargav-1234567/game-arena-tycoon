import { gamePrompt } from './GamePrompt.ts';
import { Capacitor } from '@capacitor/core';
import { SaveManager } from '../services/SaveManager.ts';
import { onlineAccount } from '../services/OnlineAccount.ts';
import './AccountControls.css';

interface GoogleIdentity {
  initialize(options: { client_id: string; callback: (response: { credential: string }) => void }): void;
  renderButton(parent: HTMLElement, options: { theme: string; size: string }): void;
}

let provider: Promise<GoogleIdentity> | undefined;
function googleIdentity(): Promise<GoogleIdentity> {
  return provider ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.onload = () => {
      const win = window as Window & { google?: { accounts: { id: GoogleIdentity } } };
      if (win.google) resolve(win.google.accounts.id);
      else { provider = undefined; reject(new Error('Google unavailable')); }
    };
    script.onerror = () => { provider = undefined; reject(new Error('Google unavailable')); };
    document.head.append(script);
  });
}

export function accountControls(save?: () => boolean): HTMLElement {
  const card = document.createElement('div');
  card.className = 'online-account';
  const note = document.createElement('p');
  const supportId = SaveManager.getInstance().key.split(':').at(-1)!.replace(/^account-/, '');
  note.textContent = onlineAccount.linked ? 'Google profile · ' + supportId :
    'Local profile · ' + SaveManager.getInstance().key.split(':').at(-1);
  card.append(note);
  const add = (title: string, run: () => Promise<void>) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = title;
    button.onclick = async () => {
      button.disabled = true;
      try { await run(); }
      catch (error) { note.textContent = error instanceof Error ? error.message : 'Unable to connect. Try again.'; }
      finally { button.disabled = false; }
    };
    card.append(button);
  };
  add('Copy player ID', async () => { await navigator.clipboard.writeText(supportId); note.textContent = 'Player ID copied'; });
  if (Capacitor.isNativePlatform() && import.meta.env.VITE_ADS_MODE === 'live') {
    add('Ad privacy options', async () => (await import('../services/Monetization.ts')).adPrivacy());
  }
  const email = import.meta.env.VITE_SUPPORT_EMAIL;
  add('Contact support', async () => {
    const body = 'Gaming Zone Tycoon · ' + import.meta.env.MODE + '\nPlayer ID ' + supportId + '\nDescribe the issue below. Never include passwords or payment details.\n';
    if (!email) {
      await navigator.clipboard.writeText(body);
      note.textContent = 'Support details copied. Email is not configured.';
      return;
    }
    location.href = 'mailto:' + email + '?subject=Gaming%20Zone%20Tycoon%20Support&body=' + encodeURIComponent(body);
  });
  for (const [label, url] of [['Privacy policy', import.meta.env.VITE_PRIVACY_POLICY_URL], ['Terms', import.meta.env.VITE_TERMS_URL]]) {
    if (url) add(label, async () => { window.open(url, '_blank', 'noopener,noreferrer'); });
  }
  const cloud = !!import.meta.env.VITE_PGS_GAME_ID && Capacitor.isNativePlatform() && onlineAccount.linked;
  if (cloud || import.meta.env.MODE === 'development') {
    for (const restore of [false, true]) add((restore ? 'Restore ' : 'Save ') + (cloud ? 'Play Games backup' : 'test backup'), async () => {
      if (save && !save()) throw new Error('Finish placement and retry.');
      const { developmentBackup } = await import('../services/CloudBackup.ts');
      const backup = cloud ? await (await import('../services/PlayBackup.ts')).playBackup() : developmentBackup();
      const comparison = await backup.compare();
      if (!await gamePrompt({
        title: restore ? 'Replace local progress?' : cloud ? 'Replace Play Games backup?' : 'Replace test backup?',
        message: (cloud ? 'Play Games. ' : 'This device only. ') + 'Current save · ' + comparison.local + ' / Backup · ' + comparison.remote,
        action: restore ? 'Restore and reload' : 'Back up', cancel: 'Cancel'
      })) return;
      if (restore) { await comparison.restore(); location.reload(); }
      else { await comparison.upload(); note.textContent = cloud ? 'Play Games backup saved.' : 'Test backup saved on this device.'; }
    });
  }
  const client = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  if (client && Capacitor.isNativePlatform() && onlineAccount.enabled) {
    add(onlineAccount.linked ? 'Switch Google account' : 'Sign in with Google', async () => {
      if (save && !save()) throw new Error('Save current progress first.');
      const { identity } = await import('../services/PlayBackup.ts');
      const result = await identity.signIn({ clientId: client });
      await onlineAccount.google(result.idToken);
      note.textContent = 'Google profile connected.';
    });
  }
  if (client && !Capacitor.isNativePlatform()) {
    const target = document.createElement('div');
    const signIn = async () => {
      const identity = await googleIdentity();
      target.replaceChildren();
      identity.initialize({ client_id: client, callback: async ({ credential }) => {
        if (!card.isConnected) return;
        try {
          if (save && !save()) throw new Error('Save failed.');
          await onlineAccount.google(credential);

        } catch { note.textContent = 'Could not open the Google profile.'; }
      } });
      identity.renderButton(target, { theme: 'filled_blue', size: 'medium' });
    };
    add(onlineAccount.linked ? 'Switch Google account' : 'Open Google profile', signIn);
    card.append(target);
  }
  if (onlineAccount.linked) add('Return to guest', async () => { if (!save || save()) SaveManager.switchProfile(); });
  return card;
}
