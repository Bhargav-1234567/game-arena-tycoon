export function buildProfile(mode, env) {
  const dev = mode === 'development', prod = mode === 'production';
  if (!['development','testing','production'].includes(mode) || (env.VITE_APP_ENV && env.VITE_APP_ENV !== mode)) throw new Error('Build environment mismatch');
  for (const key of Object.keys(env)) {
    if (/^VITE_.*(SECRET|PASSWORD|PRIVATE_KEY|SERVICE_ACCOUNT|ENCRYPTION_KEY)/.test(key)) throw new Error('Private variable in public build');
  }
  for (const key of ['VITE_GAME_API','VITE_CONNECTIVITY_URL','VITE_PRIVACY_POLICY_URL','VITE_TERMS_URL']) {
    if (!env[key] || (dev && key === 'VITE_GAME_API' && env[key] === '/local-game')) continue;
    const url = new URL(env[key]);
    if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.search) throw new Error('Invalid HTTPS URL for ' + key);
  }
  if (env.VITE_SUPPORT_EMAIL && !/^[\w.+-]+@[\w.-]+\.[A-Za-z]+$/.test(env.VITE_SUPPORT_EMAIL)) throw new Error('Invalid support email');
  const billing = env.VITE_BILLING_MODE || (dev ? 'mock' : 'disabled');
  const ads = env.VITE_ADS_MODE || (prod ? 'disabled' : 'test');
  if (!['disabled','google','mock'].includes(billing) || (!dev && billing === 'mock') ||
      (billing === 'google' && (mode !== 'testing' || !env.VITE_GOOGLE_CLIENT_ID || !env.VITE_GAME_API))) throw new Error('Only configured testing builds may use Google checkout');
  if (env.VITE_PAID_STORE_ENABLED === 'true' && billing !== 'google') throw new Error('Checkout disabled');
  if (env.VITE_PGS_GAME_ID && (!/^\d+$/.test(env.VITE_PGS_GAME_ID) || !env.VITE_GOOGLE_CLIENT_ID || !env.VITE_GAME_API)) throw new Error('Incomplete Play Games setup');
  if (!['disabled','test','live'].includes(ads) || (prod && ads === 'test') || (!prod && ads === 'live')) throw new Error('Invalid ads environment');
  const profile = { mode, billing: billing === 'google', pgs: env.VITE_PGS_GAME_ID || '', testAds: ads === 'test' };
  if (ads === 'test') return { ...profile, adsId: 'ca-app-pub-3940256099942544~3347511713',
    rewarded: 'ca-app-pub-3940256099942544/5224354917', interstitial: 'ca-app-pub-3940256099942544/1033173712' };
  if (ads === 'live') {
    const { VITE_ADMOB_APP_ID: adsId, VITE_ADMOB_REWARDED_ID: rewarded, VITE_ADMOB_INTERSTITIAL_ID: interstitial } = env;
    if (!/^ca-app-pub-\d{16}~\d{10}$/.test(adsId) || ![rewarded,interstitial].every(x => /^ca-app-pub-\d{16}\/\d{10}$/.test(x)) ||
        [adsId,rewarded,interstitial].some(x => x.includes('3940256099942544'))) throw new Error('Invalid production ad IDs');
    return { ...profile, adsId, rewarded, interstitial };
  }
  return profile;
}
