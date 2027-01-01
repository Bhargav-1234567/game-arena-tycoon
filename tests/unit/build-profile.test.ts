import assert from 'node:assert/strict';
import test from 'node:test';
import { buildProfile } from '../../scripts/buildProfile.mjs';

test('test ads and checkout are independent, with no live payment or simulated approval in release', () => {
  const testing = buildProfile('testing', {});
  assert.equal(testing.billing, false);
  assert.equal(testing.testAds, true);
  assert.equal(buildProfile('production', {}).adsId, undefined);
  const billing = { VITE_BILLING_MODE: 'google', VITE_GAME_API: 'https://example.org', VITE_GOOGLE_CLIENT_ID: 'fixture' };
  assert.equal(buildProfile('testing', billing).billing, true);
  assert.throws(() => buildProfile('production', billing));
  for (const mode of ['testing','production']) {
    assert.throws(() => buildProfile(mode, { VITE_BILLING_MODE: 'mock' }));
    assert.throws(() => buildProfile(mode, { VITE_GAME_API: 'http://localhost:4000' }));
    assert.throws(() => buildProfile(mode, { VITE_PRIVATE_KEY: 'fixture' }));
  }
  assert.throws(() => buildProfile('production', { VITE_ADS_MODE: 'test' }));
  assert.throws(() => buildProfile('testing', { VITE_ADS_MODE: 'live' }));
});
