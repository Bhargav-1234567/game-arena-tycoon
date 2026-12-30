import { buildStreetModel, type StreetModel } from '../entities/SceneryModels.ts';
import { batchCharacter } from '../characters/CharacterBatch.ts';
import { StaticPalette } from '../services/StaticBatch.ts';
import { drawFittedText } from '../services/LoungeArtwork.ts';
import { CUSTOMER_CHARACTERS } from '../data/characters.ts';
import { applyCharacterAppearance, randomCharacterAppearance } from '../characters/CharacterAppearance.ts';
import * as THREE from 'three';
import { annexRooms } from './UtilitySuite.ts';
import { AssetManager } from '../services/AssetManager.ts';
import { PLAZA_HALL, SOUTH_STREET_Z, PLAZA_PAVEMENT, PLAZA_ENTRY, BUS_PASSENGERS, CITY_BOUNDS, districtLayout, DISTRICT_PLACES, MAX_LOUNGE_EXPANSIONS, NAVIGATION } from '../data/world-layout.ts';
import type { WorldBounds } from '../data/world-layout.ts';
import type { NeighborhoodState, WorldView } from './NeighborhoodSystem.ts';
import { FRONTAGE_NAMES } from './NeighborhoodSystem.ts';

interface Vehicle { mesh: THREE.Group; speed: number; direction: number; limit: number; }
interface Walker { group: THREE.Group; mixer?: THREE.AnimationMixer; minX: number; maxX: number; speed: number; direction: number; }

export class NeighborhoodScene {
  public group = new THREE.Group();
  private property = new THREE.Group();
  private roof = new THREE.Group();
  private construction = new THREE.Group();
  private cityGround = new THREE.Group();
  private workshop = new THREE.Group();
  private cafe = new THREE.Group();
  private parking = new THREE.Group();
  private rearBlock = new THREE.Group();
  private neighbors: THREE.Group[] = [];
  private room?: WorldBounds;
  // Bus trips and street walkers belong to the lounge even when the city
  // scenery is borrowed by the hall. Keep the entire group in the home scene.
  readonly loungeTraffic = new THREE.Group();
  private vehicles: Vehicle[] = [];
  private walkers: Walker[] = [];
  private readonly walkerScreenPosition = new THREE.Vector3();
  private lamps: THREE.Mesh[] = [];
  private poster?: THREE.Mesh;
  private shopKey = '';
  private posterKey = '';
  private view: WorldView = 'neighborhood';
  private constructionTime = 0;
  private elapsed = 0;
  private treeCrowns?: THREE.InstancedMesh;
  private bus?: THREE.Group;
  private busPhase: 'away' | 'arriving' | 'stopped' | 'leaving' = 'away';
  private busStopTime = 0;
  public busPassengerCount = BUS_PASSENGERS;
  private passengersReleased = 0;
  private nextPassengerAt = 0;
  private passengerLoading = false;
  public onBusPassenger?: (index: number) => Promise<void>;
  public crossingOccupied: () => boolean = () => false;

  constructor(scene: THREE.Scene) {
    this.group.name = 'PixelDistrict';
    this.property.name = 'LoungeFrontage'; this.roof.name = 'LoungeRoof';
    this.group.add(this.loungeTraffic, this.property, this.roof, this.construction, this.cityGround, this.workshop,
      this.cafe, this.parking, this.rearBlock);
    scene.add(this.group);
  }

  async init(): Promise<void> {
    this.buildWorkshop(); this.buildCafe(); this.buildPlaza(); this.buildRearBlock(); this.streetFurniture();
    const palette = new StaticPalette();
    for (const block of [this.workshop, this.cafe, this.plaza, this.rearBlock, this.group]) palette.batch(block);
    await this.buildNeighbors(); await this.initTraffic(); await this.initWalkers();
  }

  private box(parent: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, color: number, emissive = false): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({
      color, roughness: .8, emissive: emissive ? color : 0, emissiveIntensity: emissive ? .65 : 0
    }));
    mesh.position.set(x, y, z); mesh.castShadow = !emissive; mesh.receiveShadow = true;
    parent.add(mesh); return mesh;
  }

  private text(parent: THREE.Object3D, title: string, subtitle: string, width: number, x: number, y: number, z: number,
    color = '#8af5d5', background = '#142d3b'): THREE.Mesh {
    const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = background; ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.font = 'bold 64px system-ui'; drawFittedText(ctx, 1, title, 512, 112, 950);
    ctx.font = '600 38px system-ui'; ctx.fillStyle = '#dde8e8'; drawFittedText(ctx, 1, subtitle, 512, 185, 950);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 4), new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }));
    mesh.position.set(x, y, z); parent.add(mesh); return mesh;
  }

  private disposeGroup(group: THREE.Group): void {
    for (const child of [...group.children]) {
      child.traverse((node) => {
        if (!(node as THREE.Mesh).isMesh) return;
        const mesh = node as THREE.Mesh;
        if (mesh instanceof THREE.InstancedMesh) mesh.dispose();
        mesh.geometry.dispose();
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          (material as THREE.MeshBasicMaterial).map?.dispose(); material.dispose();
        }
      });
      group.remove(child);
    }
  }

  private buildOuterCity(ground: THREE.Group, district: WorldBounds): void {
    const { minX, maxX, minZ, maxZ } = CITY_BOUNDS;
    const mainStreet = NAVIGATION.roadCenterZ;
    const rearStreet = mainStreet - 80;
    const frontStreet = SOUTH_STREET_Z;
    const westCollector = -48;
    const eastCollector = 49;
    type Instance = [width: number, height: number, depth: number, x: number, y: number, z: number, color: number];
    const boxes: Instance[] = [];
    const crowns: Instance[] = [];
    const roofs: Instance[] = [];
    const road = 0x283d4b, paving = 0xaeb5a1;
    const width = maxX - minX, depth = maxZ - minZ;
    boxes.push([width + 24, .12, depth + 24, (minX + maxX) / 2, -.32, (minZ + maxZ) / 2, 0x76887c]);

    type Street = { axis: 'x' | 'z'; fixed: number; start: number; end: number; width: number };
    const streets: Street[] = [];
    const eastWest = (z: number, left: number, right: number, width = 4.4) =>
      streets.push({ axis: 'x', fixed: z, start: left, end: right, width });
    const northSouth = (x: number, near: number, far: number, width = 3.2) =>
      streets.push({ axis: 'z', fixed: x, start: near, end: far, width });

    // Through roads connect the main street to both collectors and the outer routes.
    eastWest(mainStreet, minX, district.minX, 5.6);
    eastWest(mainStreet, district.maxX, maxX, 5.6);
    eastWest(rearStreet, minX, maxX);
    eastWest(frontStreet, minX, maxX);
    northSouth(westCollector, minZ, maxZ, 4.5);
    northSouth(eastCollector, minZ, maxZ, 4.5);

    const bands = [
      { near: minZ, far: -91, lanes: [-89, -16, 22, 84] },
      { near: -91, far: rearStreet, lanes: [-100, -67, -8, 15, 67, 99] },
      { near: rearStreet, far: mainStreet, lanes: [-85, -66, 73, 101] },
      { near: mainStreet, far: frontStreet, lanes: [-97, -75, 72, 95] },
      { near: frontStreet, far: 82, lanes: [-86, -18, 9, 82] },
      { near: 82, far: maxZ, lanes: [-101, -64, 26, 69, 98] },
    ];
    // Local streets feed a collector or end in a T at a different street in the next band.
    eastWest(-91, minX, maxX, 3.6);
    eastWest(82, minX, maxX, 3.6);
    eastWest(-28, minX, westCollector, 3.2);
    eastWest(-13, eastCollector, maxX, 3.2);
    eastWest(32, minX, westCollector, 3.2);
    eastWest(36, eastCollector, maxX, 3.2);
    for (const band of bands) for (const lane of band.lanes) northSouth(lane, band.near, band.far);

    for (const street of streets) {
      const { axis, fixed, start, end, width } = street;
      const intersections = streets.filter(other => other.axis !== axis &&
        other.fixed >= start - other.width / 2 && other.fixed <= end + other.width / 2 &&
        fixed >= other.start - width / 2 && fixed <= other.end + width / 2);
      const strip = (from: number, to: number, center: number, breadth: number, y: number, height: number, color: number) => {
        if (to <= from) return;
        const along = (from + to) / 2;
        boxes.push(axis === 'x' ? [to - from, height, breadth, along, y, center, color] :
          [breadth, height, to - from, center, y, along, color]);
      };
      strip(start, end, fixed, width, axis === 'x' ? -.012 : -.014, .12, road);
      const breaks = intersections.map(other => ({ from: other.fixed - other.width / 2 - .65, to: other.fixed + other.width / 2 + .65 }))
        .sort((a, b) => a.from - b.from);
      for (const side of [-1, 1]) {
        const curb = fixed + side * (width / 2 + .48);
        let from = start;
        for (const gap of breaks) {
          strip(from, Math.min(end, gap.from), curb, .96, -.04, .15, paving);
          from = Math.max(from, gap.to);
        }
        strip(from, end, curb, .96, -.04, .15, paving);
      }
      if (width >= 4.4) for (let dash = start + 1.8; dash < end - 1; dash += 3.3) {
        if (breaks.some(gap => dash + .75 >= gap.from && dash - .75 <= gap.to)) continue;
        strip(dash - .75, dash + .75, fixed, .12, .058, .02, 0xf2d38c);
      }
    }

    const tree = (x: number, z: number, size = 1) => {
      boxes.push([.22 * size, 1.55 * size, .22 * size, x, .73 * size, z, 0x745740]);
      crowns.push([1.12 * size, 1.28 * size, 1.12 * size, x, 1.9 * size, z,
        size > 1 ? 0x547b58 : 0x66814c]);
    };
    // Street trees sit behind the sidewalks, with space left at junctions.
    for (const z of [mainStreet, frontStreet, rearStreet]) {
      const crossings = streets.filter(street => street.axis === 'z' && street.start <= z && street.end >= z);
      for (let x = minX + 5; x < maxX - 4; x += 7.5) {
        if (z === mainStreet && x >= district.minX - 2 && x <= district.maxX + 2) continue;
        if (crossings.some(street => Math.abs(street.fixed - x) < street.width / 2 + 2.4)) continue;
        const side = Math.round((x - minX) / 7.5) % 3 === 0 ? -1 : 1;
        tree(x, z + side * (z === mainStreet ? 4.6 : 4.05), 1 + .28 * Math.sin(x));
      }
    }
    const walls = [0xc4ad88, 0xaa7865, 0x899792, 0x929aa3, 0xc5b9a6];
    const roofColors = [0x69564d, 0x455963, 0x815c4e];
    const building = (x: number, z: number, w: number, d: number, h: number,
      color: number, roof: number, pitched: boolean, storefront = false) => {
      const front = z + d / 2;
      boxes.push([w, h, d, x, h / 2, z, color]);
      if (pitched) roofs.push([w + .55, 1.22, d + .55, x, h, z, roof]);
      else boxes.push([w + .26, .24, d + .26, x, h, z, roof],
        [w * .38, .6, d * .36, x - w * .13, h + .37, z - .5, roof]);
      boxes.push([.66, 1.32, .065, x, .66, front + .03, 0x495d61]);
      for (let floor = 1.1; floor < h - .4; floor += 1.35) {
        for (const offset of [-w * .3, w * .3]) {
          boxes.push([storefront && floor === 1.1 ? w * .32 : .57, .75, .06,
            x + offset, floor, front + .03, storefront ? 0x83aab1 : 0xd5c39c]);
        }
      }
      if (storefront) boxes.push([w + .3, .18, .82, x, 1.85, front + .33, roof]);
    };
    const park = (cx: number, cz: number, variant: number) => {
      const garden = variant > .48;
      boxes.push([10.8, .09, 10.25, cx, -.1, cz, garden ? 0x719061 : 0x7d956b],
        [1.1, .08, 10.5, cx - 2, -.02, cz + .35, paving],
        [7.6, .08, .85, cx + 1.26, -.019, cz + 1.2, paving]);
      if (garden) {
        boxes.push([2.5, .17, 1.7, cx + 1.2, .03, cz - 1.85, 0xa6b0aa],
          [2.14, .08, 1.35, cx + 1.2, .14, cz - 1.85, 0x5f9996]);
      } else {
        boxes.push([4.4, .09, 4.2, cx + 1.25, -.02, cz - 1.8, 0xb8a47d]);
      }
      for (const [dx, dz, size] of [[-3.9, -3.6, 1.25], [3.9, -3.9, 1.1], [4.1, 3.5, .84], [-3.8, 3, 1.4]]) tree(cx + dx, cz + dz, size);
      boxes.push([1.4, .48, .48, cx + 2.4, .21, cz + 2.32, 0x866e50]);
    };

    const lots = (band: typeof bands[number]) => {
      const boundaries = [minX, ...band.lanes, westCollector, eastCollector, maxX].sort((a, b) => a - b);
      return boundaries.slice(0, -1).flatMap((left, index) => {
        const right = boundaries[index + 1];
        const count = Math.max(1, Math.round((right - left) / 16));
        const span = (right - left) / count;
        return Array.from({ length: count }, (_, i) => ({
          left: left + i * span, right: left + (i + 1) * span
        }));
      });
    };
    for (const [bandIndex, band] of bands.entries()) {
      for (const [column, lot] of lots(band).entries()) {
        const { left: x, right: next } = lot;
        if (next - x < 11) continue;
        // Homes front a street. Deep blocks can also have a second row facing the other edge.
        const depth = band.far - band.near;
        const rows = depth > 25 ? [band.near + 8, band.far - 8] : [(band.near + band.far) / 2];
        for (const [rowIndex, cz] of rows.entries()) {
          const cx = (x + next) / 2;
          if (x < PLAZA_HALL.maxX + 1 && next > PLAZA_HALL.minX - 1 &&
              cz - 7 < PLAZA_HALL.maxZ + 1 && cz + 7 > PLAZA_HALL.minZ) continue;
          const z = cz - 8;
          if (x < district.maxX + 2 && next > district.minX - 2 &&
              cz - 6 < district.maxZ + 2 && cz + 6 > district.minZ - 2) continue;
          if (streets.some(street => street.axis === 'x' &&
              cx + 5.5 > street.start && cx - 5.5 < street.end && Math.abs(street.fixed - cz) < 8)) continue;
          // Stable variation keeps the same streets and buildings across reloads.
          const row = bandIndex * 2 + rowIndex;
          const hash = (Math.imul(column + 39, 0x9e3779b1) ^ Math.imul(row + 91, 0x85ebca6b)) >>> 0;
          const style = (hash & 255) / 255;
          const detail = ((hash >>> 12) & 255) / 255;
          const busyStreet = Math.abs(cz - mainStreet) <= 25;
          if (style < .17) {
            park(cx, cz, detail);
          } else if (busyStreet && style < .67) {
            const wide = Math.min(next - x - 7, 9.4);
            building(cx, cz - .7, wide, 5.5, 2.55 + detail * 4.5, walls[hash % walls.length],
              roofColors[row % roofColors.length], false, true);
            boxes.push([wide, .12, 2.7, cx, -.03, cz + 3.4, paving]);
            tree(cx - wide * .4, cz - 4.3, .85);
          } else {
            const separation = Math.min(2.2, (next - x - 7) / 4);
            for (const side of [-1, 1]) {
              const bx = cx + side * separation;
              const dense = !busyStreet && style > .86 && side === 1;
              const depth = dense ? 6.4 : 3.05 + detail * 1.3;
              const bz = cz + side * (detail - .4) * 1.6 - 1.1;
              const houseWidth = Math.min(3.75, separation * 1.73);
              building(bx, bz, houseWidth, depth, dense ? 5.5 + detail * 3 : 1.95 + detail * .95,
                walls[(hash + side + 2) % walls.length], roofColors[(row + side + 2) % roofColors.length], !dense);
              const front = bz + depth / 2;
              const pathLength = z + 13.2 - front;
              boxes.push([.58, .09, pathLength, bx, -.015, front + pathLength / 2, paving]);
              if (side === 1 || detail > .6) tree(bx + side * .82, cz + 3.4, .75 + detail * .35);
            }
          }
        }
      }
    }

    const batch = (geometry: THREE.BufferGeometry, instances: Instance[]) => {
      const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial(), instances.length);
      const transform = new THREE.Object3D();
      const color = new THREE.Color();
      instances.forEach(([w, h, d, x, y, z, tint], index) => {
        transform.scale.set(w, h, d);
        transform.position.set(x, y, z);
        transform.updateMatrix();
        mesh.setMatrixAt(index, transform.matrix);
        mesh.setColorAt(index, color.setHex(tint));
      });
      ground.add(mesh);
    };
    batch(new THREE.BoxGeometry(), boxes);
    batch(new THREE.IcosahedronGeometry(.65), crowns);
    const pitch = new THREE.Shape().moveTo(-.5, 0).lineTo(.5, 0).lineTo(0, 1).closePath();
    const roofGeometry = new THREE.ExtrudeGeometry(pitch, { depth: 1, bevelEnabled: false });
    roofGeometry.translate(0, 0, -.5);
    batch(roofGeometry, roofs);
  }

  private ground(room: WorldBounds): void {
    this.disposeGroup(this.cityGround);
    const ground = this.cityGround;
    const { bounds: { minX, maxX, minZ, maxZ }, workshopX, parkingX, rearZ } = districtLayout(room);
    const width = maxX - minX, depth = maxZ - minZ, centerZ = (minZ + maxZ) / 2;
    const centerX = (minX + maxX) / 2;
    this.buildOuterCity(ground, { minX, maxX, minZ, maxZ });
    this.box(ground, width, .14, depth, centerX, -.1, centerZ, 0x76887c);
    this.box(ground, width, .12, 5.6, centerX, -.01, NAVIGATION.roadCenterZ, 0x283d4b);
    this.box(ground, width, .15, 5, centerX, -.04, NAVIGATION.sidewalkZ, 0xb6b9a8);
    const { minX: left, maxX: right } = PLAZA_HALL;
    const { top, depth: slab } = PLAZA_PAVEMENT;
    this.box(ground, left-minX, slab, 12, (minX+left)/2, -.04, 25, 0xb0b5a3);
    this.box(ground, right-left, slab, 12, (left+right)/2, top-slab/2, 25, 0xb0b5a3);
    this.box(ground, maxX-right, slab, 12, (right+maxX)/2, -.04, 25, 0xb0b5a3);
    this.box(ground, 8.8, .12, 14, workshopX, -.06, 3, 0xa4aea0);
    this.box(ground, width - 4, .08, 2.1, centerX, -.06, rearZ + 2.9, 0xa4aea0);
    const stripeCount = Math.floor(width / 3.3);
    const stripes = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, .02, .12), new THREE.MeshBasicMaterial({ color: 0xf2d38c }), stripeCount);
    const transform = new THREE.Object3D();
    for (let i = 0; i < stripeCount; i++) { transform.position.set(minX + 2 + i * 3.3, .065, 15.75); transform.updateMatrix(); stripes.setMatrixAt(i, transform.matrix); }
    ground.add(stripes);
    for (let x = -1.6; x < 1.8; x += .7) this.box(ground, .4, .025, 5, x, .07, 15.75, 0xe9e6d8);
    for (const z of [12.9, 18.6]) this.box(ground, width, .18, .2, centerX, .04, z, 0xd8dacb);
    this.box(ground, 6.5, .08, 11, parkingX, -.01, 4, 0x52646a);
    for (let z = 0; z <= 9; z += 3) this.box(ground, 5.4, .02, .09, parkingX, .05, z, 0xe9e6d8);
    const rooms = annexRooms(room, 5);
    const annexEdge = Math.max(room.maxX, rooms.power.maxX, rooms.server.maxX);
    for (const x of [room.minX - 2.25, annexEdge + 1.2]) {
      const walkStart = rearZ + 2.9;
      this.box(ground, 1.6, .08, 9 - walkStart, x, -.06, (9 + walkStart) / 2, 0xaeb5a1);
      for (let z = walkStart + 2.5; z < -2; z += 4.5) {
        const outward = x < 0 ? -1 : 1;
        this.box(ground, 1.05, .15, 1.05, x + outward * 1.4, .075, z, 0x9ca38b);
        this.box(ground, .15, 1.25, .15, x + outward * 1.4, .67, z, 0x745740);
        const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(.85, 0), new THREE.MeshStandardMaterial({ color: 0x568460, roughness: .95 }));
        crown.position.set(x + outward * 1.4, 1.64, z);
        ground.add(crown);
      }
    }
    this.text(ground, 'FUTURE WINGS', `${MAX_LOUNGE_EXPANSIONS} stages of growth`, 4, (room.minX + room.maxX) / 2, .65, room.minZ - 1.6, '#f1d699');
    // Ground is disposed and rebuilt independently on each expansion.
    new StaticPalette().batch(ground);
  }

  private buildWorkshop(): void {
    const z = 2;
    this.box(this.workshop, 8, 3.8, 7, 0, 1.9, z, 0x335a67);
    this.box(this.workshop, 8.6, .38, 7.6, 0, 3.9, z, 0x233d51);
    for (const offset of [-2.6, 2.6]) this.box(this.workshop, 1.8, 1.7, .08, offset, 1.8, z + 3.55, 0x8cc4ce, true);
    this.box(this.workshop, 1.4, 2.5, .1, 0, 1.25, z + 3.56, 0x183b49);
    this.text(this.workshop, 'BUILD & BOOT', 'GAME LAB • HARDWARE WORKSHOP', 7.3, 0, 3.05, z + 3.64);
    this.box(this.workshop, 8.5, .16, 1.3, 0, 2.55, z + 4, 0x56c4a6);
    this.text(this.workshop, 'MATCH • EARN • CONNECT', 'Collect your next PC upgrade', 6.2, 0, 1.1, z + 3.72);
  }

  private buildCafe(): void {
    const z = 2;
    this.box(this.cafe, 11, .1, 10, 0, -.06, z, 0x749b78);
    this.box(this.cafe, 8, 4.1, 7, 0, 2.05, z, 0xb7795f);
    this.box(this.cafe, 8.7, .4, 7.5, 0, 4.2, z, 0x714c46);
    this.box(this.cafe, 6.2, 1.7, .08, 0, 1.8, z + 3.56, 0xe8be8a, true);
    this.text(this.cafe, 'PIXEL BITES', 'COFFEE • SNACKS • GOOD COMPANY', 7.3, 0, 3.3, z + 3.65, '#ffe4ae', '#5c3d38');
    for (let i = 0; i < 8; i++) this.box(this.cafe, 1, .15, 1.5, -3.5 + i, 2.6, z + 4, i % 2 ? 0xf0d6aa : 0xc8785f);
    for (const offset of [-2.5, 2.5]) {
      this.box(this.cafe, 1.3, .12, 1.3, offset, .85, 6.75, 0xdec49a);
      this.box(this.cafe, .15, .8, .15, offset, .4, 6.75, 0x535452);
      for (const side of [-.9, .9]) this.box(this.cafe, .6, .5, .6, offset + side, .25, 6.75, 0x3e756a);
    }
  }

  buildArenaFacade(group: THREE.Group): void {
    const { x, z } = PLAZA_ENTRY;
    group.name = 'Tournament Plaza';
    // Set the high roof back from the pavement to keep the arrival point visible.
    this.box(group,14,3.6,6.5,12,1.8,26.75,0x242941);
    this.box(group,14,.2,6.5,12,3.72,26.75,0x393b5d);
    this.box(group,9.6,3.6,2.5,9.8,1.8,22.25,0x242941);
    this.box(group,9.6,.2,2.5,9.8,3.72,22.25,0x393b5d);
    for (const side of [-1,1]) {
      this.box(group,.11,2.5,.12,x+side*1.23,1.25,z,0x76f5ff,true);
      this.box(group,1.17,2.45,.09,x+side*.6,1.23,z,0x274963);
      this.box(group,.06,.7,.12,x+side*.12,1.12,z-.06,0xffcf79,true);
      this.box(group,.07,.025,1.85,x+side*1.2,.008,z-.93,0xffc363,true);
    }
    this.box(group,4.4,2.6,2.48,16.8,1.3,22.26,0x1c2339);
    this.box(group,4.4,.08,2.55,16.8,2.63,22.24,0x76f5ff,true);
    this.box(group,14,.08,.08,12,3.58,30,0x76f5ff,true);
    this.box(group,9.6,.08,.08,9.8,3.58,z,0x76f5ff,true);
    this.box(group,.08,.08,6.5,19,3.58,26.75,0xffb854,true);
    for (const [cx,cz,angle] of [[9.8,z-.06,Math.PI],[12,30.06,0],[19.06,26.75,Math.PI/2]]) {
      this.text(group,'TOURNAMENT PLAZA','ESPORTS ARENA',angle===Math.PI/2?5.8:8,cx,2,cz,'#ffda84','#111b36').rotation.y = angle;
    }
    new StaticPalette().batch(group);
  }

  private plaza = new THREE.Group();

  private buildPlaza(): void {
    this.group.add(this.plaza);
    this.box(this.plaza, 14, .18, 9, 12, .05, 25.5, 0x7b8fa1);
    this.box(this.plaza, 9, .45, 3.5, 12, .35, 27, 0x344d6b);
    this.box(this.plaza, 9.8, .2, .3, 12, 4.2, 28, 0x8b92cb);
    for (const x of [7.3, 16.7]) this.box(this.plaza, .3, 4.2, .3, x, 2.1, 28, 0x3d526b);
    for (let x = 7; x <= 17; x += 2) this.box(this.plaza, 1.3, .35, .8, x, .3, 23.2, 0xa5b1bf);
  }

  private buildRearBlock(): void {
    const windows = new THREE.InstancedMesh(new THREE.BoxGeometry(.65, .8, .05), new THREE.MeshStandardMaterial({ color: 0xe9cda0, emissive: 0xa78453, emissiveIntensity: .3 }), 108);
    const transform = new THREE.Object3D(); let windowIndex = 0;
    for (let i = 0; i < 9; i++) {
      const height = 4 + (i % 3) * 1.5, x = -27 + i * 6.5;
      const z = 0;
      this.box(this.rearBlock, 4.2, height, 4, x, height / 2, z, [0x8a9a91, 0x8b8d83, 0x83959b][i % 3]);
      this.box(this.rearBlock, 4.5, .18, 4.4, x, height + .1, z, 0x536a6c);
      for (let row = 0; row < 4; row++) for (let column = 0; column < 3; column++) {
        transform.position.set(x - 1.2 + column * 1.2, .65 + row * (height - 1) / 4, z + 2.03);
        transform.updateMatrix(); windows.setMatrixAt(windowIndex++, transform.matrix);
      }
    }
    this.rearBlock.add(windows);
  }

  private streetFurniture(): void {
    const points = [[-5, 12], [5, 12], [-11, 12], [12, 12], [-27, 13], [27, 13], [-25, 23], [-17, 27], [-22, 29], [-16, 25], [25, 25], [26, 29]];
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.16, .23, 1.7, 6), new THREE.MeshStandardMaterial({ color: 0x725a46 }), points.length);
    const foliage = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.3, 0), new THREE.MeshStandardMaterial({ color: 0x4e8c69, roughness: .95 }), points.length);
    const transform = new THREE.Object3D();
    points.forEach(([x, z], index) => {
      transform.position.set(x, .85, z); transform.scale.set(1, 1, 1); transform.updateMatrix(); trunk.setMatrixAt(index, transform.matrix);
      transform.position.y = 2.6; transform.scale.set(1, 1.25, 1); transform.updateMatrix(); foliage.setMatrixAt(index, transform.matrix);
      foliage.setColorAt(index, new THREE.Color(index % 3 ? 0x659b77 : 0x88a578));
    });
    trunk.castShadow = true; foliage.castShadow = true; this.treeCrowns = foliage; this.group.add(trunk, foliage);
    for (const column of [-28, -12, 12, 28]) for (const z of [12, 20]) {
      const x = column === 12 && z === 20 ? PLAZA_PAVEMENT.lampX : column;
      this.box(this.group, .12, 3.6, .12, x, 1.8, z, 0x354957);
      this.box(this.group, 1.1, .12, .2, x + .4, 3.6, z, 0x354957);
      this.lamps.push(this.box(this.group, .7, .1, .3, x + .7, 3.5, z, 0xffd99e, true));
    }
    for (const x of [-3.6, 3.6]) {
      this.box(this.group, 2, .18, .65, x, .55, 11.6, 0xa77c52);
      this.box(this.group, 2, .6, .12, x, .9, 11.9, 0xa77c52);
      for (const side of [-.7, .7]) this.box(this.group, .13, .5, .55, x + side, .25, 11.6, 0x40545b);
    }
    for (const x of [-8, -7]) {
      const rack = new THREE.Mesh(new THREE.TorusGeometry(.45, .055, 5, 14, Math.PI), new THREE.MeshStandardMaterial({ color: 0x546d74 }));
      rack.position.set(x, .08, 9.7); this.group.add(rack);
    }
  }

  private readonly streetTemplates = new Map<StreetModel, THREE.Group>();

  private fitModel(name: StreetModel, width: number, height: number, depth: number): THREE.Group {
    if (!this.streetTemplates.has(name)) this.streetTemplates.set(name, buildStreetModel(name));
    const model = this.streetTemplates.get(name)!.clone();
    model.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    model.scale.multiplyScalar(Math.min(width / Math.max(.001, size.x), height / Math.max(.001, size.y), depth / Math.max(.001, size.z)));
    model.updateMatrixWorld(true);
    const fitted = new THREE.Box3().setFromObject(model), center = fitted.getCenter(new THREE.Vector3());
    model.position.sub(new THREE.Vector3(center.x, fitted.min.y, center.z));
    const wrapper = new THREE.Group(); wrapper.add(model); return wrapper;
  }

  private async buildNeighbors(): Promise<void> {
    for (const name of ['Building Green', 'Brown Building', 'Building Red'] as const) {
      const model = this.fitModel(name, 7, 5.5, 5);
      this.neighbors.push(model); this.group.add(model);
    }
    for (const [name, z] of [['Car', 1.5], ['Sports Car', 7.5]] as const) {
      const model = this.fitModel(name, 2, 1.5, 3.7);
      model.position.z = z; this.parking.add(model);
    }
    const bicycle = this.fitModel('Bicycle', 2, 1.5, 3.7);
    bicycle.position.set(-7.6, 0, 9.5); this.group.add(bicycle);
  }

  private async initTraffic(): Promise<void> {
    const front = SOUTH_STREET_Z;
    const rear = NAVIGATION.roadCenterZ - 80;
    const routes = [
      ['Car', -20, 14.3, 1, 3.2, 110], ['Sports Car', 5, 14.3, 1, 3.2, 110],
      ['SUV', 20, 16.9, -1, 3.4, 110], ['Police Car', -12, 16.9, -1, 3.4, 110],
      ['SUV', -54, 14.3, 1, 3.2, 110], ['Car', 51, 14.3, 1, 3.2, 110],
      ['Car', -65, 16.9, -1, 3.4, 110], ['Sports Car', 76, 16.9, -1, 3.4, 110],
      ['Car', -24, front - 1.05, 1, 4.2, 110], ['SUV', 46, front - 1.05, 1, 4.2, 110],
      ['Sports Car', 12, front + 1.05, -1, 4.6, 110],
      ['SUV', -28, rear + 1.05, -1, 3.8, 110], ['Car', 57, rear - 1.05, 1, 4.4, 110],
    ] as const;
    for (const [name, x, z, direction, speed, limit] of routes) {
      const model = this.fitModel(name, 1.7, 1.5, 3.3);
      model.position.set(x, .06, z); model.rotation.y = direction * Math.PI / 2;
      this.group.add(model); this.vehicles.push({ mesh: model, speed, direction, limit });
    }
    this.bus = this.fitModel('Bus', 2.1, 2.3, 6);
    this.bus.rotation.y = -Math.PI / 2; this.bus.position.set(35, .06, NAVIGATION.busLaneZ); this.bus.visible = false; this.loungeTraffic.add(this.bus);
  }

  private async initWalkers(): Promise<void> {
    const frontWalk = SOUTH_STREET_Z + 2.68;
    const rearWalk = NAVIGATION.roadCenterZ - 80 - 2.68;
    const routes = [
      [0, -14, -3, 11.6], [3, 3, 14, 11.6], [4, -10, 4, 20],
      [0, -51, -44, frontWalk], [3, 49, 56, frontWalk],
      [4, -71, -59, rearWalk], [0, 64, 75, rearWalk],
      [4, -44.5, -35.5, NAVIGATION.roadCenterZ - 3.28],
      [3, 34, 45, NAVIGATION.roadCenterZ + 3.28],
    ] as const;
    for (const [index, minX, maxX, z] of routes) {
      const model = await AssetManager.getInstance().loadRequiredModel(CUSTOMER_CHARACTERS[index].gamePath);
      applyCharacterAppearance(model, randomCharacterAppearance(CUSTOMER_CHARACTERS[index].gender));
      batchCharacter(model);
      const wrapper = new THREE.Group(); wrapper.add(model); wrapper.position.set(minX, .04, z); wrapper.rotation.y = Math.PI / 2; this.loungeTraffic.add(wrapper);
      const clips = (model.userData.animations as THREE.AnimationClip[]) ?? [], mixer = clips.length ? new THREE.AnimationMixer(model) : undefined;
      if (mixer) { const walk = mixer.clipAction(clips.find((clip) => clip.name === 'Walk')!); walk.timeScale = .9 / model.userData.customHuman.walkSpeed; walk.play(); }
      this.walkers.push({ group: wrapper, mixer, minX, maxX, speed: .9, direction: 1 });
    }
  }

  setView(view: WorldView): void {
    this.view = view; this.roof.visible = view === 'neighborhood' && this.constructionTime <= 0;
    this.property.visible = view === 'neighborhood';
    if (this.treeCrowns) this.treeCrowns.visible = view === 'neighborhood';
  }

  setProperty(bounds: WorldBounds, state: NeighborhoodState, construction = false): void {
    if (!this.room || this.room.minX !== bounds.minX || this.room.maxX !== bounds.maxX ||
      this.room.minZ !== bounds.minZ || this.room.maxZ !== bounds.maxZ) {
      this.room = { ...bounds };
      const { workshopX, cafeX, parkingX, rearZ } = districtLayout(bounds);
      this.workshop.position.x = workshopX;
      this.cafe.position.set(cafeX, .09, 27);
      this.cafe.rotation.y = Math.PI;
      this.parking.position.x = parkingX;
      this.rearBlock.position.z = rearZ;
      const centerX = (bounds.minX + bounds.maxX) / 2;
      this.neighbors.forEach((building, index) => {
        building.position.set(centerX + (index - 1) * Math.max(7.5, (bounds.maxX - bounds.minX) / 3), 0, bounds.minZ - 3.4);
      });
      this.ground(bounds);
    }
    const key = `${JSON.stringify(bounds)}:${state.shopName}:${state.frontageLevel}`;
    if (key === this.shopKey) return;
    this.shopKey = key; this.disposeGroup(this.property); this.disposeGroup(this.roof);
    const width = bounds.maxX - bounds.minX, depth = bounds.maxZ - bounds.minZ, centerX = (bounds.minX + bounds.maxX) / 2, centerZ = (bounds.minZ + bounds.maxZ) / 2;
    this.box(this.roof, width + .35, .4, depth + .35, centerX, 3, centerZ, 0x2e5060);
    for (const z of [bounds.minZ, bounds.maxZ]) this.box(this.roof, width + .5, .18, .18, centerX, 3.25, z, 0x78bdb1, true);
    for (const x of [bounds.minX, bounds.maxX]) this.box(this.roof, .18, .18, depth, x, 3.25, centerZ, 0x78bdb1, true);
    this.text(this.property, state.shopName.toUpperCase(), FRONTAGE_NAMES[state.frontageLevel].toUpperCase(), Math.min(width - .5, 11), centerX, 3, 8.27);
    this.text(this.property, 'OPEN 24 / 7', 'PLAY • BUILD • BELONG', 2.2, 3.5, 1.25, 8.3, '#ffe6b3');
    this.text(this.property, 'NEIGHBORHOOD CUP', 'COMPETE AT TOURNAMENT PLAZA', 2.1, -3.5, 1.3, 8.3, '#ded0ff');
    if (state.frontageLevel >= 1) for (let x = bounds.minX; x < bounds.maxX; x++) this.box(this.property, 1, .15, 1.1, x + .5, 2.55, 8.65, Math.floor(x) % 2 ? 0x64b9a7 : 0x476e93);
    if (state.frontageLevel >= 2) for (const x of [-2, 2]) {
      this.box(this.property, .65, .6, .65, x, .3, 9, 0x6a8175); this.box(this.property, .6, .6, .6, x, .85, 9, 0x81b08a);
    }
    if (state.frontageLevel >= 3) {
      for (const x of [-1.3, 1.3]) this.box(this.property, .18, 2.8, .18, x, 1.4, 8.45, 0xa49bdc, true);
      this.box(this.property, 2, .03, 1.8, 0, .09, 9.1, 0x785c95);
    }
    if (construction) {
      this.constructionTime = 3.5; this.disposeGroup(this.construction);
      for (let x = bounds.minX; x <= bounds.maxX; x += 3) {
        this.box(this.construction, .12, 3.8, .12, x, 1.9, bounds.minZ - .25, 0xe5b66a);
        this.box(this.construction, 2.7, .2, .2, x + 1.35, 2.4, bounds.minZ - .25, 0xe5b66a);
      }
      this.text(this.construction, 'BUILDING YOUR NEXT CHAPTER', 'NEW WING OPENING', 8, centerX, 4.2, bounds.maxZ, '#ffe0a3');
    }
    this.setView(this.view);
  }

  updatePoster(state: NeighborhoodState): void {
    this.plaza.visible = !state.arena;
    if (state.arena) { if (this.poster) this.poster.visible = false; return; }
    const event = state.event, key = `${event?.status}:${event?.served}:${state.eventsWon}`;
    if (key === this.posterKey) return;
    this.posterKey = key;
    if (this.poster) { (this.poster.material as THREE.MeshBasicMaterial).map?.dispose(); this.poster.geometry.dispose(); (this.poster.material as THREE.Material).dispose(); this.group.remove(this.poster); }
    this.poster = this.text(this.group, event?.status === 'active' ? 'NEIGHBORHOOD CUP • LIVE' : event?.status === 'won' ? 'DISTRICT CHAMPION!' : 'NEIGHBORHOOD CUP',
      event?.status === 'active' ? `${event.served} / 3 PLAYERS SERVED • $500 PRIZE` : `WIN $500 + REPUTATION • ${state.eventsWon} TITLES WON`, 8.5, 12, 2.8, 28.1, '#e1cdff', '#343455');
  }

  setLighting(period: 'day' | 'evening' | 'night'): void {
    const intensity = period === 'day' ? .05 : 1.8;
    if (!this.lamps.length || (this.lamps[0].material as THREE.MeshStandardMaterial).emissiveIntensity === intensity) return;
    for (const lamp of this.lamps) (lamp.material as THREE.MeshStandardMaterial).emissiveIntensity = intensity;
  }
  get canReceiveBus(): boolean { return !!this.bus && this.busPhase === 'away'; }

  arriveBus(): void {
    if (!this.bus || this.busPhase !== 'away') return;
    this.bus.visible = true; this.bus.position.x = 34; this.busPhase = 'arriving';
  }
  update(delta: number, camera?: THREE.Camera): void {
    this.updateScenery(delta,camera);
    this.advanceBus(delta);
  }

  updateScenery(delta: number, camera?: THREE.Camera): void {
    this.elapsed += delta;
    if (this.treeCrowns) this.treeCrowns.rotation.z = Math.sin(this.elapsed * .7) * .0015;
    if (this.constructionTime > 0) { this.constructionTime -= delta; if (this.constructionTime <= 0) { this.disposeGroup(this.construction); this.setView(this.view); } }
    const crossingBusy = this.busPhase === 'stopped' || this.crossingOccupied();
    for (const vehicle of this.vehicles) {
      if (Math.abs(vehicle.mesh.position.z - NAVIGATION.roadCenterZ) < 2 && crossingBusy &&
        (vehicle.direction > 0 ? vehicle.mesh.position.x > -5 && vehicle.mesh.position.x < -2.4 : vehicle.mesh.position.x < 5 && vehicle.mesh.position.x > 2.4)) continue;
      vehicle.mesh.position.x += vehicle.speed * vehicle.direction * delta;
      if (Math.abs(vehicle.mesh.position.x) > vehicle.limit) vehicle.mesh.position.x = -vehicle.limit * vehicle.direction;
    }
    for (const walker of this.walkers) {
      walker.group.position.x += walker.speed * walker.direction * delta;
      if (camera) {
        const point = this.walkerScreenPosition.copy(walker.group.position).applyMatrix4(this.group.matrixWorld).project(camera);
        walker.group.visible = Math.abs(point.x) <= 1.15 && Math.abs(point.y) <= 1.15;
      }
      if (this.loungeTraffic.parent === this.group && walker.group.visible) walker.mixer?.update(delta);
      if (walker.group.position.x > walker.maxX || walker.group.position.x < walker.minX) { walker.direction *= -1; walker.group.rotation.y = walker.direction * Math.PI / 2; }
    }
  }

  advanceBus(delta: number): void {
    if (this.bus) {
      if (this.busPhase === 'arriving') {
        this.bus.position.x = Math.max(NAVIGATION.busX, this.bus.position.x - 7 * delta);
        if (this.bus.position.x <= NAVIGATION.busX) {
          this.busPhase = 'stopped'; this.busStopTime = 0; this.passengersReleased = 0; this.nextPassengerAt = 0;
        }
      } else if (this.busPhase === 'stopped') {
        this.busStopTime += delta;
        if (this.passengersReleased < this.busPassengerCount && !this.passengerLoading && this.busStopTime >= this.nextPassengerAt) {
          const index = this.passengersReleased;
          this.nextPassengerAt = this.busStopTime + .48;
          if (this.onBusPassenger) {
            this.passengerLoading = true;
            this.onBusPassenger(index).then(() => { this.passengersReleased++; }).catch((error) => console.warn('Could not unload bus passenger.', error))
              .finally(() => { this.passengerLoading = false; });
          } else this.passengersReleased++;
        }
        if (this.busStopTime >= 7 && this.passengersReleased === this.busPassengerCount && !this.passengerLoading) this.busPhase = 'leaving';
      }
      else if (this.busPhase === 'leaving') { this.bus.position.x -= 7 * delta; if (this.bus.position.x < -35) { this.bus.visible = false; this.busPhase = 'away'; } }
    }
  }
  getLocationPoint(id: string): THREE.Vector3 | null {
    const place = DISTRICT_PLACES.find((entry) => entry.id === id);
    if (!place) return null;
    const point = new THREE.Vector3(place.x, place.y, place.z);
    if (!this.room) return point;
    if (id === 'workshop') point.x = this.workshop.position.x;
    if (id === 'cafe') point.x = this.cafe.position.x;
    if (id === 'parking') point.x = this.parking.position.x;
    if (id === 'expansion') point.set((this.room.minX + this.room.maxX) / 2, 1.8, this.room.minZ - 1.6);
    return point;
  }
}
