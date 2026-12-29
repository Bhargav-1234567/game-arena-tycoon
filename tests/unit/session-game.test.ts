import assert from 'node:assert/strict';
import test from 'node:test';
import { LIBRARY_GAMES, selectSessionGame } from '../../src/data/GameStore.ts';
import { customerActivity } from '../../src/ui/CustomerActivity.ts';

const titles = [1,2,3,4,5].map(tier => LIBRARY_GAMES.find(game => game.tier === tier)!);
test('one weighted roll chooses a game and its bonus in addition to variety', () => {
  const ids = titles.map(game => game.id);
  const counts = [0,0,0,0,0];
  for (let i = 0; i < 100; i++) {
    const game = selectSessionGame(ids, () => (i + .5) / 100)!;
    counts[game.tier - 1]++;
    const bonus = [5,10,20,35,50][game.tier - 1];
    assert.equal(game.libraryBonus, 1 + Math.log2(6) / 16 + bonus / 100);
    const info = customerActivity({ playingGameId: game.id, label: 'Gaming' })!;
    assert.equal(info.image, game.poster);
    assert.equal(info.title, game.name);
    assert.equal(info.subtitle, `Tier ${game.tier} · +${bonus}% session earnings`);
  }
  assert.deepEqual(counts, [35,27,20,12,6]);
});

test('missing tiers redistribute odds and duplicate licenses do not bias title selection', () => {
  assert.equal(selectSessionGame([]), undefined);
  const ids = [titles[0].id, titles[0].id, LIBRARY_GAMES[1].id, titles[4].id];
  const draws = Array.from({ length: 82 }, (_, i) => selectSessionGame(ids, () => (i + .5) / 82)!.id);
  assert.deepEqual([...new Set(ids)].map(id => draws.filter(draw => draw === id).length), [35,35,12]);
});

test('queued guests show the requested machine even when waiting in reception', () => {
  for (const requested of ['arcade','racing','dance','console','stream','pc','vr','food','drink'] as const) {
    const card = customerActivity({ requested, label: 'Waiting for reception' })!;
    assert.match(card.image, /^\/assets\/icons\/upgrades\/.+\.webp$/);
    assert.doesNotMatch(card.title, /reception/);
    if (requested === 'arcade') assert.equal(card.title, 'Waiting for Arcade Cabinet');
  }
});
