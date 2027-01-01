import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { initialTraining, TrainingProgress, readTraining } from '../../src/systems/TrainingProgress.ts';
import { getPart } from '../../src/data/parts.ts';
import { steps } from '../../src/data/BeginnerTraining.ts';
import { starterWorkshop, WorkshopSystem } from '../../src/systems/WorkshopSystem.ts';
import { EconomySystem, validateBusiness } from '../../src/systems/EconomySystem.ts';
import { GamingStation } from '../../src/entities/GamingStation.ts';
import { FacilityEntity } from '../../src/entities/FacilityEntity.ts';
import { LoungeOperations } from '../../src/systems/LoungeOperations.ts';
import { GridSystem } from '../../src/systems/GridSystem.ts';
import { PlacementSystem } from '../../src/systems/PlacementSystem.ts';

test('leaving reviewed utility details advances once and Later resumes the saved step', () => {
  let saved = '';
  const persist = (state: unknown) => { saved = JSON.stringify(state); };
  const guide = new TrainingProgress(initialTraining(true), persist);
  guide.startCourse();
  guide.remember({ step: 'indicators' });
  guide.reviewUtility('power');
  assert.equal(guide.course?.step, 'water');
  guide.reviewUtility('power');
  guide.remember({ paused: true });
  guide.reviewUtility('water');
  const restored = new TrainingProgress(readTraining(saved), persist);
  assert.equal(restored.course, undefined);
  restored.resumeCourse();
  assert.equal(readTraining(saved).course?.step, 'water');
  restored.reviewUtility('water');
  assert.equal(readTraining(saved).course?.step, 'cooling');
  restored.advance();
  restored.reviewUtility('cooling');
  assert.equal(readTraining(saved).course?.step, 'internet');
});

test('beginner objectives stay ordered and persist despite unrelated priority events', () => {
  let saved = '';
  const guide = new TrainingProgress(initialTraining(true), state => saved = JSON.stringify(state));
  guide.startCourse();
  assert.equal(new Set(steps).size, steps.length);
  for (const step of steps) {
    guide.offer('alerts', true);
    guide.offer('vip', true);
    guide.action('built');
    guide.action('upgraded');
    assert.equal(guide.course?.step, step);
    assert.deepEqual(guide.state.queue, []);
    assert.equal(readTraining(saved).course?.step, step);
    guide.advance();
  }
  assert.equal(guide.course, undefined);
  assert.equal(guide.state.status.utilities, 'done');
  assert.throws(() => readTraining(JSON.stringify({ ...guide.state, course: { step: 'fake' } })));
});

test('pause retains a specific station and restart does not retain unrelated objectives', () => {
  const guide = new TrainingProgress(initialTraining(false), () => {});
  guide.startCourse();
  guide.remember({ step: 'install', target: 'pc3', paused: true });
  const restored = new TrainingProgress(readTraining(JSON.stringify(guide.state)), () => {});
  assert.equal(restored.course, undefined);
  assert.equal(restored.state.course?.target, 'pc3');
  restored.startCourse(true);
  assert.deepEqual(restored.state.course, { step: 'walk', replay: true });
  restored.advance(true);
  assert.equal(restored.state.course?.incomplete, true);
});

test('starter hardware and game install, cash and graduation grants are atomic and single use', () => {
  const lab = new WorkshopSystem(starterWorkshop());
  assert.equal(lab.state.parts.length, 6);
  assert.equal(lab.gameLicenses().length, 1);
  const before = lab.state;
  assert.throws(() => lab.grantTraining('pcResult'), /save/);
  assert.deepEqual(lab.state, before);
  let cash = 0;
  lab.persist = (_, change = 0) => { cash += change; return true; };
  lab.stationExists = () => true;
  for (const part of before.parts) lab.attach(part.id, 'pc3', getPart(part.partId).slot);
  assert.equal(Object.keys(lab.installedTiers('pc3')).length, 6);
  lab.installGame(lab.gameLicenses()[0].id, 'pc3');
  assert.deepEqual(lab.playableGames('pc3'), ['minecrafters']);
  lab.grantTraining('pcResult');
  assert.equal(lab.state.parts.length, 7);
  const restored = new WorkshopSystem(lab.state);
  restored.persist = lab.persist;
  restored.grantTraining('pcResult');
  assert.equal(cash, 1400);
  restored.grantTraining('graduate');
  restored.grantTraining('graduate');
  assert.equal(cash, 1900);
  assert.equal(restored.state.diamonds, before.diamonds + 5);
});

test('earned XP survives the level two boundary, reload and leaving training', () => {
  const e = new EconomySystem();
  e.setTrainingActive(true);
  for (let n = 0; n < 24; n++) e.revenue(20, 'pc', 1);
  assert.equal(e.level, 2);
  validateBusiness(e.business);
  const loaded = new EconomySystem();
  loaded.business = structuredClone(e.business);
  loaded.setTrainingActive(false);
  loaded.setTrainingActive(false);
  assert.equal(loaded.business.xp, 480);
  assert.equal(loaded.level, 3);
});

test('practice rings complete real timed hand operations without wearing down or charging equipment', () => {
  const scene = new Scene();
  const ops = new LoungeOperations(scene);
  const placement = new PlacementSystem(scene, new GridSystem(), new EconomySystem());
  const pc = new GamingStation('pc', -3, 0);
  pc.group.position.set(-3, 0, 0);
  placement.stations.set(pc.id, pc);
  const snacks = new FacilityEntity('machine', 'vending', 3, 0);
  snacks.group.position.set(3, 0, 0);
  placement.facilities.set(snacks.id, snacks);
  const stock = snacks.stock;
  const completed: string[] = [];
  ops.onManualComplete = (id, pose) => { completed.push(id + pose); ops.practice = undefined; };
  for (const [id, pose] of [['pc','Repair'], ['machine','Restock']] as const) {
    ops.practice = { id, pose };
    ops.update(.1, placement);
    const point = ops.circles.positionFor(id)!.clone().setY(0);
    assert.equal(ops.update(.1, placement, point)?.pose, pose);
    ops.update(10, placement, point);
  }
  assert.deepEqual(completed, ['pcRepair', 'machineRestock']);
  assert.equal(snacks.stock, stock);
  assert.equal(pc.sessionsSinceService, 0);
});
