import * as THREE from 'three';
import { createChestMesh } from '../entities/ChestMesh.ts';
import type { ChestKind } from '../data/PremiumStore.ts';
import { arcadeIcon } from './ArcadeArt.ts';

const previews = new Map<string, string>();
let renderer: THREE.WebGLRenderer | undefined;
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-2.5, 2.5, 1.9, -1.9, .1, 30);
camera.position.set(3.8, 4.1, 9);
const key = new THREE.DirectionalLight(0xfff7eb, 2.5);
key.position.set(-4, 6, 5);
const rim = new THREE.DirectionalLight(0x99cdff, 2);
rim.position.set(4, 3, -3);
scene.add(new THREE.HemisphereLight(0xf1f7ff, 0xc8d2ff, 1.65), key, rim);

// All Store thumbnails and the animated reveal share one transparent renderer.
function prepare(kind: ChestKind, index: number) {
  renderer ??= new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setSize(400, 304, false);
  renderer.setClearColor(0, 0);
  const chest = createChestMesh(kind, index);
  scene.add(chest.root);
  const draw = (opening: number) => {
    chest.hinge.rotation.x = -opening * 1.85;
    camera.lookAt(0, .03 + opening * .72, 0);
    camera.zoom = 1.04 - opening * .23;
    camera.updateProjectionMatrix();
    renderer!.render(scene, camera);
  };
  const dispose = () => {
    scene.remove(chest.root);
    chest.dispose();
  };
  return { chest, draw, dispose, canvas: renderer.domElement };
}

export function chestArtwork(kind: ChestKind, index: number): string {
  const id = kind + '-' + index;
  let image = previews.get(id);
  if (!image && typeof document !== 'undefined') {
    try {
      const preview = prepare(kind, index);
      try {
        preview.draw(0);
        image = preview.canvas.toDataURL('image/png');
        previews.set(id, image);
      } finally {
        preview.dispose();
      }
    } catch {
      // The Store still works on devices that cannot create a second WebGL context.
      return arcadeIcon('chests');
    }
  }
  return image ? '<img class="chest-preview" src="' + image + '" alt="">' : arcadeIcon('chests');
}

export function playChestOpening(stage: HTMLElement, kind: ChestKind, index: number): () => void {
  const preview = prepare(kind, index);
  stage.prepend(preview.canvas);
  const start = performance.now();
  let frame = 0;
  const animate = (now: number) => {
    const elapsed = Math.max(0, now - start);
    const progress = Math.min(1, Math.max(0, (elapsed - 230) / 570));
    preview.chest.root.rotation.z = Math.sin(elapsed / 34) * .045 * Math.max(0, 1 - elapsed / 300);
    preview.draw(1 - (1 - progress) ** 3);
    if (progress < 1) frame = requestAnimationFrame(animate);
  };
  animate(start);
  return () => {
    cancelAnimationFrame(frame);
    preview.canvas.remove();
    preview.dispose();
  };
}
