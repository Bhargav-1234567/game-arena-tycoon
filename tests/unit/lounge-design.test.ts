import test from 'node:test';
import assert from 'node:assert/strict';
import { LOUNGE_FINISH_KEYS, LOUNGE_FINISHES } from '../../src/data/LoungeDesign.ts';
import { NeighborhoodSystem } from '../../src/systems/NeighborhoodSystem.ts';

test('lounge finish purchases save independently and preserve operating state', () => {
  const system = new NeighborhoodSystem();
  const initial = system.state;
  let cash = 30000;
  system.getCash = () => cash;
  system.persist = () => false;
  assert.throws(() => system.upgradeLoungeFinish('entrance'), /Could not save/);
  assert.deepEqual(system.state, initial);
  system.persist = (_state, cashChange) => { cash += cashChange; return true; };
  for (const key of LOUNGE_FINISH_KEYS) {
    for (let level = 1; level <= 4; level++) system.upgradeLoungeFinish(key);
    assert.throws(() => system.upgradeLoungeFinish(key), /fully upgraded/);
  }
  const restored = new NeighborhoodSystem(system.state).state;
  assert.deepEqual(restored.loungeDesign, Object.fromEntries(LOUNGE_FINISH_KEYS.map((key) => [key, 5])));
  assert.equal(cash, 30000 - LOUNGE_FINISH_KEYS.reduce((sum, key) => sum + LOUNGE_FINISHES[key].price * 10, 0));
  const { loungeDesign: _, ...operations } = restored;
  assert.deepEqual(operations, initial);
});
