import { mobileSettings } from './MobileSettings.ts';
import { internet } from '../services/InternetConnection.ts';
import { SaveManager } from '../services/SaveManager.ts';
import { SoundManager } from '../services/SoundManager.ts';
import { arcadeIcon, coachPortrait } from './ArcadeArt.ts';
import { upgradeIcon } from './UpgradeIcons.ts';
import { mountLoadingScreen } from './StartupLoadingScreen.ts';
import '../styles/startup.css';
import '../styles/StartupSplash.css';
import '../styles/StartupMainMenu.css';

const ART = '/assets/startup/';
export type StartupDestination = 'lounge' | 'manage' | 'hub' | 'store' | 'pass';
type StartupProgress = (message: string, completed?: number, total?: number) => void;

/** Separate startup DOM; no game scene or simulation exists until entry. */
export class StartupUI {
  private root = document.createElement('main');
  private busy = false;
  private splashTimer?: number;
  private onVisibility = () => { this.root.classList.toggle('startup-paused', document.hidden); };

  constructor(private launch: (progress: StartupProgress, destination: StartupDestination) => Promise<void>) {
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
    this.root.classList.add('startup-intro');
    content.classList.add('startup-intro-card');
    const alex = document.createElement('img');
    alex.className = 'startup-intro-alex'; alex.src = '/assets/training/alex-welcome.png'; alex.alt = '';
    this.root.prepend(alex);
    const tagline = document.createElement('p'); tagline.className = 'startup-tag';
    tagline.textContent = 'Build · Upgrade · Manage · Expand';
    content.append(tagline);
    const status = document.createElement('p');
    status.className = 'startup-intro-status'; status.setAttribute('role', 'status');
    status.textContent = 'Preparing the main menu';
    const progress = document.createElement('progress');
    progress.className = 'startup-intro-progress'; progress.max = 3; progress.value = 0;
    progress.setAttribute('aria-label', 'Main menu artwork loading');
    const features = document.createElement('div');
    features.className = 'startup-intro-features';
    features.innerHTML = upgradeIcon('pc_rig') + upgradeIcon('tab_vr_wing') + upgradeIcon('tab_games') + upgradeIcon('console_sofa');
    content.append(status, progress, features);
    const splashDelay = new Promise<void>(resolve => {
      const advance = () => {
        clearTimeout(this.splashTimer);
        skip.hidden = true;
        resolve();
      };
      const skip = this.button(this.root, 'Skip', advance);
      skip.classList.add('startup-intro-skip');
      this.splashTimer = window.setTimeout(advance, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1800);
    });
    void this.prepareMenu(content, status, progress, splashDelay);
  }

  private async prepareMenu(
    content: HTMLElement, status: HTMLElement, progress: HTMLProgressElement, splashDelay?: Promise<void>
  ): Promise<void> {
    progress.value = 0;
    status.textContent = 'Preparing the main menu';
    try {
      let completed = 0;
      const artwork = await Promise.allSettled(['backgrounds/home-background.webp', 'backgrounds/loading-background.webp', 'branding/game-logo.svg'].map(async path => {
        const image = new Image(); image.src = `${ART}${path}`;
        await image.decode();
        completed++;
        progress.value = completed;
        status.textContent = `Preparing the main menu · ${Math.round(completed / progress.max * 100)}%`;
      }));
      await splashDelay;
      await internet.wait();
      if (artwork.some(result => result.status === 'rejected')) throw new Error('Startup artwork could not be loaded.');
      this.home();
    } catch {
      status.textContent = 'Startup artwork could not be loaded. Check your connection and retry.';
      this.button(content, 'Retry', () => {
        content.querySelector('.startup-intro-retry')?.remove();
        void this.prepareMenu(content, status, progress);
      }, true).classList.add('startup-intro-retry');
    }
  }

  private home(): void {
    const content = this.screen('home');
    this.root.classList.add('startup-menu');
    content.classList.add('startup-menu-actions');
    let save: ReturnType<SaveManager['load']> = null, invalid = false;
    try { save = SaveManager.getInstance().load(); } catch { invalid = true; }
    const valid = save !== null;
    const header = document.createElement('header');
    header.className = 'startup-menu-header';
    header.innerHTML = `<div class="startup-menu-profile">${coachPortrait}<div><strong>Gaming Zone Tycoon</strong>${save ? `<small>Day ${save.economy.day}</small>` : ''}</div></div>
      ${save ? `<div class="startup-menu-balances"><span>${arcadeIcon('cash')}$${save.economy.cash.toLocaleString()}</span><span>${arcadeIcon('gem')}${save.workshop.diamonds.toLocaleString()}</span></div>` : ''}`;
    this.root.prepend(header);

    const welcome = document.createElement('aside');
    welcome.className = 'startup-menu-welcome';
    welcome.innerHTML = `<p><strong>Alex</strong> Welcome to your Gaming Zone!</p>
      <img src="${ART}branding/alex-main-menu.png" width="480" height="720" alt="">`;
    this.root.append(welcome);
    if (save) {
      const resume = this.button(content, 'Continue', () => { void this.enter(false); }, true);
      resume.classList.add('startup-menu-continue');
      resume.insertAdjacentHTML('afterbegin', `<img src="${ART}icons/continue.svg" alt="">`);
    }
    const newGame = this.button(content, valid || invalid ? 'New Game' : 'Play', () => {
      if ((valid || invalid) && !confirm('Start a new lounge? This permanently replaces your saved lounge, inventory, diamonds and progress.')) return;
      void this.enter(valid || invalid);
    }, !valid);
    newGame.classList.add('startup-menu-new');
    newGame.insertAdjacentHTML('afterbegin', valid || invalid ? arcadeIcon('games') : `<img src="${ART}icons/play.svg" alt="">`);
    const actions = document.createElement('div'); actions.className = 'startup-actions'; content.append(actions);
    this.button(actions, 'Settings', () => this.settings()).insertAdjacentHTML('afterbegin', `<img src="${ART}icons/settings.svg" alt="">`);
    this.button(actions, 'Credits', () => this.credits()).insertAdjacentHTML('afterbegin', `<img src="${ART}icons/credits.svg" alt="">`);

    const openDestination = (destination: StartupDestination) => {
      if (invalid) {
        content.querySelector<HTMLElement>('.startup-menu-save-warning')?.focus();
        return;
      }
      void this.enter(false, destination);
    };
    const pass = this.button(this.root, 'Game Lab Pass', () => openDestination('pass'));
    pass.classList.add('startup-menu-pass');
    pass.insertAdjacentHTML('afterbegin', arcadeIcon('premium'));
    pass.insertAdjacentHTML('beforeend', '<small>Free &amp; Premium rewards</small>');
    const shortcuts = document.createElement('nav');
    shortcuts.className = 'startup-menu-shortcuts';
    shortcuts.setAttribute('aria-label', 'Game shortcuts');
    for (const [destination, label, icon] of [
      ['manage', 'Manage', upgradeIcon('tab_staff')],
      ['hub', 'Game Lab', arcadeIcon('games')],
      ['store', 'Store', arcadeIcon('cart')],
      ['pass', 'Game Lab Pass', arcadeIcon('premium')],
    ] as const) {
      this.button(shortcuts, label, () => openDestination(destination)).insertAdjacentHTML('afterbegin', icon);
    }
    this.root.append(shortcuts);
    if (invalid) {
      const warning = document.createElement('p'); warning.className = 'startup-note startup-menu-save-warning';
      warning.tabIndex = -1;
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

  private async enter(reset: boolean, destination: StartupDestination = 'lounge'): Promise<void> {
    if (this.busy || !internet.online) return;
    this.busy = true;
    const content = this.screen('loading');
    const loading = mountLoadingScreen(this.root, 'Opening your Game Zone…', 'Tip: Upgrade your PCs to improve earnings.', content);
    try {
      if (reset) SaveManager.getInstance().clear();
      await this.launch(loading.update, destination);
      document.removeEventListener('visibilitychange', this.onVisibility);
      this.root.remove(); document.body.classList.remove('startup-active');
      document.body.dataset.gameReady = 'true';
    } catch (error) {
      const actions = loading.showFailure(`Your lounge could not be opened. ${error instanceof Error ? error.message : 'Please retry.'}`);
      // A partial Game owns listeners/resources. Reload before retrying rather than creating a second scene.
      this.button(actions, 'Retry', () => location.reload(), true);
      this.button(actions, 'Return to menu', () => location.reload());
    }
  }
}
