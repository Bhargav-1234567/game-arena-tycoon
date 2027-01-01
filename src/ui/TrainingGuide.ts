import type { BeginnerCoach } from './BeginnerCoach.ts';
import { chapters, chapterOf, objectives, steps } from '../data/BeginnerTraining.ts';
import { dockCoach, fpsArrow, fpsCompass } from './FpsCoachLayout.ts';
import { sideChanges } from '../services/TouchControls.ts';
import { actionLabels, setupActions, lessonIds, lessons, type LessonId } from '../data/Training.ts';
import { initialTraining, readTraining, TrainingProgress } from '../systems/TrainingProgress.ts';
import type { Camera } from 'three';
import { Vector3 } from 'three';
import { frameTarget, placeCoach, type Box } from './TrainingLayout.ts';
import '../styles/training.css';

export interface TrainingTip {
  title?: string;
  next?: boolean;
  compact?: boolean;
  instruction?: string;
  values?: Record<string, string>;
  size?: number;
  height?: number;
  equipment?: boolean;
  point?: { x: number; z: number };
  button?: string;
  portrait?: string;
  locate?: () => void;
}

export class TrainingGuide {
  beginner?: BeginnerCoach;
  readonly progress: TrainingProgress;
  private readonly card = document.createElement('aside');
  private readonly pin = document.createElement('div');
  private readonly center = document.createElement('dialog');
  private readonly projected = new Vector3();
  private readonly sample: (id: LessonId, page: number) => TrainingTip;
  private tip?: TrainingTip;
  private readonly spot = document.createElement('div');
  private readonly unlock = document.createElement('aside');
  private readonly safe = document.createElement('div');
  private quick?: 'cash' | 'popularity' | 'level';
  private announcement = '';
  private until = 0;
  private control?: Box;
  private screen?: Box;
  private stick?: Box;
  private readonly landscape = matchMedia('(orientation: landscape) and (pointer: coarse), (orientation: landscape) and (max-height: 540px)');
  private readonly resume = document.createElement('button');
  private readonly chip = document.createElement('button');
  private obstacles: Box[] = [];
  private dock?: Box;
  private minimized = false;
  private heading = '';
  private direction = '';
  private expanded = false;
  private currentStep = '';
  private cardWidth = 0;
  private cardHeight = 0;
  private lastFrame = '';
  private measure = true;
  private last = '';
  private warning = '';
  private review?: LessonId;
  private showLibrary = false;
  private reviewPage = 0;
  private refreshAt = 0;

  constructor(saveKey: string, fresh: boolean, sample: (id: LessonId, page: number) => TrainingTip) {
    this.sample = sample;
    const key = saveKey + '.training';
    let state = initialTraining(fresh);
    let writable = true;
    try {
      const raw = localStorage.getItem(key);
      if (fresh) localStorage.removeItem(key);
      else if (raw !== null) state = readTraining(raw);
    } catch {
      writable = false;
      this.warning = 'Saved guidance unavailable. Changes apply to this session only.';
    }
    this.progress = new TrainingProgress(state, p => {
      this.refreshAt = 0;
      if (!writable) return;
      try { localStorage.setItem(key, JSON.stringify(p)); this.warning = ''; }
      catch { this.warning = 'Could not save training progress. Your game save is separate.'; }
    });
    if (fresh) this.progress.startCourse();
    else if (state.enabled && !state.course && state.queue.includes('move')) this.progress.startCourse(true);
    this.card.className = 'alex-card';
    this.card.hidden = this.pin.hidden = true;
    this.pin.className = 'alex-pin';
    this.pin.setAttribute('aria-hidden', 'true');
    this.card.setAttribute('aria-label', 'Alex’s guide');
    this.card.innerHTML = `<button data-do="minimize" aria-label="Minimize training">&minus;</button><img alt=""><div class="alex-content">
      <div class="alex-kicker"><b>Alex</b><span></span></div><strong></strong>
      <p aria-live="polite"></p><div class="alex-track"></div><div class="alex-actions">
      <button data-do="options" aria-label="Training options" aria-expanded="false">&hellip;</button><button data-do="help">Help</button><button data-do="later">Later</button>
      <button data-do="skip">Skip</button><button data-do="locate">Show me</button>
      <button data-do="next"></button></div></div>`;
    this.resume.className = 'alex-chip alex-resume';
    this.resume.type = 'button';
    this.resume.hidden = true;
    this.resume.textContent = 'Resume training';
    this.resume.onpointerdown = e => e.stopPropagation();
    this.resume.onclick = e => {
      e.stopPropagation();
      this.resume.hidden = true;
      this.minimized = false;
      this.progress.resumeCourse();
    };
    this.chip.className = 'alex-chip';
    this.chip.type = 'button';
    this.chip.hidden = true;
    this.chip.setAttribute('aria-label', 'Show training instruction');
    this.chip.textContent = 'Alex';
    this.chip.onpointerdown = e => e.stopPropagation();
    this.chip.onclick = e => {
      e.stopPropagation();
      this.minimized = false;
      this.expanded = true;
      this.measure = true;
      this.lastFrame = '';
    };
    this.center.className = 'alex-center training-details-model';
    this.center.setAttribute('aria-label', 'Training Center');
    this.center.addEventListener('close', () => { this.refreshAt = 0; });
    this.spot.className = 'alex-spot';
    this.safe.className = 'alex-safe';
    this.unlock.className = 'alex-unlock';
    this.unlock.setAttribute('role', 'status');
    this.spot.hidden = this.unlock.hidden = true;
    this.spot.setAttribute('aria-hidden', 'true');
    this.pin.innerHTML = '<i></i>';
    this.unlock.innerHTML = '<img alt=""><div><b>Feature unlocked!</b><strong></strong></div>';
    document.body.append(this.safe, this.spot, this.pin, this.card, this.chip, this.resume, this.unlock, this.center);
    const resize = () => { this.measure = true; this.refreshAt = 0; };
    new ResizeObserver(resize).observe(this.card);
    this.landscape.addEventListener('change', resize);
    sideChanges.addEventListener('change', resize);
    window.addEventListener('resize', resize);
    window.visualViewport?.addEventListener('resize', resize);
    window.visualViewport?.addEventListener('scroll', resize);
    for (const panel of [this.card, this.center]) {
      panel.onpointerdown = event => event.stopPropagation();
      panel.onclick = event => {
        const button = (event.target as Element).closest('button');
        if (!button) return;
        event.stopPropagation();
        const id = button.dataset.lesson as LessonId | undefined;
        if (id) { this.review = id; this.reviewPage = 0; this.library(); return; }
        switch (button.dataset.do) {
          case 'options': {
            const show = this.card.classList.toggle('alex-options');
            button.setAttribute('aria-expanded', String(show));
            return;
          }
          case 'minimize':
            this.minimized = true;
            this.expanded = false;
            this.lastFrame = '';
            return;
          case 'next':
            if (this.quick) this.quick = undefined;
            else if (this.progress.course) this.beginner?.next();
            else this.progress.next();
            break;
          case 'later': if (this.progress.course) this.beginner?.pause(); else this.progress.finish('later'); break;
          case 'skip': if (this.progress.course) this.beginner?.skip(); else this.progress.finish('skipped'); break;
          case 'help': this.open(this.progress.current); break;
          case 'locate': this.tip?.locate?.(); break;
          case 'close': this.center.close(); break;
          case 'all-lessons': this.showLibrary = true; this.library(); break;
          case 'list': this.review = undefined; this.library(); break;
          case 'prev': this.reviewPage--; this.library(); break;
          case 'read': this.reviewPage++; this.library(); break;
          case 'resume':
            if (this.progress.state.course) {
              this.progress.resumeCourse();
            } else if (this.review) this.progress.resume(this.review);
            this.center.close();
            break;
          case 'course':
            if (this.progress.state.course) {
              this.progress.resumeCourse();
            } else this.progress.startCourse(true);
            this.center.close();
            break;
          case 'end-course':
            delete this.progress.state.course;
            this.progress.enable(false);
            this.library();
            break;
          case 'toggle':
            this.progress.enable(!this.progress.state.enabled);
            this.library();
            break;
        }
        this.hide();
      };
    }
  }

  private image(parent: HTMLElement, portrait: string) {
    const img = parent.querySelector('img')!;
    const path = '/assets/training/alex-' + portrait + '.png';
    if (img.getAttribute('src') === path) return;
    img.style.visibility = '';
    img.onerror = () => { img.style.visibility = 'hidden'; };
    img.src = path;
  }

  private copy(text: string, tip: TrainingTip) {
    return text.replace(/\{(\w+)\}/g, (_, key: string) => tip.values?.[key] ?? '').trim();
  }

  get isOpen() { return this.center.open; }

  suspend() {
    this.beginner?.hide();
    this.quick = undefined;
    this.announcement = '';
    this.unlock.hidden = true;
    if (this.center.open) this.center.close();
    this.hide();
  }

  restart() {
    this.currentStep = '';
    this.center.close();
    this.review = this.quick = undefined;
    this.announcement = '';
    this.until = 0;
    this.unlock.hidden = true;
    this.hide();
    this.beginner?.hide();
    this.progress.restart();
    this.progress.startCourse(true);
  }

  get showingTip() { return !!this.quick; }

  quickTip(id: 'cash' | 'popularity' | 'level') {
    this.quick = this.quick === id ? undefined : id;
    this.hide();
  }

  open(id?: LessonId) {
    this.quick = undefined;
    this.hide();
    this.showLibrary = false;
    this.review = id;
    this.reviewPage = id ? this.progress.page : 0;
    this.library();
    if (!this.center.open) this.center.showModal();
  }

  private library() {
    const p = this.progress.state;
    const id = this.review;
    const count = lessonIds.filter(k => p.status[k] === 'done').length;
    const controls = '<button type="button" class="game-close-btn" data-do="close" aria-label="Close training">✕</button>';
    this.center.innerHTML = `<header><div><small>ALEX · ${count} COMPLETE &middot; ${lessonIds.length - count} LEFT</small>
      <h2>Training Center</h2></div>${controls}</header><section></section><footer></footer>`;
    const body = this.center.querySelector('section')!;
    const footer = this.center.querySelector('footer')!;
    if (p.course && !this.showLibrary && !id) {
      const current = chapterOf(p.course.step);
      this.center.querySelector('header small')!.textContent = 'ALEX · BEGINNER COURSE · ' + (current + 1) + ' / 7';
      body.className = 'course-chapters';
      body.innerHTML = chapters.map((title, i) => `<section aria-current="${i === current}">
        <small>${i + 1} · ${i === current ? 'CURRENT' : i < current ? 'REVIEW' : 'UP NEXT'}</small>
        <h3>${title}</h3><p>${objectives[i]}</p></section>`).join('');
      const xpNote = p.course.replay ? 'Replay gives no extra grants.' : 'XP above level 2 is saved until you finish or pause.';
      footer.innerHTML = '<button data-do="course">Resume</button><button data-do="all-lessons">All lessons</button>' +
        '<button data-do="end-course">End training</button><span></span>';
      footer.querySelector('span')!.textContent = this.warning || xpNote;
      requestAnimationFrame(() => body.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' }));
    } else if (id) {
      const page = this.reviewPage;
      const lesson = lessons[id];
      const [portrait, line] = lesson.pages[page];
      const tip = this.sample(id, page);
      body.innerHTML = `<article><img alt=""><div><small>LESSON ${lessonIds.indexOf(id)+1} · ${page+1} / ${lesson.pages.length}</small>
        <h3>${lesson.title}</h3><p></p></div></article>`;
      this.image(body, tip.portrait ?? portrait);
      body.querySelector('p')!.textContent = this.copy(line, tip);
      footer.innerHTML = `<button data-do="list">All lessons</button>
        ${page ? '<button data-do="prev">Back</button>' : ''}
        ${page + 1 < lesson.pages.length ? '<button data-do="read">Next</button>' : ''}
        <button data-do="resume">${p.status[id] === 'later' || p.queue.includes(id) ? 'Resume' : 'Guide me'}</button>`;
    } else {
      body.className = 'alex-grid';
      body.innerHTML = lessonIds.map((key, i) => {
        const status = p.queue.includes(key) ? 'In progress' : p.status[key] ?? 'View';
        return `<button data-lesson="${key}"><small>${String(i+1).padStart(2,'0')} · ${status}</small>${lessons[key].title}</button>`;
      }).join('');

      const course = p.course;
      footer.innerHTML = `<button data-do="course">${course ? 'Resume · ' + chapters[chapterOf(course.step)] : 'Replay beginner course'}</button>` +
        (course ? '<button data-do="end-course">End training</button>' : '') +
        `<button data-do="toggle">${p.enabled ? 'Turn off tips' : 'Enable tips'}</button><span>${this.warning}</span>`;
    }
    if (this.center.open) this.center.querySelector('button')?.focus({preventScroll:true});
  }

  celebrate(name: string) {
    this.announcement = name;
    this.until = 0;
  }

  private hide() {
    this.card.hidden = this.pin.hidden = this.spot.hidden = this.chip.hidden = this.resume.hidden = true;
    this.dock = undefined;
    this.tip = this.control = undefined;
    this.last = this.lastFrame = '';
    this.refreshAt = 0;
  }

  private progressLine(id: LessonId, page: number) {
    const intro = ['move', 'reception', 'collect', 'build'].includes(id);
    const completed = intro ? setupActions.filter(a => this.progress.state.actions.includes(a)).length :
      lessonIds.filter(k => this.progress.state.status[k] === 'done').length;
    const total = intro ? setupActions.length : lessonIds.length;
    const label = this.progress.waiting;
    this.card.querySelector('.alex-kicker span')!.textContent = label ? actionLabels[label] :
      (intro ? 'Getting started' : 'Quick tip') + '  ' + (page + 1) + '/' + lessons[id].pages.length;
    if (this.landscape.matches && !label) {
      this.card.querySelector('.alex-kicker span')!.textContent = lessons[id].title + ' ' + (page + 1) + '/' + lessons[id].pages.length;
    }
    const track = this.card.querySelector<HTMLElement>('.alex-track')!;
    track.textContent = completed + '/' + total + (intro ? ' objectives' : ' lessons') + '  ·  ' + (total - completed) + ' left';
    track.style.setProperty('--complete', (100 * completed / total) + '%');
  }

  update(now: number, camera: Camera, blocked: boolean, arena: boolean) {
    const state = this.progress.state;
    if (state.enabled && state.course?.paused && !this.quick) {
      if (!this.card.hidden || !this.chip.hidden) this.hide();
      this.unlock.hidden = true;
      this.resume.hidden = arena || this.center.open || document.body.classList.contains('startup-active') ||
        !!document.querySelector('dialog[open], .floating-mode-popover:not([hidden]), .workshop-backdrop:not([hidden]), .management-backdrop:not([hidden])');
      return;
    }
    this.resume.hidden = true;
    const quick = this.quick;
    const course = !quick ? this.progress.course : undefined;
    let lessonTip: TrainingTip | undefined;
    if (course && this.beginner) {
      if (this.center.open || arena || document.body.classList.contains('startup-active')) {
        this.beginner.hide();
        this.hide();
        return;
      }
      lessonTip = this.beginner.update(now, camera);
      if (!lessonTip) { this.hide(); return; }
      blocked = false;
    } else this.beginner?.hide();
    const id: LessonId | undefined = course ? 'move' : quick === 'cash' ? 'collect' : quick === 'level' ? 'expansion' : quick ?? this.progress.current;
    if (blocked || this.center.open || (!quick && arena && id !== 'tournament' && id !== 'move') || (!id && !this.announcement)) {
      if (!this.card.hidden) this.hide();
      this.unlock.hidden = true;
      this.quick = undefined;
      return;
    }
    if (this.announcement) {
      if (!this.until && !document.querySelector('dialog[open]')) {
        this.hide();
        this.until = now + 3500;
        this.image(this.unlock, 'celebrate');
        this.unlock.querySelector('strong')!.textContent = this.announcement;
        this.unlock.hidden = false;
      }
      if (!this.until || now < this.until) return;
      this.announcement = '';
      this.unlock.hidden = true;
    }
    if (!id) return;
    if (now >= this.refreshAt) {
      this.refreshAt = now + 400;
      if (document.body.classList.contains('startup-active') || document.querySelector('dialog[open], .floating-mode-popover:not([hidden])') ||
          (course?.step !== 'indicators' && document.querySelector('.systems-pill[aria-expanded=true]'))) {
        if (!this.card.hidden) this.hide();
        return;
      }
      const page = quick ? (quick === 'cash' ? 1 : 0) : this.progress.page;
      const lesson = lessons[id];
      const [portrait, line] = lesson.pages[page];
      const sampled = lessonTip ?? this.sample(id, page);
      const returnFirst = arena && id === 'move';
      if (returnFirst) {
        sampled.point = undefined;
        sampled.button = '[data-world-action="arena-exit"]';
        sampled.instruction = 'Choose Back to return to the Game Zone and start training at reception.';
      }
      const tip = this.tip = quick ? { button: '[data-quick="' + quick + '"]', values: sampled.values, compact: true } as TrainingTip : sampled;
      const menuTarget = tip.button?.startsWith('[data-hud=');
      const menuOpen = !!document.querySelector('.gzt-menu[aria-expanded=true]');
      if (menuOpen && !menuTarget) {
        if (!this.card.hidden) this.hide();
        return;
      }
      const step = [quick, id, page, returnFirst, course && course.step].join('/');
      if (step !== this.currentStep) {
        this.card.classList.remove('alex-options');
        this.card.querySelector('[data-do=options]')!.setAttribute('aria-expanded', 'false');
        this.currentStep = step;
        this.expanded = this.minimized = false;
        this.dock = undefined;
      }
      const text = tip.instruction ?? this.copy(line, tip);
      const key = [id, page, this.landscape.matches, text, tip.compact, tip.portrait, tip.button, !!tip.locate, this.progress.state.actions.length].join('/');
      if (key !== this.last) {
        this.last = key;
        this.card.hidden = false;
        this.card.classList.toggle('alex-compact', !!tip.compact);
        this.card.classList.toggle('alex-intro', course ? course.step === 'walk' : id === 'move' && page === 0);
        this.card.querySelector('strong')!.textContent = tip.title ?? lesson.title;
        this.card.classList.toggle('alex-quick', !!quick);
        if (quick) this.card.querySelector('.alex-kicker span')!.textContent = 'Quick tip';
        else if (course) {
          this.card.querySelector('.alex-kicker span')!.textContent = tip.title ?? 'Training';
          const track = this.card.querySelector('.alex-track')!;
          const done = steps.indexOf(course.step);
          track.textContent = 'Step ' + (done + 1) + ' / ' + steps.length;
          const meter = document.createElement('progress');
          meter.max = steps.length;
          meter.value = done;
          track.prepend(meter);
        } else this.progressLine(id, page);
        this.heading = this.card.querySelector('.alex-kicker span')!.textContent ?? '';
        this.direction = '';
        this.card.querySelector('p')!.textContent = text;
        this.image(this.card, tip.portrait ?? portrait);
        const next = this.card.querySelector<HTMLButtonElement>('[data-do=next]')!;
        next.hidden = course ? !tip.next : returnFirst || (!quick && !!this.progress.waiting);
        next.textContent = quick || page + 1 === lesson.pages.length ? 'Got it' : 'Next';
        this.card.querySelector<HTMLButtonElement>('[data-do=locate]')!.hidden = !tip.locate;
        this.card.scrollTop = 0;
        this.card.querySelector('p')!.scrollTop = 0;
        this.measure = true;
      }
      this.control = this.rect(menuTarget && !menuOpen ? '.gzt-menu' : tip.button);
      this.stick = this.rect('.reception-stick');
      if (this.landscape.matches) {
        const selectors = ['.reception-stick', '.gzt-actions', '.floating-mode-trigger', '.gzt-hud',
          '.diamond-pill', '.resource-hud-bar', '.arena-view-controls', '.frame-monitor', '.shift-notice'];
        const obstacles = selectors.map(selector => this.rect(selector)).filter((r): r is Box => !!r);
        if (obstacles.length !== this.obstacles.length || obstacles.some((r, i) => {
          const old = this.obstacles[i];
          return r.x !== old.x || r.y !== old.y || r.w !== old.w || r.h !== old.h;
        })) this.lastFrame = '';
        this.obstacles = obstacles;
      }
    }
    if (!this.tip || this.card.hidden) return;
    if (this.measure) {
      this.measure = false;
      this.lastFrame = '';
      const safe = this.safe.getBoundingClientRect();
      const viewport = window.visualViewport;
      const left = Math.max(safe.left, (viewport?.offsetLeft ?? 0) + 8);
      const top = Math.max(safe.top, (viewport?.offsetTop ?? 0) + 8);
      const right = Math.min(safe.right, (viewport?.offsetLeft ?? 0) + (viewport?.width ?? innerWidth) - 8);
      const bottom = Math.min(safe.bottom, (viewport?.offsetTop ?? 0) + (viewport?.height ?? innerHeight) - 8);
      const w = Math.max(1, right - left);
      const h = Math.max(1, bottom - top);
      this.screen = { x: left, y: top, w, h };
      // A manually reopened note can fit alongside even a close-up floor pad.
      const narrow = this.landscape.matches && this.expanded && w < 850;
      this.card.classList.toggle('alex-narrow', narrow);
      this.card.style.maxWidth = (narrow ? Math.max(164, w * .255) : w) + 'px';
      this.card.style.maxHeight = (this.landscape.matches ? Math.min(144, Math.max(100, h * .4)) :
        Math.min(h * .78, Math.max(110, h - 136))) + 'px';
      const content = this.card.querySelector<HTMLElement>('.alex-content')!;
      content.style.maxHeight = this.landscape.matches ? (parseFloat(this.card.style.maxHeight) - 14) + 'px' : '';
      const line = this.card.querySelector('p')!;
      line.classList.toggle('alex-scroll', line.scrollHeight > line.clientHeight);
      this.cardWidth = this.card.offsetWidth;
      this.cardHeight = this.card.offsetHeight;
    }
    const target = this.control ?? this.projectTarget(this.tip, camera);
    const signature = target ? [target.x, target.y, target.w, target.h].map(Math.round).join('/') : 'free';
    if (this.lastFrame === signature) return;
    this.lastFrame = signature;
    if (this.landscape.matches) this.positionLandscape(this.screen!, target);
    else {
      this.card.style.visibility = '';
      this.chip.hidden = true;
      this.position(this.screen!, target);
    }
  }

  private rect(selector?: string): Box | undefined {
    if (!selector) return;
    const el = document.querySelector<HTMLElement>(selector);
    const r = (el?.closest('.stat-pill') ?? el)?.getBoundingClientRect();
    if (!r?.width || !r.height) return;
    return { x: r.left - 4, y: r.top - 4, w: r.width + 8, h: r.height + 8 };
  }

  private projectTarget(tip: TrainingTip, camera: Camera): Box | undefined {
    const p = tip.point;
    if (!p) return;
    const y = tip.height ?? .5;
    const v = this.projected.set(p.x, y, p.z).applyMatrix4(camera.matrixWorldInverse);
    if (v.z >= 0) return { x: v.x < 0 ? -100 : innerWidth + 100, y: innerHeight / 2, w: 0, h: 0 };
    v.applyMatrix4(camera.projectionMatrix);
    const x = (1 + v.x) * innerWidth / 2;
    const top = (1 - v.y) * innerHeight / 2;
    let w = 26, h = 23;
    // Project the existing footprint without creating any scene objects.
    const radius = (tip.size ?? .75) / 2;
    for (let i = 0; i < 4; i++) {
      v.set(p.x + (i & 1 ? radius : -radius), y, p.z + (i & 2 ? radius : -radius)).project(camera);
      if (v.z > 1 || v.z < -1) continue;
      w = Math.max(w, Math.abs((1 + v.x) * innerWidth / 2 - x) + 6);
      h = Math.max(h, Math.abs((1 - v.y) * innerHeight / 2 - top) + 6);
    }
    w = Math.min(w, innerWidth * .22);
    h = Math.min(tip.equipment ? Math.max(h, w * .78) : h, innerHeight * .2);
    return { x: x - w, y: top - h, w: w * 2, h: h * 2 };
  }

  private positionLandscape(screen: Box, target?: Box) {
    const frame = target && frameTarget(screen, target);
    const compass = target && frame?.off ? fpsCompass(screen, target, this.obstacles) : undefined;
    const focus = compass?.focus ?? frame?.focus;
    const direction = compass ? (Math.abs(Math.sin(compass.angle)) > .65 ?
      (Math.sin(compass.angle) > 0 ? 'Turn left' : 'Turn right') : Math.cos(compass.angle) > 0 ? 'Look down' : 'Look up') : '';
    if (direction !== this.direction) {
      this.direction = direction;
      this.card.querySelector('.alex-kicker span')!.textContent = direction || this.heading;
    }
    const full = !this.minimized && dockCoach(screen, this.cardWidth, this.cardHeight, this.obstacles, focus, this.dock);
    // A manually expanded note may cover peripheral counters, but never the target or stick.
    const manual = !full && this.expanded && dockCoach(screen, this.cardWidth, this.cardHeight,
      this.stick ? [this.stick] : [], focus);
    const card = full || manual;
    const dock = card || dockCoach(screen, 48, 40, this.obstacles, focus, this.dock) ||
      dockCoach(screen, 48, 40, this.stick ? [this.stick] : [], focus);
    this.dock = dock;
    this.card.style.visibility = card ? '' : 'hidden';
    this.chip.hidden = !!card || !dock;
    if (dock) {
      (card ? this.card : this.chip).style.transform = 'translate(' + dock.x + 'px,' + dock.y + 'px)';
    }
    this.spot.hidden = !focus || !!compass;
    this.pin.hidden = true;
    if (!focus) return;
    if (!compass) {
      this.spot.classList.remove('alex-dim');
      this.spot.classList.toggle('alex-required', !this.quick && !this.tip?.equipment);
      this.spot.style.width = focus.w + 'px';
      this.spot.style.height = focus.h + 'px';
      this.spot.style.transform = 'translate(' + focus.x + 'px,' + focus.y + 'px)';
    }
    const arrow = compass ? { x: focus.x + 18, y: focus.y + 18, angle: compass.angle } :
      fpsArrow(screen, focus, this.obstacles, dock);
    if (arrow) {
      this.pin.hidden = false;
      this.pin.style.transform = 'translate(' + arrow.x + 'px,' + arrow.y + 'px) rotate(' + arrow.angle + 'rad)';
    }
  }

  private position(screen: Box, target?: Box) {
    const spare = screen.h - this.cardHeight;
    const head = Math.min(spare * .54, screen.h < 470 ? 54 : 98);
    const foot = Math.min(spare - head, 74);
    const bounds = { ...screen, y: screen.y + head, h: screen.h - head - foot };
    const frame = target && frameTarget(screen, target);
    const box = placeCoach(bounds, this.cardWidth, this.cardHeight, frame?.focus, this.stick);
    this.card.style.transform = 'translate(' + Math.round(box.x) + 'px,' + Math.round(box.y) + 'px)';
    this.spot.hidden = !frame || frame.off;
    this.pin.hidden = !frame;
    if (!frame) return;
    const { focus: f, off } = frame;
    this.spot.classList.toggle('alex-required', !this.quick && (!!this.progress.course || !!this.progress.waiting) && !this.tip?.equipment);
    this.spot.classList.toggle('alex-dim', !this.quick && (!!this.progress.waiting || !!this.tip?.size));
    this.spot.style.width = f.w + 'px';
    this.spot.style.height = f.h + 'px';
    this.spot.style.transform = 'translate(' + f.x + 'px,' + f.y + 'px)';
    let x = f.x + f.w / 2, y = f.y + f.h / 2, angle = frame.angle;
    if (!off) {
      const above = f.y - screen.y > 48 && (box.y + box.h < f.y - 48 || box.y >= f.y || x < box.x || x > box.x + box.w);
      if (above) y = f.y - 23;
      else if (f.y + f.h + 46 < screen.y + screen.h && (box.y < f.y + f.h || box.y > f.y + f.h + 46)) {
        y = f.y + f.h + 23;
        angle = Math.PI;
      } else if (f.x > screen.x + 46) {
        x = f.x - 23;
        angle = -Math.PI / 2;
      } else {
        x = f.x + f.w + 23;
        angle = Math.PI / 2;
      }
    }
    this.pin.style.transform = 'translate(' + x + 'px,' + y + 'px) rotate(' + angle + 'rad)';
  }
}
