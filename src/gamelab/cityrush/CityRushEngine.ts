export type LaneIndex = 0 | 1 | 2;
export type ObstacleKind = 'barrier' | 'cone' | 'car' | 'overhead';
export type PowerUpKind = 'magnet' | 'shield' | 'boost' | 'multiplier';

export interface RunnerObstacle {
  id: number;
  kind: ObstacleKind;
  lane: LaneIndex;
  z: number;
  active: boolean;
}

export interface RunnerCoin {
  id: number;
  lane: LaneIndex;
  x: number;
  y: number;
  z: number;
  active: boolean;
}

export interface RunnerPowerUp {
  id: number;
  kind: PowerUpKind;
  lane: LaneIndex;
  z: number;
  active: boolean;
}

export interface CityRushMilestone {
  id: number;
  distance: number;
  rewardPartId: string;
  diamonds: number;
}

export const LANE_X: readonly [number, number, number] = [-2.2, 0, 2.2];

export const CITY_RUSH_CONFIG = {
  baseSpeed: 14,
  maxSpeed: 30,
  speedPerMeter: 0.025,
  jumpVelocity: 11.8,
  gravity: 30,
  slideDuration: 0.65,
  magnetRadius: 7.5,
  powerUpDurations: {
    magnet: 7,
    shield: 10,
    boost: 4.5,
    multiplier: 8,
  } as Record<PowerUpKind, number>,
} as const;

export const CITY_RUSH_MILESTONES: readonly CityRushMilestone[] = [
  { id: 1, distance: 150, rewardPartId: 'gpu_t1', diamonds: 3 },
  { id: 2, distance: 350, rewardPartId: 'cpu_t1', diamonds: 4 },
  { id: 3, distance: 600, rewardPartId: 'gpu_t2', diamonds: 5 },
  { id: 4, distance: 900, rewardPartId: 'cpu_t2', diamonds: 5 },
  { id: 5, distance: 1300, rewardPartId: 'gpu_t3', diamonds: 6 },
  { id: 6, distance: 1800, rewardPartId: 'cpu_t3', diamonds: 6 },
  { id: 7, distance: 2500, rewardPartId: 'gpu_t4', diamonds: 8 },
];

export interface CityRushStepEvents {
  coinsCollected: number;
  powerUpCollected: PowerUpKind | null;
  shieldUsed: boolean;
  gameOver: boolean;
}

/** Pure, deterministic 3-lane endless runner simulation with pooled entities. */
export class CityRushEngine {
  public lane: LaneIndex = 1;
  public playerX = LANE_X[1];
  public playerY = 0;
  public velocityY = 0;
  public slideTimer = 0;
  public distance = 0;
  public coins = 0;
  public speed: number = CITY_RUSH_CONFIG.baseSpeed;
  public status: 'playing' | 'paused' | 'gameover' = 'playing';

  public activePowerUps: Record<PowerUpKind, number> = {
    magnet: 0,
    shield: 0,
    boost: 0,
    multiplier: 0,
  };

  public obstacles: RunnerObstacle[] = [];
  public coinPool: RunnerCoin[] = [];
  public powerUps: RunnerPowerUp[] = [];

  private nextSpawnZ = -28;
  private rngState: number;
  private nextId = 1;

  constructor(seed = Date.now()) {
    this.rngState = (seed >>> 0) || 1;
    for (let i = 0; i < 18; i++) {
      this.obstacles.push({ id: this.nextId++, kind: 'barrier', lane: 1, z: 10, active: false });
    }
    for (let i = 0; i < 42; i++) {
      this.coinPool.push({ id: this.nextId++, lane: 1, x: 0, y: 0.7, z: 10, active: false });
    }
    for (let i = 0; i < 4; i++) {
      this.powerUps.push({ id: this.nextId++, kind: 'shield', lane: 1, z: 10, active: false });
    }
    while (this.nextSpawnZ > -110) {
      this.spawnWave();
    }
  }

  private rand(): number {
    let s = this.rngState;
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    this.rngState = s >>> 0;
    return this.rngState / 0x100000000;
  }

  get isJumping(): boolean { return this.playerY > 0.05 || this.velocityY > 0; }
  get isSliding(): boolean { return this.slideTimer > 0 && !this.isJumping; }
  get score(): number { return Math.floor(this.distance * 1.5 + this.coins * 15); }

  moveLeft(): boolean {
    if (this.status !== 'playing' || this.lane === 0) return false;
    this.lane = (this.lane - 1) as LaneIndex;
    return true;
  }

  moveRight(): boolean {
    if (this.status !== 'playing' || this.lane === 2) return false;
    this.lane = (this.lane + 1) as LaneIndex;
    return true;
  }

  jump(): boolean {
    if (this.status !== 'playing' || this.isJumping) return false;
    this.velocityY = CITY_RUSH_CONFIG.jumpVelocity;
    this.slideTimer = 0;
    return true;
  }

  slide(): boolean {
    if (this.status !== 'playing') return false;
    if (this.isJumping) {
      this.velocityY = Math.min(this.velocityY, -16);
    }
    this.slideTimer = CITY_RUSH_CONFIG.slideDuration;
    return true;
  }

  step(rawDt: number): CityRushStepEvents {
    const events: CityRushStepEvents = {
      coinsCollected: 0,
      powerUpCollected: null,
      shieldUsed: false,
      gameOver: false,
    };
    if (this.status !== 'playing') return events;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    // Tick power-ups
    for (const k of ['magnet', 'shield', 'boost', 'multiplier'] as const) {
      if (this.activePowerUps[k] > 0) this.activePowerUps[k] = Math.max(0, this.activePowerUps[k] - dt);
    }

    // Speed & forward distance
    const baseTarget = Math.min(
      CITY_RUSH_CONFIG.maxSpeed,
      CITY_RUSH_CONFIG.baseSpeed + this.distance * CITY_RUSH_CONFIG.speedPerMeter
    );
    this.speed = this.activePowerUps.boost > 0 ? baseTarget * 1.45 : baseTarget;
    const dz = this.speed * dt;
    this.distance += dz;

    // Smooth lane X + vertical jump/slide
    const targetX = LANE_X[this.lane];
    this.playerX += (targetX - this.playerX) * Math.min(1, dt * 16);
    if (this.playerY > 0 || this.velocityY > 0) {
      this.playerY += this.velocityY * dt;
      this.velocityY -= CITY_RUSH_CONFIG.gravity * dt;
      if (this.playerY <= 0) {
        this.playerY = 0;
        this.velocityY = 0;
      }
    }
    if (this.slideTimer > 0) this.slideTimer = Math.max(0, this.slideTimer - dt);

    // Advance & recycle obstacles
    for (const obs of this.obstacles) {
      if (!obs.active) continue;
      const previousZ = obs.z;
      obs.z += dz;
      if (obs.z > 8) { obs.active = false; continue; }
      if (previousZ < 0.85 && obs.z > -0.85 && Math.abs(this.playerX - LANE_X[obs.lane]) < 0.85) {
        const hits = this.checkObstacleHit(obs.kind);
        if (hits) {
          if (this.activePowerUps.boost > 0) {
            obs.active = false;
          } else if (this.activePowerUps.shield > 0) {
            this.activePowerUps.shield = 0;
            obs.active = false;
            events.shieldUsed = true;
          } else {
            this.status = 'gameover';
            events.gameOver = true;
            return events;
          }
        }
      }
    }

    // Advance & collect coins
    const magnetOn = this.activePowerUps.magnet > 0;
    const coinVal = this.activePowerUps.multiplier > 0 ? 2 : 1;
    for (const coin of this.coinPool) {
      if (!coin.active) continue;
      const previousZ = coin.z;
      coin.z += dz;
      if (coin.z > 8) { coin.active = false; continue; }
      if (magnetOn && coin.z > -CITY_RUSH_CONFIG.magnetRadius && coin.z < 2) {
        coin.x += (this.playerX - coin.x) * Math.min(1, dt * 12);
        coin.y += (this.playerY + 0.8 - coin.y) * Math.min(1, dt * 12);
      }
      if (previousZ < 0.9 && coin.z > -0.9 && Math.abs(this.playerX - coin.x) < 1.0 && Math.abs(this.playerY + 0.8 - coin.y) < 1.3) {
        coin.active = false;
        this.coins += coinVal;
        events.coinsCollected += coinVal;
      }
    }

    // Advance & collect power-ups
    for (const pu of this.powerUps) {
      if (!pu.active) continue;
      const previousZ = pu.z;
      pu.z += dz;
      if (pu.z > 8) { pu.active = false; continue; }
      if (previousZ < 0.95 && pu.z > -0.95 && Math.abs(this.playerX - LANE_X[pu.lane]) < 0.95 && this.playerY < 1.8) {
        pu.active = false;
        this.activePowerUps[pu.kind] = CITY_RUSH_CONFIG.powerUpDurations[pu.kind];
        events.powerUpCollected = pu.kind;
      }
    }

    // Maintain spawn horizon
    this.nextSpawnZ += dz;
    while (this.nextSpawnZ > -110) {
      this.spawnWave();
    }
    return events;
  }

  private checkObstacleHit(kind: ObstacleKind): boolean {
    if (kind === 'barrier' || kind === 'cone') return this.playerY < 0.85;
    if (kind === 'overhead') return !this.isSliding && this.playerY < 1.9;
    return this.playerY < 1.95; // 'car'
  }

  private spawnWave(): void {
    const gap = Math.max(15, 22 - (this.speed - CITY_RUSH_CONFIG.baseSpeed) * 0.25);
    const z = this.nextSpawnZ;
    this.nextSpawnZ -= gap;

    // Choose 1 or 2 lanes for obstacles, ALWAYS leaving at least 1 clear/passable lane
    const lanes: LaneIndex[] = [0, 1, 2];
    const safeLane = lanes[Math.floor(this.rand() * 3)];
    const kinds: ObstacleKind[] = ['barrier', 'cone', 'car', 'overhead'];
    for (const lane of lanes) {
      if (lane === safeLane) continue;
      if (this.rand() < 0.65) {
        const slot = this.obstacles.find((o) => !o.active);
        if (slot) {
          slot.kind = kinds[Math.floor(this.rand() * kinds.length)];
          slot.lane = lane;
          slot.z = z;
          slot.active = true;
        }
      }
    }

    // Spawn 3–5 coins in the safe lane
    const coinCount = 3 + Math.floor(this.rand() * 3);
    for (let i = 0; i < coinCount; i++) {
      const coin = this.coinPool.find((c) => !c.active);
      if (!coin) break;
      coin.lane = safeLane;
      coin.x = LANE_X[safeLane];
      coin.y = 0.75;
      coin.z = z - i * 2.1;
      coin.active = true;
    }

    // Occasional power-up in safe lane
    if (this.rand() < 0.16) {
      const pu = this.powerUps.find((p) => !p.active);
      if (pu) {
        const puKinds: PowerUpKind[] = ['magnet', 'shield', 'boost', 'multiplier'];
        pu.kind = puKinds[Math.floor(this.rand() * puKinds.length)];
        pu.lane = safeLane;
        pu.z = z - 6;
        pu.active = true;
      }
    }
  }
}
