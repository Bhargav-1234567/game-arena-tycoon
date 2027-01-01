import assert from 'node:assert/strict';
import test from 'node:test';
import { OrthographicCamera, Vector3 } from 'three';
import { ActivityBadges } from '../../src/ui/ActivityBadges.ts';

test('mobile badge budget, sampling, overlap and room visibility with 150 activities', t => {
  const attached = new Set<object>();
  let created = 0, samples = 0, now = 0;
  t.mock.method(performance, 'now', () => now);
  class ElementStub {
    dataset = {};
    style = {};
    classList = { toggle() {} };
    querySelector() { return new ElementStub(); }
    querySelectorAll() { return []; }
    getAttribute() { return null; }
    setAttribute() {}
    removeAttribute() {}
    remove() { attached.delete(this); }
  }
  const doc = { addEventListener() {}, createElement() { created++; return new ElementStub(); } };
  Object.assign(globalThis, {
    document: doc,
    window: { matchMedia: () => ({ matches: true }), innerWidth: 1000, innerHeight: 600 },
  });
  t.after(() => {
    Reflect.deleteProperty(globalThis, 'window');
    Reflect.deleteProperty(globalThis, 'document');
  });
  const badges = new ActivityBadges({
    ownerDocument: doc, addEventListener() {}, append(node: object) { attached.add(node); },
  } as unknown as HTMLElement);
  const camera = new OrthographicCamera(-10, 10, 6, -6, .1, 100);
  camera.position.z = 10;
  const rows = Array.from({ length: 150 }, (_, i) => ({
    id: String(i), label: 'Gaming', progress: .3,
    position: new Vector3(-9 + i % 15 * 1.2, -6.45 + Math.floor(i / 15), 0),
  }));
  const source = { activities() { samples++; return rows; } };
  for (let frame = 0; frame < 60; frame++) {
    now = frame * 1000 / 60;
    badges.render(source, camera);
  }
  assert.equal(samples, 5);
  assert.equal(attached.size, 16);
  assert.equal(created, 16);
  badges.clear();
  assert.equal(attached.size, 0);
  for (const row of rows) row.position.set(0, 0, 0);
  badges.render(source, camera);
  assert.equal(attached.size, 1);
  assert.equal(created, 16);
  badges.render(source, camera, { visible: () => false } as Parameters<ActivityBadges['render']>[2]);
  assert.equal(attached.size, 0);
});
