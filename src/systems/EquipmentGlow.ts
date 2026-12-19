import * as THREE from 'three';
import type { PlacementSystem } from './PlacementSystem.ts';

// One draw for all powered screens and LEDs, with no per-machine point lights.
export class EquipmentGlow {
  private readonly floorMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { strength: { value: .4 } },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vGlowColor;
      void main() {
        vUv = uv;
        vGlowColor = instanceColor;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float strength;
      varying vec2 vUv;
      varying vec3 vGlowColor;
      void main() {
        vec2 p = (vUv - .5) * 2.0;
        float falloff = max(0.0, exp(-3.4 * dot(p,p)) - exp(-3.4));
        gl_FragColor = vec4(vGlowColor, falloff * strength);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  private readonly floorPlane = new THREE.PlaneGeometry(1, 1);
  readonly group = new THREE.Group();
  private floor?: THREE.InstancedMesh;
  private readonly material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { viewportHeight: { value: 1 }, strength: { value: .2 } },
    vertexShader: `
      attribute vec3 glowColor;
      attribute float glowSize;
      uniform float viewportHeight;
      varying vec3 vGlowColor;
      void main() {
        vGlowColor = glowColor;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(glowSize * projectionMatrix[1][1] * viewportHeight * .5, 1.0, 128.0);
      }`,
    fragmentShader: `
      uniform float strength;
      varying vec3 vGlowColor;
      void main() {
        vec2 p = (gl_PointCoord - .5) * 2.0;
        float alpha = max(0.0, exp(-4.5 * dot(p, p)) - exp(-4.5));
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
    this.points.onBeforeRender = renderer => {
      this.material.uniforms.viewportHeight.value = renderer.getDrawingBufferSize(this.viewport).y;
    };
  }

  update(delta: number, placement: PlacementSystem, period: 'day' | 'evening' | 'night'): void {
    this.material.uniforms.strength.value = period === 'day' ? .03 : period === 'evening' ? .13 : .22;
    this.floorMaterial.uniforms.strength.value = period === 'day' ? .035 : period === 'evening' ? .35 : .55;
    this.elapsed -= delta;
    if (this.elapsed > 0) return;
    this.elapsed = 1;
    const items = [...placement.stations.values(), ...placement.facilities.values()];
    const signature = placement.layoutRevision + '/' + items.map(item =>
      [item.id, item.powerAvailable, item.group.visible, item.group.children.length,
        'currentPC' in item ? item.currentPC.level + ':' + item.currentMonitor.level : item.currentTier.level].join(':')).join('/');
    if (signature === this.signature) return;
    this.signature = signature;
    const positions: number[] = [], colors: number[] = [], sizes: number[] = [];
    const p = new THREE.Vector3(), scale = new THREE.Vector3();
    const bases = items.filter(item => item.powerAvailable && item.group.visible &&
      !('type' in item && item.type === 'sofa'));
    if (this.floor) { this.floor.dispose(); this.floor.removeFromParent(); }
    this.floor = new THREE.InstancedMesh(this.floorPlane, this.floorMaterial, bases.length);
    this.floor.visible = bases.length > 0;
    const transform = new THREE.Object3D(), tint = new THREE.Color();
    bases.forEach((item, index) => {
      item.group.updateWorldMatrix(true, false);
      item.group.getWorldPosition(p);
      transform.position.set(p.x, .028, p.z);
      transform.rotation.set(-Math.PI / 2, 0, -item.group.rotation.y);
      const facility = 'layout' in item;
      const width = facility ? item.layout.halfWidth * 2 + 1 : 2.4;
      const depth = facility ? item.layout.halfDepth * 2 + 1 : 1.9;
      transform.scale.set(width, depth, 1);
      transform.updateMatrix();
      this.floor!.setMatrixAt(index, transform.matrix);
      tint.setHex(!facility ? item.premium?.kind === 'stream' ? 0x82dfff :
        item.premium?.kind === 'console' ? 0xc59aff : 0xffcf8f :
        item.type === 'vr' || item.sport ? 0x8bdfff : 0xffd3a0);
      this.floor!.setColorAt(index, tint);
    });
    this.floor.computeBoundingSphere();
    this.group.add(this.floor);
    for (const item of items) {
      if (!item.powerAvailable || !item.group.visible) continue;
      item.group.updateWorldMatrix(true, true);
      const candidates: { mesh: THREE.Mesh; radius: number; color: THREE.Color }[] = [];
      item.group.traverseVisible(node => {
        if (!(node instanceof THREE.Mesh) || !(node.material instanceof THREE.MeshBasicMaterial) ||
            node.material.transparent || node.material.map || node.material.color.getHSL({ h: 0, s: 0, l: 0 }).l < .25) return;
        node.geometry.computeBoundingSphere();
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
        colors.push(color.r, color.g, color.b);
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
