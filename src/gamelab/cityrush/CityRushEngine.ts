export type LaneIndex = 0 | 1 | 2;
export type ObstacleKind = 'barrier' | 'cone' | 'car' | 'overhead' | 'pothole' | 'tree' | 'truck' | 'traffic' | 'pipe' | 'ramp' | 'falling';
export type PowerUpKind = 'magnet' | 'shield' | 'boost' | 'multiplier' | 'freeze' | 'score' | 'jump';
export type PickupKind = PowerUpKind | 'mystery';

export interface RunnerObstacle {
  id: number;
  kind: ObstacleKind;
  lane: LaneIndex;
  z: number;
  active: boolean;
  approached?: boolean;
  avoided?: boolean;
}

export interface RunnerCoin {
  id: number;
  lane: LaneIndex;
  x: number;
  y: number;
  z: number;
  active: boolean;
  trail?: number;
}

export interface RunnerPowerUp {
  id: number;
  kind: PickupKind;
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
    freeze: 5,
    score: 10,
    jump: 8,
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

export const DISTRICTS = [
  { id: 'residential', name: 'Residential', sky: 0x91c9f3, walls: 0xf1cba4, height: .52, hazards: ['cone', 'barrier'] },
  { id: 'downtown-day', name: 'Downtown Day', sky: 0x62b6ee, walls: 0xadddff, height: 1.1, hazards: ['barrier', 'car', 'overhead'] },
  { id: 'construction', name: 'Construction', sky: 0xf7bf8d, walls: 0xf1ad53, height: .76, hazards: ['cone', 'pothole', 'pipe', 'ramp'] },
  { id: 'neon-night', name: 'Neon Night', sky: 0x322162, walls: 0x9465ec, height: 1.3, hazards: ['overhead', 'car', 'traffic', 'pothole'] },
  { id: 'highway', name: 'Highway', sky: 0x7aa7d9, walls: 0x96bce1, height: .32, hazards: ['traffic', 'truck', 'overhead', 'tree'] },
  { id: 'industrial', name: 'Industrial', sky: 0xe48259, walls: 0xbb8a65, height: .68, hazards: ['truck', 'pipe', 'falling', 'ramp'] },
  { id: 'cyber-city', name: 'Cyber City', sky: 0x15396f, walls: 0x45d9fa, height: 1.7, hazards: ['falling', 'traffic', 'overhead', 'truck', 'pothole'] },
] as const;

export function districtIndex(distance: number): number {
  const cycle = distance % CITY_RUSH_MILESTONES[6].distance;
  let index = 0;
  while (cycle >= CITY_RUSH_MILESTONES[index].distance) index++;
  return index;
}

export const POWER_ICONS: Record<PickupKind, string> = {
  magnet: 'coin-magnet', shield: 'shield', boost: 'turbo-boost', multiplier: 'double-coins',
  freeze: 'time-freeze', score: 'score-multiplier', jump: 'super-jump', mystery: 'mystery-box',
};

export function hazardAction(kind: ObstacleKind): 'jump-over' | 'slide-under' | 'change-lanes' {
  if (kind === 'overhead' || kind === 'pipe') return 'slide-under';
  if (kind === 'car' || kind === 'traffic' || kind === 'truck' || kind === 'falling') return 'change-lanes';
  return 'jump-over';
}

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
  public combo = 0;
  public bestCombo = 0;
  private bonusPoints = 0;
  private readonly trails = new Map<number, number>();
  private nextTrail = 1;
  public speed: number = CITY_RUSH_CONFIG.baseSpeed;
  public status: 'playing' | 'paused' | 'gameover' = 'playing';

  public activePowerUps: Record<PowerUpKind, number> = {
    magnet: 0,
    shield: 0,
    boost: 0,
    multiplier: 0,
    freeze: 0,
    score: 0,
    jump: 0,
  };

  public obstacles: RunnerObstacle[] = [];
  public coinPool: RunnerCoin[] = [];
  public powerUps: RunnerPowerUp[] = [];

  private nextSpawnZ = -28;
  private readonly powers = Object.keys(this.activePowerUps) as PowerUpKind[];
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
  get score(): number { return Math.floor(this.distance * 1.5 + this.coins * 15 + this.bonusPoints); }

  private rewardCombo(points: number): void {
    this.combo = Math.min(5, this.combo + 1);
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.bonusPoints += points * this.combo * (this.activePowerUps.score > 0 ? 2 : 1);
  }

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
    this.velocityY = CITY_RUSH_CONFIG.jumpVelocity * (this.activePowerUps.jump > 0 ? 1.25 : 1);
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
    if (!Number.isFinite(rawDt) || rawDt <= 0) return events;
    const dt = Math.min(0.05, rawDt);

    // Tick power-ups
    for (const k of this.powers) {
      if (k === 'freeze' && this.activePowerUps.boost > 0) continue;
      if (this.activePowerUps[k] > 0) this.activePowerUps[k] = Math.max(0, this.activePowerUps[k] - dt);
    }

    // Speed & forward distance
    const baseTarget = Math.min(
      CITY_RUSH_CONFIG.maxSpeed,
      CITY_RUSH_CONFIG.baseSpeed + this.distance * CITY_RUSH_CONFIG.speedPerMeter
    );
    this.speed = this.activePowerUps.boost > 0 ? baseTarget * 1.45 : this.activePowerUps.freeze > 0 ? baseTarget * .45 : baseTarget;
    const dz = this.speed * dt;
    if (this.activePowerUps.score > 0) this.bonusPoints += dz * 1.5;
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
      obs.z += dz * (obs.kind === 'traffic' || obs.kind === 'truck' ? 1.12 : 1);
      if (obs.z < -2 && obs.z > -10 && this.lane === obs.lane &&
        Math.abs(this.playerX - LANE_X[obs.lane]) < .85) obs.approached = true;
      if (previousZ < .85 && obs.z >= .85 && obs.approached && !obs.avoided && this.lane !== obs.lane) {
        this.rewardCombo(100);
      }
      if (obs.z > 8) { obs.active = false; continue; }
      if (!obs.avoided && previousZ < 0.85 && obs.z > -0.85 && Math.abs(this.playerX - LANE_X[obs.lane]) < 0.85) {
        const hits = this.checkObstacleHit(obs.kind);
        if (hits) {
          this.combo = 0;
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
        } else {
          obs.avoided = true;
          this.rewardCombo(50);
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
        if (this.activePowerUps.score > 0) this.bonusPoints += coinVal * 15;
        if (coin.trail !== undefined && this.trails.has(coin.trail)) {
          const remaining = this.trails.get(coin.trail)! - 1;
          if (remaining) this.trails.set(coin.trail, remaining);
          else { this.trails.delete(coin.trail); this.rewardCombo(100); }
        }
        events.coinsCollected += coinVal;
      } else if (coin.z >= .9 && coin.trail !== undefined && this.trails.delete(coin.trail)) {
        this.combo = 0;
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
        const kind = pu.kind === 'mystery' ? this.powers[Math.floor(this.rand() * this.powers.length)] : pu.kind;
        this.activePowerUps[kind] = CITY_RUSH_CONFIG.powerUpDurations[kind];
        events.powerUpCollected = kind;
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
    const action = hazardAction(kind);
    if (action === 'jump-over') return this.playerY < 0.85;
    if (action === 'slide-under') return !this.isSliding && this.playerY < 1.9;
    return true;
  }

  private spawnWave(): void {
    // Reserve time for two lane changes even at boosted speed. Moving traffic
    // starts farther back so it reaches the player alongside its wave.
    const gap = Math.max(22, 30 - this.distance * .012);
    const z = this.nextSpawnZ;
    this.nextSpawnZ -= gap;

    // Choose 1 or 2 lanes for obstacles, ALWAYS leaving at least 1 clear/passable lane
    const lanes: LaneIndex[] = [0, 1, 2];
    const safeLane = lanes[Math.floor(this.rand() * 3)];
    const district = districtIndex(this.distance - z);
    const kinds: readonly ObstacleKind[] = DISTRICTS[district].hazards;
    let placed = 0;
    for (const lane of lanes) {
      if (lane === safeLane) continue;
      if (placed < (district < 2 ? 1 : 2) && this.rand() < .65 + district * .05) {
        const slot = this.obstacles.find((o) => !o.active);
        if (slot) {
          slot.kind = kinds[Math.floor(this.rand() * kinds.length)];
          slot.lane = lane;
          slot.z = slot.kind === 'traffic' || slot.kind === 'truck' ? z * 1.12 : z;
          slot.approached = slot.avoided = false;
          slot.active = true;
          placed++;
        }
      }
    }

    // Spawn 3–5 coins in the safe lane
    const coinCount = 3 + Math.floor(this.rand() * 3);
    const trail = this.nextTrail++;
    this.trails.set(trail, coinCount);
    for (let i = 0; i < coinCount; i++) {
      const coin = this.coinPool.find((c) => !c.active);
      if (!coin) break;
      coin.lane = safeLane;
      coin.trail = trail;
      coin.x = LANE_X[safeLane];
      coin.y = 0.75;
      coin.z = z - i * 2.1;
      coin.active = true;
    }

    // Optional high coins reward a jump without altering the clear lane.
    if (district >= 2 && this.rand() < .35) {
      const hazard = this.obstacles.find(o => o.active && o.z === z && hazardAction(o.kind) === 'jump-over');
      const coin = this.coinPool.find(c => !c.active);
      if (hazard && coin) {
        coin.lane = hazard.lane;
        coin.x = LANE_X[hazard.lane];
        coin.y = 2.35;
        coin.z = z;
        coin.trail = undefined;
        coin.active = true;
      }
    }

    // Occasional power-up in safe lane
    if (this.rand() < 0.16) {
      const pu = this.powerUps.find((p) => !p.active);
      if (pu) {
        const puKinds: PickupKind[] = ['magnet', 'shield', 'boost', 'multiplier', 'freeze', 'score', 'jump', 'mystery'];
        pu.kind = puKinds[Math.floor(this.rand() * puKinds.length)];
        pu.lane = safeLane;
        pu.z = z - 6;
        pu.active = true;
      }
    }
  }
}
