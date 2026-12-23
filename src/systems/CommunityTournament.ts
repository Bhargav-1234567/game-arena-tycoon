import * as THREE from 'three';
import { Customer } from '../entities/Customer.ts';
import type { GamingStation } from '../entities/GamingStation.ts';
import type { PlacementSystem } from './PlacementSystem.ts';
import type { NeighborhoodSystem } from './NeighborhoodSystem.ts';
import { scoreboard } from '../data/OfficeBusiness.ts';
import { arenaRound } from '../data/TournamentArena.ts';
import { NAVIGATION } from '../data/world-layout.ts';

export class CommunityTournament {
  private readonly players: Customer[] = [];
  private readonly markers = new Map<GamingStation, THREE.Sprite>();
  private readonly banner = document.createElement('button');
  private readonly burst = document.createElement('div');
  private loaded = 0;
  private ending = 0;
  private released = false;
  private readonly badge = new THREE.SpriteMaterial({ transparent: true, depthTest: false });
  private summary = '';

  constructor(parent: HTMLElement, open: () => void) {
    this.banner.className = 'community-score';
    this.banner.hidden = true;
    this.banner.onclick = open;
    this.burst.className = 'community-burst';
    parent.append(this.banner, this.burst);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    ctx.font = '64px system-ui'; ctx.textAlign = 'center'; ctx.fillText('🏆', 48, 74);
    this.badge.map = new THREE.CanvasTexture(canvas);
    this.badge.map.colorSpace = THREE.SRGBColorSpace;
  }

  unloadVisuals(): void {
    for (const guest of this.players) guest.unloadVisual();
  }

  async restoreVisuals(): Promise<void> {
    await Promise.all(this.players.map(guest => guest.restoreVisual()));
  }

  get clearing(): boolean { return this.markers.size > 0 || this.players.length > 0; }

  activeIds(ids: ReadonlySet<string>): ReadonlySet<string> {
    if (!this.players.length) return ids;
    const active = new Set(ids);
    for (const c of this.players) if (c.state === 'GAMING' && c.assignedStation) active.add(c.assignedStation.id);
    return active;
  }

  get seated(): boolean {
    return this.players.length === 4 && this.players.every(c => c.state === 'GAMING' && c.assignedStation?.powerAvailable);
  }

  near(x: number, z: number): boolean {
    return this.players.some(c => Math.abs(c.group.position.x - x) < 1.35 && Math.abs(c.group.position.z - z) < 1.85);
  }

  private show(text: string) {
    if (text === this.summary) return;
    this.summary = text;
    this.banner.textContent = text;
    this.banner.hidden = !text;
  }

  private celebrate() {
    for (let i = 0; i < 64; i++) {
      const paper = document.createElement('i');
      paper.style.left = Math.random() * 100 + '%';
      paper.style.background = ['#ffcf45', '#6cfbd5', '#f789ce', '#80baff'][i % 4];
      paper.style.animationDelay = Math.random() * .8 + 's';
      this.burst.append(paper);
    }
  }

  update(dt: number, system: NeighborhoodSystem, layout: PlacementSystem, scene: THREE.Scene) {
    const booking = system.office.booking;
    if (!booking?.stations.length && !this.markers.size && !this.players.length && this.ending <= 0) return;
    if (booking?.stations.length && !this.markers.size) {
      this.released = false;
      for (const id of booking.stations) {
        const pc = layout.stations.get(id);
        if (!pc) continue;
        pc.tournamentReserved = true;
        const badge = new THREE.Sprite(this.badge);
        badge.scale.setScalar(.62);
        badge.position.copy(pc.group.position);
        badge.position.y += 2.1;
        badge.renderOrder = 50;
        scene.add(badge);
        this.markers.set(pc, badge);
      }
    }
    const pcs = [...this.markers.keys()];
    if (booking?.stations.length) {
      const ready = pcs.filter(p => p.powerAvailable && !p.serviceOwner && !p.isUpgrading &&
        !p.needsService && !p.accessIssue && !p.isOccupied).length;
      if (!this.players.length && ready === 4) {
        this.loaded = 0;
        pcs.forEach((pc, i) => {
          const c = new Customer('competitor_' + pc.id);
          this.players.push(c);
          c.gridSystem = layout.gridSystem;
          c.collisionSystem = layout.collisionSystem;
          c.gamingDuration = Infinity;
          const start = new THREE.Vector3((i % 2 ? 1 : -1) * (2 + Math.floor(i / 2) * 1.1), 0, NAVIGATION.sidewalkZ);
          void c.build(start).then(() => {
            if (!this.players.includes(c) || this.released) { c.dispose(); return; }
            this.loaded++;
          }).catch(error => console.warn('Tournament player failed to arrive', error));
        });
      }
      if (this.loaded === 4 && this.players.length === 4 && ready === 4 && this.players.every(c => c.state === 'SPAWNING')) {
        this.players.forEach((c, i) => {
          scene.add(c.group);
          c.onEntranceReached = () => c.dispatch(pcs[i], false);
          c.setWaypoints([NAVIGATION.sidewalkZ, NAVIGATION.doorZ, NAVIGATION.insideZ]
            .map(z => new THREE.Vector3(NAVIGATION.doorX, 0, z)), 'WALKING_TO_ENTRANCE');
        });
      }
      const score = booking.match;
      this.show(booking.preparation ? '🏆 ' + (this.players.length && this.loaded === 4
        ? (this.players.some(c => c.assignedStation?.powerAvailable === false) ? 'Restore power · ' : 'Players arriving · ') + this.players.filter(c => c.state === 'GAMING').length + '/4 seated'
        : 'Preparing · ' + ready + '/4 PCs ready') + ' · ' + Math.ceil(booking.preparation) + 's'
        : '🏆 ' + scoreboard(score) + ' · Round ' + arenaRound(score) + ' · ' + Math.ceil(score.remaining) + 's');
    } else if (!this.released) {
      this.released = true;
      const won = system.office.cooldown > 0;
      this.show(won ? '🏆 ' + system.office.history[0] + ' · Collect at the office' : 'Tournament cancelled · Investment refunded');
      if (won) this.celebrate();
      this.ending = 5;
      for (const [pc, marker] of this.markers) {
        pc.tournamentReserved = false;
        marker.removeFromParent();
      }
      this.markers.clear();
      for (const c of this.players) {
        if (c.state === 'GAMING') c.finishSession(0);
        else if (c.state !== 'DESPAWNED' && c.state !== 'SPAWNING') c.leave();
      }
    }
    for (const c of this.players) if (c.state !== 'SPAWNING') c.update(dt);
    if (this.released) {
      this.ending -= dt;
      if (this.ending <= 0) {
        this.show('');
        this.burst.replaceChildren();
        if (this.players.every(c => c.state === 'DESPAWNED' || c.state === 'SPAWNING') || this.ending < -48) {
          for (const c of this.players) { c.releaseStation(); c.group.removeFromParent(); c.dispose(); }
          this.players.length = this.loaded = 0;
        }
      }
    }
  }
}
