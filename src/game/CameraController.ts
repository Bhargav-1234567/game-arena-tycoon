import { touchControls } from '../services/TouchControls.ts';
import { internet } from '../services/InternetConnection.ts';
import * as THREE from 'three';
import { CITY_BOUNDS } from '../data/world-layout.ts';
import type { WorldBounds } from '../data/world-layout.ts';
import type { WorldView } from '../systems/NeighborhoodSystem.ts';

const EYE_FOV = 70;
const MIN_HORIZONTAL_FOV = 52;
const LANDSCAPE_HORIZONTAL_FOV = 100;
const MAX_VERTICAL_FOV = 94;
export const LOOK_SLOP = 8;

export class CameraController {
  public mode: WorldView = 'lounge';
  private roomBounds?: WorldBounds;
  private focusedBounds?: WorldBounds;
  private touches = new Map<number, THREE.Vector2>();
  private pinchDistance = 0;
  public enabled = true;
  private measuring = false;
  private lookPointer?: number;
  private looking = false;
  private readonly eyes = new THREE.PerspectiveCamera(EYE_FOV, 1, .045, 300);
  private subject?: THREE.Object3D;

  get firstPerson(): boolean { return !!this.subject; }
  get viewCamera(): THREE.OrthographicCamera | THREE.PerspectiveCamera { return this.subject ? this.eyes : this.camera; }

  previewPlayer(player?: THREE.Object3D): void {
    this.subject = player;
    this.lookPointer = undefined;
    this.lockForMeasurement(this.measuring);
    if (!player) return;
    this.updateEyeProjection();
    this.eyes.rotation.set(-.14, player.rotation.y + Math.PI, 0, 'YXZ');
    this.followEyes();
  }

  private updateEyeProjection(): void {
    // A fixed vertical angle leaves a very narrow horizontal view on tall phones.
    // Limit the vertical expansion to avoid stretching the ceiling and floor.
    const wideTouch = this.aspect > 1 && window.matchMedia?.('(pointer: coarse)').matches;
    const horizontal = wideTouch ? LANDSCAPE_HORIZONTAL_FOV : MIN_HORIZONTAL_FOV;
    const halfWidth = Math.tan(THREE.MathUtils.degToRad(horizontal / 2));
    const vertical = THREE.MathUtils.radToDeg(2 * Math.atan(halfWidth / this.aspect));
    this.eyes.fov = wideTouch ? THREE.MathUtils.clamp(vertical, 54, EYE_FOV)
      : THREE.MathUtils.clamp(vertical, EYE_FOV, MAX_VERTICAL_FOV);
    this.eyes.aspect = this.aspect;
    this.eyes.updateProjectionMatrix();
  }

  private followEyes(): void {
    if (!this.subject) return;
    this.eyes.position.copy(this.subject.position);
    this.eyes.position.y += 1.58;
    this.eyes.updateMatrixWorld();
  }

  orientInput(input: THREE.Vector2): void {
    if (!this.subject) return;
    // Receptionist movement already rotates screen input by -45 degrees.
    const angle = Math.PI / 4 - this.eyes.rotation.y;
    const { x, y } = input;
    input.set(x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle));
  }

  lockForMeasurement(locked: boolean): void {
    this.measuring = locked;
    this.lookPointer = undefined;
    this.touches.clear();
    this.isDragging = this.trackedLastFrame = false;
    this.pinchDistance = 0;
    this.domElement.style.cursor = 'default';
  }
  public placementActive = () => false;
  public camera: THREE.OrthographicCamera;
  private target: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
  private currentTarget: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
  
  public zoomLevel: number = 8;
  private targetZoom: number = 8;
  private minZoom: number = 4;


  // Camera pan target clamp bounds (aligned with exterior city environment)
  private minTargetX: number = -14.0;
  private maxTargetX: number = 18.0;
  private minTargetZ: number = -12.0;
  private maxTargetZ: number = 14.0;

  private isDragging: boolean = false;
  private wasPlayerMoving = false;
  private followingPlayer = false;
  private trackedLastFrame = false;
  private dragStart: THREE.Vector2 = new THREE.Vector2();
  private domElement: HTMLElement;
  private aspect: number = window.innerWidth / window.innerHeight;

  // Isometric angle constants
  private readonly distance: number = 40;
  private isoAngleY = Math.PI / 4;
  private targetAngleY = Math.PI / 4;
  private readonly isoAngleX: number = Math.atan(1 / Math.SQRT2); // ~35.264 deg

  constructor(domElement: HTMLElement) {
    this.domElement = domElement;
    this.aspect = window.innerWidth / window.innerHeight;

    this.camera = new THREE.OrthographicCamera(
      (-this.zoomLevel * this.aspect) / 2,
      (this.zoomLevel * this.aspect) / 2,
      this.zoomLevel / 2,
      -this.zoomLevel / 2,
      0.1,
      1000
    );

    this.updateCameraPosition();
    this.setupListeners();
  }

  private updateCameraPosition() {
    // Keep the camera in front of the ground even at the top of a wide view.
    const d = Math.max(this.distance, this.zoomLevel / Math.SQRT2 + 12);
    const x = this.currentTarget.x + d * Math.cos(this.isoAngleX) * Math.sin(this.isoAngleY);
    const y = this.currentTarget.y + d * Math.sin(this.isoAngleX);
    const z = this.currentTarget.z + d * Math.cos(this.isoAngleX) * Math.cos(this.isoAngleY);

    this.camera.position.set(x, y, z);
    this.camera.lookAt(this.currentTarget);
  }

  private setupListeners() {
    // Mouse events
    this.domElement.addEventListener('pointerdown', (e) => {
      if (this.measuring || !this.enabled || (e.pointerType === 'touch' && this.placementActive())) return;
      if (this.subject) {
        if (this.lookPointer !== undefined) return;
        this.lookPointer = e.pointerId;
        this.looking = e.pointerType !== 'touch';
        this.dragStart.set(e.clientX, e.clientY);
        this.domElement.setPointerCapture(e.pointerId);
        return;
      }
      if (e.pointerType === 'touch') {
        this.touches.set(e.pointerId, new THREE.Vector2(e.clientX, e.clientY));
        this.domElement.setPointerCapture(e.pointerId);
        if (this.touches.size === 2) { const points = [...this.touches.values()]; this.pinchDistance = points[0].distanceTo(points[1]); }
      }
      if (e.pointerType === 'touch' || e.button === 2 || e.button === 1 || (e.button === 0 && e.shiftKey)) {
        this.isDragging = true;
        this.dragStart.set(e.clientX, e.clientY);
        this.domElement.style.cursor = 'grab';
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (this.subject) {
        if (this.measuring || !this.enabled || e.pointerId !== this.lookPointer) return;
        const dx = e.clientX - this.dragStart.x, dy = e.clientY - this.dragStart.y;
        if (!this.looking && dx * dx + dy * dy <= LOOK_SLOP * LOOK_SLOP) return;
        this.looking = true;
        const touch = e.pointerType === 'touch';
        const shortSide = Math.max(1, Math.min(window.innerWidth, window.innerHeight));
        const sensitivity = touchControls.look / 100;
        const yawScale = this.aspect > 1 ? Math.PI / 2 : Math.PI * .75;
        const rotation = this.eyes.rotation;
        rotation.y -= dx * (touch ? sensitivity * yawScale / shortSide : .005);
        rotation.x = THREE.MathUtils.clamp(rotation.x - dy * (touch ? sensitivity * Math.PI / 2 / shortSide : .005), -1.35, 1.35);
        this.dragStart.set(e.clientX, e.clientY);
        this.eyes.updateMatrixWorld();
        return;
      }
      if (this.measuring || !this.enabled || !this.isDragging || (e.pointerType === 'touch' && this.placementActive())) return;
      if (e.pointerType === 'touch') {
        if (!this.touches.has(e.pointerId)) return;
        this.touches.set(e.pointerId, new THREE.Vector2(e.clientX, e.clientY));
        if (this.touches.size === 2) {
          const points = [...this.touches.values()], distance = points[0].distanceTo(points[1]);
          if (this.pinchDistance > 0) this.targetZoom = THREE.MathUtils.clamp(this.targetZoom * this.pinchDistance / distance, this.minZoom, this.cityZoomLimit());
          this.pinchDistance = distance; return;
        }
      }

      const deltaX = (e.clientX - this.dragStart.x) * 0.015 * (this.zoomLevel / 8);
      const deltaY = (e.clientY - this.dragStart.y) * 0.015 * (this.zoomLevel / 8);
      if (deltaX || deltaY) this.followingPlayer = false;

      // Convert screen delta to isometric ground plane motion
      const right = new THREE.Vector3(Math.cos(this.isoAngleY), 0, -Math.sin(this.isoAngleY));
      const forward = new THREE.Vector3(Math.sin(this.isoAngleY), 0, Math.cos(this.isoAngleY));

      this.target.addScaledVector(right, -deltaX);
      this.target.addScaledVector(forward, -deltaY);
      this.clampTarget();

      this.dragStart.set(e.clientX, e.clientY);
    });

    const releaseDrag = (event: PointerEvent) => {
      if (event.pointerId === this.lookPointer) this.lookPointer = undefined;
      if (event.pointerType === 'touch') {
        if (!this.touches.delete(event.pointerId)) return;
        this.pinchDistance = 0;
        const remaining = this.touches.values().next().value;
        if (remaining) { this.dragStart.copy(remaining); return; }
      }
      this.isDragging = false;
      this.domElement.style.cursor = 'default';
    };
    window.addEventListener('pointerup', releaseDrag);
    window.addEventListener('pointercancel', releaseDrag);
    this.domElement.addEventListener('lostpointercapture', e => {
      if (this.lookPointer === e.pointerId) this.lookPointer = undefined;
    });
    window.addEventListener('blur', () => { this.lookPointer = undefined; });
    internet.addEventListener('change', () => {
      this.lookPointer = undefined;
      this.touches.clear();
      this.pinchDistance = 0;
      this.isDragging = false;
      this.domElement.style.cursor = 'default';
    });

    // Zoom via Wheel
    this.domElement.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.subject || this.measuring || !this.enabled) return;
      const zoomFactor = e.deltaY > 0 ? 1.15 : 0.85;
      this.targetZoom = THREE.MathUtils.clamp(
        this.targetZoom * zoomFactor,
        this.minZoom,
        this.cityZoomLimit()
      );
    }, { passive: false });

    // Context menu prevent so right click drag works freely
    this.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

    // Window resize
    window.addEventListener('resize', () => {
      if (window.innerWidth < 1 || window.innerHeight < 1) return;
      this.lookPointer = undefined;
      this.aspect = window.innerWidth / window.innerHeight;
      this.updateEyeProjection();
      this.updateProjection();
      if (this.focusedBounds) this.focusBounds(this.focusedBounds);
      else if (this.roomBounds) this.setView(this.mode, this.roomBounds);
      this.keepViewOverCity();
      this.updateCameraPosition();
    });
  }

  public updateProjection() {
    this.camera.left = (-this.zoomLevel * this.aspect) / 2;
    this.camera.right = (this.zoomLevel * this.aspect) / 2;
    this.camera.top = this.zoomLevel / 2;
    this.camera.bottom = -this.zoomLevel / 2;
    this.camera.updateProjectionMatrix();
  }

  public focusBounds(bounds: WorldBounds): void {
    this.focusedBounds = bounds;
    this.targetAngleY = Math.PI / 4;
    this.setCenter(new THREE.Vector3((bounds.minX + bounds.maxX) / 2, 0, (bounds.minZ + bounds.maxZ) / 2));
    const size = bounds.maxX - bounds.minX + bounds.maxZ - bounds.minZ;
    this.targetZoom = Math.max(size / Math.sqrt(6) + 3, size * Math.SQRT1_2 / this.aspect) * 1.06;
  }

  public setCenter(pos: THREE.Vector3, immediate = false) {
    this.followingPlayer = false;
    this.target.copy(pos);
    this.clampTarget();
    if (immediate && !this.measuring) {
      this.currentTarget.copy(this.target);
      this.keepViewOverCity();
      this.updateCameraPosition();
    }
  }

  public get isTransitioning(): boolean { return this.currentTarget.distanceTo(this.target) > .02 || Math.abs(this.zoomLevel - this.targetZoom) > .02; }

  public fitStarterLounge = false;

  public setView(_view: WorldView, room: WorldBounds, immediate = false): void {
    this.followingPlayer = false;
    this.targetAngleY = Math.PI / 4;
    if (immediate && !this.measuring) this.isoAngleY = this.targetAngleY;
    this.focusedBounds = undefined;
    const view: WorldView = 'lounge';
    this.mode = view; this.roomBounds = { ...room }; this.isDragging = false;
    this.touches.clear(); this.pinchDistance = 0;
    if (view === 'lounge' && !this.fitStarterLounge && room.maxX - room.minX === 12 && room.maxZ - room.minZ === 10) {
      this.target.set(0, 0, 0);
      this.targetZoom = this.aspect < 1 ? Math.max(8, 14 / this.aspect) : 8;
    } else {
      const bounds = room;
      this.target.set((bounds.minX + bounds.maxX) / 2, 0, (bounds.minZ + bounds.maxZ) / 2);
      const width = bounds.maxX - bounds.minX, depth = bounds.maxZ - bounds.minZ;
      const screenWidth = (width + depth) * Math.SQRT1_2;
      const screenHeight = (width + depth) / Math.sqrt(6) + 2;
      this.targetZoom = Math.max(screenHeight, screenWidth / this.aspect) * 1.06;
    }
    this.setPanBounds(CITY_BOUNDS.minX, CITY_BOUNDS.maxX, CITY_BOUNDS.minZ, CITY_BOUNDS.maxZ);
    this.targetZoom = Math.min(this.targetZoom, this.cityZoomLimit());
    this.clampTarget();
    if (immediate && !this.measuring) { this.currentTarget.copy(this.target); this.zoomLevel = this.targetZoom; this.updateProjection(); this.keepViewOverCity(); this.updateCameraPosition(); }
  }

  public panPlacement(horizontal: number, vertical: number, deltaTime: number): void {
    if (this.measuring || !this.enabled || (!horizontal && !vertical)) return;
    this.followingPlayer = false;
    const speed = this.zoomLevel * .55 * deltaTime;
    const sin = Math.sin(this.isoAngleY), cos = Math.cos(this.isoAngleY);
    this.target.x += (cos * horizontal + sin * vertical) * speed;
    this.target.z += (-sin * horizontal + cos * vertical) * speed;
    this.clampTarget();
  }

  public zoomBy(factor: number): void { if (!this.measuring) this.targetZoom = THREE.MathUtils.clamp(this.targetZoom * factor, this.minZoom, this.cityZoomLimit()); }

  public setPanBounds(minX: number, maxX: number, minZ: number, maxZ: number) {
    this.minTargetX = minX;
    this.maxTargetX = maxX;
    this.minTargetZ = minZ;
    this.maxTargetZ = maxZ;
    this.clampTarget();
  }

  private groundHalfExtents(zoom: number, angle: number): [number, number] {
    const halfWidth = zoom * this.aspect / 2;
    const halfDepth = zoom / (2 * Math.sin(this.isoAngleX));
    const sin = Math.abs(Math.sin(angle)), cos = Math.abs(Math.cos(angle));
    return [halfWidth * cos + halfDepth * sin, halfWidth * sin + halfDepth * cos];
  }

  private cityZoomLimit(angle = this.targetAngleY): number {
    const [x, z] = this.groundHalfExtents(1, angle);
    return Math.min((CITY_BOUNDS.maxX - CITY_BOUNDS.minX - 4) / (2 * x),
      (CITY_BOUNDS.maxZ - CITY_BOUNDS.minZ - 4) / (2 * z));
  }

  private clampTarget(): void {
    this.target.x = THREE.MathUtils.clamp(this.target.x, this.minTargetX, this.maxTargetX);
    this.target.z = THREE.MathUtils.clamp(this.target.z, this.minTargetZ, this.maxTargetZ);
  }

  private keepViewOverCity(): void {
    const zoom = Math.min(this.zoomLevel, this.cityZoomLimit(this.isoAngleY));
    if (zoom !== this.zoomLevel) {
      this.zoomLevel = zoom;
      this.updateProjection();
    }
    const [x, z] = this.groundHalfExtents(zoom, this.isoAngleY);
    this.currentTarget.x = THREE.MathUtils.clamp(this.currentTarget.x, CITY_BOUNDS.minX + x + 1, CITY_BOUNDS.maxX - x - 1);
    this.currentTarget.z = THREE.MathUtils.clamp(this.currentTarget.z, CITY_BOUNDS.minZ + z + 1, CITY_BOUNDS.maxZ - z - 1);
  }

  public update(deltaTime: number, movingPlayer?: THREE.Vector3) {
    if (this.measuring) return;
    if (this.subject) return this.followEyes();
    const playerMoving = !!movingPlayer && this.enabled && this.mode === 'lounge';
    if (!playerMoving || !this.wasPlayerMoving) this.followingPlayer = playerMoving;
    this.wasPlayerMoving = playerMoving;
    if (!this.enabled) { this.trackedLastFrame = false; this.isDragging = false; return; }
    const tracking = this.followingPlayer && !this.isDragging;
    const previousX = this.target.x, previousZ = this.target.z;
    if (movingPlayer && tracking) {
      this.target.set(movingPlayer.x, 0, movingPlayer.z);
    }
    this.clampTarget();
    // Smooth dampening towards target
    this.targetZoom = Math.min(this.targetZoom, this.cityZoomLimit());
    const lerpSpeed = Math.min(1.0, deltaTime * 12);
    const [x, z] = this.groundHalfExtents(this.targetZoom, this.targetAngleY);
    this.target.x = THREE.MathUtils.clamp(this.target.x, CITY_BOUNDS.minX + x + 1, CITY_BOUNDS.maxX - x - 1);
    this.target.z = THREE.MathUtils.clamp(this.target.z, CITY_BOUNDS.minZ + z + 1, CITY_BOUNDS.maxZ - z - 1);
    // Carry the camera by the exact clamped travel. Only ease the initial framing offset.
    if (tracking && this.trackedLastFrame) {
      this.currentTarget.x += this.target.x - previousX;
      this.currentTarget.z += this.target.z - previousZ;
    }
    this.trackedLastFrame = tracking;
    this.currentTarget.lerp(this.target, tracking ? -Math.expm1(-12 * deltaTime) : lerpSpeed);
    this.isoAngleY = THREE.MathUtils.lerp(this.isoAngleY, this.targetAngleY, lerpSpeed);

    if (Math.abs(this.zoomLevel - this.targetZoom) > 0.001) {
      this.zoomLevel = THREE.MathUtils.lerp(this.zoomLevel, this.targetZoom, lerpSpeed);
      this.updateProjection();
    }

    this.keepViewOverCity();
    this.updateCameraPosition();
  }
}

