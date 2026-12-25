import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, InstancedMesh, OrthographicCamera, PerspectiveCamera, Scene, Vector3 } from 'three';
import { PhysicalCash } from '../../src/systems/PhysicalCash.ts';
import { SoundManager } from '../../src/services/SoundManager.ts';
import { ActionCircles, clearOfPads } from '../../src/systems/ActionCircles.ts';
import { FirstPersonHands } from '../../src/entities/FirstPersonHands.ts';
import { GridSystem } from '../../src/systems/GridSystem.ts';
import { PlacementSystem } from '../../src/systems/PlacementSystem.ts';
import { EconomySystem } from '../../src/systems/EconomySystem.ts';
import { LoungeOperations } from '../../src/systems/LoungeOperations.ts';
import { Workforce } from '../../src/systems/Workforce.ts';
import { StaffSystem } from '../../src/systems/StaffSystem.ts';

const pad = { id: 'test', x: 0, z: 0, price: 100, size: 1.5, label: '', icon: '', complete() {} };

test('actions reserve different floor locations outside the full purchase footprint', () => {
  const scene = new Scene(), circles = new ActionCircles(scene);
  circles.pads = [pad];
  circles.begin(.1);
  const first = circles.place('fix', new Vector3())!;
  const second = circles.place('collect', new Vector3(), 1.12, 1.4)!;
  assert.ok(clearOfPads(first.x, first.z, [pad]));
  assert.ok(clearOfPads(second.x, second.z, [pad]));
  assert.ok(first.distanceTo(second) > .62);
  assert.equal(clearOfPads(.9, .9, [pad]), false);
  circles.mark('fix', true);
  circles.begin(.3);
  circles.finish();
  assert.equal(scene.getObjectByName('Player job marker · fix')?.visible, false);
  circles.clear();
  assert.equal(scene.children.length, 0);
});

test('standing at the displaced marker starts work, leaving pauses it and completion clears it', () => {
  const scene = new Scene(), ops = new LoungeOperations(scene);
  const placement = new PlacementSystem(scene, new GridSystem(), new EconomySystem());
  let count = 0;
  ops.circles.pads = [pad];
  ops.utilityRepairs = [{ id: 'tank', label: 'Tank', point: new Vector3(), facing: new Vector3(),
    complete() { count++; ops.utilityRepairs = []; } }];
  ops.update(.1, placement);
  const ring = scene.getObjectByName('Player job marker · tank')!;
  const target = ring.position.clone().setY(0);
  assert.ok(clearOfPads(target.x, target.z, [pad]));
  const batch = ring.parent!.children.find(node => node instanceof InstancedMesh) as InstancedMesh;
  const color = () => batch.instanceColor!.getX(0);
  const ready = color();
  assert.equal(ops.update(.3, placement, target)?.pose, 'Repair');
  assert.notEqual(color(), ready);
  ops.update(10, placement);
  assert.equal(count, 0);
  assert.equal(color(), ready);
  ops.update(10, placement, target);
  assert.equal(count, 1);
  ops.update(.3, placement);
  assert.equal(ring.visible, false);
});

test('litter cannot spawn across a sealed wall or on purchase pads, even on unobstructed floor', () => {
  const scene = new Scene(), economy = new EconomySystem(), ops = new LoungeOperations(scene);
  const placement = new PlacementSystem(scene, new GridSystem(), economy);
  const staff = new Workforce(scene, placement, new StaffSystem(economy), ops);
  const collision = placement.collisionSystem;
  const origin = new Vector3(0, 0, 1);
  collision.fixedObstacles = [{ id: 'partition', type: 'wall', minX: -6, maxX: 6, minZ: 3, maxZ: 3.2 }];
  staff.drop('cup', origin);
  assert.equal(staff.litter.length, 0);
  collision.fixedObstacles = [];
  ops.circles.pads = [{ ...pad, z: 1, size: 4 }];
  staff.drop('cup', origin);
  assert.equal(staff.litter.length, 0);
  ops.circles.pads = [];
  staff.drop('cup', origin);
  assert.equal(staff.litter.length, 1);
});

test('hand models follow the perspective camera and disappear in isometric or idle views', () => {
  const hands = new FirstPersonHands(), scene = new Scene();
  const camera = new PerspectiveCamera(54, 2, .045, 300);
  camera.position.set(10, 1.58, 14);
  camera.rotation.y = .8;
  const colors = { skin: 0xc38762, shirt: 0x111122, trim: 0x22aaff };
  for (const pose of ['Assist','Repair','PickUp','Mop','Restock','FillWater','Collect','Spend'] as const) {
    hands.update(scene, camera, pose, colors, .1);
    assert.equal(scene.children.length, 1);
    assert.ok(scene.children[0].position.equals(camera.position));
    assert.ok(scene.children[0].quaternion.equals(camera.quaternion));
    const arm = scene.children[0].children[1];
    const start = arm.position.clone();
    hands.update(scene, camera, pose, colors, .1);
    assert.ok(!start.equals(arm.position));
  }
  hands.update(scene, new OrthographicCamera(), 'Repair', colors, .1);
  assert.equal(scene.children.length, 0);
  hands.update(scene, camera, 'Repair', colors, .1);
  hands.update(scene, camera, undefined, colors, .1);
  assert.equal(scene.children.length, 0);
});

test('arena purchase and cash rings work beside the pad and share one draw batch', t => {
  const scene = new Scene(), player = new Group(), economy = new EconomySystem();
  const cash = new PhysicalCash(scene, economy, 'arena');
  t.mock.method(SoundManager.getInstance(), 'playEvent', () => {});
  t.mock.method(SoundManager.getInstance(), 'playCash', () => {});
  // Skip browser canvas drawing while retaining the real purchase and pickup handling.
  (cash as any).pads = cash.circles.pads = [pad];
  (cash as any).surfaces.set(pad.id, { draw() {} });
  economy.cash = 200;
  economy.piles = { arena: 10 };
  const tick = (dt: number) => cash.update(dt, player, true, false,
    () => new Vector3(3,0,2), () => true, assert.fail);
  player.position.set(5,0,5);
  tick(.1);
  const collect = scene.getObjectByName('Player job marker · collect-arena')!;
  const purchase = scene.getObjectByName('Player job marker · buy-test')!;
  assert.ok(clearOfPads(purchase.position.x,purchase.position.z,[pad]));
  const batch = purchase.parent!.children.find(node => node instanceof InstancedMesh) as InstancedMesh;
  assert.equal(batch.count, 2);
  player.position.copy(collect.position).setY(0);
  tick(.3);
  assert.equal(cash.handAction, 'Collect');
  assert.equal(economy.cash, 210);
  player.position.copy(purchase.position).setY(0);
  tick(.5);
  tick(.61);
  assert.equal(cash.handAction, 'Spend');
  assert.equal(economy.deposits.test, 6);
});
