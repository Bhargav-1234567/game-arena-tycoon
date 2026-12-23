import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Scene } from 'three';
import { maximizeZone } from '../../src/game/MaxZone.ts';
import { AssetManager } from '../../src/services/AssetManager.ts';
import type { GameSaveState } from '../../src/services/SaveManager.ts';
import { arenaElectricalDemand, INFRASTRUCTURE_DEMAND } from '../../src/data/infrastructure.ts';
import { EMPLOYEE_ROOM_WIDTH, EMPLOYEE_ROOM_X, ZONED_ROOM_FOOTPRINTS } from '../../src/data/world-layout.ts';
import { CoolingSystem } from '../../src/systems/CoolingSystem.ts';
import { CustomerSystem } from '../../src/systems/CustomerSystem.ts';
import { EconomySystem } from '../../src/systems/EconomySystem.ts';
import { forecastGameZonePower, gameZoneLoads, infrastructureLoads } from '../../src/systems/GameZonePower.ts';
import { GridSystem } from '../../src/systems/GridSystem.ts';
import { newInfrastructureState } from '../../src/systems/InfrastructureSystem.ts';
import { PlacementSystem } from '../../src/systems/PlacementSystem.ts';
import { newWorkshopState, WorkshopSystem } from '../../src/systems/WorkshopSystem.ts';

test('fully purchased Max Zone has power and cooling reserve with every device running', async (t) => {
  // Use the actual development preset and restored equipment tiers, not a hand-counted load.
  const save: GameSaveState = {
    version: 2, timestamp: 1000, economy: { cash: 400, reputation: 75, day: 2, timeMinutes: 800 },
    stations: [], facilities: [], receptions: [], objects: [], staff: [], expansionCount: 0,
    workshop: newWorkshopState(), infrastructure: newInfrastructureState(),
  };
  maximizeZone(save);
  t.mock.method(AssetManager.getInstance(), 'loadModel', async () => new Group());
  t.mock.method(AssetManager.getInstance(), 'loadRequiredModel', async () => new Group());
  // Match the expanded east wall used by maximizeZone so the last PC column is accessible.
  const bounds = { ...ZONED_ROOM_FOOTPRINTS[save.expansionCount], maxX: EMPLOYEE_ROOM_X + EMPLOYEE_ROOM_WIDTH + 8 };
  const grid = new GridSystem();
  grid.setZoneUnlocked(bounds.minX, bounds.maxX - 1, bounds.minZ, bounds.maxZ - 1, true);
  const scene = new Scene(), economy = new EconomySystem();
  const placement = new PlacementSystem(scene, grid, economy);
  placement.collisionSystem.setRoomBounds(bounds.minX + .2, bounds.maxX - .2, bounds.minZ + .2, bounds.maxZ - .2);
  const workshop = new WorkshopSystem(save.workshop);
  placement.configureHardware = pc => { pc.installedParts = workshop.installedTiers(pc.id); };
  await placement.restore(save);
  const guests = new CustomerSystem(scene, placement, economy);
  const limits = [0, 1, 2, 3, 4].map(tier => {
    guests.campaignTier = () => tier;
    guests.refreshDemandCapacity();
    return guests.customerLimit;
  });
  assert.deepEqual(limits, [58, 68, 78, 91, 105]);
  const infrastructure = save.infrastructure!;
  const loads = [...gameZoneLoads(placement, 5), ...infrastructureLoads(infrastructure)];
  const arena = arenaElectricalDemand(save.neighborhood!.arena!.level, save.neighborhood!.arena!.equipment);
  for (const [id, peakKw] of [['water-pump', INFRASTRUCTURE_DEMAND.pump.activeKw], ['tournament', arena.peak]] as const) {
    loads.push({ id, peakKw, currentKw: peakKw, priority: 0, commissionedOrder: loads.length });
  }
  const peakLoads = loads.map(load => ({ ...load, currentKw: load.peakKw }));
  const power = forecastGameZonePower(infrastructure, peakLoads);
  assert.ok(power.availableKw >= power.peakKw * 1.2,
    `Maximum power ${power.availableKw} kW must cover ${power.peakKw.toFixed(2)} kW with 20% reserve`);
  const pcs = [...placement.stations.values()].map(pc => ({ id: pc.id, tier: pc.balance.heat }));
  for (const f of placement.facilities.values()) {
    const tier = f.rewards().heat;
    if (tier) pcs.push({ id: f.id, tier });
  }
  t.diagnostic('Full load ' + power.peakKw.toFixed(2) + '/' + power.availableKw + ' kW, cooling demand ' +
    pcs.reduce((total, pc) => total + pc.tier, 0).toFixed(2));
  const people = Array.from({ length: 162 }, (_, index) => 'occupant-' + index);
  const cooling = new CoolingSystem();
  for (const condition of [100, 60]) {
    const state = { ...infrastructure, providers: infrastructure.providers.map(unit => ({ ...unit, condition })) };
    const forecast = forecastGameZonePower(state, peakLoads);
    assert.ok(forecast.availableKw >= forecast.peakKw * 1.2, 'Ordinary wear retains power reserve');
    const powered = new Set(loads.filter(load => (forecast.allocation.supplied.get(load.id) ?? 0) + 1e-8 >= load.peakKw)
      .map(load => load.id));
    assert.ok(loads.every(load => powered.has(load.id)), `Every device stays online at ${condition}% condition`);
    const readout = cooling.update(bounds, state.providers, people, pcs, powered);
    assert.equal(readout.powered, readout.installed, 'Every installed AC receives power');
    assert.ok(readout.pcCapacity >= readout.pcDemand * 1.2, 'PC cooling has at least 20% reserve');
    assert.ok(pcs.every(pc => !cooling.isPcHot(pc.id)));
    assert.ok(people.every(id => !cooling.isPersonHot(id)));
  }
  const failed = { ...infrastructure, providers: infrastructure.providers.map(unit =>
    ({ ...unit, condition: unit.kind === 'generator' ? 0 : 100 })) };
  const outage = forecastGameZonePower(failed, peakLoads);
  assert.equal(outage.availableKw, 0, 'Broken generators still cause a real power outage');
  const uncooled = cooling.update(bounds, failed.providers, people, pcs, new Set());
  assert.equal(uncooled.pcCapacity, 0);
  assert.ok(pcs.every(pc => cooling.isPcHot(pc.id)), 'Cooling still requires powered ACs');
});
