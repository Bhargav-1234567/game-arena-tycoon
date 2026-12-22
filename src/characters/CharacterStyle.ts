import * as THREE from 'three';
import { buildSquareCharacter } from './SquareCharacter.ts';

export type CharacterStyle = 'original' | 'square';
const key = 'gaming_zone_character_style_v1';

function preference(): CharacterStyle {
  try { return localStorage.getItem(key) === 'original' ? 'original' : 'square'; }
  catch { return 'square'; }
}
export let characterStyle = preference();

interface Outfit {
  original: THREE.SkinnedMesh[];
  square?: ReturnType<typeof buildSquareCharacter>;
  finalize?: () => void;
}
const outfits = new WeakMap<THREE.Group, Outfit>();

export function squareOutfit(group: THREE.Group) {
  for (const child of group.children) {
    if (!(child instanceof THREE.Group)) continue;
    const skin = outfits.get(child)?.square;
    if (skin?.parent === child) return skin;
  }
  return undefined;
}

function show(model: THREE.Group, outfit: Outfit, style: CharacterStyle): void {
  if (style === 'square' && !outfit.square) {
    const parts: THREE.SkinnedMesh[] = [];
    model.traverse(node => {
      if (!(node instanceof THREE.SkinnedMesh)) return;
      for (let part: THREE.Object3D | null = node; part && part !== model; part = part.parent) {
        if (!part.visible) return;
      }
      parts.push(node);
    });
    if (!parts.length) return;
    outfit.square = buildSquareCharacter(model, parts[0].skeleton);
    outfit.original = parts;
    for (const part of parts) part.visible = false;
    model.add(outfit.square);
  } else if (style === 'original') {
    if (outfit.square) {
      outfit.square.removeFromParent();
      outfit.square.geometry.dispose();
      outfit.square.material.dispose();
      outfit.square = undefined;
      for (const part of outfit.original) part.visible = true;
      outfit.original = [];
    }
    // Square spawns skip the expensive original geometry merge until needed.
    outfit.finalize?.();
    outfit.finalize = undefined;
  }
}

export function attachCharacterStyle(model: THREE.Group, finalize?: () => void): void {
  const outfit: Outfit = { original: [], finalize };
  outfits.set(model, outfit);
  show(model, outfit, characterStyle);
}

// Restore the authored modules before editing wardrobe visibility in the studio.
export function releaseCharacterStyle(model: THREE.Group): void {
  const outfit = outfits.get(model);
  if (outfit) show(model, outfit, 'original');
  outfits.delete(model);
}

export function setCharacterStyle(scene: THREE.Object3D, style: CharacterStyle): void {
  const models: THREE.Group[] = [];
  scene.traverse(node => {
    if (node instanceof THREE.Group && outfits.has(node)) models.push(node);
  });
  for (const model of models) show(model, outfits.get(model)!, style);
  characterStyle = style;
  try { localStorage.setItem(key, style); } catch { /* Session-only preference. */ }
}
