import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { AUDIO_AMBIENCE, AUDIO_EVENTS, AUDIO_FILES, AUDIO_MUSIC } from '../../src/data/AudioConfig.ts';
import { SoundManager } from '../../src/services/SoundManager.ts';
import { UserAudioScene } from '../../src/services/UserAudioScene.ts';
import { ZONED_ROOM_FOOTPRINTS } from '../../src/data/world-layout.ts';

test('configured audio exists and supports user replacement recordings', () => {
  const records = JSON.parse(readFileSync(new URL('../../public/assets/audio/manifest.json', import.meta.url), 'utf8')) as { file: string; original: string }[];
  assert.equal(records.length, 16);
  for (const sound of Object.values(AUDIO_FILES)) {
    assert.ok(existsSync(new URL('../../public' + sound.src, import.meta.url)), sound.src);
    assert.ok(statSync(new URL('../../public' + sound.src, import.meta.url)).size > 0, sound.src);
    assert.ok(sound.volume >= 0 && sound.volume <= 1);
  }
  assert.ok(records.every(record => record.original.startsWith('BGM/') || record.original.startsWith('New folder/')));
  for (const key of [...Object.values(AUDIO_EVENTS), ...Object.values(AUDIO_MUSIC), ...Object.values(AUDIO_AMBIENCE)]) {
    assert.ok(key === null || AUDIO_FILES[key]);
  }
  assert.deepEqual(Object.values(AUDIO_MUSIC), ['main', 'main', 'main']);
  assert.equal(AUDIO_EVENTS.cashCollect, 'cash', 'Collection uses the supplied coin recording');
});

test('city traffic depends only on District view, not the player walking outside', (t) => {
  const contexts: string[][] = [];
  const fake = { setContext: (...args: string[]) => contexts.push(args), playEvent() {}, playNear() {}, duck() {} };
  t.mock.method(SoundManager, 'getInstance', () => fake as unknown as SoundManager);
  const scene = new UserAudioScene();
  const update = (night: boolean, district: boolean, z = 15) => scene.update(.5, { x: 0, z }, false,
    night, 10, false, undefined, undefined, undefined, ZONED_ROOM_FOOTPRINTS[0], district);
  update(false, false);
  assert.equal(contexts.at(-1)?.[1], 'inside', 'Walking outside in lounge view does not play traffic');
  update(false, true, 3);
  assert.equal(contexts.at(-1)?.[1], 'outsideDay', 'District view plays traffic even with the player indoors');
  update(true, true, 3);
  assert.equal(contexts.at(-1)?.[1], 'outsideNight');
  update(true, false, 3);
  assert.equal(contexts.at(-1)?.[1], 'inside');
});

test('each cash transfer retriggers once without overlapping coin recordings; music and mute remain intact', async (t) => {
  const originals = new Map<string, PropertyDescriptor | undefined>();
  const install = (name: string, value: unknown) => {
    originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { value, writable: true, configurable: true });
  };
  const singleton = SoundManager as unknown as { instance?: SoundManager };
  const previous = singleton.instance;
  t.after(() => {
    singleton.instance = previous;
    for (const [name, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor); else Reflect.deleteProperty(globalThis, name);
    }
  });
  let now = 0, starts = 0, fetches = 0, contexts = 0;
  const streams: string[] = [];
  class Context {
    state = 'running'; destination = {}; currentTime = 0;
    constructor() { contexts++; }
    async resume() { this.state = 'running'; }
    async suspend() { this.state = 'suspended'; }
    async decodeAudioData() { return {}; }
    createGain() { return { gain: { value: 1, setTargetAtTime() {} }, disconnect() {}, connect() {} }; }
    createBufferSource() {
      const source = { buffer: undefined, onended: undefined as (() => void) | undefined,
        connect() { return { connect() {} }; }, disconnect() {},
        start() { starts++; }, stop() { source.onended?.(); } };
      return source;
    }
  }
  class Media {
    loop = false; preload = ''; volume = 0; paused = true;
    constructor(src: string) { streams.push(src); }
    async play() { this.paused = false; }
    pause() { this.paused = true; }
    removeAttribute() {} load() {}
  }
  install('window', {}); install('document', { hidden: false });
  install('performance', { now: () => now });
  install('localStorage', { getItem: () => null, setItem() {} });
  install('AudioContext', Context); install('Audio', Media);
  install('requestAnimationFrame', () => 1); install('cancelAnimationFrame', () => {});
  install('fetch', async () => { fetches++; return { ok: true, arrayBuffer: async () => new ArrayBuffer(4) }; });
  singleton.instance = undefined;
  const audio = SoundManager.getInstance();
  audio.playCash(); assert.equal(contexts, 0);
  await audio.unlock();
  for (let stack = 0; stack < 10; stack++) {
    now = stack * 250;
    audio.playCash();
    for (let flush = 0; flush < 12; flush++) await Promise.resolve();
  }
  assert.equal(fetches, 1); assert.equal(starts, 10, 'Each stack plays once, reusing the decoded recording');
  now += 250;
  audio.playEvent('cashSpend');
  for (let flush = 0; flush < 12; flush++) await Promise.resolve();
  assert.equal(starts, 11);
  now += 250; audio.playEvent('cashSpend');
  for (let flush = 0; flush < 12; flush++) await Promise.resolve();
  assert.equal(starts, 12, 'Each payment stack also retriggers the sound');
  audio.setContext('main'); audio.setContext('tournament'); audio.setContext('lounge');
  assert.equal(streams.filter(src => src === AUDIO_FILES.main.src).length, 1, 'The same main music is not restarted between views');
  assert.equal(audio.toggleMute(), true);
  audio.playUpgrade();
  assert.equal(starts, 12);
});
