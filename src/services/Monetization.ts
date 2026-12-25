import { Capacitor, registerPlugin } from '@capacitor/core';

// The native plugin exists only in the Android debug source set.
export const MONETIZATION_CONFIG = {
  sandbox: Capacitor.isNativePlatform()
    ? Capacitor.isPluginAvailable('TestMonetization') ? 'android' : undefined
    : import.meta.env?.DEV ? 'browser' : undefined
} as const;

const ads = registerPlugin<{ watch(): Promise<{ earned: boolean }> }>('TestMonetization');
let watching = false;

export async function watchTestAd(): Promise<boolean> {
  if (watching) throw new Error('Another ad is in progress.');
  watching = true;
  try {
    if (MONETIZATION_CONFIG.sandbox === 'android') return (await ads.watch()).earned === true;
    if (MONETIZATION_CONFIG.sandbox === 'browser') return window.confirm('Browser simulation · Complete this test ad? Cancel to skip.');
    throw new Error('Test ads disabled.');
  } finally {
    watching = false;
  }
}
