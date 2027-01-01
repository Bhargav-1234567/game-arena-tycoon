import assert from 'node:assert/strict';
import test from 'node:test';
import { HARDWARE_PARTS } from '../../src/data/parts.ts';
import { newWorkshopState, WorkshopSystem } from '../../src/systems/WorkshopSystem.ts';
import { renderHardwareExchange } from '../../src/ui/WorkshopCatalogUI.ts';

test('each exchange tier shows only its six parts and respects live eligibility', () => {
  const state = newWorkshopState();
  state.parts.push({ id: 'owned', partId: 'cpu_t1', stationId: null });
  const system = new WorkshopSystem(state);
  const before = system.state;
  for (let tier = 1; tier <= 5; tier++) {
    const html = renderHardwareExchange(system, tier);
    assert.ok(html.includes(`data-exchange-tier="${tier}" aria-pressed="true"`));
    assert.equal(html.match(/data-exchange-part=/g)?.length, 6);
    for (const part of HARDWARE_PARTS.filter(item => item.tier === tier)) {
      assert.ok(html.includes(`data-exchange-part="${part.id}" disabled`));
      assert.ok(html.includes(part.image));
      assert.ok(html.includes(system.hardwareOffer(part.id).cost + ' credits'));
    }
    if (tier === 1) assert.match(html, /1 owned/);
    else assert.match(html, /Locked/);
  }
  assert.deepEqual(system.state, before);
});
