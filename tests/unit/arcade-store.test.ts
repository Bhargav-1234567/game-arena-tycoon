import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { STORE_GAMES } from '../../src/data/GameStore.ts';
import { newWorkshopState, WorkshopSystem } from '../../src/systems/WorkshopSystem.ts';
import { packLabel, renderArcadeStore } from '../../src/ui/ArcadeStore.ts';
import { renderGameStore } from '../../src/ui/WorkshopCatalogUI.ts';

const status = { level: 3, xp: 610, target: 900, popularity: 43.7 };

test('store sections render without mutating balances or granting items', () => {
  const system = new WorkshopSystem(newWorkshopState());
  system.getCash = () => 2696;
  const before = structuredClone(system.state);
  for (const tab of ['games', 'gem', 'chests', 'coupons', 'premium', 'upgrades', 'rewards'] as const) {
    const html = renderArcadeStore(system, tab, false, () => {
      assert.equal(tab, 'games');
      return renderGameStore(system, [], '', 0);
    }, status, '');
    assert.equal(html.match(/<button data-section=/g)?.length, 7);
    assert.ok(html.includes('43.7%'));
    assert.doesNotMatch(html, /Bonus|no-ads/);
    for (const [, path] of html.matchAll(/src="(\/assets\/[^"]+)"/g)) {
      if (tab !== 'games') assert.ok(existsSync('public' + path), path);
    }
    if (tab === 'gem') assert.equal(new Set(html.match(/diamonds-\w+\.webp/g)).size, 4);
    if (tab === 'games') assert.equal(html.match(/data-buy-game=/g)?.length, STORE_GAMES.length);
    if (tab === 'chests') assert.equal(html.match(/data-open-box=/g)?.length, 3);
    if (tab === 'gem') assert.match(html, /disabled>₹49/);
  }
  assert.deepEqual(system.state, before);
});

test('pack bonus is display-only and opt-in', () => {
  assert.equal(packLabel({ quantity: 1800 }), '1,800');
  assert.equal(packLabel({ quantity: 600, bonus: 0 }), '600');
  assert.equal(packLabel({ quantity: 100, bonus: 10 }), '100 + 10');
});

test('all categories share one continuous grid and both chest types have three mesh previews', () => {
  const system = new WorkshopSystem(newWorkshopState());
  const all = renderGameStore(system, [], '', 0);
  assert.equal(all.match(/class="store-game-grid"/g)?.length, 1);
  const category = STORE_GAMES[0].group;
  const filtered = renderGameStore(system, [], '', 0, category);
  assert.equal(filtered.match(/data-buy-game=/g)?.length, STORE_GAMES.filter(game => game.group === category).length);
  for (const kind of ['game', 'spare']) {
    const html = renderArcadeStore(system, 'chests', kind === 'spare', () => '', status, '');
    assert.doesNotMatch(html, /wrench|gzt-part|chest-\w+\.webp/);
    for (const rarity of ['rare', 'epic', 'legendary']) {
      assert.ok(html.includes('class="gzt-chest" data-kind="' + kind + '" data-rarity="' + rarity + '"'));
    }
  }
});

test('store retains tier filter, PC compatibility and single-copy rental controls', () => {
  const system = new WorkshopSystem(newWorkshopState());
  system.stationExists = () => true;
  system.getCash = () => 1_000_000;
  system.couponCount = key => Number(key === 'rent');
  system.stationBuild = () => 1;
  const stations = [{ id: 'pc_a', name: 'PC A' }];
  const tierOne = renderGameStore(system, stations, 'pc_a', 1);
  assert.match(tierOne, /data-rent-game=/);
  assert.equal(tierOne.match(/data-buy-game=/g)?.length, STORE_GAMES.filter(game => game.tier === 1).length);
  const tierFive = renderGameStore(system, stations, 'pc_a', 5);
  assert.doesNotMatch(tierFive, /data-rent-game=/);
  assert.match(tierFive, /data-buy-game="[^"]+" disabled/);
});
