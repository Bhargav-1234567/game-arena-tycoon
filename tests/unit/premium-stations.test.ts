import { GamingStation } from '../../src/entities/GamingStation.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, InstancedMesh, Scene } from 'three';
import { premiumColumns, premiumCost, premiumParts, premiumRows } from '../../src/data/PremiumStation.ts';
import { premiumModel } from '../../src/entities/PremiumModels.ts';
import { carpetLayout, WALKWAY_WIDTH, walkwayLayout } from '../../src/systems/LoungeWalkways.ts';
import { LOBBY_PORTALS, loungeRooms, ZONED_ROOM_FOOTPRINTS } from '../../src/data/world-layout.ts';
import { BUILDABLE_ITEMS } from '../../src/data/assets.ts';
import { PlacementSystem } from '../../src/systems/PlacementSystem.ts';
import { EconomySystem } from '../../src/systems/EconomySystem.ts';
import { GridSystem } from '../../src/systems/GridSystem.ts';
import { ZonedLobby } from '../../src/systems/ZonedLobby.ts';
import { SoundManager } from '../../src/services/SoundManager.ts';

test('section carpets follow expansion walls without overlapping', () => {
  for (const [stage, bounds] of ZONED_ROOM_FOOTPRINTS.entries()) {
    const areas = carpetLayout(bounds, loungeRooms(bounds).portals);
    assert.equal(new Set(areas.map(a => a.color)).size, 1 + [7, 9, 11, 12].filter(n => stage >= n).length);
    for (const a of areas) {
      assert.ok(a.minX >= bounds.minX && a.maxX <= bounds.maxX && a.minZ >= bounds.minZ && a.maxZ <= bounds.maxZ);
      assert.ok(a.minX < a.maxX && a.minZ < a.maxZ);
      assert.ok(areas.every(b => a === b || a.maxX <= b.minX || b.maxX <= a.minX || a.maxZ <= b.minZ || b.maxZ <= a.minZ));
    }
  }
});

test('each independent premium equipment tier changes its geometry inside the pad footprint', () => {
  for (const { kind } of premiumRows) {
    const levels = premiumParts[kind].map(() => 1);
    for (const [index, name] of premiumParts[kind].entries()) {
      const shapes = new Set<string>();
      for (let level = 1; level <= 5; level++) {
        levels[index] = level;
        if (level < 5) assert.ok(premiumCost(index, level) > 0);
        const model = premiumModel({ kind, levels });
        const bounds = new Box3().setFromObject(model);
        assert.ok(bounds.min.x >= -1 && bounds.max.x <= 1 && bounds.min.z >= -.5 && bounds.max.z <= 1.5, name);
        shapes.add(JSON.stringify(model.children.map(child => child instanceof InstancedMesh
          ? [...child.instanceMatrix.array] : [child.name, child.position.toArray(), child.rotation.toArray()])));
        let meshes = 0;
        model.traverse(child => { if ('isMesh' in child) meshes++; });
        assert.ok(meshes <= 17);
      }
      assert.equal(shapes.size, 5, name);
      levels[index] = 1;
    }
  }
});

test('fixed rows allow customer and service access with both expansions', async t => {
  t.mock.method(SoundManager.getInstance(), 'playPlacement', () => {});
  const item = BUILDABLE_ITEMS.find(entry => entry.id === 'station_bundle')!;
  for (const stage of [11, 12]) {
    const grid = new GridSystem(48, 80);
    const economy = new EconomySystem();
    const placement = new PlacementSystem(new Scene(), grid, economy);
    const b = ZONED_ROOM_FOOTPRINTS[stage];
    grid.setZoneUnlocked(b.minX, b.maxX - 1, b.minZ, 7);
    placement.collisionSystem.setRoomBounds(b.minX + .2, b.maxX - .2, b.minZ + .2, 7.8);
    placement.collisionSystem.fixedObstacles = new ZonedLobby(true, true, b).obstacles;
    const cash = economy.cash;
    for (const row of premiumRows) {
      if (row.stage > stage) continue;
      for (const x of premiumColumns) {
        const slot = { kind: row.kind, z: row.z, x };
        await assert.rejects(placement.buyStation(item, () => false, slot), /save/);
        await placement.buyStation(item, () => true, slot);
      }
    }
    assert.equal(economy.cash, cash);
    assert.equal(placement.stations.size, stage === 11 ? 4 : 8);
    for (const station of placement.stations.values()) {
      assert.equal(station.accessIssue, '');
      station.premium!.levels.fill(5);
      station.refreshPremium();
      assert.ok(placement.routeTo(station.getApproachWorldPosition()).length);
      assert.ok(placement.routeTo(station.getTechnicianPosition()).length);
    }
    if (stage === 12) assert.ok(placement.routeTo({ x: 7, z: -22.15 }).length);
    assert.ok(placement.routeTo({ x: .45, z: -7 }).length);
  }
});

test('premium upgrade cannot charge cash on failed persistence', () => {
  const economy = new EconomySystem();
  const cash = economy.cash;
  const purchases = economy.business.today.purchases;
  assert.equal(economy.purchaseAndSave(100, () => false), false);
  assert.equal(economy.cash, cash);
  assert.equal(economy.business.today.purchases, purchases);
  assert.equal(economy.purchaseAndSave(100, () => true), true);
  assert.equal(economy.cash, cash - 100);
});

test('all expansion stages connect the PC aisles to unlocked gates with full rows', () => {
  const item = BUILDABLE_ITEMS.find(entry => entry.id === 'station_bundle')!;
  for (const [stage, footprint] of ZONED_ROOM_FOOTPRINTS.entries()) {
    const maxX = 13 + (stage >= 2 ? 2 : 0) + (stage >= 4 ? 4 : 0) + (stage >= 10 ? 2 : 0);
    const bounds = { ...footprint, maxX };
    const grid = new GridSystem(48, 80);
    const layout = new PlacementSystem(new Scene(), grid, new EconomySystem());
    grid.setZoneUnlocked(bounds.minX, maxX - 1, bounds.minZ, 7);
    layout.collisionSystem.setRoomBounds(bounds.minX + .2, maxX - .2, bounds.minZ + .2, 7.8);
    layout.collisionSystem.fixedObstacles = new ZonedLobby(true, true, bounds).obstacles;
    for (let i = 0; i < 100; i++) {
      const slot = layout.findStationSlot(item, true);
      if (!slot) break;
      const id = 'pc_' + i;
      layout.stations.set(id, new GamingStation(id, slot.x, slot.z, 0));
    }
    const { portals } = loungeRooms(bounds);
    assert.equal(portals.some(g => g.label === 'CONSOLE'), stage >= 11);
    assert.equal(portals.some(g => g.label === 'STREAMING'), stage >= 12);
    const strips = walkwayLayout(bounds, portals);
    const entry = LOBBY_PORTALS[0];
    assert.ok(strips.some(s => s.maxZ === entry.z && (s.minX + s.maxX) / 2 === entry.x));
    for (const gate of portals) {
      assert.ok(layout.routeTo(gate).length, gate.label + ' at ' + stage);
      assert.ok(strips.some(s => gate.x >= s.minX && gate.x <= s.maxX && gate.z >= s.minZ && gate.z <= s.maxZ));
    }
    for (const strip of strips) {
      const dimensions = [strip.maxX - strip.minX, strip.maxZ - strip.minZ];
      assert.ok(dimensions.some(size => Math.abs(size - WALKWAY_WIDTH) < 1e-6));
      assert.ok(layout.routeTo({ x: (strip.minX + strip.maxX) / 2, z: (strip.minZ + strip.maxZ) / 2 }).length, JSON.stringify({stage, strip}));
    }
  }
});
