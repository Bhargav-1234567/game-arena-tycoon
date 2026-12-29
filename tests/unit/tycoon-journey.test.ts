import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { JOURNEY_GAMES, STORE_GAMES } from '../../src/data/GameStore.ts';
import { AVATARS, avatarUrl, milestone } from '../../src/data/TycoonJourney.ts';
import { WorkshopSystem } from '../../src/systems/WorkshopSystem.ts';
import { NeighborhoodSystem } from '../../src/systems/NeighborhoodSystem.ts';

test('Journey claims are atomic, retroactive and cannot repeat after reload', () => {
  const lab = new WorkshopSystem();
  const before = lab.state;
  lab.getBusinessLevel = () => 100;
  assert.throws(() => lab.claimJourney(101));
  assert.throws(() => lab.claimJourney(), /save/);
  assert.deepEqual(lab.state, before);
  let cash = 0;
  lab.persist = (_, delta = 0) => { cash += delta; return true; };
  lab.claimJourney(2);
  assert.equal(lab.state.diamonds, before.diamonds + 5);
  assert.throws(() => lab.claimJourney(2));
  lab.claimJourney();
  const rewards = Array.from({ length: 100 }, (_, i) => milestone(i + 1)).flat();
  assert.equal(cash, rewards.reduce((n, item) => n + (item.type === 'cash' ? item.amount : 0), 0));
  assert.equal(lab.state.diamonds, before.diamonds + rewards.reduce((n, item) => n + (item.type === 'diamonds' ? item.amount : 0), 0));
  const restored = new WorkshopSystem(lab.state);
  restored.getBusinessLevel = () => 100;
  restored.persist = () => true;
  assert.throws(() => restored.claimJourney());
  assert.equal(restored.state.parts.length, before.parts.length + 4);
  assert.equal(restored.storeCount('vip'), 1);
  assert.equal(restored.storeCount('international'), 1);
  assert.equal(restored.gameLicenses().length, 10);
  restored.stationExists = () => true;
  restored.stationBuild = () => 5;
  for (const game of JOURNEY_GAMES) {
    assert.ok(existsSync('public' + decodeURI(game.poster)), game.poster);
    assert.ok(!STORE_GAMES.some(entry => entry.name === game.name));
    assert.throws(() => restored.buyGame(game.id), /unavailable/);
    restored.installGame(restored.gameLicenses().find(copy => copy.gameId === game.id)!.id, 'pc');
  }
  assert.equal(restored.playableGames('pc').length, 10);
  restored.getBusinessLevel = () => 120;
  restored.claimJourney();
  assert.equal(restored.state.journeyClaims?.length, 120);
  assert.throws(() => WorkshopSystem.validate({ ...before, journeyClaims: [2, 2] }));
});

test('Avatar and storefront edits persist together and preserve older long names', () => {
  for (const avatar of AVATARS) assert.ok(existsSync('public' + avatarUrl(avatar)), avatar);
  const zone = new NeighborhoodSystem();
  const before = zone.state;
  assert.throws(() => zone.rename('Hello', 'manager'), /save/);
  assert.deepEqual(zone.state, before);
  zone.persist = () => true;
  assert.throws(() => zone.rename('A'.repeat(21)));
  assert.throws(() => zone.rename('My Zone', '../bad'));
  zone.rename('My Zone', 'manager');
  const saved = new NeighborhoodSystem(zone.state);
  assert.equal(saved.state.avatar, 'manager');
  assert.equal(saved.state.shopName, 'My Zone');
  NeighborhoodSystem.validate({ ...before, shopName: 'A'.repeat(28) });
});
