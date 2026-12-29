import type { ResourceKey } from '../ui/ResourceMeters.ts';
import { chapterOf, completedLessons, steps, validCourse, type Course } from '../data/BeginnerTraining.ts';
import { actionLabels, checkpoints, lessons, lessonIds, type LessonId, type TrainingAction } from '../data/Training.ts';

type Status = 'done' | 'later' | 'skipped';
export interface Progress {
  version: 1;
  course?: Course;
  enabled: boolean;
  status: Partial<Record<LessonId, Status>>;
  page: Partial<Record<LessonId, number>>;
  actions: TrainingAction[];
  queue: LessonId[];
  seen: string[];
}
export function initialTraining(fresh: boolean): Progress {
  return { version: 1, enabled: fresh, status: {}, page: {}, actions: [], queue: fresh ? ['move'] : [], seen: [] };
}

export function readTraining(raw: string): Progress {
  const p: Progress = JSON.parse(raw);
  if (p?.version !== 1 || (p.course !== undefined && !validCourse(p.course)) || typeof p.enabled !== 'boolean' || !Array.isArray(p.queue) ||
      !p.queue.every(id => lessonIds.includes(id)) || !Array.isArray(p.seen) ||
      !p.seen.every(key => typeof key === 'string') || !Array.isArray(p.actions) ||
      !p.actions.every(action => Object.hasOwn(actionLabels, action)) ||
      !p.status || !p.page || Array.isArray(p.status) || Array.isArray(p.page) || typeof p.status !== 'object' || typeof p.page !== 'object' ||
      Object.entries(p.status).some(([id, v]) => !lessonIds.includes(id as LessonId) || !['done','later','skipped'].includes(v)) ||
      Object.entries(p.page).some(([id, n]) => !lessonIds.includes(id as LessonId) || !Number.isInteger(n) || n < 0 || n >= lessons[id as LessonId].pages.length)) {
    throw new Error('Unsupported training progress');
  }
  return p;
}

export class TrainingProgress {
  readonly state: Progress;
  private readonly persist: (p: Progress) => void;

  constructor(state: Progress, persist: (p: Progress) => void) {
    this.state = state;
    this.persist = persist;
  }

  get course() { return this.state.enabled && !this.state.course?.paused ? this.state.course : undefined; }

  startCourse(replay = false) {
    this.state.course = { step: 'walk', replay };
    this.state.queue = [];
    this.state.enabled = true;
    this.save();
  }

  remember(fields: Partial<Course>) {
    const course = this.course;
    if (!course || !Object.entries(fields).some(([k, v]) => course[k as keyof Course] !== v)) return;
    Object.assign(course, fields);
    this.save();
  }

  resumeCourse() {
    if (!this.state.course) return;
    this.state.course.paused = false;
    this.enable(true);
  }

  reviewUtility(key: ResourceKey) {
    // A fast close can arrive before the coach polls the Power indicator.
    if (key === 'power' && this.course?.step === 'indicators') this.advance();
    if (this.course?.step === key) this.advance();
  }

  advance(skip = false) {
    const c = this.course;
    if (!c) return;
    const chapter = chapterOf(c.step);
    const next = steps[steps.indexOf(c.step) + 1];
    if (skip) {
      c.skipped = true;
      c.incomplete = true;
    }
    if (!next || chapterOf(next) !== chapter) {
      for (const id of completedLessons[chapter]) this.state.status[id] = c.skipped ? 'skipped' : 'done';
      delete c.skipped;
      delete c.target;
    }
    if (next) c.step = next;
    else delete this.state.course;
    this.save();
  }

  get current() { return this.state.enabled ? this.state.queue[0] : undefined; }
  get page() { return this.current ? this.state.page[this.current] ?? 0 : 0; }
  get waiting() { return this.current && checkpoints[this.current]?.[this.page]; }

  private save() { this.persist(this.state); }

  restart() {
    delete this.state.course;
    Object.assign(this.state, initialTraining(true));
    this.save();
  }

  enable(enabled: boolean) {
    this.state.enabled = enabled;
    this.sync();
  }

  offer(id: LessonId, priority = false, key = id as string, page = 0) {
    const p = this.state;
    if (p.course) return;
    if (!Number.isInteger(page) || page < 0 || page >= lessons[id].pages.length || !p.enabled || p.status[id] === 'skipped' || p.status[id] === 'later' || p.seen.includes(key) ||
        p.queue.includes(id) || (p.status[id] === 'done' && key === id)) return;
    p.seen.push(key);
    p.page[id] = page;
    if (priority) p.queue.unshift(id);
    else p.queue.push(id);
    this.sync();
  }

  resume(id: LessonId) {
    const p = this.state;
    p.enabled = true;
    p.queue = [id, ...p.queue.filter(item => item !== id)];
    delete p.status[id];
    if (!p.seen.includes(id)) p.seen.push(id);
    this.sync();
  }

  // A visit can start a contextual lesson and also satisfy a pending tour step.
  visit(id: Extract<LessonId, 'staff' | 'office' | 'utilities' | 'reports'>) {
    this.action(id);
    this.offer(id);
  }

  action(action: TrainingAction) {
    if (this.state.course || !this.state.enabled || this.state.actions.includes(action)) return;
    this.state.actions.push(action);
    this.sync();
  }

  finish(status: Status) {
    const id = this.current;
    if (!id) return;
    this.state.queue.shift();
    this.state.status[id] = status;
    if (status !== 'later') delete this.state.page[id];
    const intro: LessonId[] = ['move', 'reception', 'collect', 'build'];
    const index = intro.indexOf(id);
    const next = index < 0 ? undefined : intro[index + 1];
    if (next && status === 'done' && !this.state.status[next] && !this.state.queue.includes(next)) {
      this.state.queue.unshift(next);
    }
    this.sync();
  }

  next() {
    const id = this.current;
    if (!id || this.waiting) return;
    if (this.page + 1 >= lessons[id].pages.length) return this.finish('done');
    this.state.page[id] = this.page + 1;
    this.sync();
  }

  private sync() {
    while (this.current && this.waiting && this.state.actions.includes(this.waiting)) {
      this.state.page[this.current] = this.page + 1;
    }
    this.save();
  }
}
