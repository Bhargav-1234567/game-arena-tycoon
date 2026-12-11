import assert from 'node:assert/strict';
import test from 'node:test';
import { CustomerNeeds } from '../../src/systems/CustomerNeeds.ts';

const comfortable = { baseline: 88, temperature: 24, crowd: 0, disruption: 0, serviceBonus: 0 };

test('guests can pick food, pick drinks, or skip refreshments with the same needs', () => {
  const choices = (purchase: number, product: number) => {
    const rolls = [.5, .5, purchase, product];
    const guest = new CustomerNeeds(() => rolls.shift()!);
    guest.hunger = 74;
    guest.thirst = 88;
    return guest.refreshmentChoices();
  };
  assert.deepEqual(choices(.2, .1), ['food', 'drink']);
  assert.deepEqual(choices(.2, .9), ['drink', 'food']);
  assert.deepEqual(choices(.95, .5), []);
});

test('heat raises thirst faster, and successful vending only reduces the served need', () => {
  const cool = new CustomerNeeds(() => .5), warm = new CustomerNeeds(() => .5);
  cool.update(30, comfortable);
  warm.update(30, { ...comfortable, temperature: 36 });
  assert.equal(warm.hunger, cool.hunger);
  assert.ok(warm.thirst > cool.thirst);
  assert.equal(warm.preferredProduct(70), 'drink');
  const hunger = warm.hunger;
  warm.serve('drink', 5);
  assert.equal(warm.hunger, hunger);
  assert.equal(warm.preferredProduct(70), undefined);
});

test('mood waits for sustained conditions and satisfaction recovers gradually', () => {
  const guest = new CustomerNeeds(() => 0);
  const disrupted = { ...comfortable, baseline: 65, temperature: 36, disruption: 35 };
  guest.update(.25, disrupted);
  assert.equal(guest.mood, 'Happy');
  for (let tick = 0; tick < 100; tick++) guest.update(.2, disrupted);
  assert.equal(guest.mood, 'Angry');
  const low = guest.satisfaction;
  guest.serve('drink', 4);
  guest.update(.25, comfortable);
  assert.ok(guest.satisfaction > low && guest.satisfaction < 75);
  for (let tick = 0; tick < 320; tick++) {
    if (tick % 50 === 0) { guest.serve('food', 1); guest.serve('drink', 1); }
    guest.update(.2, comfortable);
  }
  assert.equal(guest.mood, 'Happy');
});
