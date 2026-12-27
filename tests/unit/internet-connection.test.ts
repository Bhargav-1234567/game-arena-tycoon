import assert from 'node:assert/strict';
import test from 'node:test';
import { InternetConnection } from '../../src/services/InternetConnection.ts';

test('startup waits for reachability, ignores stale replies and resumes after a verified reconnect', async t => {
  const events = new EventTarget();
  const network = { onLine: false };
  const original = new Map<string, PropertyDescriptor | undefined>();
  const install = (key: string, value: unknown) => {
    original.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, value });
  };
  t.after(() => {
    for (const [key, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  });
  const requests: ((response: Response) => void)[] = [];
  install('window', Object.assign(events, { setTimeout: () => 1, clearTimeout: () => {} }));
  install('document', Object.assign(new EventTarget(), { hidden: false }));
  install('navigator', network);
  install('fetch', () => new Promise<Response>(resolve => requests.push(resolve)));
  let validated = true;
  let networkChanged = () => {};
  const android = new InternetConnection(false, {
    async getStatus() { return { online: validated }; },
    async addListener(_event, listener) {
      networkChanged = listener;
      return { async remove() {} };
    }
  });
  android.start();
  await android.wait();
  assert.equal(android.online, true, 'Android uses the validated network even with a stale WebView flag');
  assert.equal(requests.length, 0);
  validated = false;
  networkChanged();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(android.online, false);
  validated = true;
  networkChanged();
  await android.wait();
  assert.equal(android.online, true);
  assert.equal(requests.length, 0);
  const local = new InternetConnection(true);
  local.start();
  assert.equal(local.online, false);
  network.onLine = true;
  events.dispatchEvent(new Event('online'));
  assert.equal(local.online, true);
  assert.equal(requests.length, 0);
  network.onLine = false;
  events.dispatchEvent(new Event('offline'));
  assert.equal(local.online, false);
  const connection = new InternetConnection();
  connection.start();
  assert.equal(connection.online, false);
  assert.equal(requests.length, 0);
  const startup = connection.wait();
  network.onLine = true;
  events.dispatchEvent(new Event('online'));
  connection.check();
  assert.equal(requests.length, 1);
  assert.equal(connection.online, false);
  network.onLine = false;
  events.dispatchEvent(new Event('offline'));
  requests[0](new Response(null, { status: 204 }));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(connection.online, false);
  network.onLine = true;
  events.dispatchEvent(new Event('online'));
  requests[1](new Response(null, { status: 204 }));
  await startup;
  assert.equal(connection.online, true);
  connection.check();
  requests[2](new Response(null, { status: 503 }));
  await new Promise(resolve => setImmediate(resolve));
  requests[3](new Response(null, { status: 204 }));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(connection.online, true);
  connection.check();
  requests[4](new Response(null, { status: 503 }));
  await new Promise(resolve => setImmediate(resolve));
  requests[5](new Response(null, { status: 503 }));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(connection.online, false);
  connection.check();
  requests[6](new Response(null, { status: 204 }));
  await connection.wait();
  assert.equal(connection.online, true);
});
