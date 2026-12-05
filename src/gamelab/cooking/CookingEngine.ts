
import { getRecipe } from './catalog.ts';
import type { CookingLevel, IngredientId } from './catalog.ts';

export interface CustomerOrder {
  id: number;
  name: string;
  avatar: string;
  recipeId: string;
  patience: number;
  maxPatience: number;
  state: 'waiting' | 'cooking' | 'ready';
  prepRemaining: number;
  prepTotal: number;
}

export interface CookingStepEvents {
  spawned: boolean;
  readyIds: number[];
  missedIds: number[];
  statusChanged: boolean;
}

const CUSTOMER_LOOKS: readonly { name: string; avatar: string }[] = [
  { name: 'Alex', avatar: '🧑‍💻' },
  { name: 'Maya', avatar: '👩‍🎤' },
  { name: 'Leo', avatar: '🧑‍🚀' },
  { name: 'Zoe', avatar: '👩‍🎨' },
  { name: 'Sam', avatar: '🧑‍🏫' },
  { name: 'Kai', avatar: '🧑‍🔧' },
];

/** Pure, deterministic cooking counter & customer patience simulation. */
export class CookingEngine {
  public readonly level: CookingLevel;
  public customers: CustomerOrder[] = [];
  public selectedCustomerId: number | null = null;
  public selectedIngredients: IngredientId[] = [];
  public completed = 0;
  public missed = 0;
  public score = 0;
  public status: 'playing' | 'paused' | 'won' | 'lost' = 'playing';

  private nextCustomerId = 1;
  private spawnTimer = 0;
  private rngState: number;

  constructor(level: CookingLevel, seed = Date.now()) {
    this.level = level;
    this.rngState = (seed >>> 0) || 1;
    this.spawnCustomer();
  }

  private rand(): number {
    let s = this.rngState;
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    this.rngState = s >>> 0;
    return this.rngState / 0x100000000;
  }

  get satisfaction(): number {
    const total = this.completed + this.missed;
    return total === 0 ? 100 : Math.round((this.completed / total) * 100);
  }

  selectCustomer(id: number): void {
    const customer = this.customers.find((c) => c.id === id);

    if (!customer) return;
    if (this.selectedCustomerId === id) return;

    this.selectedCustomerId = id;

    // Prevent ingredients selected for another order from carrying over.
    this.clearIngredients();
  }

  toggleIngredient(id: IngredientId): void {
    if (this.status !== 'playing') return;

    if (this.selectedIngredients.includes(id)) {
      this.selectedIngredients = this.selectedIngredients.filter(
        (x) => x !== id
      );
    } else {
      this.selectedIngredients = [...this.selectedIngredients, id];
    }
  }

  clearIngredients(): void {
    this.selectedIngredients = [];
  }

  startCooking(): { valid: boolean; message: string } {
    if (this.status !== 'playing') {
      return { valid: false, message: 'Session is not active.' };
    }

    // IMPORTANT: Only use the explicitly selected customer.
    // Never silently switch to the first customer in the queue.
    const target = this.customers.find(
      (c) => c.id === this.selectedCustomerId
    );

    if (!target) {
      return {
        valid: false,
        message: 'Please select a customer order first.',
      };
    }

    if (target.state !== 'waiting') {
      return {
        valid: false,
        message: 'This customer already has an order in progress or ready.',
      };
    }

    const recipe = getRecipe(target.recipeId);
    const required = new Set(recipe.ingredients);
    const picked = new Set(this.selectedIngredients);

    const exactMatch =
      required.size === picked.size &&
      [...required].every((id) => picked.has(id));

    if (!exactMatch) {
      this.score = Math.max(0, this.score - 15);

      return {
        valid: false,
        message: `Incorrect ingredients for ${recipe.name}!`,
      };
    }

    // Start cooking for this specific customer.
    target.state = 'cooking';
    target.prepTotal = recipe.prepTime;
    target.prepRemaining = recipe.prepTime;

    this.clearIngredients();

    // Automatically select the next waiting customer.
    const nextWaitingCustomer = this.customers.find(
      (c) => c.state === 'waiting'
    );

    this.selectedCustomerId = nextWaitingCustomer?.id ?? target.id;

    return {
      valid: true,
      message: `Cooking ${recipe.name}…`,
    };
  }

  serve(customerId: number): { valid: boolean; message: string } {
    if (this.status !== 'playing') {
      return { valid: false, message: 'Session is not active.' };
    }

    const idx = this.customers.findIndex((c) => c.id === customerId);

    if (idx === -1) {
      return { valid: false, message: 'Customer not found.' };
    }

    const customer = this.customers[idx];

    if (customer.state !== 'ready') {
      return { valid: false, message: 'Order is not ready yet.' };
    }

    const recipe = getRecipe(customer.recipeId);
    const speedRatio = customer.patience / customer.maxPatience;
    const fastBonus =
      speedRatio >= 0.5 ? Math.round(recipe.points * 0.35) : 0;

    const earnedPoints = recipe.points + fastBonus;

    this.score += earnedPoints;
    this.completed++;
    this.customers.splice(idx, 1);

    if (this.selectedCustomerId === customerId) {
      this.selectedCustomerId =
        this.customers.find((c) => c.state === 'waiting')?.id ??
        this.customers[0]?.id ??
        null;
    }

    if (this.completed >= this.level.targetOrders) {
      this.status = 'won';

      return {
        valid: true,
        message: 'Shift complete!',
      };
    }

    return {
      valid: true,
      message: `Served ${recipe.name}! +${earnedPoints}`,
    };
  }

  step(rawDt: number): CookingStepEvents {
    const events: CookingStepEvents = {
      spawned: false,
      readyIds: [],
      missedIds: [],
      statusChanged: false,
    };

    if (this.status !== 'playing') return events;

    const dt = Math.min(0.1, Math.max(0.001, rawDt));

    for (let i = this.customers.length - 1; i >= 0; i--) {
      const customer = this.customers[i];

      // Every customer's cooking timer runs independently.
      if (customer.state === 'cooking') {
        customer.prepRemaining = Math.max(
          0,
          customer.prepRemaining - dt
        );

        if (customer.prepRemaining <= 0) {
          customer.state = 'ready';
          events.readyIds.push(customer.id);
        }
      }

      // Patience ticks down while waiting or cooking.
      // Ready customers lose patience more slowly.
      customer.patience -=
        customer.state === 'ready' ? dt * 0.35 : dt;

      if (customer.patience <= 0) {
        this.customers.splice(i, 1);

        this.missed++;
        this.score = Math.max(0, this.score - 40);

        events.missedIds.push(customer.id);

        if (this.selectedCustomerId === customer.id) {
          this.selectedCustomerId =
            this.customers.find((c) => c.state === 'waiting')?.id ??
            this.customers[0]?.id ??
            null;

          this.clearIngredients();
        }
      }
    }

    if (this.missed > this.level.maxMissed) {
      this.status = 'lost';
      events.statusChanged = true;
      return events;
    }

    // Spawn the next customer if there is room.
    const totalNeeded = this.level.targetOrders - this.completed;

    if (
      this.customers.length < this.level.maxConcurrent &&
      this.customers.length < totalNeeded
    ) {
      this.spawnTimer += dt;

      if (
        this.customers.length === 0 ||
        this.spawnTimer >= this.level.spawnInterval
      ) {
        this.spawnTimer = 0;
        this.spawnCustomer();
        events.spawned = true;
      }
    }

    return events;
  }

  private spawnCustomer(): void {
    const look =
      CUSTOMER_LOOKS[
      Math.floor(this.rand() * CUSTOMER_LOOKS.length)
      ];

    const recipeId =
      this.level.recipes[
      Math.floor(this.rand() * this.level.recipes.length)
      ];

    const id = this.nextCustomerId++;

    this.customers.push({
      id,
      name: look.name,
      avatar: look.avatar,
      recipeId,
      patience: this.level.patienceSeconds,
      maxPatience: this.level.patienceSeconds,
      state: 'waiting',
      prepRemaining: 0,
      prepTotal: 0,
    });

    if (this.selectedCustomerId === null) {
      this.selectedCustomerId = id;
    }
  }
}
