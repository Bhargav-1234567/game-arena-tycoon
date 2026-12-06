import * as THREE from 'three';

export function loungeArtwork(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(width, height);
  if (typeof document === 'undefined') return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ visible: false }));
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, side: THREE.DoubleSide
  }));
}

export function drawLoungeController(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = color;
  ctx.shadowBlur = 25;
  ctx.strokeStyle = color;
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-38, 46);
  ctx.bezierCurveTo(-115, 124, -150, 67, -111, -29);
  ctx.quadraticCurveTo(-96, -87, -43, -69);
  ctx.quadraticCurveTo(0, -53, 43, -69);
  ctx.quadraticCurveTo(96, -87, 111, -29);
  ctx.bezierCurveTo(150, 67, 115, 124, 38, 46);
  ctx.closePath();
  ctx.moveTo(-81, -14);
  ctx.lineTo(-39, -14);
  ctx.moveTo(-60, -35);
  ctx.lineTo(-60, 7);
  ctx.stroke();
  ctx.fillStyle = color;
  for (const [dx, dy] of [[61, -34], [82, -13], [61, 8], [40, -13]]) {
    ctx.beginPath();
    ctx.arc(dx, dy, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
