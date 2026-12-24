import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { initialTraining, readTraining, TrainingProgress } from '../../src/systems/TrainingProgress.ts';
import { checkpoints, lessonIds, lessons } from '../../src/data/Training.ts';

test('Alex waits for actual milestones, remembers early events and resumes after reload', () => {
  let saved = '';
  const guide = new TrainingProgress(initialTraining(true), p => { saved = JSON.stringify(p); });
  guide.next();
  guide.next();
  assert.equal(guide.waiting, 'arrived');
  guide.action('arrived');
  guide.next();
  assert.equal(guide.waiting, 'opened');
  guide.action('opened');
  assert.equal(guide.waiting, 'checked');
  guide.offer('vip', true);
  guide.action('checked');
  const restored = new TrainingProgress(readTraining(saved), () => {});
  assert.equal(restored.current, 'vip');
  restored.next();
  restored.next();
  assert.equal(restored.current, 'reception');
  assert.equal(restored.page, 2);
  restored.next();
  assert.equal(restored.waiting, 'collected');
  restored.action('collected');
  restored.next();
  restored.next();
  assert.equal(restored.waiting, 'built');
  restored.next();
  assert.equal(restored.waiting, 'built');
  restored.action('built');
  restored.next();
  assert.equal(restored.current, undefined);
  assert.equal(restored.state.status.build, 'done');
});

test('existing saves opt in, later keeps position and skipping suppresses automatic repeats', () => {
  let writes = 0;
  const guide = new TrainingProgress(initialTraining(false), () => { writes++; });
  guide.offer('utilities');
  assert.equal(guide.current, undefined);
  guide.resume('utilities');
  guide.next();
  assert.equal(guide.waiting, 'utilities');
  guide.visit('utilities');
  guide.finish('later');
  guide.offer('utilities');
  assert.equal(guide.current, undefined);
  guide.resume('utilities');
  assert.equal(guide.page, 1);
  guide.finish('skipped');
  const before = writes;
  guide.offer('utilities', true, 'new');
  assert.equal(writes, before);
  guide.resume('utilities');
  assert.equal(guide.page, 1);
  guide.enable(false);
  assert.equal(guide.current, undefined);
  guide.enable(true);
  assert.equal(guide.current, 'utilities');
});

test('arena milestone is distinct from the earlier community lesson', () => {
  const guide = new TrainingProgress(initialTraining(false), () => {});
  guide.enable(true);
  guide.offer('tournament', false, 'community');
  guide.finish('done');
  guide.offer('tournament', true, 'arena-unlock', 1);
  assert.equal(guide.page, 1);
  guide.finish('done');
  guide.offer('tournament', true, 'arena-unlock', 1);
  assert.equal(guide.current, undefined);
});

test('reject corrupt or unsupported progress before using saved lesson indexes', () => {
  for (const invalid of [{ version: 2 }, { queue: ['bad'] }, { page: { move: 99 } }, { status: [] }, { actions: ['buy'] }]) {
    assert.throws(() => readTraining(JSON.stringify({ ...initialTraining(true), ...invalid })));
  }
});

test('all lessons have portraits and each action leads to another valid page', () => {
  assert.equal(lessonIds.length, 16);
  const ids = new Set<string>();
  for (const id of lessonIds) {
    for (const [portrait] of lessons[id].pages) ids.add(portrait);
    for (const page of Object.keys(checkpoints[id] ?? {})) {
      assert.ok(Number(page) + 1 < lessons[id].pages.length);
    }
  }
  assert.equal(ids.size, 22);
  for (const id of ids) assert.ok(existsSync('public/assets/training/alex-' + id + '.png'), id);
});

test('an inspection alone cannot satisfy an upgrade, even after reloading', () => {
  const p = new TrainingProgress(initialTraining(false), () => {});
  p.resume('upgrades');
  p.action('inspected');
  const restored = new TrainingProgress(readTraining(JSON.stringify(p.state)), () => {});
  restored.next();
  assert.equal(restored.waiting, 'upgraded');
  restored.action('upgraded');
  assert.equal(restored.page, 2);
  restored.next();
  assert.equal(restored.state.status.upgrades, 'done');
});

test('office, staff and reports advance only for the requested visit', () => {
  for (const key of ['office', 'staff', 'reports'] as const) {
    const guide = new TrainingProgress(initialTraining(false), () => {});
    guide.resume(key);
    guide.visit('utilities');
    guide.next();
    assert.equal(guide.waiting, key);
    guide.visit(key);
    assert.equal(guide.page, 1);
    assert.equal(guide.state.queue.filter(id => id === key).length, 1);
  }
});


test('Mode restart clears only the training checklist and persists the introduction', () => {
  const writes: string[] = [];
  const p = new TrainingProgress(initialTraining(false), state => writes.push(JSON.stringify(state)));
  p.resume('staff');
  p.finish('skipped');
  p.resume('build');
  p.action('built');
  p.finish('later');
  p.enable(false);
  const before = writes.length;
  p.restart();
  assert.equal(writes.length, before + 1);
  assert.deepEqual(readTraining(writes[before]), initialTraining(true));
  assert.equal(p.current, 'move');
  assert.equal(p.page, 0);
  p.next();
  assert.equal(p.waiting, 'arrived');
});
