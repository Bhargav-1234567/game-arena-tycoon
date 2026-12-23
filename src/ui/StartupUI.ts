import { mobileSettings } from './MobileSettings.ts';
import { SHOW_PROGRESS_BARS } from '../data/Presentation.ts';
import { SaveManager } from '../services/SaveManager.ts';
import { SoundManager } from '../services/SoundManager.ts';
import '../styles/startup.css';

const ART = '/assets/startup/';

/** Separate startup DOM; no game scene or simulation exists until entry. */
export class StartupUI {
  private root = document.createElement('main');
  private busy = false;
  private splashTimer?: number;
  private onVisibility = () => { this.root.classList.toggle('startup-paused', document.hidden); };

  constructor(private launch: (progress: (message: string, completed?: number, total?: number) => void) => Promise<void>) {
    this.root.className = 'arcade-startup';
    document.body.classList.add('startup-active');
    document.body.append(this.root);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.onVisibility();
    this.splash();
  }

  private screen(background: 'splash' | 'home' | 'loading', heading?: string): HTMLElement {
    this.root.className = `arcade-startup startup-${background}${document.hidden ? ' startup-paused' : ''}`;
    this.root.style.backgroundImage = `url("${ART}backgrounds/${background}-background.webp")`;
    this.root.replaceChildren();
    const content = document.createElement('section');
    content.className = 'startup-content';
    const logo = document.createElement('img');
    logo.className = 'startup-logo'; logo.src = `${ART}branding/game-logo.svg`; logo.alt = 'Gaming Zone Tycoon';
    content.append(logo);
    if (heading) { const title = document.createElement('h1'); title.textContent = heading; content.append(title); }
    this.root.append(content);
    return content;
  }

  private button(parent: HTMLElement, text: string, action: () => void, primary = false): HTMLButtonElement {
    const button = document.createElement('button');
    button.className = `startup-button${primary ? ' startup-primary' : ''}`;
    button.textContent = text; button.onclick = action; parent.append(button);
    return button;
  }

  private splash(): void {
    const content = this.screen('splash');
    const tagline = document.createElement('p'); tagline.className = 'startup-tag'; tagline.textContent = 'LET THE GAMES BEGIN!';
    content.append(tagline);
    const advance = () => { clearTimeout(this.splashTimer); void this.prepareMenu(); };
    this.button(content, 'Skip', advance);
    this.splashTimer = window.setTimeout(advance, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1800);
  }

  private async prepareMenu(): Promise<void> {
    const content = this.screen('loading');
    const status = document.createElement('p'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    const progress = document.createElement('progress'); progress.max = 3; progress.value = 0; progress.setAttribute('aria-label', 'Startup artwork loading');
    content.append(status, progress);
    status.textContent = 'Preparing the main menu';
    try {
      let completed = 0;
      await Promise.all(['backgrounds/home-background.webp', 'backgrounds/loading-background.webp', 'branding/game-logo.svg'].map(async path => {
        const image = new Image(); image.src = `${ART}${path}`;
        await image.decode();
        completed++;
        if (SHOW_PROGRESS_BARS) progress.value = completed;
        status.textContent = `Preparing the main menu · ${completed} / 3`;
      }));
      this.home();
    } catch {
      status.textContent = 'Startup artwork could not be loaded. Check your connection and retry.';
      progress.remove();
      this.button(content, 'Retry', () => { void this.prepareMenu(); }, true);
    }
  }

  private home(): void {
    const content = this.screen('home');
    let valid = false, invalid = false;
    try { valid = SaveManager.getInstance().load() !== null; } catch { invalid = true; }
    if (valid) this.button(content, 'CONTINUE', () => { void this.enter(false); }, true);
    this.button(content, valid || invalid ? 'NEW GAME' : 'PLAY', () => {
      if ((valid || invalid) && !confirm('Start a new lounge? This permanently replaces your saved lounge, inventory, diamonds and progress.')) return;
      void this.enter(valid || invalid);
    }, !valid);
    const actions = document.createElement('div'); actions.className = 'startup-actions'; content.append(actions);
    this.button(actions, 'Settings', () => this.settings());
    this.button(actions, 'Credits', () => this.credits());
    if (invalid) {
      const warning = document.createElement('p'); warning.className = 'startup-note';
      warning.textContent = 'Your save could not be read. It has been kept. Continue is unavailable; New Game requires confirmation.';
      content.append(warning);
    }
  }

  private settings(): void {
    const content = this.screen('splash', 'SETTINGS'); content.classList.add('startup-panel');
    const sound = SoundManager.getInstance();
    for (const [category, title] of [['music', 'Music'], ['effects', 'Sound effects']] as const) {
      const label = document.createElement('label'); label.textContent = title;
      const slider = document.createElement('input'); slider.type = 'range'; slider.min = '0'; slider.max = '100';
      slider.value = String(Math.round(sound[`${category}Volume`] * 100));
      slider.setAttribute('aria-label', title);
      slider.oninput = () => sound.setVolume(category, Number(slider.value) / 100);
      label.append(slider); content.append(label);
    }
    content.append(mobileSettings());
    const mute = this.button(content, sound.isMuted ? 'Unmute audio' : 'Mute audio', () => {
      mute.textContent = sound.toggleMute() ? 'Unmute audio' : 'Mute audio';
    });
    const note = document.createElement('p'); note.className = 'startup-note';
    note.textContent = 'Visual quality and performance use the existing game configuration.'; content.append(note);
    this.button(content, 'Back', () => this.home());
  }

  private credits(): void {
    const content = this.screen('splash', 'CREDITS'); content.classList.add('startup-panel');
    const text = document.createElement('p');
    text.textContent = 'Gaming Zone Tycoon · Built with Three.js and Vite. Startup mascot, logo and illustrations: project-supplied Playful Arcade Kit.';
    content.append(text);
    const link = document.createElement('a'); link.href = '/credits.txt'; link.target = '_blank'; link.rel = 'noopener';
    link.textContent = 'Asset credits and provenance'; content.append(link);
    this.button(content, 'Back', () => this.home());
  }

  private async enter(reset: boolean): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const content = this.screen('loading');
    const status = document.createElement('p'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    const progress = document.createElement('progress'); progress.max = 1; progress.removeAttribute('value'); progress.setAttribute('aria-label', 'Game loading');
    const tip = document.createElement('p'); tip.className = 'startup-note'; tip.textContent = 'TIP: Upgrade your PCs to improve earnings.';
    content.append(status, progress, tip);
    try {
      if (matchMedia('(pointer: coarse)').matches && document.fullscreenEnabled && !document.fullscreenElement) {
        void document.documentElement.requestFullscreen().catch(() => {});
      }
      if (reset) SaveManager.getInstance().clear();
      await this.launch((message, completed, total) => {
        status.textContent = completed !== undefined && total ? `${message} · ${completed} / ${total}` : message;
        if (!SHOW_PROGRESS_BARS) return;
        if (completed !== undefined && total) { progress.max = total; progress.value = completed; }
        else progress.removeAttribute('value');
      });
      document.removeEventListener('visibilitychange', this.onVisibility);
      this.root.remove(); document.body.classList.remove('startup-active');
      document.body.dataset.gameReady = 'true';
    } catch (error) {
      status.textContent = `Your lounge could not be opened. ${error instanceof Error ? error.message : 'Please retry.'}`;
      progress.remove();
      // A partial Game owns listeners/resources. Reload before retrying rather than creating a second scene.
      this.button(content, 'Retry', () => location.reload(), true);
      this.button(content, 'Return to menu', () => location.reload());
    }
  }
}
