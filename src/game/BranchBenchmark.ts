import type * as THREE from 'three';
import type { Customer } from '../entities/Customer.ts';
import type { PlacementSystem } from '../systems/PlacementSystem.ts';
import { renderProbe } from './PerformanceProbe.ts';

export const phases = ['Full zone', '1 · Lounge', '2 · Arena', 'Full zone repeat'] as const;
export type Branch = 'lounge' | 'arena';
type Equipment = Pick<PlacementSystem, 'stations' | 'facilities' | 'receptionDesks'>;
type Guest = Pick<Customer, 'group' | 'id' | 'assignedStation' | 'facility'>;
type Root = THREE.Object3D;

export function guestBranch(guest: Guest): Branch {
  if (guest.facility?.sport) return 'arena';
  if (guest.facility?.type === 'vr') return 'lounge';
  if (guest.assignedStation) return guest.assignedStation.premium ? 'arena' : 'lounge';
  // Split unassigned and shared-service guests consistently without touching game RNG.
  let hash = 0;
  for (let i = 0; i < guest.id.length; i++) hash = (31 * hash + guest.id.charCodeAt(i)) | 0;
  return hash & 1 ? 'lounge' : 'arena';
}

type Totals = { calls: number; triangles: number };
export type Breakdown = Map<string, Totals>;

export function drawCategory(object: Root, labels: ReadonlyMap<Root, string>): string {
  for (let node: Root | null = object; node; node = node.parent) {
    const label = labels.get(node) ?? node.userData.benchmarkCategory;
    if (label) return label;
    if (node.name === 'Station overview') return 'PCs';
    if (node.name === 'Guest batch') return 'Guests';
    if (node.name === 'Recreation controls') return 'Recreation controls';
  }
  return 'Other scene';
}

// Instrument one settling frame only. Count actual submissions after LOD,
// instancing, material groups and camera culling, including multi-pass draws.
export function profileDraw(renderer: THREE.WebGLRenderer, labels: Map<Root, string>, draw: () => void): Breakdown {
  const totals: Breakdown = new Map();
  const original = renderer.renderBufferDirect;
  renderer.renderBufferDirect = function (...args) {
    const stats = renderer.info.render;
    const calls = stats.calls, triangles = stats.triangles;
    original.apply(renderer, args);
    if (stats.calls === calls) return;
    const name = drawCategory(args[4], labels);
    const bucket = totals.get(name) ?? { calls: 0, triangles: 0 };
    bucket.calls += stats.calls - calls;
    bucket.triangles += stats.triangles - triangles;
    totals.set(name, bucket);
  };
  try { draw(); } finally { renderer.renderBufferDirect = original; }
  return totals;
}

// A render-only prototype. Common rooms, scenery and the full simulation
// stay live. Only the diagnostic draw sees the reduced set of models.
export class BranchBenchmark {
  private readonly excluded = new Set<Root>();
  private readonly labels = new Map<Root, string>();
  private readonly hidden: Root[] = [];
  guests = 0;

  prepare(branch: Branch | undefined, equipment: Equipment, visitors: Iterable<Guest>,
    arena: Root, glow: Root, exterior: Root, profile: boolean): void {
    this.clear();
    this.guests = 0;
    const add = (root: Root, category: string, owner?: Branch) => {
      if (profile) this.labels.set(root, category);
      if (branch && owner && owner !== branch) this.excluded.add(root);
    };
    add(arena, 'Tournament', 'arena');
    for (const pc of equipment.stations.values()) {
      add(pc.group, pc.premium?.kind ?? 'PCs', pc.premium ? 'arena' : 'lounge');
    }
    for (const item of equipment.facilities.values()) {
      add(item.group, item.sport?.kind ?? item.type, item.sport ? 'arena' : item.type === 'vr' ? 'lounge' : undefined);
    }
    if (profile) {
      add(glow, 'Equipment glow');
      add(exterior, 'Exterior');
      for (const desk of equipment.receptionDesks.values()) add(desk.group, 'Reception');
    }
    this.hidden.push(...this.excluded);
    for (const guest of visitors) {
      if (profile) this.labels.set(guest.group, 'Guests');
      if (branch && guestBranch(guest) !== branch) this.hidden.push(guest.group);
      else this.guests++;
    }
  }

  // Separate stable identities invalidate cached light batches once per transition.
  readonly filters = {
    lounge: (group: Root) => !this.excluded.has(group),
    arena: (group: Root) => !this.excluded.has(group),
  };

  clear(): void {
    this.excluded.clear();
    this.labels.clear();
    this.hidden.length = 0;
  }

  render(scene: THREE.Scene, renderer: THREE.WebGLRenderer, profile: boolean, draw: () => void): Breakdown | undefined {
    let result: Breakdown | undefined;
    renderProbe('branches', scene, this.hidden, () => {
      if (profile) result = profileDraw(renderer, this.labels, draw);
      else draw();
    });
    return result;
  }
}
