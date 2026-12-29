import { NETWORK_ENABLED, utilityEnabled } from '../data/NetworkPolicy.ts';
import type { GameSaveState, SavedStationData } from '../services/SaveManager.ts';
import { chillSlots, vrRefreshments } from '../data/ChillLayout.ts';
import { recreationSlots } from '../data/Recreation.ts';
import { premiumRows, premiumParts } from '../data/PremiumStation.ts';
import { VR_EQUIPMENT, VR_MAX_SYSTEMS, vrBaySlot } from '../data/VRRoom.ts';
import { newOffice } from '../data/OfficeBusiness.ts';
import { ARENA_EQUIPMENT } from '../data/TournamentArena.ts';
import { LOUNGE_FINISH_KEYS } from '../data/LoungeDesign.ts';
import { HARDWARE_PARTS, getPart } from '../data/parts.ts';
import { STORE_GAMES } from '../data/GameStore.ts';
import { vendingTier } from '../data/vending.ts';
import { MAX_HIRED_RECEPTIONISTS, MAX_RAISES, STAFF_ROLES } from '../data/employees.ts';
import { EMPLOYEE_ROOM_X, EMPLOYEE_ROOM_WIDTH, MAX_LOUNGE_EXPANSIONS, MAX_RECEPTION_COUNTERS,
  RECEPTION_COUNTER_SPACING, STARTER_PC_ROW, WAITING_SOFA, ZONED_ROOM_FOOTPRINTS, ZONED_STARTER_RECEPTION } from '../data/world-layout.ts';
import { INFRASTRUCTURE_CATALOG, type InfrastructureProviderKind } from '../data/infrastructure.ts';
import { generatorSlot } from '../entities/GeneratorModels.ts';
import { tankCapacity, tankSlot } from '../systems/GameZoneWater.ts';
import { networkSlot } from '../systems/GameZoneNetwork.ts';
import { acMount } from '../systems/GameZoneCooling.ts';
import { newInfrastructureState } from '../systems/InfrastructureSystem.ts';
import { newNeighborhoodState } from '../systems/NeighborhoodSystem.ts';
import { PUZZLE_LEVELS } from '../puzzle/catalog.ts';
import { SNAKE_LEVELS } from '../gamelab/snake/levels.ts';
import { CITY_RUSH_MILESTONES } from '../gamelab/cityrush/CityRushEngine.ts';
import { COOKING_LEVELS, COOKING_RECIPES } from '../gamelab/cooking/catalog.ts';
import type { MiniGameProgress, WorkshopState } from '../systems/WorkshopSystem.ts';

// Seed the pending save directly so no first-clear payouts or pass XP are issued.
function completeGameLab(workshop: WorkshopState): void {
  workshop.completed = PUZZLE_LEVELS.map(level => level.number);
  workshop.highestUnlocked = PUZZLE_LEVELS.length;
  workshop.wins = Math.max(workshop.wins, workshop.completed.length);
  workshop.session = null;

  const games = workshop.miniGames ??= {};
  function complete(id: string, levels: number[]): MiniGameProgress {
    const progress = games[id] ??= {
      currentLevel: 1, completedLevels: [], bestScore: 0, bestDistance: 0, sessionsCompleted: 0,
    };
    progress.completedLevels = levels;
    progress.currentLevel = Math.max(progress.currentLevel, ...levels);
    progress.sessionsCompleted = Math.max(progress.sessionsCompleted, levels.length);
    return progress;
  }

  complete('game_02', SNAKE_LEVELS.map(level => level.number));
  const city = complete('game_03', CITY_RUSH_MILESTONES.map(milestone => milestone.id));
  city.bestDistance = Math.max(city.bestDistance, ...CITY_RUSH_MILESTONES.map(milestone => milestone.distance));
  workshop.cityRushStarted = true;

  const kitchen = complete('game_04', COOKING_LEVELS.map(level => level.number));
  kitchen.cooking = {
    version: 2,
    runs: Math.max(kitchen.cooking?.runs ?? 0, kitchen.sessionsCompleted),
    scores: kitchen.cooking?.scores ?? {},
    stars: Object.fromEntries(COOKING_LEVELS.map(level => [level.id, 3])),
    tutorials: COOKING_RECIPES.map(recipe => recipe.id),
  };
}

// Only called on the pending development save. Live geometry is rebuilt by normal startup.
export function maximizeZone(save: GameSaveState): void {
  const stage = MAX_LOUNGE_EXPANSIONS;
  const bounds = { ...ZONED_ROOM_FOOTPRINTS[stage], maxX: EMPLOYEE_ROOM_X + EMPLOYEE_ROOM_WIDTH + 8 };
  save.expansionCount = stage;
  save.lobbyLayout = 'zoned';
  save.employeeRoomX = EMPLOYEE_ROOM_X;
  save.studioLayout = 'east';
  save.officeLevels = Array(7).fill(5);
  save.economy.deposits = {};
  const neighborhood = save.neighborhood ??= newNeighborhoodState();
  neighborhood.view = 'lounge';
  const office = neighborhood.office ??= newOffice();
  for (let rank=0;rank<4;rank++) office.completed[rank]=Math.max(30,office.completed[rank]);
  neighborhood.frontageLevel = 3;
  neighborhood.cafePartner = true;
  neighborhood.loungeDesign = Object.fromEntries(LOUNGE_FINISH_KEYS.map(key => [key, 5]));
  neighborhood.arena = { active: null, last: null, ...neighborhood.arena, level: 5, equipment: ARENA_EQUIPMENT.map(() => 5) };

  const stations: SavedStationData[] = [];
  const remaining = [...save.stations];
  function station(gridX: number, gridZ: number, premium?: SavedStationData['premium']) {
    const index = remaining.findIndex(s => s.gridX === gridX && s.gridZ === gridZ && s.premium?.kind === premium?.kind);
    const id = index < 0 ? crypto.randomUUID() : remaining.splice(index, 1)[0].id;
    stations.push({ id, gridX, gridZ, rotationIndex: STARTER_PC_ROW.rotation, premium,
      pcLevel: 4, monitorLevel: 4, chairLevel: 4, deskLevel: 4, keyboardLevel: 4, mouseLevel: 4, speakerLevel: 4, headphoneLevel: 4 });
  }
  for (let z: number = STARTER_PC_ROW.z; z >= -11; z -= 3) {
    for (let x: number = z <= -8 ? 4 : STARTER_PC_ROW.firstX; x + 2 <= bounds.maxX - 2; x += 2) station(x, z);
  }
  for (const { kind, z, columns } of premiumRows(bounds.maxX)) for (const x of columns) {
    station(x, z, { kind, levels: premiumParts[kind].map(() => 5) });
  }
  // Keep workshop links intact even for previously positioned PCs.
  for (const old of remaining) {
    const free = stations.find(s => s.premium?.kind === old.premium?.kind && !save.stations.some(p => p.id === s.id));
    if (!free) throw new Error('This layout has more PCs than the expanded lounge can fit.');
    free.id = old.id;
  }
  save.stations = stations;
  const workshop = save.workshop;
  completeGameLab(workshop);
  const games = workshop.gameLicenses ??= [];
  for (const { id, premium } of stations) {
    if (premium) continue;
    for (const part of HARDWARE_PARTS.filter(p => p.tier === 5)) {
      const current = workshop.parts.find(p => p.stationId === id && getPart(p.partId).slot === part.slot);
      if (current?.partId === part.id) continue;
      if (current) current.stationId = null;
      workshop.parts.push({ id: crypto.randomUUID(), partId: part.id, stationId: id });
    }
    for (const game of STORE_GAMES) {
      const installed = games.find(copy => copy.stationId === id && copy.gameId === game.id);
      if (installed?.expiresAt) installed.stationId = null;
      if (!installed || installed.expiresAt) games.push({ id: crypto.randomUUID(), gameId: game.id, stationId: id });
    }
  }

  save.receptions = Array.from({ length: MAX_RECEPTION_COUNTERS }, (_, i) => ({
    ...ZONED_STARTER_RECEPTION, gridZ: ZONED_STARTER_RECEPTION.gridZ - i * RECEPTION_COUNTER_SPACING,
    id: save.receptions?.[i]?.id ?? 'counter_dev_' + i, level: 4
  }));
  const previous = save.facilities;
  save.facilities = [];
  save.objects = [];
  for (const [item, , , gridX, gridZ, rotationIndex, key] of [...chillSlots(stage), ...vrRefreshments(stage),
    ['sofa_lvl1', '', '', WAITING_SOFA.gridX, WAITING_SOFA.gridZ, WAITING_SOFA.rotationIndex, 'waiting'] as const]) {
    const anchor = { gridX, gridZ, rotationIndex };
    const itemId = item.split('_')[0];
    if (!['vending', 'arcade', 'sofa'].includes(itemId)) {
      save.objects.push({ ...anchor, id: 'dev_' + key, itemId: item });
      continue;
    }
    const id = previous.find(f => f.gridX === gridX && f.gridZ === gridZ && f.itemId === itemId)?.id ?? 'dev_' + key;
    save.facilities.push({ ...anchor, id, itemId, level: itemId === 'sofa' ? 4 : 5,
      vendingStock: itemId === 'vending' ? vendingTier(5).stock : undefined,
      vendingProduct: itemId === 'vending' ? item.includes('food') ? 'food' : 'drink' : undefined });
  }
  for (let i = 0; i < VR_MAX_SYSTEMS; i++) {
    save.facilities.push({ ...vrBaySlot(i), rotationIndex: 0, id: previous.filter(f => f.vrWing)[i]?.id ?? 'dev_vr_' + i,
      itemId: 'vr', level: 5, vrWing: true, vrEquipment: VR_EQUIPMENT.map(() => 5) });
  }
  for (const { id, x, z } of recreationSlots.values()) {
    save.facilities.push({ id, gridX: x, gridZ: z, rotationIndex: 0, itemId: 'arcade', level: 5 });
  }

  const utilities = newInfrastructureState();
  if (NETWORK_ENABLED) utilities.ispTier = 5;
  else if (save.infrastructure) {
    utilities.ispTier = save.infrastructure.ispTier;
    utilities.providers.push(...save.infrastructure.providers.filter(unit => !utilityEnabled(unit.kind)));
  }
  for (const kind of Object.keys(INFRASTRUCTURE_CATALOG) as InfrastructureProviderKind[]) {
    if (!utilityEnabled(kind)) continue;
    const { capacities, maxUnits } = INFRASTRUCTURE_CATALOG[kind];
    const tier = capacities.length;
    for (let i = 0; i < maxUnits; i++) {
      const { x, z } = kind === 'airConditioner' ? acMount(bounds, i) : kind === 'waterTank' ? tankSlot(i)
        : kind === 'generator' ? generatorSlot(i) : networkSlot(kind, i);
      utilities.providers.push({ kind, id: 'dev_' + kind + i, tier, condition: 100, position: { x, z },
        commissionedOrder: i, mount: kind === 'airConditioner' ? i : undefined,
        waterLitres: kind === 'waterTank' ? tankCapacity(tier) : undefined });
    }
  }
  save.infrastructure = utilities;

  const workforce = save.workforce ??= { employees: [], litter: [], payrollSeconds: 0, owed: 0 };
  save.staff = STAFF_ROLES.map(role => {
    const team = workforce.employees.filter(e => e.role === role);
    if (role === 'collector') return { id: role, hiredCount: team.length };
    const count = role === 'receptionist' ? MAX_HIRED_RECEPTIONISTS : 2;
    for (let i = 0; i < count; i++) {
      const priority = role === 'receptionist' ? save.receptions![i].id : 'auto';
      const employee = team[i];
      if (employee) {
        employee.raises = MAX_RAISES;
        employee.priority = priority;
        delete employee.job;
      } else {
        const seed = workforce.employees.length;
        workforce.employees.push({ id: crypto.randomUUID(), name: ['Asha','Kabir','Sam','Sia','Jay','Ira','Raj','Tara','Dev','Mira'][seed],
          seed, role, priority, raises: MAX_RAISES, jobs: 0, x: 0, z: 8.85 });
      }
    }
    return { id: role, hiredCount: count + Number(role === 'receptionist') };
  });
}
