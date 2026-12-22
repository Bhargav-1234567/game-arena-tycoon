import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Group, Matrix4, Mesh, MeshStandardMaterial } from 'three';
import { EquipmentGlow, bakeGlowProfiles } from '../../src/systems/EquipmentGlow.ts';
import { EQUIPMENT_LIGHTING } from '../../src/data/EquipmentLighting.ts';
import { GamingStation } from '../../src/entities/GamingStation.ts';
import { FacilityEntity } from '../../src/entities/FacilityEntity.ts';
import type { PlacementSystem } from '../../src/systems/PlacementSystem.ts';

test('baked illumination matches each original profile within 0.00002', () => {
  const { data } = bakeGlowProfiles().image;
  for (const k of [3.4, 4.5]) {
    const sample = (i: number) => {
      const offset = 4 * i + (k === 3.4 ? 0 : 2);
      return (data[offset] + data[offset + 1] / 255) / 255;
    };
    for (let i = 0; i < 1023; i++) {
      const expected = Math.exp(-k * (i + .5) / 1023) - Math.exp(-k);
      assert.ok(Math.abs((sample(i) + sample(i + 1)) / 2 - expected) < .00002);
    }
    assert.equal(sample(1023), 0);
  }
});

test('shared controls adjust all light footprints and tints without changing equipment or adding lights', () => {
  const pc = new GamingStation('pc', 0, 0);
  const sofa = new FacilityEntity('sofa', 'sofa', 2, 2);
  const arcade = new FacilityEntity('arcade', 'arcade', 4, 2);
  const body = new Mesh(new BoxGeometry(1, 2, 1), new MeshStandardMaterial());
  body.position.y = 1;
  arcade.group.add(body);
  const office = new Group();
  office.add(new Mesh(new BoxGeometry(6, .1, 5), new MeshStandardMaterial()));
  const placement = {
    layoutRevision: 1, stations: new Map([[pc.id, pc]]),
    facilities: new Map([[sofa.id, sofa], [arcade.id, arcade]]),
  } as unknown as PlacementSystem;
  const glow = new EquipmentGlow();
  glow.setAreas([{ kind: 'office', group: office }]);
  const saved = { intensity: EQUIPMENT_LIGHTING.intensity, spread: EQUIPMENT_LIGHTING.spread, color: EQUIPMENT_LIGHTING.color };
  try {
    glow.update(2, placement, 'night');
    const internals = glow as any;
    const count = internals.floor.count;
    assert.equal(count, 5, 'PC, seating lamp, two arcade pools, and office lamp');
    const matrix = new Matrix4();
    internals.floor.getMatrixAt(0, matrix);
    const width = matrix.elements[0];
    const originalGeometry = glow.points.geometry;
    glow.update(.1, placement, 'night');
    assert.equal(glow.points.geometry, originalGeometry, 'steady frames do not rebuild sources');
    EQUIPMENT_LIGHTING.spread *= 1.5;
    EQUIPMENT_LIGHTING.intensity *= 2;
    EQUIPMENT_LIGHTING.color = 0xff0000;
    glow.update(2, placement, 'night');
    internals.floor.getMatrixAt(0, matrix);
    assert.ok(Math.abs(matrix.elements[0] / width - 1.5) < .0001);
    assert.equal(internals.floorMaterial.uniforms.strength.value,
      EQUIPMENT_LIGHTING.period.night.underglow * EQUIPMENT_LIGHTING.intensity);
    const colors = internals.floor.instanceColor.array;
    for (let i = 0; i < colors.length; i += 3) assert.deepEqual(Array.from(colors.slice(i, i + 3)), [1, 0, 0]);
    let lights = 0;
    glow.group.traverse(node => { if ('isLight' in node) lights++; });
    assert.equal(lights, 0);
    pc.powerAvailable = false;
    glow.update(2, placement, 'night');
    assert.equal(internals.floor.count, count - 1);
    assert.equal(pc.isOccupied, false);
    assert.equal(pc.currentPC.level, 1);
    assert.ok(Array.from(glow.points.geometry.attributes.position.array).every(Number.isFinite));
  } finally {
    Object.assign(EQUIPMENT_LIGHTING, saved);
  }
});
