import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { appliance, isAppliance } from './KitchenModels.ts';
import { counterYaw, frameAppliance } from './CounterPlacement.ts';
import type { StationId } from './catalog.ts';

// One shared WebGL context. Reuse the rendered views across counter DOM updates.
export class ApplianceView {
  private readonly renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(16, 1, .1, 12);
  private readonly reflections: THREE.WebGLRenderTarget;
  private readonly cache = new Map<StationId, {
    count: number; yaw: number; canvas: HTMLCanvasElement; slots: { x: number; y: number }[];
  }>();

  constructor() {
    this.renderer.setSize(512, 512, false);
    const room = new RoomEnvironment();
    const generator = new THREE.PMREMGenerator(this.renderer);
    this.reflections = generator.fromScene(room, .04);
    this.scene.environment = this.reflections.texture;
    room.dispose();
    generator.dispose();
    const key = new THREE.DirectionalLight(0xffebd4, 2.1);
    key.position.set(-3, 5, 4);
    this.scene.add(key, new THREE.HemisphereLight(0xfffaff, 0xb47a54, .75));
  }

  private draw(id: StationId, count: number, yaw: number) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    canvas.className = 'cr-model';
    canvas.setAttribute('aria-hidden', 'true');
    const ctx = canvas.getContext('2d');
    if (!ctx || this.renderer.getContext().isContextLost()) throw new Error('Counter renderer unavailable');
    const model = appliance(id, count);
    const slots = frameAppliance(this.camera, model, id, count, yaw);
    this.scene.add(model);
    try {
      this.renderer.render(this.scene, this.camera);
      ctx.drawImage(this.renderer.domElement, 0, 0);
    } finally {
      model.removeFromParent();
      for (const mesh of model.children) {
        if (mesh instanceof THREE.Mesh) {
          mesh.geometry.dispose();
          mesh.material.dispose();
        }
      }
    }
    return { count, yaw, canvas, slots };
  }

  mount(counter: HTMLElement, capacity: (id: StationId) => number) {
    const visible = new Set<StationId>();
    const row = [...counter.querySelectorAll<HTMLElement>('.cr-back-line > .cr-machine')];
    for (const host of counter.querySelectorAll<HTMLElement>('[data-machine], [data-cook-ing="ice"], [data-action="cr-warm"]')) {
      const id = (host.dataset.machine ?? (host.dataset.cookIng ? 'ice_dispenser' : 'warmer')) as StationId;
      if (!isAppliance(id)) continue;
      const art = host.dataset.machine ? host.querySelector('.cr-body > :first-child') : host.firstElementChild;
      if (!art) continue;
      visible.add(id);
      const count = capacity(id);
      const index = row.indexOf(host);
      const yaw = index < 0 ? 0 : counterYaw(index, row.length);
      let view = this.cache.get(id);
      if (!view || view.count !== count || view.yaw !== yaw) {
        view = this.draw(id, count, yaw);
        this.cache.set(id, view);
      }
      art.replaceWith(view.canvas);
      const { slots } = view;
      host.querySelectorAll<HTMLElement>('.cr-position').forEach((button, i) => {
        const { x, y } = slots[i];
        const left = i ? (slots[i - 1].x + x) / 2 : 0;
        const right = i + 1 < count ? (slots[i + 1].x + x) / 2 : 100;
        button.dataset.slotStart = left + '%';
        button.dataset.slotWidth = (right - left) + '%';
        button.dataset.dishX = (100 * (x - left) / (right - left)) + '%';
        button.dataset.dishY = y + '%';
      });
    }
    for (const id of this.cache.keys()) if (!visible.has(id)) this.cache.delete(id);
  }

  dispose() {
    this.cache.clear();
    this.reflections.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
