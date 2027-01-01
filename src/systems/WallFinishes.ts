import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { LoungeDesign } from '../data/LoungeDesign.ts';
import { loungeArtwork } from '../services/LoungeArtwork.ts';
import { StaticPalette } from '../services/StaticBatch.ts';
import { drawPoster, drawWallPanel, POSTER_COUNT, wallPalette } from './LoungeFixtures.ts';

export interface WallRun {
  alongX: boolean;
  fixed: number;
  start: number;
  end: number;
  depth: number;
  faces: readonly number[];
  lower?: 'solid' | 'glass' | 'existing';
  openings?: readonly [number, number][];
}

// Split long facades at perpendicular partitions so frames never span two rooms.
function sections(run: WallRun, runs: WallRun[]) {
  const cuts = [run.start, run.end];
  for (const other of runs) {
    if (other.alongX === run.alongX || other.fixed <= run.start || other.fixed >= run.end) continue;
    if (run.fixed >= other.start - .2 && run.fixed <= other.end + .2) cuts.push(other.fixed);
  }
  return cuts.sort((a, b) => a - b);
}

/** Finish public wall faces while preserving glazing and existing feature walls. */
export function buildWallFinishes(runs: WallRun[], design: LoungeDesign): THREE.Group {
  const { walls = 1, lighting = 1, decor = 1 } = design;
  const group = new THREE.Group();
  group.name = 'Game Zone wall finishes';
  const palette = wallPalette(design);
  const panel = new THREE.MeshStandardMaterial({ color: [0x394761, 0x376077, 0x253951, 0x382b39, 0x2f2054][walls - 1] });
  const frame = new THREE.MeshStandardMaterial({ color: 0x172037 });
  const neon = new THREE.MeshBasicMaterial({ color: 0xc280ff });
  const light = new THREE.MeshBasicMaterial({ color: lighting >= 4 ? 0x6ff5ff : 0xffe6b4 });
  const posters = new Map<number, THREE.PlaneGeometry[]>();
  let bay = 0, posterIndex = 0;
  for (const run of runs) {
    // Interior dividers behind the service entrances do not interrupt the public fascia.
    const cuts = run.openings ? [run.start, run.end] : sections(run, runs);
    for (let i = 1; i < cuts.length; i++) {
      const length = cuts[i] - cuts[i - 1] - .44;
      if (length < .42) continue;
      const count = run.openings ? 1 : run.lower === 'solid' ? Math.ceil(length / 2) : Math.max(1, Math.round(length / 2.45));
      const width = length / count;
      for (const side of run.faces) for (let j = 0; j < count; j++, bay++) {
        const center = cuts[i - 1] + .22 + width * (j + .5);
        const point = (x: number, y: number, z: number) => {
          const normal = run.fixed + side * (run.depth / 2 + z);
          return run.alongX ? new THREE.Vector3(center + x, y, normal) : new THREE.Vector3(normal, y, center + x);
        };
        const box = (mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(run.alongX ? w : d, h, run.alongX ? d : w), mat);
          mesh.position.copy(point(x, y, z));
          group.add(mesh);
        };
        box(panel, width - .04, walls >= 3 ? 1.08 : .86, .04, 0, 3.24, .021);
        if (walls >= 2) box(frame, width - .04, .11, .05, 0, 2.77, .049);
        if (walls >= 5) box(neon, width - .09, .032, .026, 0, 2.77, .086);
        if (lighting >= 2) {
          const size = lighting >= 4 ? width - .08 : Math.min(width - .12, lighting === 3 ? 1.15 : .4);
          box(light, size, .045, .06, 0, 3.835, .055);
          if (lighting >= 5) box(neon, width - .08, .026, .045, 0, 3.91, .05);
        }
        if (run.openings) {
          // Lay out complete bays between the swept door edges, never a thin leftover strip.
          let start = run.start + .16;
          const fill = (end: number) => {
            const span = end - start;
            if (span < 1.12) return;
            const bays = Math.max(1, Math.round(span / 1.9));
            const spacing = span / bays;
            for (let k = 0; k < bays; k++) {
              const offset = start + spacing * (k + .5) - center;
              drawWallPanel(spacing, walls, palette, (mat, w, h, d, x, y, z) =>
                box(mat, w, h, d, offset + x, y, z));
            }
          };
          for (const [left, right] of run.openings) {
            fill(left);
            start = right;
          }
          fill(run.end - .16);
          continue;
        }
        if (run.lower === 'glass') {
          // Keep the kick plate flush behind the moving door leaves.
          box(panel, width - .04, .24, .006, 0, .295, .004);
          if (walls >= 5) box(neon, width - .09, .022, .006, 0, .405, .009);
        } else if (run.lower === 'solid') {
          drawWallPanel(width, walls, palette, box);
        }
        if (width < .85) continue;
        if (bay % (decor >= 2 ? 2 : 3) === 0) {
          const y = 3.27;
          if (decor >= 4) box(frame, .74, 1.04, .02, 0, y, .053);
          if (decor >= 5) box(light, .46, .025, .036, 0, y + .49, .079);
          box(decor >= 3 ? neon : frame, .64, .94, .048, 0, y, .071);
          const variant = posterIndex++ % POSTER_COUNT;
          const plane = new THREE.PlaneGeometry(.56, .86);
          plane.rotateY(run.alongX ? (side > 0 ? 0 : Math.PI) : side * Math.PI / 2);
          const at = point(0, y, .1);
          plane.translate(at.x, at.y, at.z);
          if (!posters.has(variant)) posters.set(variant, []);
          posters.get(variant)!.push(plane);
        }
      }
    }
  }
  new StaticPalette().batch(group);
  // Share one texture and draw call per poster design across the whole lounge.
  for (const [variant, planes] of posters) {
    const poster = loungeArtwork(.56, .86, (ctx, aspect) => drawPoster(ctx, aspect, variant));
    poster.geometry.dispose();
    poster.geometry = mergeGeometries(planes);
    for (const plane of planes) plane.dispose();
    group.add(poster);
  }
  return group;
}
