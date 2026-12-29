import type { WorkshopSystem } from '../../systems/WorkshopSystem.ts';
import { SoundManager } from '../../services/SoundManager.ts';
import { internet } from '../../services/InternetConnection.ts';
import { escapeHtml } from '../../ui/html.ts';
import { foodArt, renderDishArt } from './art.ts';
import { COOKING_LEVELS, getCookingLevel, getRecipe, objective, type StationId } from './catalog.ts';
import { CookingEngine } from './CookingEngine.ts';
import { renderCookingCounter, renderLesson, renderRecipeBook, renderShiftMap } from './CookingCounter.ts';
import { CookingSceneRenderer, type CookingInteraction } from './CookingSceneRenderer.ts';
import { ApplianceView } from './ApplianceView.ts';
import { USE_3D_APPLIANCES } from './ApplianceSettings.ts';

export class CookingRushUI {
  private engine?: CookingEngine;
  private timer?: number;
  private renderer?: CookingSceneRenderer;
  private appliances?: ApplianceView;
  private modelsUnavailable = false;
  private camera = false;
  private selected = 1;
  private run = 0;
  private result?: ReturnType<WorkshopSystem['finishCooking']>;
  private message = '';
  private last = 0;
  private scroll = 0;
  private book = false;
  private lesson = '';
  private warming = false;
  private showMenu = false;
  private guide = '';
  private feedbackUntil = 0;
  private signature = '';

  constructor(private readonly root: HTMLElement, private readonly system: WorkshopSystem,
    private readonly render: () => void, private readonly requireLife: () => boolean) {}

  open() {
    this.stop();
    this.selected = Math.min(COOKING_LEVELS.length, this.system.state.miniGames?.game_04?.currentLevel ?? 1);
    this.scroll = -1;
  }

  stop() {
    this.appliances?.dispose();
    this.appliances = undefined;
    this.modelsUnavailable = false;
    document.removeEventListener('visibilitychange', this.resetClock);
    window.clearInterval(this.timer);
    this.timer = undefined;
    this.renderer?.dispose();
    this.renderer = undefined;
    this.camera = this.book = this.warming = false;
    this.showMenu = false;
    this.guide = this.lesson = this.message = '';
    this.engine = undefined;
    this.result = undefined;
  }

  private start() {
    if (!this.requireLife()) return;
    this.stop();
    const progress = this.system.state.miniGames?.game_04;
    if (this.selected > (progress?.currentLevel ?? 1)) return;
    const save = progress?.cooking;
    const level = getCookingLevel(this.selected);
    const stars = Object.values(save?.stars ?? {}).reduce((total, value) => total + value, 0);
    this.run = (save?.runs ?? 0) + 1;
    this.engine = new CookingEngine(level, this.run, stars, save?.tutorials);
    this.last = performance.now();
    document.addEventListener('visibilitychange', this.resetClock);
    this.timer = window.setInterval(() => this.tick(), 100);
  }

  private resetClock = () => { this.last = performance.now(); };

  private tick() {
    const eng = this.engine;
    const now = performance.now();
    const dt = (now - this.last) / 1000;
    this.last = now;
    if (!eng?.playing || document.hidden || !internet.online || this.book || this.warming || this.lesson) return;
    const events = eng.step(dt);
    if (events.missed || events.burnt) {
      this.message = events.missed ? 'Customer left · −40 points' : 'Burnt food · discard to try again';
      SoundManager.getInstance().playPuzzle('invalid');
    } else if (events.ready) {
      this.message = 'Ready · tap the dish to collect';
      SoundManager.getInstance().playPuzzle('match');
    }
    if (eng.status === 'lost') this.finish();
    else if (eng.tutorial) this.render();
    else this.update();
  }

  private finish() {
    document.removeEventListener('visibilitychange', this.resetClock);
    const eng = this.engine!;
    window.clearInterval(this.timer);
    this.timer = undefined;
    this.camera = false;
    try {
      this.result = this.system.finishCooking(eng.level.number, this.run, eng.score, eng.stars, [...eng.tutorials]);
      SoundManager.getInstance().playPuzzle(eng.status === 'won' ? 'reward' : 'invalid');
    } catch (error) {
      this.message = error instanceof Error ? error.message : 'Save failed. Try again.';
    }
    this.render();
  }

  header() {
    if (this.book) return '<button class="workshop-secondary" data-action="cr-book">Back</button>';
    if (!this.engine) return '<button class="workshop-secondary" data-action="cr-book">Recipe book</button>';
    return '';
  }

  content() {
    const eng = this.engine;
    const progress = this.system.state.miniGames?.game_04;
    if (this.book) return renderRecipeBook(progress?.currentLevel ?? 1) + (this.lesson ? renderLesson(this.lesson) : '');
    if (!eng) return renderShiftMap(this.selected, progress);
    const level = eng.level;
    const service = eng.service;
    let overlay = '';
    if (eng.tutorial) overlay = renderLesson(eng.tutorial);
    else if (eng.status === 'paused') {
      overlay = `<div class="cr-modal"><section><h3>Kitchen paused</h3>
        <p>Shift ${level.number} · ${objective(level)}</p><p>Seed ${level.seed} · Attempt ${eng.seed}</p>
        <button class="workshop-primary" data-action="cooking-pause">Resume</button>
        <button data-action="cr-book">Recipe book</button><button data-action="cooking-restart">Restart shift</button>
        <button data-action="hub">Game Lab</button></section></div>`;
    } else if (eng.status === 'transition') {
      overlay = `<div class="cr-modal"><section>${foodArt(service.period)}<h3>${service.period} service complete</h3>
        <p>${eng.completed} served · ${eng.missed} missed · ${eng.score} points</p>
        <button class="workshop-primary" data-action="cr-next-service">Start ${level.sessions[eng.sessionIndex + 1].period} service</button>
      </section></div>`;
    } else if (eng.status === 'won' || eng.status === 'lost') {
      const won = eng.status === 'won';
      const reward = this.result;
      overlay = `<div class="cr-modal"><section>${foodArt(won ? 'result-emblem' : 'missed-orders')}
        <h3>${won ? 'Shift complete · ' + '★'.repeat(eng.stars) + '☆'.repeat(3 - eng.stars) : 'Too many missed orders'}</h3>
        <p>${eng.completed}/${level.orders} served · ${eng.missed} missed · ${eng.score} points · Best ${progress?.cooking?.scores[level.id] ?? 0}</p>
        <p>${eng.fastServes} fast serves · Best streak ${eng.bestStreak} · ${eng.burnt} burnt · ${eng.wrong} wrong ingredients</p>
        ${won && !eng.missed && !eng.wrong && !eng.burnt ? '<b>Perfect shift</b>' : ''}
        ${reward ? `<p>${won ? (reward.firstClear ? 'First clear' : 'Replay') + ' · +' + reward.xp + ' Pass XP · +' + reward.diamonds + ' diamonds' +
          (reward.part ? ' · ' + escapeHtml(reward.part) : '') : reward.lifeUsed ? 'One life used' : 'No life used'}</p>
          ${won && level.number < COOKING_LEVELS.length ? '<button class="workshop-primary" data-action="cooking-next">Next shift</button>' : ''}
          <button data-action="cooking-restart">${won ? 'Replay' : 'Retry shift'}</button><button data-action="cr-map">Shifts</button>
          <button data-action="hub">Game Lab</button>` : '<p>' + escapeHtml(this.message) + '</p><button data-action="cr-save">Retry save</button>'}
      </section></div>`;
    } else if (this.warming) {
      overlay = `<div class="cr-modal"><section><h3>Warmer · ${eng.warmer.length}/${eng.capacity('warmer')}</h3>
        <p>Prepare a dish for an upcoming order. Unused items are cleared between services.</p>
        ${service.recipes.filter(id => getRecipe(id).kind !== 'combo').map(id =>
          `<button data-cr-warm="${id}" ${eng.warmer.length >= eng.capacity('warmer') ? 'disabled' : ''}>${renderDishArt(id)}${getRecipe(id).name}</button>`).join('')}
        <button data-action="cr-warm">Back</button></section></div>`;
    }
    const lives = this.system.getLives();
    return `<section class="cr-service cr-${service.period}">
      <div class="cr-hud">
        <button data-action="cr-map" aria-label="Back to shifts">‹</button><em>Cooking Rush</em>
        <b>Shift ${level.number} · ${service.period}</b>
        <span><b data-cook-orders></b> Served</span><span>Score <b data-cook-score></b></span>
        <span>Misses <b data-cook-missed></b></span>
        <span class="cr-lives">♥ ${this.system.hasUnlimitedHealth() ? '∞' : lives.current}</span>
        <button data-action="cook-camera" aria-label="Kitchen camera" aria-pressed="${this.camera}">${foodArt('kitchen-camera')}</button>
        <button data-action="cooking-pause" aria-label="Pause">Ⅱ</button></div>
      <div class="cr-counter-panel" data-cook-counter></div>
      ${this.camera && eng.playing && !this.warming ? '<div class="cr-camera"><canvas aria-label="Interactive kitchen"></canvas></div>' : ''}
      <div class="cr-feedback" data-cook-status role="status"></div>
      ${overlay}</section>`;
  }

  mount() {
    this.renderer?.dispose();
    this.renderer = undefined;
    const grid = this.root.querySelector<HTMLElement>('.cr-grid');
    if (grid) {
      if (this.scroll < 0) grid.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
      else grid.scrollTop = this.scroll;
      return;
    }
    this.last = performance.now();
    this.signature = '';
    this.update();
    const canvas = this.root.querySelector<HTMLCanvasElement>('.cr-camera canvas');
    if (canvas && this.engine) {
      try {
        this.renderer = new CookingSceneRenderer(canvas, this.engine);
        this.renderer.onInteract = action => this.interact(action);
      } catch {
        this.camera = false;
        this.message = 'Kitchen camera unavailable on this device.';
        this.render();
      }
    }
  }

  private update() {
    const eng = this.engine;
    const counter = this.root.querySelector<HTMLElement>('[data-cook-counter]');
    if (!eng || !counter) return;
    const signature = [this.showMenu, this.guide, eng.selectedCustomerId, eng.selectedJobId, eng.customers.map(c => [c.id, c.state]), eng.jobs.map(j =>
      [j.id, j.state, j.served, j.stage, j.interaction, j.picked.length, j.prep.length]), [...eng.charges]].join('|');
    if (signature !== this.signature) {
      this.signature = signature;
      const scroll = [...counter.querySelectorAll('[data-scroll]')].map(el => el.scrollLeft);
      const prev = counter.querySelector('[aria-pressed=true][data-cr-draft]')?.getAttribute('data-cr-draft');
      counter.innerHTML = renderCookingCounter(eng, this.guide, this.showMenu);
      if (USE_3D_APPLIANCES && !this.modelsUnavailable) {
        try {
          this.appliances ??= new ApplianceView();
          this.appliances.mount(counter, id => eng.capacity(id));
        } catch (error) {
          // Retain the original artwork if the device cannot allocate a WebGL context.
          this.modelsUnavailable = true;
          console.warn('Cooking Rush appliance renderer unavailable', error);
        }
      }
      counter.querySelectorAll('[data-scroll]').forEach((el, i) => { el.scrollLeft = scroll[i] ?? 0; });
      if (this.guide) counter.querySelector('.cr-menu')!.scrollLeft = 0;
      else if (prev !== String(eng.selectedJobId)) {
        counter.querySelector('[aria-pressed=true][data-cr-draft]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      if (!this.guide) {
        const tray = counter.querySelector('.cr-tray')!;
        const rack = tray.getBoundingClientRect();
        const pending = [...tray.querySelectorAll('[data-needed=true]')];
        const visible = pending.some(item => {
          const box = item.getBoundingClientRect();
          return box.left >= rack.left && box.right <= rack.right;
        });
        if (!visible) pending[0]?.scrollIntoView({ block: 'nearest', inline: 'center' });
      }
    }
    for (const ticket of eng.customers) {
      const bar = counter.querySelector<HTMLProgressElement>('[data-cook-patience="' + ticket.id + '"]')!;
      bar.value = ticket.patience;
      const percent = counter.querySelector('[data-cr-percent="' + ticket.id + '"]')!;
      const remaining = Math.ceil(ticket.patience * 100 / ticket.maxPatience) + '%';
      if (percent.textContent !== remaining) percent.textContent = remaining;
      const urgency = ticket.patience / ticket.maxPatience;
      const mood = urgency <= .2 ? 'angry' : urgency <= .4 ? 'impatient' : ticket.state === 'ready' ? 'excited' : '';
      const guest = bar.closest<HTMLElement>('.cr-ticket')!;
      if (guest.dataset.mood !== mood) {
        guest.dataset.mood = mood;
        guest.querySelector('.cr-guest [data-mood]')!.innerHTML = mood ? foodArt('reaction-' + mood) : '';
      }
    }
    for (const job of eng.jobs) {
      const bar = counter.querySelector<HTMLProgressElement>('[data-cr-time="' + job.id + '"]');
      if (!bar) continue;
      const progress = job.state === 'cooking' ? 1 - job.remaining / job.duration :
        job.state === 'held' && eng.level.features.freshness ? job.grace / (30 + (eng.equipment - 1) * 15) :
        job.state === 'ready' && eng.level.features.overcook && job.recipe.steps[job.stage].burntAsset ?
          job.grace / job.recipe.steps[job.stage].readyGraceSeconds! : 1;
      bar.value = progress;
      const clock = counter.querySelector<HTMLElement>('[data-cr-clock="' + job.id + '"]')!;
      const time = job.remaining.toFixed(1) + 's';
      clock.textContent = job.interaction ?? (job.state === 'cooking' ? time :
        job.state === 'burnt' || job.state === 'stale' ? 'Discard' :
        progress < 1 ? '✓ ' + Math.ceil(job.grace) + 's' : 'Ready');
      clock.classList.toggle('cr-warning', !!job.interaction || (job.state !== 'cooking' && progress < .5));
    }
    for (const bar of counter.querySelectorAll<HTMLProgressElement>('[data-cr-effect]')) {
      bar.value = eng.effects.get(bar.dataset.crEffect!) ?? 0;
      bar.hidden = bar.value <= 0;
    }
    const text = (selector: string, value: string) => {
      const element = this.root.querySelector(selector);
      if (element && element.textContent !== value) element.textContent = value;
    };
    text('[data-cook-orders]', eng.completed + '/' + eng.level.orders);
    text('[data-cook-score]', String(eng.score));
    text('[data-cook-missed]', eng.missed + '/' + eng.level.maxMisses);
    const feedback = this.root.querySelector<HTMLElement>('[data-cook-status]')!;
    if (feedback.textContent !== this.message) {
      feedback.textContent = this.message;
      this.feedbackUntil = performance.now() + 1450;
    } else if (performance.now() >= this.feedbackUntil) {
      feedback.textContent = this.message = '';
    }
  }

  private interact(action: CookingInteraction, slot?: number) {
    const eng = this.engine;
    if (!eng?.playing || this.warming || this.book || !internet.online) return;
    let result;
    this.showMenu = false;
    this.guide = '';
    if (action.type === 'ingredient') {
      result = eng.addIngredient(action.id);
    } else if (action.type === 'customer' || action.type === 'serve') {
      const id = action.type === 'customer' ? action.customerId : eng.selectedCustomerId ?? undefined;
      result = eng.deliver(id);
    } else if (action.type === 'trash') { eng.clearIngredients(); this.message = ''; }
    else if (action.type === 'job') {
      result = eng.interact(action.id);
    } else if (action.type === 'station') {
      const target = action.id;
      if (eng.job?.state !== 'prepared' && !(eng.job?.state === 'raw' && eng.job.recipe.steps[eng.job.stage].station === target)) {
        const draft = eng.jobs.find(j => j.recipe.steps[j.stage].station === target && ['prepared','raw'].includes(j.state));
        if (draft) eng.selectJob(draft.id);
        else {
          const recipe = eng.availableRecipeIds.find(id => getRecipe(id).steps[0]?.station === target);
          if (recipe) eng.focusRecipe(recipe);
        }
      }
      result = eng.startCooking(target, slot);
      if (!result.valid && eng.job?.state === 'raw') result.message = eng.job.recipe.name + ' · add highlighted ingredients';
    }
    else if (eng.job?.state === 'prepared') result = eng.startCooking(eng.job.recipe.steps[eng.job.stage].station);
    if (result) {
      this.message = result.valid && ['ingredient','station','job'].includes(action.type) ? '' : result.message;
      SoundManager.getInstance().playPuzzle(result.valid ? 'select' : 'invalid');
    }
    if (eng.status === 'won') this.finish();
    else if (eng.status === 'transition' || eng.tutorial) this.render();
    else this.update();
  }

  click(button: HTMLButtonElement): boolean {
    const d = button.dataset;
    const action = d.action;
    const eng = this.engine;
    if (eng?.playing && action === 'cr-menu') {
      this.showMenu = !this.showMenu;
      this.guide = '';
      this.update();
      return true;
    }
    if (eng?.playing && d.crPage) {
      const rail = this.root.querySelector('.cr-menu')!;
      rail.scrollBy({ left: rail.clientWidth * Number(d.crPage), behavior: 'smooth' });
      return true;
    }
    if (eng?.playing && (d.crRecipe || d.crLine || d.crDraft || action === 'cr-hide' || action === 'cr-free')) {
      this.guide = '';
      this.message = '';
      if (d.crRecipe) {
        this.guide = d.crRecipe;
        if (!eng.focusRecipe(d.crRecipe)) this.message = 'Recipe preview · no free draft';
      } else if (action === 'cr-free') {
        eng.clearSelection();
        this.message = 'Tap a recipe below or an ingredient to start';
      } else if (d.crLine || d.crDraft) {
        const job = eng.jobs.find(j => j.id === Number(d.crLine || d.crDraft));
        if (job && d.crLine && job.ticket !== null && (job.state === 'held' || eng.job?.state === 'held' && eng.job.recipe.id === job.recipe.id)) {
          this.interact({ type: 'customer', customerId: job.ticket });
          return true;
        }
        if (job) {
          eng.selectJob(job.id);
          if (d.crDraft && job.state === 'raw' && !eng.needed.length) this.message = eng.prepare().message;
          else if (d.crDraft && job.state === 'prepared') {
            this.interact({ type: 'station', id: job.recipe.steps[job.stage].station });
            return true;
          }
        }
      }
      this.update();
      return true;
    }
    if (d.crShift) {
      this.scroll = this.root.querySelector('.cr-grid')!.scrollTop;
      this.selected = Number(d.crShift);
    } else if (d.crLesson) this.lesson = d.crLesson;
    else if (action === 'cr-dismiss') {
      if (this.lesson) this.lesson = '';
      else eng?.dismissTutorial();
    } else if (action === 'cr-book') {
      this.book = !this.book;
      this.lesson = '';
    } else if (action === 'cr-map') this.stop();
    else if (action === 'cr-play' || action === 'cooking-restart' || action === 'cooking-next') {
      if (action === 'cooking-next') this.selected++;
      this.start();
    } else if (action === 'cr-save') { this.finish(); return true; }
    else if (action === 'cr-next-service') {
      this.showMenu = false;
      this.guide = '';
      eng?.nextService();
      this.message = '';
    } else if (action === 'cooking-pause' && eng) {
      if (eng.status === 'paused') eng.status = 'playing';
      else if (eng.playing) eng.status = 'paused';
    } else if (action === 'cook-camera') this.camera = !this.camera;
    else if (action === 'cr-warm') this.warming = !this.warming;
    else if (d.crWarm) {
      eng?.preCook(d.crWarm);
      this.warming = false;
    } else if (d.crPower) {
      this.message = eng?.usePower(d.crPower) ? d.crPower.replaceAll('-', ' ') + ' activated' : 'Choose an eligible order or station first.';
      this.update();
      return true;
    } else if (action === 'cr-discard') {
      eng?.discardSelected();
      this.message = 'Discarded';
      this.update();
      return true;
    } else if (action === 'cr-prep') {
      this.message = eng?.prepare().message ?? '';
      this.update();
      return true;
    } else if (d.cookCustomer) { this.interact({ type: 'customer', customerId: Number(d.cookCustomer) }); return true; }
    else if (d.cookIng || d.crBowl) { this.interact({ type: 'ingredient', id: d.cookIng ?? d.crBowl! }); return true; }
    else if (d.crStation) { this.interact({ type: 'station', id: d.crStation as StationId }, Number(d.slot)); return true; }
    else if (d.crJob) { this.interact({ type: 'job', id: Number(d.crJob) }); return true; }
    else if (action === 'cook-pass' || action === 'cook-clear') {
      this.interact({ type: action === 'cook-pass' ? 'serve' : 'trash' });
      return true;
    } else return false;
    this.render();
    return true;
  }

  escape() {
    if (this.showMenu && this.engine?.playing && !this.guide) { this.showMenu = false; this.update(); return true; }
    if (this.guide && this.engine?.playing) { this.guide = ''; this.update(); return true; }
    if (this.lesson) this.lesson = '';
    else if (this.book) this.book = false;
    else if (this.warming) this.warming = false;
    else if (this.engine?.tutorial) this.engine.dismissTutorial();
    else if (this.engine?.status === 'paused') this.engine.status = 'playing';
    else if (this.engine?.playing) this.engine.status = 'paused';
    else return false;
    this.render();
    return true;
  }
}
