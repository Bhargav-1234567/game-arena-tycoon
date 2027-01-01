import { components, getIngredient, getRecipe, POWERUPS, serviceIngredients, serviceStations, STATIONS, stationName } from './catalog.ts';
import type { CookingLevel, IngredientId, RecipeDef, StationId } from './catalog.ts';

export interface CookingJob {
  id: number;
  ticket: number | null;
  recipe: RecipeDef;
  required: IngredientId[];
  picked: IngredientId[];
  prep: string[];
  stage: number;
  state: 'raw' | 'prepared' | 'cooking' | 'ready' | 'held' | 'burnt' | 'stale';
  remaining: number;
  duration: number;
  grace: number;
  interaction?: string;
  flipped: boolean;
  slot?: number;
  plate?: number;
  served?: boolean;
}

export interface CustomerOrder {
  id: number;
  name: string;
  recipeId: string;
  patience: number;
  maxPatience: number;
  state: 'waiting' | 'cooking' | 'ready';
  vip: boolean;
  group: boolean;
  modifier?: string;
  jobs: CookingJob[];
}

const names = ['Alex', 'Maya', 'Leo', 'Zoe', 'Sam', 'Kai'];
const success = (message: string) => ({ valid: true, message });
const failure = (message: string) => ({ valid: false, message });
const isHeld = (job: CookingJob) => job.state === 'held';
const isHeating = (job: CookingJob) => job.state === 'cooking' || job.state === 'ready' || job.state === 'burnt';

export class CookingEngine {
  readonly level: CookingLevel;
  readonly seed: number;
  readonly tutorials: Set<string>;
  readonly charges = new Map<string, number>();
  readonly effects = new Map<string, number>();
  readonly equipment: number;
  customers: CustomerOrder[] = [];
  warmer: CookingJob[] = [];
  selectedCustomerId: number | null = null;
  selectedJobId: number | null = null;
  status: 'playing' | 'paused' | 'transition' | 'won' | 'lost' = 'playing';
  tutorial = '';
  completed = 0;
  missed = 0;
  score = 0;
  fastServes = 0;
  streak = 0;
  bestStreak = 0;
  burnt = 0;
  wrong = 0;
  sessionIndex = 0;
  sessionServed = 0;
  private nextId = 1;
  private spawnTimer = 0;
  private elapsed = 0;
  private rngState = 1;
  private lastDish = '';
  private arrivals = 0;
  private freeDrafts: CookingJob[] = [];
  ingredientIds: string[] = [];
  availableRecipeIds: string[] = [];
  private bag: string[] = [];

  constructor(level: CookingLevel, seed = level.seed, stars = 0, tutorials: string[] = []) {
    this.level = level;
    this.seed = seed;
    this.equipment = Math.max(level.stationLevel, stars >= 150 ? 3 : stars >= 45 ? 2 : 1);
    this.tutorials = new Set(tutorials);
    for (const power of POWERUPS) if (level.number >= power.unlock) this.charges.set(power.id, 1);
    this.beginService();
  }

  get service() { return this.level.sessions[this.sessionIndex]; }
  get stations() { return serviceStations(this.service, this.level.features.advancePrep); }
  get jobs() { return [...this.customers.flatMap(ticket => ticket.jobs), ...this.warmer, ...this.freeDrafts]; }
  get selected() { return this.customers.find(ticket => ticket.id === this.selectedCustomerId); }
  get job() { return this.jobs.find(job => job.id === this.selectedJobId); }
  get selectedIngredients() { return this.job?.picked ?? []; }
  get playing() { return this.status === 'playing' && !this.tutorial; }
  get satisfaction() { return this.completed + this.missed ? Math.round(100 * this.completed / (this.completed + this.missed)) : 100; }
  get stars() {
    if (this.status !== 'won') return 0;
    if (this.score < this.level.scoreTarget) return 1;
    const { type, target } = this.level.star3Objective;
    const met = type === 'none' || (type === 'zero_misses' && !this.missed) ||
      (type === 'no_wrong_ingredients' && !this.wrong) || (type === 'no_burnt_food' && !this.burnt) ||
      (type === 'fast_serves' && this.fastServes >= (target ?? 0));
    return met ? 3 : 2;
  }

  private beginService() {
    this.rngState = (this.level.seed ^ this.seed ^ this.service.seed) >>> 0 || 1;
    this.sessionServed = this.elapsed = this.spawnTimer = 0;
    this.bag = [];
    this.lastDish = '';
    this.arrivals = 0;
    this.freeDrafts = [];
    this.clearSelection();
    this.ingredientIds = serviceIngredients(this.service);
    this.availableRecipeIds = [...this.service.recipes];
    this.warmer = [];
    this.status = 'playing';
    this.spawnCustomer();
  }

  nextService() {
    if (this.status !== 'transition') return;
    this.sessionIndex++;
    this.beginService();
  }

  private random() {
    let state = this.rngState;
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    this.rngState = state >>> 0;
    return this.rngState / 0x100000000;
  }

  private drawRecipe() {
    if (!this.bag.length) {
      this.bag = [...this.service.recipes];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    // Reserve enough room to finish multi-item orders even without partial handoffs.
    const reserved = this.reservedPlates();
    const priority = (id: string) => {
      const recipe = getRecipe(id);
      if (recipe.components && reserved + recipe.components.length > this.capacity('serving_counter')) return -Infinity;
      const fresh = recipe.unlockShift === this.level.number && this.arrivals <= this.service.maxConcurrent;
      const repeated = this.customers.some(ticket => ticket.recipeId === id);
      const demand = components(id).reduce((load, part) => {
        const station = part.steps[0].station;
        const waiting = this.jobs.filter(j => !j.served && !isHeld(j) && j.recipe.steps[j.stage].station === station).length;
        return load + Math.floor(waiting / this.capacity(station));
      }, 0);
      return (fresh ? 20 : 0) - (repeated ? 10 : 0) - (this.lastDish === id ? 12 : 0) - demand;
    };
    const index = this.bag.reduce((best, id, i) => priority(id) > priority(this.bag[best]) ? i : best, 0);
    if (priority(this.bag[index]) === -Infinity) return;
    this.lastDish = this.bag.splice(index, 1)[0];
    return getRecipe(this.lastDish);
  }

  private prepActions(recipe: RecipeDef) {
    return recipe.prepActions.filter(action => action.requiredFromShift && action.requiredFromShift <= this.level.number)
      .map(action => action.action === 'chop' ? 'Chop' : 'Shape');
  }

  private makeJob(recipe: RecipeDef, ticket: number | null): CookingJob {
    return { id: this.nextId++, ticket, recipe, required: [...recipe.ingredients], picked: [], prep: this.prepActions(recipe),
      stage: 0, state: 'raw', remaining: 0, duration: 0, grace: 0, flipped: false };
  }

  private reservedPlates() {
    return this.customers.reduce((sum, ticket) =>
      sum + (ticket.jobs.length > 1 ? ticket.jobs.filter(job => !job.served).length : 0), 0);
  }

  private spawnCustomer() {
    this.arrivals++;
    const recipe = this.drawRecipe();
    if (!recipe) {
      this.arrivals--;
      return;
    }
    const id = this.nextId++;
    const vip = this.level.features.vip && this.random() < .12;
    const sides = this.service.recipes.map(getRecipe).filter(entry => entry.kind !== 'combo' && entry.id !== recipe.id);
    const drinks = sides.filter(entry => entry.kind === 'drink');
    const roomForPair = this.reservedPlates() + 2 <= this.capacity('serving_counter');
    const paired = roomForPair && this.level.number >= 4 && recipe.kind === 'food' && drinks.length > 0 &&
      this.random() < Math.min(.36, this.level.number * .006);
    const group = paired || roomForPair && this.level.features.group && recipe.kind !== 'combo' && sides.length > 0 && this.random() < .18;
    const meals = components(recipe.id);
    if (paired) meals.push(drinks[Math.floor(this.random() * drinks.length)]);
    else if (group) meals.push(sides[Math.floor(this.random() * sides.length)]);
    const jobs = meals.map(entry => {
      const pool = [this.warmer, this.freeDrafts].find(list => list.some(j => j.recipe.id === entry.id && !['burnt','stale'].includes(j.state)));
      if (!pool) return this.makeJob(entry, id);
      const stored = pool.splice(pool.findIndex(j => j.recipe.id === entry.id && !['burnt','stale'].includes(j.state)), 1)[0];
      stored.ticket = id;
      if (stored.id === this.selectedJobId) this.selectedCustomerId = id;
      return stored;
    });
    // Keep the same random draw so portraits never change the order sequence.
    const first = Math.floor(this.random() * names.length);
    const name = names.map((_, i) => names[(first + i) % names.length])
      .find(candidate => !this.customers.some(guest => guest.name === candidate)) ?? names[first];
    const customer: CustomerOrder = { id, name, recipeId: recipe.id,
      patience: 0, maxPatience: 0, state: 'waiting', vip, group, jobs };
    const main = jobs[0];
    if (this.level.features.customOrders && !group && recipe.kind === 'food' && main.state === 'raw' && !main.picked.length &&
      recipe.steps.at(-1)?.station === 'prep_board' && this.random() < .25) {
      const omit = main.required.find(item => item === 'onion' || item === 'sauce');
      if (omit) {
        main.required = main.required.filter(item => item !== omit);
        customer.modifier = 'No ' + omit;
      } else if (main.required.includes('cheese')) {
        main.required.push('cheese');
        customer.modifier = 'Extra cheese';
      }
    }
    // Budget human input, transfers, prompts and the queue ahead of each appliance.
    const workload = (job: CookingJob) => job.required.length * .65 + job.prep.length + 2 +
      job.recipe.steps.reduce((time, step) => time + step.durationSeconds + (step.interaction ? 2 : 1), 0);
    const queued = this.jobs.filter(job => !job.served && !isHeld(job));
    const backlog = queued.reduce((sum, job) => sum + workload(job) / this.capacity(job.recipe.steps[job.stage].station), 0);
    const patience = this.service.patienceSeconds * (vip ? .8 : 1);
    customer.maxPatience = customer.patience = Math.max(patience, jobs.reduce((sum, j) => sum + workload(j), 0) + backlog + 8);
    this.customers.push(customer);
    this.updateTicket(customer);
    if (this.selectedJobId === null && this.arrivals === 1) this.selectCustomer(id);
    this.nextLesson();
  }

  private nextLesson() {
    const pending = this.customers.find(ticket => this.service.mandatoryTutorials.includes(ticket.recipeId) &&
      !this.tutorials.has(ticket.recipeId));
    this.tutorial = pending?.recipeId ?? '';
  }

  dismissTutorial() {
    if (this.tutorial) this.tutorials.add(this.tutorial);
    this.nextLesson();
  }

  selectCustomer(id: number) {
    const ticket = this.customers.find(customer => customer.id === id);
    if (!ticket) return;
    this.selectedCustomerId = id;
    this.selectedJobId = (ticket.jobs.find(job => !job.served && !isHeld(job)) ?? ticket.jobs.find(job => !job.served) ?? ticket.jobs[0]).id;
  }

  selectJob(id: number) {
    const job = this.jobs.find(entry => entry.id === id);
    if (!job) return;
    this.selectedCustomerId = job.ticket;
    this.selectedJobId = id;
  }

  clearSelection() {
    this.selectedCustomerId = this.selectedJobId = null;
  }

  focusRecipe(id: string) {
    if (!this.playing || !this.availableRecipeIds.includes(id)) return false;
    const order = this.customers.find(c => c.recipeId === id && getRecipe(id).kind === 'combo');
    if (order) { this.selectCustomer(order.id); return true; }
    if (getRecipe(id).kind === 'combo') return false;
    const active = this.jobs.find(j => j.recipe.id === id && ['raw', 'prepared'].includes(j.state));
    if (active) { this.selectJob(active.id); return true; }
    if (this.level.features.advancePrep) return this.preCook(id);
    if (this.freeDrafts.length >= this.capacity('prep_board')) return false;
    const draft = this.makeJob(getRecipe(id), null);
    this.freeDrafts.push(draft);
    this.selectJob(draft.id);
    return true;
  }

  get needed() {
    const job = this.job;
    if (!job) return [];
    const pending = [...job.required];
    for (const id of job.picked) pending.splice(pending.indexOf(id), 1);
    return pending;
  }

  discardSelected() {
    const job = this.job;
    if (!this.playing || !job || job.served) return;
    if (job.ticket === null) {
      const pool = this.freeDrafts.includes(job) ? this.freeDrafts : this.warmer;
      pool.splice(pool.indexOf(job), 1);
      this.selectedJobId = null;
      if (this.customers[0]) this.selectCustomer(this.customers[0].id);
      return;
    }
    const required = job.required;
    Object.assign(job, this.makeJob(job.recipe, job.ticket), { id: job.id, required });
    delete job.slot;
    delete job.plate;
    delete job.interaction;
    this.updateTicket(this.selected);
  }

  preCook(id: string) {
    if (!this.playing || !this.level.features.advancePrep || !this.service.recipes.includes(id) ||
      getRecipe(id).kind === 'combo' || this.warmer.length >= this.capacity('warmer')) return false;
    const job = this.makeJob(getRecipe(id), null);
    this.warmer.push(job);
    this.selectJob(job.id);
    return true;
  }

  capacity(id: StationId) {
    const base = STATIONS[id].capacityByLevel[this.equipment - 1];
    if (this.level.number >= 4 && (id === 'griddle' || id === 'prep_board')) return Math.max(2, base);
    return base;
  }

  addIngredient(id: IngredientId): ReturnType<typeof success> {
    const job = this.job;
    if (!this.playing) return failure('Shift paused.');
    if (!job || job.state !== 'raw') {
      const draft = this.jobs.find(j => j.state === 'raw' &&
        j.required.filter(i => i === id).length > j.picked.filter(i => i === id).length);
      if (!draft && !job) {
        const recipe = this.availableRecipeIds.find(key => getRecipe(key).ingredients.includes(id));
        if (recipe && this.focusRecipe(recipe)) return this.addIngredient(id);
      }
      if (!draft) return failure('Tap a recipe to start a draft.');
      this.selectJob(draft.id);
      return this.addIngredient(id);
    }
    const count = job.required.filter(entry => entry === id).length;
    if (job.picked.filter(entry => entry === id).length >= count) {
      this.wrong++;
      this.score = Math.max(0, this.score - 15);
      return failure('Wrong ingredient · −15 points');
    }
    job.picked.push(id);
    if (job.picked.length === job.required.length && !job.prep.length) job.state = 'prepared';
    return success(getIngredient(id).name);
  }

  clearIngredients() {
    const job = this.job;
    if (!this.playing || !job || !['raw', 'prepared'].includes(job.state)) return;
    job.picked = job.stage ? job.picked.filter(id => id.startsWith('patty') || ['potato','salt','oil'].includes(id)) : [];
    job.state = 'raw';
    job.prep = job.stage ? [] : this.prepActions(job.recipe);
  }

  prepare() {
    const job = this.job;
    if (!this.playing || !job || job.state !== 'raw' || !job.prep.length || job.picked.length !== job.required.length) {
      return failure('Complete the ingredients first.');
    }
    const action = job.prep.shift()!;
    if (!job.prep.length) job.state = 'prepared';
    return success(action + ' complete');
  }

  startCooking(station: StationId, slot?: number) {
    const job = this.job;
    if (job && this.freeDrafts.includes(job)) return failure('Draft saved · wait for a matching order.');
    const patty = job?.state === 'raw' && !job.stage && job.recipe.steps.length > 1 && station === 'grill' &&
      job.picked.filter(i => i.startsWith('patty')).length === job.required.filter(i => i.startsWith('patty')).length;
    if (!this.playing || !job || (!patty && job.state !== 'prepared')) return failure('Finish preparing the order first.');
    const step = job.recipe.steps[job.stage];
    if (step.station !== station) return failure('Use the ' + stationName(step.station));
    const occupied = this.jobs.filter(other => isHeating(other) && other.recipe.steps[other.stage].station === station);
    const position = slot ?? Array.from({ length: this.capacity(station) }, (_, i) => i).find(i => !occupied.some(j => j.slot === i));
    if (position === undefined || position < 0 || position >= this.capacity(station) || occupied.some(j => j.slot === position)) {
      return failure('Station full · collect or discard a dish first.');
    }
    job.slot = position;
    job.duration = job.remaining = step.durationSeconds * STATIONS[station].durationMultiplierByLevel[this.equipment - 1];
    job.state = 'cooking';
    job.flipped = false;
    job.interaction = undefined;
    this.updateTicket(this.selected);
    return success(stationName(station) + ' started');
  }

  interact(id: number) {
    const job = this.jobs.find(entry => entry.id === id);
    if (!this.playing || !job) return failure('Choose a component.');
    this.selectJob(id);
    if (job.interaction) {
      job.flipped = true;
      job.interaction = undefined;
      return success('Cooking resumed');
    }
    if (job.state === 'burnt' || job.state === 'stale') {
      this.discardSelected();
      return success('Discarded');
    }
    if (job.state !== 'ready') return success(job.recipe.name);
    const final = job.stage === job.recipe.steps.length - 1;
    if (final) {
      const plates = this.jobs.filter(j => !j.served && (isHeld(j) || j.state === 'stale'));
      const plate = Array.from({ length: this.capacity('serving_counter') }, (_, i) => i).find(i => !plates.some(j => j.plate === i));
      if (plate === undefined) return failure('Counter full · serve an order first.');
      job.plate = plate;
      job.state = 'held';
      job.grace = 30 + (this.equipment - 1) * 15;
    } else {
      job.stage++;
      job.state = job.picked.length === job.required.length ? 'prepared' : 'raw';
    }
    this.updateTicket(this.selected);
    delete job.slot;
    return success(final ? 'Collected' : 'Ready for assembly');
  }

  private updateTicket(ticket?: CustomerOrder) {
    if (!ticket) return;
    ticket.state = ticket.jobs.every(isHeld) ? 'ready' : ticket.jobs.some(isHeating) ? 'cooking' : 'waiting';
  }

  // Reassign identical plates without losing the other ticket's draft or modifier.
  deliver(id?: number) {
    if (!this.playing) return failure('Shift paused.');
    const plate = this.job;
    const matches = (line: CookingJob) => plate && !line.served && line.recipe.id === plate.recipe.id &&
      line.required.join(',') === plate.required.join(',');
    const ticket = id !== undefined ? this.customers.find(c => c.id === id) :
      [...this.customers].filter(c => c.jobs.some(matches)).sort((a,b) => a.patience - b.patience)[0];
    if (!ticket) return failure('No matching order yet.');
    const combo = getRecipe(ticket.recipeId).kind === 'combo';
    if (plate && isHeld(plate) && !plate.served && plate.ticket !== ticket.id) {
      const line = ticket.jobs.find(matches);
      if (!line) return failure('Different order · plate kept');
      if (combo && ticket.jobs.some(j => j !== line && !isHeld(j))) return failure('Finish the combo first.');
      const source = this.customers.find(c => c.id === plate.ticket);
      if (source && getRecipe(source.recipeId).kind === 'combo') return failure('Reserved for a combo.');
      const pool = source?.jobs ?? this.warmer;
      if (!source && line.state === 'raw' && !line.picked.length) pool.splice(pool.indexOf(plate), 1);
      else pool[pool.indexOf(plate)] = line;
      ticket.jobs[ticket.jobs.indexOf(line)] = plate;
      line.ticket = plate.ticket;
      plate.ticket = ticket.id;
      this.selectedCustomerId = ticket.id;
      this.updateTicket(source);
      this.updateTicket(ticket);
    }
    if (ticket.state === 'ready') return this.serve(ticket.id);
    const ready = plate && plate.ticket === ticket.id && isHeld(plate) && !plate.served ? plate :
      ticket.jobs.find(j => isHeld(j) && !j.served);
    if (ready && !combo) {
      ready.served = true;
      delete ready.plate;
      this.selectCustomer(ticket.id);
      return success(ready.recipe.name + ' delivered · finish the order');
    }
    this.selectCustomer(ticket.id);
    return success(combo ? 'Finish all combo items' : ticket.name + ' · ' + this.job!.recipe.name);
  }

  serve(id: number) {
    const ticket = this.customers.find(entry => entry.id === id);
    if (!this.playing || !ticket || ticket.state !== 'ready') return failure('Collect all components before serving.');
    const fast = ticket.patience >= ticket.maxPatience / 2;
    const recipe = getRecipe(ticket.recipeId);
    const base = ticket.group ? ticket.jobs.reduce((sum, job) => sum + job.recipe.basePoints, 0) : recipe.basePoints;
    const points = Math.round(base * (fast ? 1.35 : 1) * (ticket.vip ? 1.25 : 1) * (this.effects.has('double-points') ? 2 : 1));
    this.score += points;
    this.streak = fast ? this.streak + 1 : 0;
    this.bestStreak = Math.max(this.streak, this.bestStreak);
    if (fast) this.fastServes++;
    this.completed++;
    this.sessionServed++;
    this.remove(ticket);
    if (this.sessionServed === this.service.orders) {
      this.warmer = [];
      this.status = this.sessionIndex === this.level.sessions.length - 1 ? 'won' : 'transition';
    }
    return success('Served ' + recipe.name + ' · +' + points);
  }

  private remove(ticket: CustomerOrder) {
    this.customers.splice(this.customers.indexOf(ticket), 1);
    this.spawnTimer = 0;
    if (ticket.patience <= 0 && this.level.features.advancePrep && !ticket.modifier) {
      for (const job of ticket.jobs) {
        if (this.warmer.length >= this.capacity('warmer')) break;
        if (!job.served && (isHeld(job) || job.state === 'ready' || job.state === 'prepared')) {
          job.ticket = null;
          this.warmer.push(job);
        }
      }
    }
    if (this.selectedCustomerId !== ticket.id) return;
    this.selectedCustomerId = this.selectedJobId = null;
    if (this.customers.length) this.selectCustomer(this.customers[0].id);
    else if (this.warmer[0]) this.selectJob(this.warmer[0].id);
  }

  usePower(id: string) {
    const power = POWERUPS.find(entry => entry.id === id);
    if (!this.playing || this.effects.has(id) || !power || !this.charges.get(id)) return false;
    if (id === 'rescue-ticket') {
      if (!this.selected || this.selected.patience >= this.selected.maxPatience) return false;
      this.selected.patience = this.selected.maxPatience;
    } else if (id === 'instant-cook') {
      const job = this.job;
      if (!job || job.state !== 'cooking' || job.interaction || job.recipe.steps[job.stage].station === 'prep_board') return false;
      this.finishHeat(job);
    } else if (power.duration) this.effects.set(id, power.duration);
    this.charges.set(id, this.charges.get(id)! - 1);
    return true;
  }

  private finishHeat(job: CookingJob) {
    job.remaining = 0;
    job.state = 'ready';
    job.grace = job.recipe.steps[job.stage].readyGraceSeconds ?? 0;
  }

  step(seconds: number) {
    const events = { ready: false, missed: false, burnt: false };
    if (!this.playing || !Number.isFinite(seconds) || seconds <= 0) return events;
    if (seconds > .1) {
      while (seconds > 1e-8 && this.playing) {
        const part = this.step(Math.min(.1, seconds));
        events.ready ||= part.ready;
        events.missed ||= part.missed;
        events.burnt ||= part.burnt;
        seconds -= .1;
      }
      return events;
    }
    const dt = seconds;
    this.elapsed += dt;
    for (const job of this.jobs) {
      const step = job.recipe.steps[job.stage];
      if (job.served) continue;
      if (job.state === 'cooking' && !job.interaction) {
        const speed = step.station !== 'prep_board' && this.effects.has('quick-cook') ? 2 : 1;
        job.remaining = Math.max(0, job.remaining - dt * speed);
        if (step.interaction && this.level.features.flipStirRequired && !job.flipped && job.remaining <= job.duration / 2) {
          job.interaction = step.interaction;
        } else if (job.remaining <= 1e-8) {
          this.finishHeat(job);
          events.ready = true;
        }
      } else if (job.state === 'ready' && this.level.features.overcook && step.burntAsset && !this.effects.has('burn-protection')) {
        job.grace -= dt;
        if (job.grace <= 1e-8) {
          job.state = 'burnt';
          this.burnt++;
          events.burnt = true;
        }
      } else if (isHeld(job) && this.level.features.freshness) {
        job.grace -= dt;
        if (job.grace <= 1e-8) job.state = 'stale';
      }
    }
    for (const ticket of [...this.customers]) {
      this.updateTicket(ticket);
      if (!this.effects.has('patience-freeze')) ticket.patience -= dt * (ticket.state === 'ready' ? .35 : 1);
      if (ticket.patience > 1e-8) continue;
      this.remove(ticket);
      this.missed++;
      this.score = Math.max(0, this.score - 40);
      this.streak = 0;
      events.missed = true;
      if (this.missed > this.level.maxMisses) {
        this.status = 'lost';
        return events;
      }
    }
    for (const [id, time] of this.effects) {
      if (time <= dt + 1e-8) this.effects.delete(id);
      else this.effects.set(id, time - dt);
    }
    this.spawnTimer += dt;
    const rush = this.level.features.rushHour && this.elapsed % 40 > 28;
    const interval = this.arrivals === 1 ? Math.min(1, this.service.arrivalSeconds) :
      rush ? Math.max(2, this.service.arrivalSeconds * .7) : this.service.arrivalSeconds;
    if (this.customers.length < Math.min(this.service.maxConcurrent, this.service.orders - this.sessionServed) &&
      (this.spawnTimer + 1e-8 >= interval || (!this.customers.length && this.service.arrivalSeconds <= .1))) {
      this.spawnTimer = 0;
      this.spawnCustomer();
    }
    return events;
  }
}
