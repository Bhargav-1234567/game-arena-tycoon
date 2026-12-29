import { batchFixtures } from '../services/StaticBatch.ts';
import * as THREE from 'three';
import { drawFittedText, drawLoungeController, loungeArtwork } from '../services/LoungeArtwork.ts';
import { RECEPTION_COUNTER_SPACING, RECEPTION_GUEST_Z, RECEPTION_QUEUE_SPACING, RECEPTION_STAFF_Z } from '../data/world-layout.ts';

export interface ReceptionTier {
  level: number;
  name: string;
  price: number;
  model: string;
  desktopItems: string;
  perkDescription: string;
  reputationBonus: number;
  checkInMultiplier: number;
}

export const RECEPTION_TIERS: ReceptionTier[] = [
  {
    level: 1,
    name: 'Starter Front Desk',
    price: 300,
    model: '/assets/models/furniture/counters/reception_lvl1.glb',
    desktopItems: 'Check-in monitor, guest ledger and card reader',
    perkDescription: 'Starter check-in counter for greeting visitors.',
    reputationBonus: 10,
    checkInMultiplier: 1
  },
  {
    level: 2,
    name: 'Executive Reception Counter',
    price: 650,
    model: '/assets/models/furniture/counters/reception_lvl2.glb',
    desktopItems: 'Wide monitor, receipt printer and card reader',
    perkDescription: 'Speeds up customer check-in throughput by +25%.',
    reputationBonus: 20,
    checkInMultiplier: 1.25
  },
  {
    level: 3,
    name: 'Tech Bar Counter',
    price: 1200,
    model: '/assets/models/furniture/counters/reception_lvl3.glb',
    desktopItems: 'Dual displays, receipt printer and card reader',
    perkDescription: 'Digital check-in reduces queue wait times by +50%.',
    reputationBonus: 35,
    checkInMultiplier: 1.5
  },
  {
    level: 4,
    name: 'Cyberpunk POS Arena Terminal',
    price: 2400,
    model: '/assets/models/furniture/counters/reception_lvl4.glb',
    desktopItems: 'Dual displays, receipt printer and contactless ticket scanner',
    perkDescription: 'Automated ticketing: +75% check-in throughput. Maximum prestige!',
    reputationBonus: 60,
    checkInMultiplier: 1.75
  }
];

export class ReceptionDesk {
  public readonly id: string;
  public group: THREE.Group = new THREE.Group();
  public gridX: number;
  public gridZ: number;
  public rotationIndex: number = 0;

  public currentTier: ReceptionTier = RECEPTION_TIERS[0];
  private mesh?: THREE.Group;
  private queueMarkings?: THREE.Group;
  private selectionRing?: THREE.Mesh;
  public isSelected: boolean = false;
  public isUpgrading = false;

  get checkInScreen() { return this.mesh?.getObjectByName('Check-in touchscreen'); }

  constructor(
    id: string,
    gridX: number,
    gridZ: number,
    rotationIndex: number = 0,
    initialLevel: number = 1
  ) {
    this.id = id;
    this.gridX = gridX;
    this.gridZ = gridZ;
    this.rotationIndex = rotationIndex;
    this.group.name = `ReceptionDesk_${id}`;
    this.group.rotation.y = rotationIndex * (Math.PI / 2);

    const tier = RECEPTION_TIERS.find((t) => t.level === initialLevel);
    if (tier) this.currentTier = tier;
  }

  private createCounter(level: number): THREE.Group {
    const counter = new THREE.Group();
    const materials = new Map<number, THREE.Material>();
    counter.scale.x = RECEPTION_COUNTER_SPACING / 2.3;
    const box = (color: number, w: number, h: number, d: number, x: number, y: number, z: number, lit = false) => {
      const key = color + (lit ? 0x1000000 : 0);
      let material = materials.get(key);
      if (!material) {
        material = lit ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshStandardMaterial({ color, roughness: .65 });
        materials.set(key, material);
      }
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      mesh.castShadow = !lit;
      mesh.receiveShadow = !lit;
      counter.add(mesh);
      return mesh;
    };
    const neon = [0xd49bff, 0x78ddff, 0xfda2e5, 0x9c8aff][level - 1];
    box(0x171725, 2.3, .12, .79, 0, .06, 0);
    box(0x292435, 2.3, .86, .96, 0, .5, 0);
    box([0xd2a36e, 0xe0bd93, 0xb6b6cd, 0x49526a][level - 1], 2.3, .12, 1.11, 0, .97, 0);
    for (const z of [-.49, .49]) {
      box(0x433349, 1.83, .59, .035, 0, .51, z);
      for (const side of [-1, 1]) {
        for (let i = 0; i < level + 3; i++) {
          box(0x94654a, .031, .48, .035, side * (.51 + i * .05), .51, z * 1.045);
        }
      }
      box(neon, 1.92, .026, .026, 0, .2, z * 1.06, true);
      const sign = loungeArtwork(1, .59, (ctx, aspect) => {
        drawLoungeController(ctx, 256, 205, '#efbbff');
        ctx.fillStyle = '#fff3ff';
        ctx.font = '800 43px system-ui';
        ctx.textAlign = 'center';
        drawFittedText(ctx, aspect, 'RECEPTION', 256, 410, 460);
      });
      sign.position.set(0, .52, z * 1.055);
      sign.rotation.y = z < 0 ? Math.PI : 0;
      counter.add(sign);
    }
    box(0x222536, .33, .045, .24, -.42, 1.055, -.06);
    box(0x222536, .062, .19, .065, -.42, 1.16, -.06);
    box(0x1a1e2c, .46 + level * .045, .29, .075, -.42, 1.32, -.06);
    box(0x526ba0, .39 + level * .045, .23, .008, -.42, 1.32, -.1, true);
    box(0x2a2a37, .24, .063, .24, .62, 1.065, .15);
    box(neon, .11, .009, .035, .62, 1.1, .14, true);
    const divider = new THREE.Mesh(new THREE.BoxGeometry(1.98, .49, .026),
      new THREE.MeshStandardMaterial({ color: 0x9bafd1, transparent: true, opacity: .16, depthWrite: false }));
    divider.position.set(0, 1.42, .26);
    counter.add(divider);
    for (const x of [-1, 1]) box(0x2a2a37, .047, .5, .055, x, 1.42, .26);
    box(neon, 1.99, .023, .042, 0, 1.675, .26, true);
    if (level === 1) {
      box(0x754954, .27, .047, .2, .03, 1.052, .39);
      box(0xe2d4bb, .24, .014, .18, .03, 1.079, .39);
    }
    if (level >= 2) {
      box(0x343849, .26, .15, .29, .6, 1.11, -.23);
      box(0xf1e6d3, .14, .012, .13, .6, 1.19, -.17);
    }
    if (level >= 3) {
      box(0x282735, .09, .15, .08, .2, 1.11, -.02);
      box(0x272738, .34, .22, .055, .2, 1.29, -.02);
      box(neon, .28, .16, .008, .2, 1.29, .01, true);
    }
    if (level === 4) {
      box(0x282735, .17, .24, .17, -.75, 1.15, .39);
      box(neon, .12, .035, .015, -.75, 1.23, .48, true);
    }
    batchFixtures(counter);
    // Local coordinates face the operator, including on rotated counters.
    const screen = new THREE.Group();
    screen.name = 'Check-in touchscreen';
    screen.position.set(-.42, 1.32, -.105);
    screen.rotation.y = Math.PI;
    screen.scale.x = .39 + level * .045;
    screen.visible = false;
    counter.add(screen);
    const tile = (color: number, w: number, h: number, x: number, y: number, z: number) => {
      const part = new THREE.Mesh(new THREE.BoxGeometry(w, h, .001), new THREE.MeshBasicMaterial({ color }));
      part.position.set(x, y, z);
      screen.add(part);
      return part;
    };
    tile(0x101c38, 1, .23, 0, 0, 0);
    tile(0x304977, .9, .09, 0, .05, .002).name = 'guest';
    tile(0x58eaff, .14, .026, -.28, .066, .004);
    tile(0x58eaff, .24, .023, -.28, .032, .004);
    tile(0xffffff, .43, .01, .13, .062, .004);
    tile(0xbadfff, .31, .008, .07, .036, .004);
    tile(0x304977, .9, .072, 0, -.055, .002).name = 'confirm';
    tile(0xffffff, .045, .027, -.043, -.062, .004).rotation.z = .68;
    tile(0xffffff, .045, .049, .031, -.054, .004).rotation.z = -.68;
    return counter;
  }

  unloadVisual(): void {
    this.group.clear();
    this.selectionRing = this.mesh = this.queueMarkings = undefined;
  }

  public build(): void {
    this.mesh = this.createCounter(this.currentTier.level);
    this.group.add(this.mesh);
    this.addQueueMarkings();

    // Selection highlight ring around reception table
    const ringGeo = new THREE.RingGeometry(.76, .85, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0
    });
    this.selectionRing = new THREE.Mesh(ringGeo, ringMat);
    this.selectionRing.position.y = 0.02;
    this.selectionRing.visible = this.isSelected;
    this.group.add(this.selectionRing);
  }

  private addQueueMarkings(): void {
    if (this.queueMarkings) {
      this.queueMarkings.traverse((entry) => {
        if (entry instanceof THREE.Mesh) {
          entry.geometry.dispose();
          (entry.material as THREE.Material).dispose();
        }
      });
      this.group.remove(this.queueMarkings);
    }
    const marks = new THREE.Group();
    marks.name = 'Reception queue markings';
    this.queueMarkings = marks;
    const level = this.currentTier.level;
    for (let index = 0; index < 3; index++) {
      const mark = new THREE.Mesh(new THREE.RingGeometry(.21, .23 + level * .012, 28),
        new THREE.MeshBasicMaterial({ color: [0xc3be9b, 0x81d0d1, 0x68efbd, 0xdf9cff][level - 1],
          transparent: true, opacity: .68, depthWrite: false }));
      mark.position.set(0, .022, RECEPTION_GUEST_Z + index * RECEPTION_QUEUE_SPACING);
      mark.rotation.x = -Math.PI / 2;
      marks.add(mark);
    }
    this.group.add(marks);
  }

  public setSelected(selected: boolean) {
    this.isSelected = selected;
    if (this.selectionRing) {
      const mat = this.selectionRing.material as THREE.MeshBasicMaterial;
      this.selectionRing.visible = selected;
      mat.opacity = selected ? 0.9 : 0.0;
    }
  }

  public async upgrade(nextTier: ReceptionTier, beforeCommit: () => boolean = () => true, max = false): Promise<void> {
    if (this.isUpgrading || !this.group.visible || nextTier.level !== (max ? RECEPTION_TIERS.length : this.currentTier.level + 1)) throw new Error('This upgrade is no longer available.');
    this.isUpgrading = true;
    try {
      const model = this.createCounter(nextTier.level);
      try {
        if (!beforeCommit()) throw new Error('Not enough cash.');
      } catch (error) {
        this.disposeCounter(model);
        throw error;
      }
      if (this.mesh) this.disposeCounter(this.mesh);
      this.currentTier = nextTier;
      this.mesh = model;
      this.group.add(model);
      this.addQueueMarkings();
    } finally { this.isUpgrading = false; }
  }

  private disposeCounter(counter: THREE.Group): void {
    counter.removeFromParent();
    counter.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.geometry.dispose();
      const material = child.material as THREE.MeshBasicMaterial | THREE.MeshStandardMaterial;
      material.map?.dispose();
      material.dispose();
    });
  }

  public getStaffPosition(): THREE.Vector3 {
    const local = new THREE.Vector3(0, 0, RECEPTION_STAFF_Z);
    local.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.group.rotation.y);
    return this.group.position.clone().add(local);
  }

  public getCustomerQueuePosition(queueIndex: number = 0): THREE.Vector3 {
    const local = new THREE.Vector3(0, 0, RECEPTION_GUEST_Z + queueIndex * RECEPTION_QUEUE_SPACING);
    local.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.group.rotation.y);
    return this.group.position.clone().add(local);
  }
}

