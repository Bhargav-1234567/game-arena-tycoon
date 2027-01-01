import { AUDIO_AMBIENCE, AUDIO_EVENTS, AUDIO_FILES, AUDIO_MUSIC, AUDIO_POLICY } from '../data/AudioConfig.ts';
import type { AudioEvent, AudioFile } from '../data/AudioConfig.ts';
import { internet } from './InternetConnection.ts';

/** All recordings and tuning come from AudioConfig.ts. No synthesis or vibration. */
export class SoundManager {
  private static instance: SoundManager;
  public isMuted = !AUDIO_POLICY.enabled;
  private ctx?: AudioContext;
  private ready = false;
  private attached = false;
  private buffers = new Map<AudioFile, Promise<AudioBuffer>>();
  private failed = new Set<AudioFile>();
  private cooldowns = new Map<AudioFile, number>();
  private voices = new Set<AudioBufferSourceNode>();
  private pending = 0;
  private moneyVoice?: { source: AudioBufferSourceNode; gain: GainNode };
  private music: HTMLAudioElement[] = [];
  private musicKey?: AudioFile;
  private ambient?: HTMLAudioElement;
  private ambientKey?: AudioFile;
  private context: keyof typeof AUDIO_MUSIC = 'lounge';
  private ambience: keyof typeof AUDIO_AMBIENCE = 'quiet';
  private fade?: number;
  private generation = 0;
  private duckUntil = 0;
  private duckTimer?: number;
  private readonly storageKey = 'gaming-zone-user-audio-muted-v1';
  public musicVolume = 1;
  public effectsVolume = 1;

  private constructor() {
    try { this.isMuted = !AUDIO_POLICY.enabled || localStorage.getItem(this.storageKey) === 'true'; } catch { /* Optional storage. */ }
    for (const category of ['music', 'effects'] as const) {
      try {
        const raw = localStorage.getItem(`gaming-zone-${category}-volume-v1`);
        const value = raw === null ? 1 : Number(raw);
        this[`${category}Volume`] = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 1;
      } catch { /* Optional storage. */ }
    }
  }
  setVolume(category: 'music' | 'effects', value: number): void {
    if (!Number.isFinite(value)) return;
    this[`${category}Volume`] = Math.max(0, Math.min(1, value));
    try { localStorage.setItem(`gaming-zone-${category}-volume-v1`, String(this[`${category}Volume`])); } catch { /* Optional storage. */ }
    this.sync();
  }
  static getInstance(): SoundManager { return this.instance ??= new SoundManager(); }

  attach(): void {
    if (this.attached || typeof document === 'undefined') return;
    this.attached = true;
    internet.addEventListener('change', () => {
      if (!internet.online) this.pause();
      else if (this.ready && !this.isMuted && !document.hidden) void this.unlock();
    });
    const unlock = () => { void this.unlock(); };
    document.addEventListener('pointerdown', unlock, { passive: true });
    document.addEventListener('keydown', unlock);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pause(); else if (this.ready && !this.isMuted) { void this.ctx?.resume().catch(() => {}); this.sync(); }
    });
    window.addEventListener('pagehide', () => this.pause());
    window.addEventListener('pageshow', () => { if (this.ready && !document.hidden) this.sync(); });
    document.addEventListener('click', event => {
      if (event.target instanceof Element && event.target.closest('button')) this.playClick();
    });
  }

  async unlock(): Promise<void> {
    if ((this.attached && !internet.online) || !AUDIO_POLICY.enabled || this.isMuted || typeof window === 'undefined' || document.hidden) return;
    try {
      if (!this.ctx) this.ctx = new AudioContext();
      if (!this.ready) { this.ready = true; this.sync(); }
      else if (this.music.some(stream => stream.paused)) this.sync();
      if (this.ctx.state !== 'running') await this.ctx.resume();
    } catch { /* Audio support/autoplay never blocks gameplay. */ }
  }

  toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    try { localStorage.setItem(this.storageKey, String(this.isMuted)); } catch { /* Optional storage. */ }
    if (this.isMuted) this.pause(); else { void this.unlock(); this.sync(); }
    return this.isMuted;
  }
  private pause(): void {
    for (const stream of this.music) stream.pause();
    this.ambient?.pause();
    for (const voice of this.voices) { try { voice.stop(); } catch { /* Already ended. */ } }
    void this.ctx?.suspend().catch(() => {});
  }

  playEvent(event: AudioEvent, strength = 1): void {
    if (!this.ready || !this.ctx || this.ctx.state !== 'running' || this.isMuted || document.hidden || strength <= 0) return;
    const key = AUDIO_EVENTS[event];
    if (!key || this.failed.has(key)) return;
    const spec = AUDIO_FILES[key], now = performance.now();
    const moneyTransfer = event === 'cashCollect' || event === 'cashSpend';
    if (this.pending >= AUDIO_POLICY.maxEffects) return;
    if (this.voices.size + this.pending >= AUDIO_POLICY.maxEffects && !moneyTransfer) return;
    if (!moneyTransfer && now - (this.cooldowns.get(key) ?? -Infinity) < spec.cooldownMs) return;
    this.cooldowns.set(key, now);
    this.pending++;
    let buffer = this.buffers.get(key);
    if (!buffer) {
      const signal = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(8000) : undefined;
      buffer = fetch(spec.src, { signal }).then(response => {
        if (!response.ok) throw new Error('Audio file unavailable');
        return response.arrayBuffer();
      }).then(data => this.ctx!.decodeAudioData(data));
      this.buffers.set(key, buffer);
    }
    void buffer.then(decoded => {
      if (this.isMuted || document.hidden || this.ctx?.state !== 'running' || performance.now() - now > 1000) return;
      const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
      source.buffer = decoded;
      gain.gain.value = spec.volume * this.effectsVolume * Math.min(1, strength);
      source.connect(gain).connect(this.ctx.destination);
      if (moneyTransfer) {
        if (this.moneyVoice) {
          const fade = AUDIO_POLICY.cashRetriggerFadeMs / 1000;
          this.moneyVoice.gain.gain.setTargetAtTime(0, this.ctx.currentTime, fade / 3);
          this.moneyVoice.source.stop(this.ctx.currentTime + fade);
        } else if (this.voices.size >= AUDIO_POLICY.maxEffects) this.voices.values().next().value?.stop();
        this.moneyVoice = { source, gain };
      }
      this.voices.add(source);
      source.onended = () => {
        if (this.moneyVoice?.source === source) this.moneyVoice = undefined;
        this.voices.delete(source); source.disconnect(); gain.disconnect();
      };
      source.start();
    }).catch(() => this.failed.add(key)).finally(() => { this.pending--; });
  }
  playNear(event: AudioEvent, x: number, z: number, listenerX: number, listenerZ: number): void {
    const distance = Math.hypot(x - listenerX, z - listenerZ);
    if (distance < AUDIO_POLICY.effectRange) this.playEvent(event, (1 - distance / AUDIO_POLICY.effectRange) ** 2);
  }

  setContext(context: keyof typeof AUDIO_MUSIC, ambience: keyof typeof AUDIO_AMBIENCE = 'quiet'): void {
    if (this.context === context && this.ambience === ambience) return;
    this.context = context; this.ambience = ambience;
    this.sync();
  }
  private volume(key: AudioFile): number { return AUDIO_FILES[key].volume * this.musicVolume * (performance.now() < this.duckUntil ? AUDIO_POLICY.duckFactor : 1); }
  private release(stream: HTMLAudioElement): void { stream.pause(); stream.removeAttribute('src'); stream.load(); }
  private stream(key: AudioFile): HTMLAudioElement {
    const stream = new Audio(AUDIO_FILES[key].src); stream.loop = true; stream.preload = 'none'; return stream;
  }
  private sync(): void {
    if ((this.attached && !internet.online) || !this.ready || this.isMuted || document.hidden || !AUDIO_POLICY.enabled) return;
    const key = AUDIO_MUSIC[this.context];
    if (!key) {
      this.generation++; if (this.fade !== undefined) cancelAnimationFrame(this.fade);
      for (const stream of this.music) this.release(stream);
      this.music = []; this.musicKey = undefined;
    } else if (key !== this.musicKey || !this.music.length) {
      const generation = ++this.generation;
      if (this.fade !== undefined) cancelAnimationFrame(this.fade);
      while (this.music.length > 1) this.release(this.music.shift()!);
      const old = this.music[0], next = this.stream(key);
      this.music.push(next); this.musicKey = key; next.volume = 0;
      void next.play().then(() => {
        if (generation !== this.generation) return;
        const start = performance.now(), previousVolume = old?.volume ?? 0;
        const fade = () => {
          if (generation !== this.generation) return;
          const t = Math.min(1, (performance.now() - start) / Math.max(1, AUDIO_POLICY.crossfadeMs));
          next.volume = this.volume(key) * t;
          if (old) old.volume = previousVolume * (1 - t);
          if (t < 1) this.fade = requestAnimationFrame(fade);
          else { if (old) this.release(old); this.music = [next]; this.fade = undefined; }
        };
        this.fade = requestAnimationFrame(fade);
      }).catch(() => { /* Retry media playback on the next interaction. */ });
    } else for (const stream of this.music) { stream.volume = this.volume(key); void stream.play().catch(() => {}); }
    const ambient = AUDIO_AMBIENCE[this.ambience];
    if (!ambient) {
      if (this.ambient) this.release(this.ambient);
      this.ambient = undefined; this.ambientKey = undefined;
    } else {
      if (!this.ambient || this.ambientKey !== ambient) {
        if (this.ambient) this.release(this.ambient);
        this.ambient = this.stream(ambient); this.ambientKey = ambient;
      }
      this.ambient.volume = AUDIO_FILES[ambient].volume * this.effectsVolume;
      void this.ambient.play().catch(() => {});
    }
  }
  duck(durationMs = AUDIO_POLICY.duckMs): void {
    if (typeof window === 'undefined') return;
    this.duckUntil = performance.now() + durationMs;
    if (this.duckTimer !== undefined) clearTimeout(this.duckTimer);
    this.sync(); this.duckTimer = window.setTimeout(() => this.sync(), durationMs + 50);
  }
  playPuzzle(cue: 'select' | 'match' | 'line' | 'rgb' | 'gpu' | 'cpu' | 'mouse' | 'cooling' | 'reward' | 'invalid'): void {
    this.playEvent(cue === 'select' ? 'minigameSelect' : cue === 'reward' ? 'minigameWin' : cue === 'invalid' ? 'minigameLoss' : cue === 'match' || cue === 'mouse' ? 'minigameMatch' : 'minigameBooster');
  }
  playCash(): void { this.playEvent('cashCollect'); }
  playUpgrade(): void { this.playEvent('equipmentUpgrade'); }
  playPlacement(): void { this.playEvent('purchaseComplete'); }
  playKeyClick(): void { this.playEvent('keyboard'); }
  playClick(): void { this.playEvent('menuSelect'); }
  playError(): void { this.playEvent('failedAction'); }
  startLoungeMusic(): void { this.setContext('lounge'); }
  stopLoungeMusic(): void { for (const stream of this.music) stream.pause(); }
}
