import * as THREE from 'three';

export function buildNetworkEquipment(kind: 'network' | 'server', tier: number): THREE.Group {
  const model = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: kind === 'network' ? 0x233846 : 0x272938, metalness: .42, roughness: .55 });
  const face = new THREE.MeshStandardMaterial({ color: 0x111923, roughness: .7 });
  const indicator = new THREE.MeshBasicMaterial({ color: [0x65ffac, 0x56dbff, 0xffc36c, 0xbf9bff, 0x96faff][tier - 1] });
  const box = (material: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    model.add(mesh);
  };
  const depth = kind === 'server' ? .66 : .48;
  const width = .68 + tier * .07;
  const height = kind === 'server' ? .48 + tier * .30 : .58 + tier * .14;
  box(shell, 0, height / 2 + .07, 0, width, height, depth);
  box(face, 0, .04, 0, width + .1, .08, depth + .08);
  for (let bay = 0; bay < tier + 1; bay++) {
    const y = .16 + (height - .18) * (bay + .5) / (tier + 1);
    box(face, 0, y, depth / 2 + .01, width - .13, .095, .025);
    box(indicator, width * .3, y, depth / 2 + .026, .038, .022, .014);
    for (let port = 0; port < 4; port++) {
      box(shell, -.20 + port * .085, y, depth / 2 + .027, .052, .035, .02);
    }
  }
  if (kind === 'network' && tier <= 2) {
    for (const side of [-1, 1]) box(face, side * width * .39, height + .19, -.16, .035, .27, .035);
  }
  if (tier >= 4) box(indicator, 0, height + .075, .1, width * .7, .016, .035);
  return model;
}
