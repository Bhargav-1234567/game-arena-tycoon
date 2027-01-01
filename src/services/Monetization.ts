import { Capacitor, registerPlugin } from '@capacitor/core';
import { internet } from './InternetConnection.ts';
import { gamePrompt } from '../ui/GamePrompt.ts';

const native = Capacitor.isNativePlatform();
const development = import.meta.env?.MODE === 'development';
const adsMode = import.meta.env?.VITE_ADS_MODE || (development ? 'test' : 'disabled');
export const MONETIZATION_CONFIG = {
  adsEnabled: adsMode !== 'disabled' && (native || development),
  sandbox: native && (adsMode !== 'disabled' || import.meta.env?.VITE_BILLING_MODE === 'google')
    ? 'android' : development && !native ? 'browser' : undefined
} as const;

const ads = registerPlugin<{ privacy(): Promise<void>; watch(): Promise<{ earned: boolean }>; interstitial(): Promise<void> }>('GameAds');
export function adPrivacy(): Promise<void> { return ads.privacy(); }
let watching = false;

export function adInProgress(): boolean { return watching; }

export async function showAutomaticTestAd(): Promise<void> {
  if (adsMode === 'disabled' || !internet.online || watching || !MONETIZATION_CONFIG.sandbox) return;
  watching = true;
  try {
    if (MONETIZATION_CONFIG.sandbox === 'android') await ads.interstitial();
    else await gamePrompt({
      title: 'Test advertisement', message: 'This is a simulated ad. Close it to resume your game.',
      action: 'Continue',
    });
  } finally {
    watching = false;
  }
}

export async function watchTestAd(): Promise<boolean> {
  if (adsMode === 'disabled') throw new Error('Ads unavailable.');
  if (!internet.online) throw new Error('Internet connection required.');
  if (watching) throw new Error('Another ad is in progress.');
  watching = true;
  try {
    if (MONETIZATION_CONFIG.sandbox === 'android') {
      const result = await ads.watch();
      if (result.earned) await internet.wait();
      return result.earned === true;
    }
    if (MONETIZATION_CONFIG.sandbox === 'browser') {
      const earned = await gamePrompt({
        title: 'Rewarded test ad', message: 'Complete this simulated ad to earn the reward. Skipping gives no reward.',
        action: 'Complete ad', cancel: 'Skip',
      });
      if (earned) await internet.wait();
      return earned;
    }
    throw new Error('Test ads disabled.');
  } finally {
    watching = false;
  }
}
