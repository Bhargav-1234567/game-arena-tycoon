/// <reference types="vite/client" />
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

interface AndroidNetwork {
  getStatus(): Promise<{ online: boolean }>;
  addListener(event: 'change', listener: () => void): Promise<PluginListenerHandle>;
}

const androidNetwork = Capacitor.getPlatform() === 'android'
  ? registerPlugin<AndroidNetwork>('InternetStatus') : undefined;

const endpoint = import.meta.env?.VITE_CONNECTIVITY_URL?.trim();
const defaultProbes = ['https://www.gstatic.com/generate_204', 'https://cp.cloudflare.com/generate_204'];
const timeoutMs = 4_000;
const pollMs = 15_000;
const retryMs = 5_000;

/** A reachable network interface alone is insufficient, especially on captive Wi-Fi. */
export class InternetConnection extends EventTarget {
  private available = false;
  private pending?: AbortController;
  private timer?: number;
  private started = false;
  private readonly localDevelopment: boolean;

  constructor(localDevelopment = import.meta.env?.DEV === true && !endpoint,
    privateNetwork: AndroidNetwork | undefined = androidNetwork) {
    super();
    this.localDevelopment = localDevelopment;
    this.network = privateNetwork;
  }

  private readonly network?: AndroidNetwork;

  get online(): boolean { return this.available; }
  get checking(): boolean { return !!this.pending; }

  start(): void {
    if (this.started) return;
    this.started = true;
    if (this.network) {
      void this.network.addListener('change', this.recheck).catch(() => {
        console.warn('Android network events unavailable. Using periodic checks.');
      });
    } else {
      window.addEventListener('offline', this.disconnect);
      window.addEventListener('online', this.recheck);
    }
    window.addEventListener('pageshow', this.recheck);
    document.addEventListener('visibilitychange', this.recheck);
    this.check();
  }

  wait(): Promise<void> {
    if (this.available) return Promise.resolve();
    return new Promise(resolve => {
      const resume = () => {
        if (!this.available) return;
        this.removeEventListener('change', resume);
        resolve();
      };
      this.addEventListener('change', resume);
    });
  }

  private publish(online: boolean): void {
    this.available = online;
    this.dispatchEvent(new Event('change'));
  }

  private disconnect = () => {
    this.pending?.abort();
    this.pending = undefined;
    window.clearTimeout(this.timer);
    this.publish(false);
    this.schedule();
  };

  private recheck = () => {
    if (document.hidden) return;
    if (this.network && this.pending) {
      this.pending.abort();
      this.pending = undefined;
    }
    this.check();
  };

  private schedule(): void {
    if (document.hidden || (this.localDevelopment)) return;
    this.timer = window.setTimeout(() => this.check(), this.available ? pollMs : retryMs);
  }

  check(): void {
    if (this.pending || document.hidden) return;
    if (!this.network && navigator.onLine === false) {
      this.disconnect();
      return;
    }
    window.clearTimeout(this.timer);
    // Local Vite sessions must still respond to browser offline events, even when
    // a proxy or extension blocks public connectivity probes.
    if (this.localDevelopment && !this.network) {
      if (!this.available) this.publish(true);
      return;
    }
    const request = new AbortController();
    this.pending = request;
    if (!this.available) this.publish(false);
    void this.probe(request.signal).then(online => {
      if (this.pending !== request) return;
      this.pending = undefined;
      if (this.available !== online || !online) this.publish(online);
      this.schedule();
    });
  }

  private async probe(signal: AbortSignal): Promise<boolean> {
    if (this.network) {
      try {
        const status = await this.network.getStatus();
        if (!status.online || signal.aborted) return false;
        return true;
      } catch {
        return false;
      }
    }
    for (const url of endpoint ? [endpoint, ...defaultProbes] : defaultProbes) {
      if (signal.aborted) return false;
      const attempt = new AbortController();
      const abort = () => attempt.abort();
      signal.addEventListener('abort', abort, { once: true });
      const timeout = window.setTimeout(abort, timeoutMs);
      try {
        const response = await fetch(url, {
          signal: attempt.signal,
          cache: 'no-store',
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          redirect: 'error',
          mode: url === endpoint ? 'cors' : 'no-cors'
        });
        if (response.status === 204 || (url !== endpoint && response.type === 'opaque')) return true;
      } catch {
        // The account host may be down even when the device is online.
      } finally {
        window.clearTimeout(timeout);
        signal.removeEventListener('abort', abort);
      }
    }
    return false;
  }
}

export const internet = new InternetConnection();
