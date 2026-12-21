import * as THREE from 'three';

export const FACE_EXPRESSIONS = ['neutral', 'happy', 'excited', 'angry', 'sad', 'sleeping', 'surprised', 'thinking', 'worried', 'love_vip', 'minimal_clean', 'bold_cartoon', 'square_pixel'] as const;
export type FaceExpression = typeof FACE_EXPRESSIONS[number];
const images = new Map<FaceExpression, HTMLImageElement>();
const textures = new Map<string, THREE.CanvasTexture>();
// Fraction of the head UV occupied by the full expression image, including its transparent margins.
export const FACE_LAYOUT = { width: .36, height: .70, top: .245 } as const;
let loading: Promise<void> | undefined;

/** Load once for the whole crowd; appearance changes do not fetch or allocate each frame. */
export function prepareCharacterFaces(): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve();
  return loading ??= Promise.all(FACE_EXPRESSIONS.map(async expression => {
    const image = new Image(); image.src = `/assets/characters/faces/${expression}.png`;
    await image.decode(); images.set(expression, image);
  })).then(() => {}).catch(error => { loading = undefined; throw error; });
}

/** The cylindrical head UV seam is at the nose; wrap the illustration across that seam. */
export function applyCharacterFace(model: THREE.Group, expression: FaceExpression = 'happy'): void {
  if (!FACE_EXPRESSIONS.includes(expression)) throw new Error('Unsupported facial expression.');
  model.userData.faceExpression = expression;
  if (typeof document === 'undefined' || !images.has(expression)) return;
  model.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      if (!(material instanceof THREE.MeshStandardMaterial) || material.name !== 'Face') continue;
      // Store the original linear skin colour before switching the material to a baked map.
      const skin = material.userData.faceSkin ??= material.color.getHexString();
      const key = `${skin}/${expression}`;
      let texture = textures.get(key);
      if (!texture) {
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512;
        const context = canvas.getContext('2d');
        if (!context) return;
        context.fillStyle = `#${skin}`; context.fillRect(0, 0, 512, 512);
        for (const left of [-FACE_LAYOUT.width / 2, 1 - FACE_LAYOUT.width / 2]) {
          context.drawImage(images.get(expression)!, left * 512, FACE_LAYOUT.top * 512, FACE_LAYOUT.width * 512, FACE_LAYOUT.height * 512);
        }
        texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = THREE.RepeatWrapping; texture.name = `Cartoon face ${key}`;
        textures.set(key, texture);
      }
      material.color.set(0xffffff); material.map = texture; material.roughness = .82; material.needsUpdate = true;
    }
  });
}

// The front of the square head has planar UVs. All other faces sample the
// white margin so one vertex-coloured material can draw the entire outfit.
export function squareFaceTexture(skin: number, expression: FaceExpression = 'happy'): THREE.CanvasTexture | null {
  const image = images.get(expression);
  if (!image) return null;
  const key = 'square/' + skin + '/' + expression;
  const cached = textures.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#' + skin.toString(16).padStart(6, '0');
  ctx.fillRect(10, 10, 236, 236);
  ctx.drawImage(image, 16, 39, 224, 191);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  textures.set(key, texture);
  return texture;
}
