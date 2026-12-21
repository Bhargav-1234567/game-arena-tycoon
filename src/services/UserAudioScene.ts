import { AUDIO_POLICY } from '../data/AudioConfig.ts';
import { LOBBY_PORTALS, NAVIGATION, loungeRooms } from '../data/world-layout.ts';
import type { WorldBounds } from '../data/world-layout.ts';
import type { ArenaState } from '../data/TournamentArena.ts';
import { SoundManager } from './SoundManager.ts';

/** Audio-only observation, at 2 Hz; no customer simulation or render changes. */
export class UserAudioScene {
  private elapsed = 0;
  private phoneTime = 0;
  private atDoor = false;
  private matchActive = false;
  private vipId = '';
  update(dt: number, position: { x: number; z: number }, moving: boolean, night: boolean,
    crowd: number, watching: boolean, arena: Readonly<ArenaState> | undefined,
    vipId: string | undefined, office: { x: number; z: number } | undefined, bounds: WorldBounds, districtView: boolean): void {
    this.elapsed += dt;
    this.phoneTime += dt;
    if (this.elapsed < AUDIO_POLICY.backgroundCheckSeconds) return;
    this.elapsed = 0;
    const audio = SoundManager.getInstance();
    audio.setContext(watching ? 'tournament' : 'lounge', districtView ? night ? 'outsideNight' : 'outsideDay' : crowd > 0 ? 'inside' : 'quiet');
    const portals = [...LOBBY_PORTALS, ...loungeRooms(bounds).portals, { x: NAVIGATION.doorX, z: NAVIGATION.doorZ }];
    const nearDoor = moving && portals.some(portal => Math.hypot(portal.x - position.x, portal.z - position.z) < .8);
    if (nearDoor && !this.atDoor) audio.playEvent('doorOpen');
    this.atDoor = nearDoor;
    if (!districtView && !watching && office !== undefined && this.phoneTime >= AUDIO_POLICY.phoneIntervalSeconds &&
      Math.hypot(position.x - office.x, position.z - office.z) < AUDIO_POLICY.phoneRange) {
      audio.playNear('officePhone', office.x, office.z, position.x, position.z);
      this.phoneTime = 0;
    }
    if (watching && arena?.active && !this.matchActive) {
      audio.playEvent('tournamentStart'); audio.duck(AUDIO_POLICY.tournamentIntroDuckMs);
    }
    if (watching && !arena?.active && this.matchActive && arena?.postMatchRemaining) {
      audio.playEvent('tournamentWin'); audio.duck();
    }
    this.matchActive = !!arena?.active;
    if (vipId && vipId !== this.vipId) { audio.playEvent('vipArrival'); audio.duck(); }
    this.vipId = vipId ?? '';
  }
}
