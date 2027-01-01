import { sideChanges, stickResponse, touchControls } from '../services/TouchControls.ts';
import { internet } from '../services/InternetConnection.ts';
import { SHOW_PROGRESS_BARS } from '../data/Presentation.ts';
import { ActivityBadges } from './ActivityBadges.ts';
import type { FirstPersonRooms } from '../systems/FirstPersonRooms.ts';
import type { Camera } from 'three';
import type { CustomerSystem } from '../systems/CustomerSystem.ts';

export class ReceptionUI {
  private root = document.createElement('div');
  private readonly badges = SHOW_PROGRESS_BARS ? new ActivityBadges(this.root) : undefined;
  private keys = new Set<string>();
  private joystick = { x: 0, y: 0 };
  private pointer?: number;

  constructor(parent: HTMLElement, system: CustomerSystem, enabled: () => boolean) {
    this.root.className = 'reception-ui';
    this.root.hidden = true;
    this.root.innerHTML = '<div class="reception-stick" role="group" aria-label="Move main character"><span></span></div>';
    parent.append(this.root);
    const stick = this.root.querySelector<HTMLElement>('.reception-stick')!;
    const knob = stick.firstElementChild as HTMLElement;
    let rect: DOMRect | undefined;
    const reset = () => {
      this.keys.clear();
      this.pointer = undefined;
      this.joystick = { x: 0, y: 0 };
      knob.style.transform = '';
      system.player.input.set(0, 0);
    };
    const positionStick = () => {
      reset();
      this.root.dataset.side = touchControls.side;
    };
    positionStick();
    sideChanges.addEventListener('change', positionStick);
    window.addEventListener('blur', reset);
    internet.addEventListener('change', reset);
    window.addEventListener('resize', () => {
      rect = undefined;
      if (this.pointer !== undefined) reset();
    });
    document.addEventListener('visibilitychange', reset);
    const arrows = ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
    window.addEventListener('keydown', event => {
      if (!arrows.includes(event.key) || !enabled() || (event.target instanceof Element && event.target.closest('input,select,textarea,[contenteditable=true]'))) return;
      event.preventDefault(); this.keys.add(event.key);
    });
    window.addEventListener('keyup', event => this.keys.delete(event.key));
    const drag = (event: PointerEvent) => {
      if (event.pointerId !== this.pointer) return;
      rect ??= stick.getBoundingClientRect();
      const x = (event.clientX - rect.left - rect.width/2) / (rect.width * .32);
      const y = (event.clientY - rect.top - rect.height/2) / (rect.height * .32);
      const distance = Math.hypot(x, y);
      const scale = distance ? stickResponse(distance, touchControls.movement) / distance : 0;
      this.joystick = { x: x * scale, y: y * scale };
      knob.style.transform = `translate(${this.joystick.x * rect.width * .26}px,${this.joystick.y * rect.width * .26}px)`;
    };
    stick.onpointerdown = event => {
      if (!enabled() || this.pointer !== undefined) return;
      event.preventDefault();
      rect = undefined;
      this.pointer = event.pointerId;
      stick.setPointerCapture(event.pointerId);
      drag(event);
    };
    stick.onpointermove = drag;
    stick.onpointerup = stick.onpointercancel = stick.onlostpointercapture = event => { if (event.pointerId === this.pointer) reset(); };
    this.readInput = () => {
      const active = enabled();
      system.player.onDuty = active;
      if (this.root.hidden === active) this.root.hidden = !active;
      if (!active) { this.badges?.close(); reset(); return; }
      system.player.input.set(this.joystick.x + Number(this.keys.has('ArrowRight')) - Number(this.keys.has('ArrowLeft')),
        this.joystick.y + Number(this.keys.has('ArrowDown')) - Number(this.keys.has('ArrowUp')));
    };
  }

  readonly readInput: () => void;

  render(system: CustomerSystem, camera: Camera, enabled: boolean, rooms?: FirstPersonRooms, rearCut?: number): void {
    if (!this.badges) return;
    if (this.root.hidden || !enabled) this.badges.clear();
    else this.badges.render(system, camera, rooms, rearCut);
  }
}
