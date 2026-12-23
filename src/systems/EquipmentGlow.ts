import * as THREE from 'three';
import type { PlacementSystem } from './PlacementSystem.ts';
import { EQUIPMENT_LIGHTING as LIGHTING } from '../data/EquipmentLighting.ts';

// Both glows are radial. Bake their original falloff against squared radius
// into a single 4 KB linear lookup, with two bytes per curve. Tint, power,
// footprint and the day/night strength continue to come from the live scene.
export function bakeGlowProfiles(): THREE.DataTexture {
  const data = new Uint8Array(1024 * 4);
  for (let i = 0; i < 1024; i++) {
    for (const k of [3.4, 4.5]) {
      const value = 255 * (Math.exp(-k * i / 1023) - Math.exp(-k));
      const offset = i * 4 + (k === 3.4 ? 0 : 2);
      data[offset] = Math.floor(value);
      data[offset + 1] = Math.round((value - data[offset]) * 255);
    }
  }
  const texture = new THREE.DataTexture(data, 1024, 1);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const profiles = bakeGlowProfiles();
const lookup = `
  uniform sampler2D glowProfiles;
  vec4 glowAt(vec2 p) {
    float u = (min(dot(p,p), 1.0) * 1023.0 + 0.5) / 1024.0;
    return texture2D(glowProfiles, vec2(u, 0.5));
  }`;

interface LightingArea { kind: 'office' | 'tournament'; group: THREE.Group; }

// One draw for all powered screens and LEDs, with no per-machine point lights.
export class EquipmentGlow {
  private readonly floorMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { glowProfiles: { value: profiles }, strength: { value: .4 } },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vGlowColor;
      void main() {
        vUv = uv;
        vGlowColor = instanceColor;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      ${lookup}
      uniform float strength;
      varying vec2 vUv;
      varying vec3 vGlowColor;
      void main() {
        vec2 p = (vUv - .5) * 2.0;
        float falloff = dot(glowAt(p).rg, vec2(1.0, 1.0 / 255.0));
        gl_FragColor = vec4(vGlowColor, falloff * strength);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  private readonly floorPlane = new THREE.PlaneGeometry(1, 1);
  readonly group = new THREE.Group();
  private readonly fittings = new THREE.Group();
  private readonly fixtureBox = new THREE.BoxGeometry(1, 1, 1);
  private readonly fixtureBody = new THREE.MeshStandardMaterial({ color: 0x283846, metalness: .35, roughness: .5 });
  private readonly fixtureEmitter = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  private areas: LightingArea[] = [];
  unloadVisual(): void {
    this.elapsed = 0;
    this.floor?.removeFromParent();
    this.floor = undefined;
    this.fittings.clear();
    this.points.geometry.dispose();
    this.points.geometry = new THREE.BufferGeometry();
    this.signature = '';
  }

  setAreas(areas: LightingArea[]): void { this.areas = areas; this.signature = ''; }
  private floor?: THREE.InstancedMesh;
  private readonly material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { glowProfiles: { value: profiles }, viewportHeight: { value: 1 }, strength: { value: .2 } },
    vertexShader: `
      attribute vec3 glowColor;
      attribute float glowSize;
      uniform float viewportHeight;
      varying vec3 vGlowColor;
      void main() {
        vGlowColor = glowColor;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(glowSize * projectionMatrix[1][1] * viewportHeight * .5 / max(gl_Position.w, .01), 1.0, 128.0);
      }`,
    fragmentShader: `
      ${lookup}
      uniform float strength;
      varying vec3 vGlowColor;
      void main() {
        vec2 p = (gl_PointCoord - .5) * 2.0;
        float alpha = dot(glowAt(p).ba, vec2(1.0, 1.0 / 255.0));
        gl_FragColor = vec4(vGlowColor, alpha * strength);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  readonly points = new THREE.Points(new THREE.BufferGeometry(), this.material);
  private elapsed = 0;
  private signature = '';
  private readonly viewport = new THREE.Vector2();

  constructor() {
    this.points.name = 'Powered equipment glow';
    this.group.name = 'Equipment light spill and underglow';
    this.group.add(this.points);
    this.group.add(this.fittings);
    this.points.onBeforeRender = renderer => {
      this.material.uniforms.viewportHeight.value = renderer.getDrawingBufferSize(this.viewport).y;
    };
  }

  private drawFilter?: (group: THREE.Group) => boolean;

  update(delta: number, placement: PlacementSystem, period: 'day' | 'evening' | 'night',
    include?: (group: THREE.Group) => boolean): void {
    if (this.drawFilter !== include) {
      this.drawFilter = include;
      this.elapsed = 0;
      this.signature = '';
    }
    this.material.uniforms.strength.value = LIGHTING.period[period].sources * LIGHTING.intensity;
    this.floorMaterial.uniforms.strength.value = LIGHTING.period[period].underglow * LIGHTING.intensity;
    this.elapsed -= delta;
    if (this.elapsed > 0) return;
    this.elapsed = 1;
    const all = [...placement.stations.values(), ...placement.facilities.values()];
    const items = include ? all.filter(item => include(item.group)) : all;
    const areas = include ? this.areas.filter(area => include(area.group)) : this.areas;
    const signature = JSON.stringify(LIGHTING) + '/' + areas.map(a =>
      [a.kind, a.group.visible, a.group.position.toArray(), a.group.children.length,
        a.group.children[0]?.children.length].join(':')).join('/') + '/' + placement.layoutRevision + '/' + items.map(item =>
      [item.id, item.powerAvailable, item.group.visible, item.group.children.length,
        'currentPC' in item ? item.currentPC.level + ':' + item.currentMonitor.level : item.currentTier.level].join(':')).join('/');
    if (signature === this.signature) return;
    this.signature = signature;
    const positions: number[] = [], colors: number[] = [], sizes: number[] = [];
    const p = new THREE.Vector3(), scale = new THREE.Vector3();
    const bases = items.filter(item => item.powerAvailable && item.group.visible);
    if (this.floor) { this.floor.dispose(); this.floor.removeFromParent(); }
    this.floor = undefined;
    const transform = new THREE.Object3D(), tint = new THREE.Color();
    const pools: { matrix: THREE.Matrix4; color: number }[] = [];
    const solidParts: THREE.Matrix4[] = [], litParts: { matrix: THREE.Matrix4; color: number }[] = [];
    const addPool = (center: THREE.Vector3, width: number, depth: number, angle: number, color: number, y = .028) => {
      transform.position.set(center.x, y, center.z);
      transform.rotation.set(-Math.PI / 2, 0, -angle);
      transform.scale.set(width * LIGHTING.spread, depth * LIGHTING.spread, 1);
      transform.updateMatrix();
      pools.push({ matrix: transform.matrix.clone(), color: LIGHTING.color ?? color });
    };
    const fitting = (parent: THREE.Group, x: number, y: number, z: number,
      width: number, height: number, depth: number, color?: number) => {
      transform.position.set(x, y, z);
      transform.rotation.set(0, 0, 0);
      transform.scale.set(width, height, depth);
      transform.updateMatrix();
      parent.updateWorldMatrix(true, false);
      const matrix = parent.matrixWorld.clone().multiply(transform.matrix);
      if (color === undefined) solidParts.push(matrix);
      else {
        litParts.push({ matrix, color: LIGHTING.color ?? color });
        p.set(x, y, z); parent.localToWorld(p);
        positions.push(p.x, p.y, p.z);
        tint.setHex(LIGHTING.color ?? color);
        colors.push(tint.r, tint.g, tint.b);
        sizes.push(Math.max(.35, width * 1.7));
      }
    };
    bases.forEach(item => {
      item.group.updateWorldMatrix(true, false);
      item.group.getWorldPosition(p);
      const facility = 'layout' in item;
      const width = facility ? item.layout.halfWidth * 2 + 1 : 2.4;
      const depth = facility ? item.layout.halfDepth * 2 + 1 : 1.9;
      const palette = LIGHTING.colors;
      const color = !facility ? item.premium?.kind === 'stream' ? palette.stream :
        item.premium?.kind === 'console' ? palette.console : palette.pc :
        item.type === 'vr' ? palette.vr : item.sport ? palette.recreation :
        item.type === 'sofa' ? palette.seating : palette.vending;
      if (facility && item.type === 'sofa') {
        // Reading/stereo booths already contain a lamp. Light that shade.
        const x = (item.currentTier.level === 4 ? -1 : 1) * (item.layout.halfWidth - .18);
        const seat = item.layout.seat!;
        const y = seat[1] + .83, z = seat[2];
        if (!item.chillSeat || item.currentTier.level < 2) {
          fitting(item.group, x, .04, z, .28, .06, .25);
          fitting(item.group, x, y / 2, z, .035, y, .035);
          fitting(item.group, x, y, z, .3, .16, .27, palette.seating);
        } else fitting(item.group, x, y, z, .245, .13, .215, palette.seating);
        item.group.localToWorld(p.set(x, 0, z));
        addPool(p, 2, 2, item.group.rotation.y, palette.seating);
      } else {
        addPool(p, width, depth, item.group.rotation.y, color);
        if (facility && item.type === 'arcade') {
          const bounds = new THREE.Box3().setFromObject(item.group);
          if (!Number.isFinite(bounds.max.y)) return;
          const y = bounds.max.y - item.group.position.y - .16;
          const z = item.layout.halfDepth + .025;
          fitting(item.group, 0, y, z, Math.min(width - .8, 1.4), .11, .14);
          fitting(item.group, 0, y - .035, z + .035, Math.min(width - .9, 1.3), .05, .16, palette.arcade);
          item.group.localToWorld(p.set(0, 0, z + .25));
          addPool(p, width, 1.4, item.group.rotation.y, palette.arcade);
        }
      }
    });
    for (const area of areas) {
      if (!area.group.visible || !area.group.children.length) continue;
      if (area.kind === 'office') {
        const bounds = new THREE.Box3().setFromObject(area.group);
        const mid = area.group.userData.deskCenter ?? bounds.getCenter(new THREE.Vector3()).x - area.group.position.x;
        const x = mid + .95, z = 5.42, color = LIGHTING.colors.office;
        fitting(area.group, x, .96, z, .3, .04, .25);
        fitting(area.group, x, 1.3, z, .035, .68, .035);
        fitting(area.group, x - .16, 1.64, z, .4, .13, .27, color);
        area.group.localToWorld(p.set(mid, 0, 5.55));
        addPool(p, 4.5, 4, area.group.rotation.y, color, .05);
      } else {
        const color = LIGHTING.colors.tournament;
        for (const side of [-1, 1]) {
          fitting(area.group, side * 5.8, .23, -3.8, .35, .14, .35);
          fitting(area.group, side * 5.8, .65, -3.8, .045, .8, .045);
          fitting(area.group, side * 5.8, 1.05, -3.8, .38, .22, .28, color);
          area.group.localToWorld(p.set(side * 3.4, 0, -2));
          addPool(p, 5.5, 4, 0, color, .185);
          area.group.localToWorld(p.set(side * 3, 0, 2.5));
          addPool(p, 4.5, 2.7, 0, color, .445);
        }
        // Broadcast desk lamp is independent of the competitors' equipment.
        const stage = new THREE.Box3().setFromObject(area.group.children[0]);
        const right = stage.max.x - area.group.position.x - 2;
        fitting(area.group, right, .53, 1.5, .3, .08, .3);
        fitting(area.group, right, .94, 1.5, .035, .82, .035);
        fitting(area.group, right, 1.38, 1.5, .5, .07, .17, color);
        area.group.localToWorld(p.set(right, 0, 1.3));
        addPool(p, 4, 3, 0, color, .49);
      }
    }
    this.floor = new THREE.InstancedMesh(this.floorPlane, this.floorMaterial, pools.length);
    this.floor.visible = pools.length > 0;
    pools.forEach((pool, i) => {
      this.floor!.setMatrixAt(i, pool.matrix);
      this.floor!.setColorAt(i, tint.setHex(pool.color));
    });
    this.floor.computeBoundingSphere();
    this.group.add(this.floor);
    for (const child of this.fittings.children) if (child instanceof THREE.InstancedMesh) child.dispose();
    this.fittings.clear();
    for (const [mat, parts] of [[this.fixtureBody, solidParts.map(matrix => ({ matrix, color: 0xffffff }))],
      [this.fixtureEmitter, litParts]] as const) {
      const mesh = new THREE.InstancedMesh(this.fixtureBox, mat, parts.length);
      mesh.visible = parts.length > 0;
      parts.forEach((part, i) => {
        mesh.setMatrixAt(i, part.matrix);
        mesh.setColorAt(i, tint.setHex(part.color));
      });
      mesh.computeBoundingSphere();
      this.fittings.add(mesh);
    }
    for (const item of items) {
      if (!item.powerAvailable || !item.group.visible) continue;
      item.group.updateWorldMatrix(true, true);
      const candidates: { mesh: THREE.Mesh; radius: number; color: THREE.Color }[] = [];
      item.group.traverseVisible(node => {
        if (!(node instanceof THREE.Mesh) || !(node.material instanceof THREE.MeshBasicMaterial) ||
            node.material.transparent || node.material.map || node.material.color.getHSL({ h: 0, s: 0, l: 0 }).l < .25) return;
        if (!node.geometry.boundingSphere) node.geometry.computeBoundingSphere();
        const sphere = node.geometry.boundingSphere;
        if (!sphere || sphere.radius < .025 || sphere.radius > .65) return;
        candidates.push({ mesh: node, radius: sphere.radius, color: node.material.color });
      });
      for (const candidate of candidates.sort((a, b) => b.radius - a.radius).slice(0, 6)) {
        const { mesh, radius, color } = candidate;
        p.copy(mesh.geometry.boundingSphere!.center);
        mesh.localToWorld(p);
        if (p.y < .35) continue;
        mesh.getWorldScale(scale);
        positions.push(p.x, p.y, p.z);
        const glow = LIGHTING.color === null ? color : tint.setHex(LIGHTING.color);
        colors.push(glow.r, glow.g, glow.b);
        sizes.push(Math.min(1.15, Math.max(.16, radius * 3 * Math.max(scale.x, scale.y, scale.z))));
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('glowColor', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('glowSize', new THREE.Float32BufferAttribute(sizes, 1));
    geometry.computeBoundingSphere();
    this.points.geometry.dispose();
    this.points.geometry = geometry;
  }
}
