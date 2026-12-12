import assert from 'node:assert/strict';
import test from 'node:test';
import { meterState } from '../../src/ui/resources/ResourceMeters.ts';

test('demand meters mark actual shortfalls and distinguish exact capacity from overload', () => {
  const reading = { value: 0, capacity: 5, mode: 'demand' as const, detail: '' };
  assert.equal(meterState(reading), 'good');
  assert.equal(meterState({ ...reading, value: 5 }), 'warning');
  assert.equal(meterState({ ...reading, value: 5.001 }), 'shortage');
  assert.equal(meterState({ ...reading, value: 1, capacity: 0 }), 'shortage');
  assert.equal(meterState({ ...reading, capacity: 0 }), 'idle');
});

test('stock meters warn at low volume and show a shortage for a disabled supply', () => {
  const reading = { value: 30, capacity: 100, mode: 'stock' as const, detail: '' };
  assert.equal(meterState(reading), 'warning');
  assert.equal(meterState({ ...reading, value: 0 }), 'shortage');
  assert.equal(meterState({ ...reading, value: 100 }), 'good');
  assert.equal(meterState({ ...reading, value: 100, shortage: true }), 'shortage');
});
