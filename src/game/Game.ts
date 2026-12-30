import { DiamondPayments } from '../ui/DiamondPayments.ts';
import type { DiamondPayment } from '../data/DiamondEconomy.ts';
/// <reference types="vite/client" />
import { adInProgress, MONETIZATION_CONFIG, watchTestAd } from '../services/Monetization.ts';
import { internet } from '../services/InternetConnection.ts';
import { AdRewards } from '../ui/AdRewards.ts';
import { commitFields } from '../data/PremiumStore.ts';
import { loungeOffers, scaledCosts } from './PremiumUpgrades.ts';
import { maxPrice } from '../data/PremiumStore.ts';
import type { UpgradeOffer } from '../ui/ArcadeStore.ts';
import { NETWORK_ENABLED, utilityEnabled } from '../data/NetworkPolicy.ts';
import { revealPurchase } from '../data/PurchaseProgression.ts';
import { UserAudioScene } from '../services/UserAudioScene.ts';
import { Customer } from '../entities/Customer.ts';
import { FacilityOverview } from '../systems/FacilityOverview.ts';
import { StationOverview, OVERVIEW_HEIGHT } from '../systems/StationOverview.ts';
import { FrameMonitor } from '../ui/FrameMonitor.ts';
import { GuestBatch } from '../characters/GuestBatch.ts';
import { PerformancePanel } from '../ui/PerformancePanel.ts';
import { FirstPersonHands } from '../entities/FirstPersonHands.ts';
import { FirstPersonInterior } from '../systems/FirstPersonInterior.ts';
import { FirstPersonRooms } from '../systems/FirstPersonRooms.ts';
import { RearSection, REAR_CUT, inFront } from './RearSection.ts';
import { BranchBenchmark } from './BranchBenchmark.ts';
import { renderProbe } from './PerformanceProbe.ts';
import { maximizeZone } from './MaxZone.ts';
import { VipVisits } from '../systems/VipVisits.ts';
import { DAY_MS } from '../data/PremiumStore.ts';
import { offlineEarnings, offlineHourlyRate } from '../systems/OfflineEarnings.ts';
import { VipDialog } from '../ui/vip/VipDialog.ts';
import { vipSedan, VIP_STOP } from '../entities/VipModels.ts';
import { premiumColumns, premiumNames, premiumRows, type PremiumKind } from '../data/PremiumStation.ts';

import { chillSlots, vrRefreshments } from '../data/ChillLayout.ts';
import { geometryFor, rotatedPoint, overlaps } from '../systems/LayoutGeometry.ts';
import type { GamingStation } from '../entities/GamingStation.ts';
import { UtilityAnnex } from '../systems/UtilityAnnex.ts';
import { BeginnerCoach } from '../ui/BeginnerCoach.ts';
import { SoundManager } from '../services/SoundManager.ts';
import { TrainingGuide, type TrainingTip } from '../ui/TrainingGuide.ts';
import type { LessonId } from '../data/Training.ts';
import { campaign } from '../data/OfficeBusiness.ts';
import { playerSpeedMultiplier } from '../data/PlayerPowerups.ts';
import { meterState, RESOURCE_METERS, VISIBLE_RESOURCES, type ResourceKey, type ResourceReadings } from '../ui/ResourceMeters.ts';
import { EquipmentAlerts, type EquipmentAlert, type ResourceFault } from '../ui/EquipmentAlerts.ts';
import { BusArrivalScale, GuestDemand, customerFlowMultiplier, reputationDemand } from '../systems/GuestDemand.ts';
import { SECONDS_PER_GAME_HOUR } from '../data/simulation.ts';
import { InfrastructureSystem } from '../systems/InfrastructureSystem.ts';
import { CoolingSystem } from '../systems/CoolingSystem.ts';
import { AC_PRICES, acMount } from '../systems/GameZoneCooling.ts';
import { vendingStockOnLoad } from '../data/vending.ts';
import { ISP_UPGRADE_PRICES, NETWORK_PRICES, networkForecast, unrestrictedService, networkSlot } from '../systems/GameZoneNetwork.ts';
import { forecastGameZonePower, gameZoneLoads, infrastructureLoads, initialGenerators } from '../systems/GameZonePower.ts';
import { annexRooms, utilityPadPosition, UtilitySuite } from '../systems/UtilitySuite.ts';
import { drinkWaterPerSale, loungeWaterDemand, reserveWarning, waterEffects, waterForecast, equipmentWater, tankCapacity, tankPumpRate, tankSlot, WATER_TANK_PRICES, waterStock } from '../systems/GameZoneWater.ts';
import type { UtilityAction } from '../ui/UtilityPanel.ts';
import { GENERATOR_PRICES, UtilityPanel } from '../ui/UtilityPanel.ts';
import { generatorSlot } from '../entities/GeneratorModels.ts';
import { upgradePopularity } from '../data/EquipmentBalance.ts';
import { arenaElectricalDemand, electricalDemand, INFRASTRUCTURE_CATALOG, INFRASTRUCTURE_DEMAND, serverUnitsFor } from '../data/infrastructure.ts';
import type { WorldBounds } from '../data/world-layout.ts';
import { arenaValue } from '../data/TycoonJourney.ts';
import { playerDialogOpen } from '../ui/PlayerDialog.ts';
import { openSettings } from '../ui/SettingsDialog.ts';
import { StartupUI } from '../ui/StartupUI.ts';
import { openProfile, levelUp } from '../ui/ProfileDialog.ts';
import { selectSessionGame } from '../data/GameStore.ts';
import { employeeRoomAnchor, serviceWing, PLAZA_ENTRY, PLAZA_RETURN, MAX_RECEPTION_COUNTERS, RECEPTION_COUNTER_SPACING, EMPLOYEE_ENTRY_WALL_Z, EMPLOYEE_ROOM_LEVEL, EMPLOYEE_ROOM_WIDTH, EMPLOYEE_ROOM_X, RESERVED_PROPERTY, STARTER_PC_ROW, WAITING_SOFA, ZONED_STARTER_RECEPTION, lightPeriod } from '../data/world-layout.ts';
import type { ReceptionDesk } from '../entities/ReceptionDesk.ts';
import type { FacilityEntity } from '../entities/FacilityEntity.ts';
import { recreationItems, availableRecreation } from '../data/Recreation.ts';
import { VR_MAX_SYSTEMS, vrWingUnlocked, type VRWingStatus } from '../data/VRRoom.ts';

import { hallBounds, hallPads } from '../data/HallLayout.ts';
import { ARENA_BOUNDS, ARENA_EQUIPMENT, UNLOCK_HALL, upgradeCost, ARENA_PRICES, ARENA_UNLOCK_LEVEL } from '../data/TournamentArena.ts';
import { HallSurroundings } from '../systems/HallSurroundings.ts';
import type { TournamentArenaScene } from '../systems/TournamentArenaScene.ts';
import type { ArenaSettlement } from '../systems/NeighborhoodSystem.ts';
import { Workforce } from '../systems/Workforce.ts';
import { ReceptionUI } from '../ui/ReceptionUI.ts';
import { newShift } from '../systems/LoungeOperations.ts';
import type { Activity, UtilityRepair } from '../systems/LoungeOperations.ts';
import { ORIGINAL_CHARACTERS } from '../data/characters.ts';
import * as THREE from 'three';
import { SceneManager } from './SceneManager.ts';
import { CameraController, LOOK_SLOP } from './CameraController.ts';
import { GridSystem } from '../systems/GridSystem.ts';
import { PlacementSystem } from './../systems/PlacementSystem.ts';
import { CustomerSystem } from '../systems/CustomerSystem.ts';
import { EquipmentGlow } from '../systems/EquipmentGlow.ts';
import { EconomySystem, STARTING_BUSINESS_XP, STARTING_CASH, STARTING_REPUTATION } from '../systems/EconomySystem.ts';
import { StaffSystem } from '../systems/StaffSystem.ts';
import { ParticleSystem } from '../services/ParticleSystem.ts';
import { AssetManager } from '../services/AssetManager.ts';
import { ExpansionSystem } from '../systems/ExpansionSystem.ts';
import { OfficeManager } from '../entities/OfficeManager.ts';
import { CommunityTournament } from '../systems/CommunityTournament.ts';
import { ManagerOffice } from '../systems/ManagerOffice.ts';
import { ManagerOfficeDialog } from '../ui/manager-office/ManagerOfficeDialog.ts';
import { EmployeeRoom } from '../systems/EmployeeRoom.ts';
import { LoungeEntranceSign } from '../systems/LoungeEntranceSign.ts';
import { ZonedLobby } from '../systems/ZonedLobby.ts';
import { ExteriorEnvironmentSystem } from '../systems/ExteriorEnvironmentSystem.ts';
import { setCharacterStyle } from '../characters/CharacterStyle.ts';
import { TopBar } from '../ui/TopBar.ts';
import { entranceReachability } from '../systems/Navigation.ts';
import { revealFloorPads } from '../systems/PadVisibility.ts';
import { PhysicalCash, type PurchasePad } from '../systems/PhysicalCash.ts';
import { StationInspector } from '../ui/StationInspector.ts';
import { StatsModal } from '../ui/StatsModal.ts';
import { FloatingTextManager } from '../ui/FloatingTextManager.ts';
import { BUILDABLE_ITEMS } from '../data/assets.ts';
import { SaveManager } from '../services/SaveManager.ts';
import type { GameSaveState } from '../services/SaveManager.ts';
import { STARTING_DIAMONDS, starterWorkshop, WorkshopSystem } from '../systems/WorkshopSystem.ts';
import type { WorkshopState } from '../systems/WorkshopSystem.ts';
import { WorkshopUI } from '../ui/WorkshopUI.ts';
import { NeighborhoodSystem } from '../systems/NeighborhoodSystem.ts';
import type { NeighborhoodState, WorldView } from '../systems/NeighborhoodSystem.ts';
import { venueLoading } from '../ui/VenueLoading.ts';
import { NeighborhoodUI } from '../ui/NeighborhoodUI.ts';

const AC_ORDER = [0, 5, 2, 3, 6, 8, 1, 4, 7, 9];

export class Game {
  private readonly equipmentGlow = new EquipmentGlow();
  public neighborhood: NeighborhoodSystem;
  private readonly arenaFacade = new THREE.Group();
  private hall?: TournamentArenaScene;
  private hallScene?: THREE.Scene;
  private surroundings?: HallSurroundings;
  private hallCash?: PhysicalCash;
  private loadingHall = false;
  private hallKey = '';
  private backgroundTime = 0;
  private viewingArena = false;

  public neighborhoodUI: NeighborhoodUI;
  public workshop: WorkshopSystem;
  public workshopUI: WorkshopUI;
  private restored = SaveManager.getInstance().load();
  private readonly utilitySuite = new UtilitySuite();
  private readonly cooling = new CoolingSystem();
  private coolingElapsed = 0;
  private readonly serverRoom = new UtilitySuite('server');
  private readonly utilityAnnex = new UtilityAnnex();
  private readonly utilityPanel: UtilityPanel;
  private gameZoneKw = 0;
  private powerElapsed = 0;
  private drinkWaterFlow = 0;
  private waterClock = 0;
  private readonly drinkDraws: { time: number; litres: number }[] = [];
  private projectedWaterRate = 0;
  private readonly waterWarning = (extra: number) => {
    if (extra <= 0) return '';
    const stock = waterStock(this.infrastructure.snapshot().providers);
    return reserveWarning(stock.litres, stock.capacity, this.projectedWaterRate, extra);
  };
  private readonly offlinePower = new Set<string>();
  private powerHeadroomKw = 0;
  private readonly actualPowerKw = new Map<string, number>();
  private waterRefillRequested = false;
  private readonly serverUnitsByDevice = new Map<string, number>();
  private serverHeadroom = 0;
  private coolingHud = { powered: 0, installed: 0, pcDemand: 0, pcCapacity: 0, peopleDemand: 0, peopleCapacity: 0, projectedKw: 0 };
  private readonly infrastructure = new InfrastructureSystem(this.restored?.infrastructure);
  private readonly lobbyLayout = this.restored ? this.restored.lobbyLayout : 'zoned';
  private zonedLobby?: ZonedLobby;
  private readonly vip = VipVisits.restore(this.restored?.vip, this.restored?.timestamp);
  private readonly vipPanel = new VipDialog();
  private readonly vipCar = vipSedan();
  private vipRiding = false;
  private vipRetry = 0;
  private vipRefresh = 0;
  private vipOpenSeconds = 0;
  private readonly manager = new OfficeManager();
  private readonly office = new ManagerOffice(this.restored?.officeLevels, this.restored?.playerPowerups);
  private readonly community: CommunityTournament;
  private readonly officePanel = new ManagerOfficeDialog();
  private employeeRoom: EmployeeRoom;
  private readonly entranceSign = new LoungeEntranceSign();
  private guide?: TrainingGuide;
  // Route every event through the same gate, including check-ins while the player is away.
  private get training() { return this.cameraController.firstPerson ? this.guide : undefined; }
  private trainingReadings?: ResourceReadings;
  private trainingAt = 0;
  private trainingStars = 0;
  private trainingDay = 0;
  private journeyLevel = 0;
  private trainingLevel = 0;
  private inspectedId?: string;
  private ready = false;
  private autoSaveTimer = 0;
  private adRewards?: AdRewards;
  private away?: { at: number; rate: number };
  private pausedBackgroundDirty = true;
  public sceneManager: SceneManager;
  public cameraController: CameraController;
  public gridSystem: GridSystem;
  public placementSystem: PlacementSystem;
  public customerSystem: CustomerSystem;
  public expansionSystem: ExpansionSystem;
  public exteriorEnvironmentSystem: ExteriorEnvironmentSystem;
  public economySystem: EconomySystem;
  public staffSystem: StaffSystem;
  public workforce: Workforce;
  public particleSystem: ParticleSystem;

  public receptionUI: ReceptionUI;
  private readonly equipmentAlerts: EquipmentAlerts;
  private resourceAlerts: EquipmentAlert[] = [];
  public topBar: TopBar;
  private readonly physicalCash: PhysicalCash;
  private padRevision = '';
  private utilityPadNeeds = new Set<string>();
  private purchaseUtilitiesHealthy = true;
  private showOptionalPurchases = false;
  private purchaseUnlocks = new Set<string>(this.restored?.purchaseUnlocks ?? []);
  public stationInspector: StationInspector;
  public statsModal: StatsModal;
  public floatingTextManager: FloatingTextManager;

  private raycaster: THREE.Raycaster = new THREE.Raycaster();
  private mousePos: THREE.Vector2 = new THREE.Vector2();
  private groundPlane: THREE.Plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private clock: THREE.Clock = new THREE.Clock();

  constructor(canvas: HTMLCanvasElement, uiContainer: HTMLElement) {
    this.sceneManager = new SceneManager(canvas);
    this.guestBatch = new GuestBatch(this.sceneManager.scene);
    this.facilityOverview = new FacilityOverview(this.sceneManager.scene);
    this.stationOverview = new StationOverview(this.sceneManager.scene);
    this.cameraController = new CameraController(canvas);
    this.cameraController.fitStarterLounge = this.lobbyLayout === 'zoned';
    this.arenaFacade.visible = false;
    this.sceneManager.scene.add(this.arenaFacade);
    const existing = this.restored ? [...this.restored.stations, ...this.restored.facilities, ...(this.restored.objects ?? [])] : [];
    const roomX = this.restored?.employeeRoomX ?? employeeRoomAnchor(existing);
    this.employeeRoom = new EmployeeRoom(roomX);
    const roomRight = roomX + EMPLOYEE_ROOM_WIDTH;
    this.gridSystem = new GridSystem(2 * Math.max(-RESERVED_PROPERTY.minX, RESERVED_PROPERTY.maxX, roomRight + 8),
      2 * Math.max(-RESERVED_PROPERTY.minZ + 6, RESERVED_PROPERTY.maxZ));
    this.economySystem = new EconomySystem();
    this.staffSystem = new StaffSystem(this.economySystem);
    this.particleSystem = new ParticleSystem(this.sceneManager.scene);

    this.placementSystem = new PlacementSystem(
      this.sceneManager.scene,
      this.gridSystem,
      this.economySystem
    );
    this.placementSystem.particleSystem = this.particleSystem;
    this.placementSystem.getTechnicianMultiplier = () => this.staffSystem.getTechnicianMultiplier();

    this.customerSystem = new CustomerSystem(
      this.sceneManager.scene,
      this.placementSystem,
      this.economySystem
    );

    this.applyPlayerPowerups();
    this.customerSystem.zonedWaitingRoom = this.lobbyLayout === 'zoned';
    this.workforce = new Workforce(this.sceneManager.scene,this.placementSystem,this.staffSystem,this.customerSystem.operations);
    this.workforce.idleRoomPosition = (index) => this.employeeRoom.idlePosition(index);
    this.workforce.cashSites = () => Object.entries(this.economySystem.piles).flatMap(([id, amount]) => {
      if (amount <= 0) return [];
      const label = id === 'arena' || id === 'community' ? 'Tournament payout' :
        id.startsWith('vip-') ? 'VIP tip' : 'Cash pile';
      const point = this.cashPoint(id).clone().setY(0);
      return [{ id, label, point, collect: (avatar) => {
        const hand = !this.viewingArena && !this.loadingHall ? avatar.cashPickupPosition() : undefined;
        if (!this.physicalCash.collectBundle(id, () => this.save(), hand ? { point, target: hand } : undefined)) return 'failed';
        return this.economySystem.piles[id] ? 'more' : 'done';
      } }];
    });
    this.customerSystem.workforce = this.workforce;
    this.customerSystem.receptionHasPower = id => !this.offlinePower.has(id);
    this.customerSystem.isPersonHot = id => this.cooling.isPersonHot(id);
    this.customerSystem.isPcHot = id => this.cooling.isPcHot(id);
    this.customerSystem.getCashierMultiplier = desk => this.workforce.cashierRate(desk);
    this.staffSystem.onWages = amount => {
      const shift = this.customerSystem.operations.shift; shift.wages = (shift.wages ?? 0) + amount;
    };
    this.staffSystem.onChange = () => { this.workforce.sync(); this.stationInspector.refreshReception(); this.save(); };

    this.expansionSystem = new ExpansionSystem(
      this.sceneManager.scene,
      this.gridSystem,
      this.economySystem,
      this.particleSystem,
      this.lobbyLayout === 'zoned', roomRight
    );
    this.expansionSystem.extendUtilityFloor(this.infrastructure.snapshot().utilityFloorExtension ?? 0, false);
    this.expansionSystem.collisionSystem = this.customerSystem.collisionSystem;
    this.exteriorEnvironmentSystem = new ExteriorEnvironmentSystem(this.sceneManager.scene);
    this.exteriorEnvironmentSystem.buildArenaFacade(this.arenaFacade);

    // Setup UI components
    this.topBar = new TopBar(uiContainer, this.economySystem);
    this.utilityPanel = new UtilityPanel(uiContainer);
    this.utilityPanel.waterWarning = this.waterWarning;
    this.utilityPanel.onAction = (action, id, payment) => {
      if (!action.startsWith('buy') && action !== 'move-ac') this.changeUtility(action, id, false, payment);
    };
    this.utilityPanel.actualPower = id => this.actualPowerKw.get(id) ?? 0;
    this.utilityPanel.lightingLevel = () => this.neighborhood.state.loungeDesign?.lighting ?? 1;
    this.utilityPanel.onLocate = issue => this.cameraController.setCenter(issue.position.clone().setY(0));
    this.topBar.onVip = () => {
      if (!this.ready) return;
      this.vipPanel.open();
      this.refreshVipPanel();
    };
    this.vipPanel.invite = id => this.customerSystem.isOpen && this.vip.state.day === Math.floor(Date.now() / DAY_MS) &&
      this.vip.start('ad', id, this.vipEstimate(), () => this.save());
    this.topBar.onOpenUtilities = resource => this.openUtilities(resource);
    this.utilityPanel.onSection = resource => this.openUtilities(resource);
    this.placementSystem.getBuildWarning = item => {
      const peak = item.category === 'station' ? electricalDemand('pc').peak
        : item.id.startsWith('vending_food') ? electricalDemand('foodVending').peak
        : item.id.startsWith('vending') ? electricalDemand('drinkVending').peak
        : item.id.startsWith('arcade') ? electricalDemand('arcade').peak : 0;
      const electricity = peak > this.powerHeadroomKw + .001
        ? `Power shortfall · needs ${peak.toFixed(2)} kW, ${this.powerHeadroomKw.toFixed(2)} kW available. Marginal equipment may stay offline.` : '';
      return [electricity, this.waterWarning(this.purchaseWater(item.id))].filter(Boolean).join(' · ');
    };
    this.topBar.onToggleLounge = () => this.toggleLounge();
    this.topBar.onDevStatsPreset = preset => this.applyDevStatsPreset(preset);
    this.topBar.onCharacterStyle = style => {
      setCharacterStyle(this.sceneManager.scene, style);
      this.monitor.reset();
    };
    this.topBar.onTimePreset = minutes => {
      if (this.neighborhood.state.lighting !== 'auto') this.neighborhood.setLighting('auto');
      this.economySystem.timeMinutes = minutes;
    };
    this.topBar.bindFrameMonitor(this.monitor);
    this.debugPanel = new PerformancePanel(this.sceneManager, this.cameraController);
    this.topBar.bindRearSection(hidden => {
      this.debugPanel.cancel();
      this.hideRear = hidden;
      this.debugPanel.setRearHidden(hidden);
      this.monitor.reset();
      this.pausedBackgroundDirty = true;
    });
    this.topBar.onToggleFirstPerson = () => {
      this.debugPanel.cancel();
      const camera = this.cameraController;
      camera.previewPlayer(camera.firstPerson ? undefined : this.customerSystem.player.group);
      document.body.classList.toggle('first-person', camera.firstPerson);
      if (!camera.firstPerson) {
        this.firstPersonInterior.dispose();
        this.guide?.suspend();
      }
      this.trainingLevel = this.economySystem.level;
      this.trainingAt = 0;
      this.monitor.reset();
      this.pausedBackgroundDirty = true;
      return camera.firstPerson;
    };
    this.topBar.onPerformanceDebug = () => this.debugPanel.open();
    this.topBar.onCrowd = count => this.customerSystem.spawnCrowd(count);
    this.physicalCash = new PhysicalCash(this.sceneManager.scene, this.economySystem, undefined, this.customerSystem.operations.circles);
    const reserveNotice = document.createElement('output');
    reserveNotice.className = 'water-purchase-warning';
    let dismissReserve: number | undefined;
    this.physicalCash.onApproachPad = pad => {
      clearTimeout(dismissReserve);
      reserveNotice.remove();
      const warning = this.waterWarning(pad.waterLoad ?? 0);
      if (!warning) return;
      reserveNotice.textContent = warning;
      uiContainer.append(reserveNotice);
      dismissReserve = window.setTimeout(() => reserveNotice.remove(), 3500);
    };
    this.stationInspector = new StationInspector(uiContainer, this.economySystem, this.particleSystem);
    this.stationInspector.waterWarning = this.waterWarning;
    this.stationInspector.actualPower = id => this.actualPowerKw.get(id) ?? 0;
    this.stationInspector.actualServerUnits = id => this.serverUnitsByDevice.get(id) ?? 0;
    this.stationInspector.serverHeadroom = () => this.serverHeadroom;
    this.stationInspector.powerHeadroom = () => this.powerHeadroomKw;
    this.statsModal = new StatsModal(uiContainer, this.economySystem, this.staffSystem, this.placementSystem);
    this.floatingTextManager = new FloatingTextManager(uiContainer, this.cameraController.camera);
    this.workshop = new WorkshopSystem(this.restored?.workshop ?? starterWorkshop(), MONETIZATION_CONFIG.sandbox);
    this.economySystem.sessionBoost = () => this.workshop.doubleSessions;
    if (this.workshop.sandbox) {
      window.vipRewardProvider = {
        available: () => !this.workshop.adBlock(4),
        show: async (id, grant) => { if (await watchTestAd()) grant(id); }
      };
      this.vipPanel.testRemaining = () => this.workshop.adRemaining(4);
      this.vipPanel.invite = id => {
        this.workshop.rewardTestAd(4, id, true);
        return true;
      };
    }
    this.placementSystem.configureHardware = pc => { pc.installedParts = this.workshop.installedTiers(pc.id); };
    this.workshop.subscribe(() => {
      for (const pc of this.placementSystem.stations.values()) this.placementSystem.configureHardware?.(pc);
    });
    this.workshop.stationExists = (id) => this.placementSystem.stations.has(id);
    this.workshop.persist = (draft, cashChange = 0) => {
      const business = this.businessSnapshot(cashChange);
      if (!this.save(draft, this.neighborhood.state, cashChange, 0, business)) return false;
      if (cashChange < 0) this.economySystem.spend(-cashChange);
      else if (cashChange > 0) {
        this.economySystem.business = business;
        this.economySystem.earn(cashChange);
      }
      return true;
    };
    this.workshop.getBusinessLevel = () => this.economySystem.level;
    this.workshop.getCash = () => this.economySystem.cash;
    this.workshop.getStationIds = () => [...this.placementSystem.stations.keys()];
    this.workshopUI = new WorkshopUI(uiContainer, this.workshop, this.economySystem);
    this.workshopUI.watchAd = watchTestAd;
    this.workshopUI.repairOne = () => {
      const pc = [...this.placementSystem.stations.values()].find(p => p.needsService && !p.serviceOwner && !p.tournamentReserved);
      const machine = [...this.placementSystem.facilities.values()].find(f => f.needsService && !f.serviceOwner);
      const save = () => this.workshop.redeemRepair(draft => this.save(draft));
      if (pc) commitFields(pc, { sessionsSinceService: 0 }, save);
      else if (machine) commitFields(machine, { playsSinceService: 0 }, save);
      else throw new Error('No equipment needs repair. Your credit is saved.');
      return pc ? pc.currentPC.name : machine!.currentTier.name;
    };
    if (this.workshop.sandbox) this.adRewards = new AdRewards(uiContainer, this.workshop, this.workshopUI.repairOne);
    this.neighborhood = new NeighborhoodSystem(this.restored?.neighborhood);
    this.neighborhood.getCash = () => this.economySystem.cash;
    this.neighborhood.getPlayerLevel = () => this.economySystem.level;
    this.neighborhood.getReputation = () => this.economySystem.reputation;
    this.neighborhood.hasCoupon = key => this.workshop.storeCount(key) > 0;
    this.neighborhood.insideArena = () => this.viewingArena || this.loadingHall;
    this.workshopUI.onCampaign = index => this.neighborhood.advertise(index, true);
    this.workshopUI.onRentHall = () => this.neighborhood.buildArena(false, true);
    this.workshopUI.getOffers = () => this.premiumOffers();
    this.neighborhood.persist = (draft, cash, reputation, settlement, usePass, coupon, payment) => {
      const price = -cash;
      if (payment) cash = 0;
      const business = this.businessSnapshot(cash, settlement);
      if (payment) {
        if (!payment(price, w => this.save(w, draft, 0, reputation, business))) return false;
      } else if (coupon) {
        this.workshop.redeemStore([coupon], w => this.save(w, draft, cash, reputation, business));
      } else if (usePass) {
        this.workshop.useCoupon('tournament', undefined, (workshop) => this.save(workshop, draft, cash, reputation, business));
      } else if (settlement && !settlement.refund && cash > 0) {
        const piles = this.economySystem.piles;
        const key = settlement.community ? 'community' : 'arena';
        this.economySystem.piles = { ...piles, [key]: (piles[key] ?? 0) + cash };
        if (!this.save(this.workshop.state, draft, 0, reputation, business)) {
          this.economySystem.piles = piles;
          return false;
        }
        cash = 0;
      } else if (!this.save(this.workshop.state, draft, cash, reputation, business)) return false;
      this.economySystem.cash += cash;
      this.economySystem.business = business;
      this.economySystem.reputation = Math.min(100, Math.max(0, this.economySystem.reputation + reputation));
      return true;
    };
    this.neighborhoodUI = new NeighborhoodUI(uiContainer, this.neighborhood);
    const payments = new DiamondPayments(this.workshop, () => {
      this.utilityPanel.close();
      this.officePanel.dialog.close();
      this.workshopUI.open('store', 'gem');
    });
    for (const panel of [this.workshopUI, this.stationInspector, this.statsModal, this.utilityPanel,
      this.officePanel, this.neighborhoodUI]) panel.payments = payments;
    let lastCash = this.economySystem.cash;
    this.economySystem.subscribe(() => {
      if (lastCash === this.economySystem.cash) return;
      lastCash = this.economySystem.cash;
      payments.refresh();
    });
    this.community = new CommunityTournament(uiContainer, () => this.openOffice(true));
    this.neighborhoodUI.onPlanMatch = game => this.openOffice(true, game);
    this.neighborhood.officeAccess = {
      levels: this.office.levels,
      day: () => this.economySystem.day,
      copies: game => this.workshop.gameLicenses().filter(c => c.gameId === game && !c.stationId && !c.expiresAt).map(c => c.id),
      stations: tier => [...this.placementSystem.stations.values()].filter(pc =>
        !pc.premium && pc.group.visible && pc.powerAvailable && !pc.needsService && !pc.accessIssue &&
        !pc.serviceOwner && !pc.isUpgrading && (!tier || this.workshop.stationBuild(pc.id) >= tier))
        .map(pc => ({ id: pc.id, x: pc.gridX, z: pc.gridZ, busy: pc.isOccupied && !pc.currentGamerId?.startsWith('competitor_') })),
      arenaReachable: () => this.prepareArenaRoute(),
      seated: () => this.community.seated,
      clearing: () => this.community.clearing,
    };
    this.workshop.reservedCopy = id => !!this.neighborhood.office.booking?.copies.includes(id);
    this.workshop.reservedPC = id => !!this.neighborhood.office.booking?.stations.includes(id);
    this.customerSystem.onArrival = () => this.neighborhood.recordArrival();
    this.neighborhoodUI.onOpenCooling = () => this.openUtilities('cooling');
    this.neighborhoodUI.hasTournamentPass = () => this.workshop.couponCount('tournament') > 0;
    this.neighborhoodUI.canOpen = () => this.ready && !this.workshopUI.isOpen && !this.placementSystem.busy && !this.placementSystem.isMovingItem;
    this.neighborhoodUI.canReachArena = () => this.prepareArenaRoute();
    this.neighborhoodUI.onArenaView = () => void this.transitionHall(true);
    this.neighborhoodUI.onExitArena = () => void this.transitionHall(false);
    this.neighborhoodUI.onView = (view) => this.switchView(view);
    this.neighborhoodUI.onPuzzle = () => this.workshopUI.open('hub');
    this.neighborhoodUI.onZoom = (factor) => this.cameraController.zoomBy(factor);
    this.topBar.onTogglePurchases = () => {
      this.showOptionalPurchases = !this.showOptionalPurchases;
      this.padRevision = '';
      return this.showOptionalPurchases;
    };
    this.topBar.onExpand = () => {
      const marker = this.physicalCash.expansionPoint();
      if (marker) this.cameraController.setCenter(marker);
    };
    this.neighborhoodUI.onExpand = async () => {
      this.topBar.onExpand?.();
      return true;
    };
    this.neighborhoodUI.getLocationPoint = (id) => this.exteriorEnvironmentSystem.getLocationPoint(id);
    this.neighborhoodUI.getVRWing = () => ({
      count: this.placementSystem.vrSystemCount,
      unlocked: this.canOpenVRWing()
    });
    this.neighborhoodUI.onOpenVRReception = () => {
      this.switchView('lounge');
      const desk = this.placementSystem.receptionDesk;
      if (!desk) return;
      this.cameraController.setCenter(desk.group.position.clone());
      this.stationInspector.inspectReception(desk);
    };
    this.neighborhoodUI.onViewVRWing = () => this.viewVRWing();
    this.neighborhoodUI.getExpansion = () => ({ stage: this.expansionSystem.currentStage,
      price: this.expansionSystem.getCurrentPrice(), name: this.expansionSystem.getCurrentStageDef()?.name ?? 'District flagship complete' });
    this.neighborhoodUI.onModalChange = (open) => { this.cameraController.enabled = !open && !this.workshopUI.isOpen; this.statsModal.close(); };
    this.neighborhood.subscribe(() => this.updateNeighborhood());
    this.neighborhood.getMinutes = () => this.economySystem.timeMinutes;
    this.neighborhood.isLoungeOpen = () => this.customerSystem.isOpen;
    this.neighborhood.onBusArrival = () => {
      if (!this.exteriorEnvironmentSystem.canReceiveBus) return;
      const hour = this.economySystem.timeMinutes / 60;
      const peak = (hour >= 12 && hour < 14) || (hour >= 17 && hour < 21);
      this.customerSystem.refreshDemandCapacity();
      if (!this.customerSystem.busGroupSize) return;
      const passengers = this.busArrivalScale.next(this.customerSystem.busGroupSize * this.customerSystem.arrivalRate *
        (1 + this.neighborhood.trafficBoost / 100) * (!this.isNight && peak ? 1.2 : 1), this.isNight);
      if (!passengers) return;
      this.exteriorEnvironmentSystem.busPassengerCount = this.customerSystem.reserveBusDemand(
        passengers);
      if (!this.exteriorEnvironmentSystem.busPassengerCount) return;
      this.exteriorEnvironmentSystem.arriveBus();
      if (!this.viewingArena && !this.loadingHall) void Customer.prepareBusModels().catch(error => console.warn('Guest preparation skipped', error));
    };
    this.exteriorEnvironmentSystem.onBusPassenger = async (index) => {
      if (this.neighborhood.allowsBusArrivals()) await this.customerSystem.spawnBusPassenger(index);
      else this.customerSystem.cancelBusReservations();
    };
    this.exteriorEnvironmentSystem.crossingOccupied = () => this.customerSystem.getCrossingCount() > 0 ||
      this.staffSystem.employees.some(e => e.role === 'collector' && e.z > 12.8 && e.z < 18.8);
    this.customerSystem.demand = new GuestDemand();
    this.customerSystem.campaignTier = () => this.neighborhood.campaignTier;
    this.neighborhood.baseInterval = () => this.customerSystem.getSpawnInterval() * (1 + this.neighborhood.trafficBoost / 100);
    this.customerSystem.getSpawnInterval = () => {
      const state = this.neighborhood.state;
      const hour = this.economySystem.timeMinutes / 60;
      const peak = hour >= 12 && hour < 14 || hour >= 17 && hour < 21;
      const variety = new Set([...this.placementSystem.facilities.values()].map(item => item.type)).size;
      const titles = new Set(this.workshop.gameLicenses().filter(copy => copy.stationId).map(copy => copy.gameId)).size;
      const signage = this.placementSystem.decorObjects.some(o => o.visible && o.userData.item?.id === 'neon_sign_game');
      const appeal = 1 + (signage ? .02 : 0) + ((state.loungeDesign?.entrance ?? 1) - 1) * .02 +
        ((state.loungeDesign?.decor ?? 1) - 1) * .01 + state.frontageLevel * .08 + this.expansionSystem.currentStage * .025 +
        variety * .055 + Math.min(.2, titles * .025) + (state.cafePartner ? .06 : 0) +
        (state.event?.status === 'active' ? .12 : 0);
      return Math.max(.5, this.customerSystem.capacityArrivalInterval * this.economySystem.business.priceMultiplier /
        (reputationDemand(this.economySystem.reputation) * appeal * (peak ? 1.3 : 1))) / customerFlowMultiplier(this.isNight) / (1 + this.neighborhood.trafficBoost / 100);
    };
    this.customerSystem.onCustomerServed = () => {
      try { this.neighborhood.recordCustomer(); } catch (error) { console.warn('Tournament progress could not be saved:', error); }
    };
    this.workshopUI.getStations = () => [...this.placementSystem.stations.values()].map((station, i) => ({
      id: station.id, name: station.premium ? premiumNames[station.premium.kind] + ' #' + station.id.slice(-4) : `PC ${i + 1} · ${station.currentPC.name}`
    }));
    this.workshopUI.canOpen = () => this.ready && !this.placementSystem.busy && !this.placementSystem.isMovingItem;
    this.workshopUI.onModalChange = (open) => {
      if (open && this.workshopUI.isGameLab) this.training?.progress.offer('lab');
      this.pausedBackgroundDirty = true;
      this.cameraController.enabled = !open;
      if (open) {
        this.neighborhoodUI.close();
        this.statsModal.close();
        void this.placementSystem.setBuildItem(undefined);
        this.stationInspector.closeAll();
      }
    };
    this.stationInspector.setWorkshop(this.workshop);
    this.stationInspector.onUpgradeComplete = draft => this.save(draft);
    this.stationInspector.getReceptionCount = () => this.placementSystem.receptionDesks.size;
    this.stationInspector.useVRRoomCoupon = (facilityId, componentIndex) => {
      const facility = this.placementSystem.facilities.get(facilityId);
      if (!facility) return false;
      const bonus = upgradePopularity(facility.vrEquipment[componentIndex] + 1);
      this.workshop.useCoupon('vr', undefined, (workshop) =>
        this.save(workshop, this.neighborhood.state, 0, bonus, this.businessSnapshot(0), { facilityId, componentIndex }));
      this.economySystem.addReputation(bonus);
      return true;
    };
    this.statsModal.onSave = draft => this.save(draft);
    this.expansionSystem.onSave = () => { this.save(); };
    window.addEventListener('pagehide', () => this.markAway());
    window.addEventListener('pageshow', () => this.returnFromAway());
    internet.addEventListener('change', () => {
      if (internet.online) this.returnFromAway();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.markAway();
      else this.returnFromAway();
    });
    window.addEventListener('resize', () => { this.pausedBackgroundDirty = true; });
    window.addEventListener('storage', (event) => {
      if (event.key !== SaveManager.getInstance().key || !this.ready) return;
      this.ready = false;
      this.cameraController.enabled = false;
      const warning = document.createElement('section');
      warning.className = 'startup-error'; warning.setAttribute('role', 'alert');
      const detail = document.createElement('p'); detail.textContent = 'This lounge changed in another tab. Reload to continue with the latest progress.';
      const reload = document.createElement('button'); reload.className = 'workshop-primary'; reload.textContent = 'Reload lounge'; reload.onclick = () => location.reload();
      warning.append(detail, reload); uiContainer.append(warning);
    });

    this.expansionSystem.onFloatingText = (text, pos, color) => {
      this.floatingTextManager.spawn(text, pos, color);
    };

    this.expansionSystem.onExpansionChanged = () => {
      this.rebuildLoungeRooms();
      this.placeUtilitySuite(this.expansionSystem.currentBounds);
      this.save();
      this.placementSystem.refreshLayout();
      this.exteriorEnvironmentSystem.setProperty(this.expansionSystem.currentBounds, this.neighborhood.state, true);
      this.applyView(this.neighborhood.state.view);
      this.neighborhoodUI.refresh();
    };

    this.topBar.onProfile = () => this.showProfile();
    this.topBar.onSettings = () => openSettings(() => this.save());
    this.topBar.onHome = () => {
      if (this.markAway()) StartupUI.returnHome();
      else window.alert('Could not save your lounge. Finish any active placement and try again.');
    };
    this.topBar.onOpenStats = () => {
      this.statsModal.open();
    };

    this.receptionUI = new ReceptionUI(uiContainer, this.customerSystem, () => this.ready &&
      this.cameraController.mode === 'lounge' && !this.workshopUI.isOpen && !this.neighborhoodUI.isOpen &&
      !this.training?.isOpen && !this.statsModal.isModalOpen() && !this.vipPanel.dialog.open && !this.officePanel.dialog.open && !this.utilityPanel.isOpen && !this.placementSystem.activeItem && !this.placementSystem.busy);
    this.equipmentAlerts = new EquipmentAlerts(uiContainer);
    this.equipmentAlerts.onOpenResource = key => this.openUtilities(key);
    this.stationInspector.workforce = this.workforce;
    this.statsModal.workforce = this.workforce;
    this.statsModal.onLocate = id => {
      const actor = this.workforce.workers.get(id);
      if (actor) { this.switchView('lounge'); this.cameraController.setCenter(actor.avatar.group.position); }
    };
    this.customerSystem.selectStationGame = stationId => selectSessionGame(this.workshop.playableGames(stationId));
    this.customerSystem.onGameCompleted = (gameId, popularity) => {
      try { this.neighborhood.recordGameSession(gameId, popularity); }
      catch (error) { console.warn('Game session progression could not be saved.', error); }
    };
    this.customerSystem.hasPerformancePart = id => this.workshop.hasPerformancePart(id);
    this.statsModal.operations = this.customerSystem.operations;

    this.customerSystem.onFloatingText = (text, pos, color) => {
      if (this.viewingArena || this.loadingHall) return;
      this.floatingTextManager.spawn(text, pos, color);
    };

    this.placementSystem.onStationSelected = (station) => {
      if (station) this.trainingEquipment(station.id);
      this.stationInspector.inspectStation(station);
    };

    this.placementSystem.onReceptionSelected = (desk) => {
      this.stationInspector.inspectReception(desk);
    };

    this.placementSystem.onFacilitySelected = (facility) => {
      if (facility) this.trainingEquipment(facility.id);
      this.stationInspector.inspectFacility(facility);
    };

    this.placementSystem.onObjectSelected = (obj) => {
      this.stationInspector.inspectObject(obj);
    };

    this.placementSystem.onMoveModeChanged = (inMoveMode) => {
      if (inMoveMode) {
        this.stationInspector.closeAll();
      }
    };

    this.setupPointerEvents(canvas);
  }

  public async start(onProgress?: (message: string, completed?: number, total?: number) => void) {
    onProgress?.('Loading models');
    // 1. Preload user 3D assets for instant rendering
    const assetMgr = AssetManager.getInstance();
    await assetMgr.preload([
      // Building Kit Environment
      '/assets/models/game creation/Building Kit/Floor.glb',
      '/assets/models/game creation/Building Kit/Wall.glb',
      '/assets/models/game creation/Building Kit/Wall Window Square.glb',
      '/assets/models/game creation/Building Kit/Wall Doorway Square.glb',
      '/assets/models/game creation/Building Kit/Modern door.glb',
      '/assets/models/game creation/Building Kit/Wall Corner Column.glb',
      // Equipment & Peripherals (Lvl 1)
      'builtin:station-desk-1',
      'builtin:station-chair-1',
      'builtin:station-pc-1',
      'builtin:station-monitor-1',
      'builtin:station-keyboard-1',
      'builtin:station-mouse-1',
      'builtin:station-speaker-1',
      'builtin:station-headphones-1',
      // Facilities (Lvl 1 - 4)
      '/assets/models/furniture/counters/reception_lvl1.glb',
      '/assets/models/furniture/counters/reception_lvl2.glb',
      '/assets/models/furniture/counters/reception_lvl3.glb',
      '/assets/models/furniture/counters/reception_lvl4.glb',
      'builtin:facility-arcade-1',
      'builtin:facility-vending-1',
      '/assets/models/furniture/sofas/sofa_lvl1.glb',
      '/assets/models/furniture/sofas/sofa_lvl2.glb',
      '/assets/models/furniture/sofas/sofa_lvl3.glb',
      '/assets/models/furniture/sofas/sofa_lvl4.glb',
      // Original in-house meshes, rigs, textures and animation clips.
      ...ORIGINAL_CHARACTERS.map((character) => character.gamePath),
      // Exterior City Environment & Vehicles
      '/assets/models/environment/city/Big Building.glb',
      '/assets/models/environment/city/Building Green.glb',
      '/assets/models/environment/city/Brown Building.glb',
      '/assets/models/environment/city/Building Red.glb',
      '/assets/models/environment/city/Pizza Corner.glb',
      '/assets/models/environment/city/Car.glb',
      '/assets/models/environment/city/Sports Car.glb',
      '/assets/models/environment/city/SUV.glb',
      '/assets/models/environment/city/Police Car.glb'
    ], (completed, total) => onProgress?.('Loading models', completed, total));

    // 2. Build Floor Grid
    onProgress?.('Building your lounge');
    await this.gridSystem.buildFloor(this.sceneManager.scene);

    // 3. Build Perimeter Walls & Doorway from Building Kit
    await this.expansionSystem.setup();
    if (this.lobbyLayout === 'zoned') {
      this.zonedLobby = new ZonedLobby(this.employeeRoom.x === EMPLOYEE_ROOM_X);
      this.sceneManager.scene.add(this.zonedLobby.group);
    }
    this.sceneManager.scene.add(this.employeeRoom.group, this.office.group, this.vipCar, this.equipmentGlow.group);
    if (!NETWORK_ENABLED) {
      this.sceneManager.scene.add(this.manager.group);
      void this.manager.load().catch(error => console.warn('Office manager unavailable', error));
    }
    this.equipmentGlow.setAreas([
      { kind: 'office', group: this.office.group },
      { kind: 'tournament', group: this.arenaFacade },
    ]);
    this.sceneManager.scene.add(this.entranceSign.group, this.utilitySuite.group, this.serverRoom.group, this.utilityAnnex.group, this.cooling.group);
    this.placementSystem.collisionSystem.fixedObstacles = [
      ...(this.zonedLobby?.obstacles ?? []), ...this.employeeRoom.obstacles, ...this.office.obstacles,
    ];
    this.gridSystem.setOccupied(this.employeeRoom.x, 3, EMPLOYEE_ROOM_WIDTH, 5, true, 'employee-room');

    // 4. Initialize Exterior City Environment & Camera Borders
    this.cameraController.setPanBounds(-14, NETWORK_ENABLED ? Math.max(18, this.employeeRoom.x + EMPLOYEE_ROOM_WIDTH + 2)
      : serviceWing(this.employeeRoom.x).power.maxX, -12, 14);
    onProgress?.('Preparing the neighborhood');
    await this.exteriorEnvironmentSystem.init();

    // 5. Place Initial Starting Assets (Reception Counter + Receptionist + 2 Gaming Stations + Facilities)
    onProgress?.('Preparing equipment and customers');
    if (this.restored) {
      await this.placementSystem.restore(this.restored);
      if (this.lobbyLayout === 'zoned') {
        this.placementSystem.relocateOriginalStarterPCs();
      }
      const economy = this.restored.economy;
      if (this.restored.business) this.economySystem.business = structuredClone(this.restored.business);
      else this.economySystem.business.today.day = economy.day;
      this.economySystem.cash = economy.cash;
      this.economySystem.piles = { ...economy.piles };
      this.economySystem.deposits = { ...economy.deposits };
      this.economySystem.reputation = economy.reputation;
      this.economySystem.day = economy.day;
      this.economySystem.timeMinutes = economy.timeMinutes;
      this.staffSystem.restore(this.restored.staff,this.restored.workforce);
      this.workforce.restoreCounterAssignments();
      this.workforce.litter = this.restored.workforce?.litter ?? [];
      this.workforce.sync();
      for (const entry of this.restored.stations) this.placementSystem.stations.get(entry.id)!.sessionsSinceService = entry.sessionsSinceService ?? 0;
      for (const entry of this.restored.facilities) {
        const facility = this.placementSystem.facilities.get(entry.id)!;
        if (facility.type === 'vending') {
          facility.salesSinceRefill = facility.capacity - vendingStockOnLoad(facility.currentTier.level,
            entry.salesSinceRefill ?? 0, entry.vendingStock);
        }
        facility.playsSinceService = entry.playsSinceService ?? 0;
      }
      this.customerSystem.operations.shift = this.restored.shift ?? newShift(economy.day);
      this.customerSystem.operations.previous = this.restored.previousShift;
    } else {
      await this.setupInitialGamingRoom();
    }

    const infrastructure = this.infrastructure.snapshot();
    if (!infrastructure.providers.some(provider => provider.kind === 'generator')) {
      const peakKw = gameZoneLoads(this.placementSystem).reduce<number>((sum, load) => sum + load.peakKw, INFRASTRUCTURE_DEMAND.pump.activeKw);
      infrastructure.providers.push(...initialGenerators(peakKw));
      this.infrastructure.commit(infrastructure, () => true);
    }
    const waterState = this.infrastructure.snapshot();
    if (!waterState.providers.some(provider => provider.kind === 'waterTank')) {
      waterState.providers.push({ id: 'water-tank-1', kind: 'waterTank', tier: 1, condition: 100,
        commissionedOrder: 0, position: tankSlot(0), waterLitres: tankCapacity(1) });
    }
    if (!waterState.providers.some(provider => provider.kind === 'airConditioner')) {
      const tier = this.neighborhood.state.loungeDesign?.cooling ?? 1;
      for (const [index, mount] of (tier === 1 ? [0] : [0, 5]).entries()) {
        const { x, z } = acMount(this.expansionSystem.currentBounds, mount, this.employeeRoom.x);
        waterState.providers.push({ id: `ac-${index + 1}`, kind: 'airConditioner', tier, condition: 100,
          commissionedOrder: index, position: { x, z }, mount });
      }
    }
    if (NETWORK_ENABLED) for (const kind of ['network', 'server'] as const) {
      if (!waterState.providers.some(provider => provider.kind === kind)) {
        waterState.providers.push({ id: `${kind}-1`, kind, tier: 1, condition: 100, commissionedOrder: 0,
          position: networkSlot(kind, 0) });
      }
    }
    this.infrastructure.commit(waterState, () => true);
    this.rebuildLoungeRooms();
    this.placeUtilitySuite(this.expansionSystem.currentBounds);
    this.refreshPower(0);

    const savedPlayer = this.restored?.receptionist;
    await this.customerSystem.setupReceptionist(savedPlayer &&
      !this.placementSystem.collisionSystem.isPointBlocked(savedPlayer.x, savedPlayer.z) ? savedPlayer : undefined);
    const savedOpen = this.restored?.loungeOpen ?? !!this.restored;
    this.customerSystem.setOpen(savedOpen);
    await this.customerSystem.spawnInitialCustomer();
    this.trainingStars = this.economySystem.reputation;
    this.trainingDay = this.economySystem.day;
    this.trainingLevel = this.economySystem.level;
    this.guide = new TrainingGuide(SaveManager.getInstance().key, !this.restored, (id, page) => this.trainingTip(id, page));
    this.guide.beginner = new BeginnerCoach(this.guide.progress, {
      guests: this.customerSystem, economy: this.economySystem, layout: this.placementSystem,
      staff: this.workforce, utilities: this.infrastructure, lab: this.workshop, inspector: this.stationInspector,
      cash: this.physicalCash, cashPoint: id => this.cashPoint(id), workshopOpen: () => this.workshopUI.isOpen,
      vipActive: () => !!this.vip.state.active,
      room: () => utilityPadPosition(this.expansionSystem.currentBounds, 'generator', this.employeeRoom.x),
      success: () => SoundManager.getInstance().playClick()
    });
    this.utilityPanel.onLeaveResource = key => this.training?.progress.reviewUtility(key);
    this.topBar.onTraining = () => this.training?.open();
    this.topBar.onRestartTraining = () => {
      this.topBar.enterFirstPerson();
      this.trainingLevel = this.economySystem.level;
      this.trainingStars = this.economySystem.reputation;
      this.trainingDay = this.economySystem.day;
      this.inspectedId = undefined;
      this.training?.restart();
    };
    this.topBar.onQuickTip = id => this.training?.quickTip(id);
    this.statsModal.onView = crew => this.training?.progress.visit(crew ? 'staff' : 'reports');
    this.stationInspector.onEquipmentUpgraded = () => this.training?.progress.action('upgraded');
    this.customerSystem.onCheckedIn = playerServes => {
      if (playerServes) this.training?.progress.remember({ checked: true });
      this.training?.progress.action('checked');
    };
    this.physicalCash.onCollected = id => {
      this.training?.progress.remember(id.startsWith('vip-') ? { vipCollected: true } : { collected: true });
      this.training?.progress.action('collected');
    };
    this.physicalCash.onBuilt = pad => {
      if (!pad.fixedUtility && pad.id !== 'arena' && !pad.id.startsWith('expand_')) this.training?.progress.action('built');
    };
    await internet.wait();
    this.journeyLevel = this.economySystem.level;
    this.ready = true;
    if (this.restored?.loungeOpen) {
      this.away = { at: this.restored.timestamp, rate: this.restored.offlineHourlyRate ?? this.awayRate() };
      this.returnFromAway();
    }
    this.updateNeighborhood();
    this.applyView(this.neighborhood.state.view, true);
    if (matchMedia('(pointer: coarse) and (orientation: landscape)').matches) this.topBar.enterFirstPerson();
    if (this.away || !this.save()) {
      const warning = document.createElement('p');
      warning.className = 'save-warning';
      warning.setAttribute('role', 'alert');
      warning.textContent = 'Browser storage is unavailable. Puzzle rewards and inventory changes require saving. Enable storage and reload.';
      document.getElementById('ui-layer')?.append(warning);
    }

    // 7. Start Game Render Loop
    this.animate();
  }

  private async setupInitialGamingRoom() {
    const layout = [
      ['reception_counter', ZONED_STARTER_RECEPTION.gridX, ZONED_STARTER_RECEPTION.gridZ, ZONED_STARTER_RECEPTION.rotationIndex],
      ['station_bundle', STARTER_PC_ROW.firstX, STARTER_PC_ROW.z, STARTER_PC_ROW.rotation],
      ['station_bundle', STARTER_PC_ROW.firstX + 2, STARTER_PC_ROW.z, STARTER_PC_ROW.rotation],
      ['sofa_lvl1', WAITING_SOFA.gridX, WAITING_SOFA.gridZ, WAITING_SOFA.rotationIndex],
    ] as const;
    for (const [id, x, z, rotation] of layout) {
      this.placementSystem.setBuildItem(BUILDABLE_ITEMS.find((item) => item.id === id));
      for (let turn = 0; turn < rotation; turn++) this.placementSystem.rotate();
      this.placementSystem.updateHover(new THREE.Vector3(x, 0, z));
      if (!await this.placementSystem.tryPlace(true)) {
        console.warn('Starter furniture could not be placed:', id, x, z, this.placementSystem.validationMessage);
      }
    }

    // Clear active build item
    this.placementSystem.setBuildItem(undefined);
  }

  private setupPointerEvents(canvas: HTMLCanvasElement) {
    this.cameraController.placementActive = () => !!this.placementSystem.activeItem;
    const pointerDownPos = new THREE.Vector2();
    let activePointer: number | undefined;
    const touches = new Set<number>();
    let multiTouch = false;

    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        touches.add(e.pointerId);
        if (touches.size > 1) {
          multiTouch = true;
        }
      }
      if (this.workshopUI.isOpen || this.neighborhoodUI.isOpen) return;
      if (activePointer !== undefined) return;
      activePointer = e.pointerId;
      pointerDownPos.set(e.clientX, e.clientY);
    });

    canvas.addEventListener('pointercancel', (e) => {
      touches.delete(e.pointerId);
      if (activePointer === e.pointerId) {
        activePointer = undefined;
      }
      if (!touches.size) multiTouch = false;
    });

    const resetPointers = () => {
      activePointer = undefined;
      touches.clear();
      multiTouch = false;
    };
    window.addEventListener('blur', resetPointers);
    internet.addEventListener('change', resetPointers);
    window.addEventListener('resize', resetPointers);

    canvas.addEventListener('pointermove', (e) => {
      if (this.cameraController.firstPerson && e.pointerType === 'touch') {
        // A look gesture stays a drag even if the finger returns to its starting point.
        if (e.pointerId === activePointer &&
            Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > LOOK_SLOP) {
          activePointer = undefined;
        }
        return;
      }
      if (this.workshopUI.isOpen || this.vipPanel.dialog.open || this.officePanel.dialog.open || this.utilityPanel.isOpen || this.neighborhoodUI.isOpen || this.loadingHall || this.neighborhood.state.view === 'neighborhood') return;
      this.mousePos.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.mousePos.y = -(e.clientY / window.innerHeight) * 2 + 1;

      this.raycaster.setFromCamera(this.mousePos, this.cameraController.viewCamera);
      const sign = this.raycaster.intersectObject(this.entranceSign.group, true).length > 0;
      canvas.style.cursor = sign ? 'pointer' : 'default';
    });

    canvas.addEventListener('pointerup', (e) => {
      const isTap = activePointer === e.pointerId && !multiTouch;
      if (activePointer === e.pointerId) {
        activePointer = undefined;
      }
      touches.delete(e.pointerId);
      if (!touches.size) multiTouch = false;
      if (!isTap) return;
      if (this.workshopUI.isOpen || this.vipPanel.dialog.open || this.officePanel.dialog.open || this.utilityPanel.isOpen || this.neighborhoodUI.isOpen || this.loadingHall || this.neighborhood.state.view === 'neighborhood' || this.placementSystem.busy) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      const tapRadius = this.cameraController.firstPerson ? LOOK_SLOP : 18;
      if (dist > (e.pointerType === 'touch' ? tapRadius : 10)) return;

      const viewport = canvas.getBoundingClientRect();
      this.mousePos.set((e.clientX - viewport.left) / viewport.width * 2 - 1,
        1 - (e.clientY - viewport.top) / viewport.height * 2);
      this.cameraController.viewCamera.updateMatrixWorld();
      this.raycaster.setFromCamera(this.mousePos, this.cameraController.viewCamera);

      if (e.pointerType !== 'touch' && e.button !== 0) return;
      if (this.viewingArena) {
        const item = this.hall!.itemAt(this.raycaster,this.neighborhood.arena!);
        if (item !== undefined) this.neighborhoodUI.openArenaUpgrades(item);
        return;
      }
      if (this.neighborhood.arena && this.raycaster.intersectObject(this.arenaFacade,true).length) {
        this.neighborhoodUI.open('plaza');
        return;
      }
      if (this.raycaster.intersectObject(this.entranceSign.group, true).length) {
        this.toggleLounge();
        return;
      }
      if (this.raycaster.intersectObject(this.utilityAnnex.terminal, true).length) {
        this.openUtilities('power');
        return;
      }
      const pickTargets = this.placementSystem.getPickTargets();
      const touchedObject = e.pointerType === 'touch'
        ? this.raycaster.intersectObjects(pickTargets, true)[0]?.object : undefined;
      // Counter and station meshes take precedence over a room's floor hit area.
      for (let object = touchedObject; object; object = object.parent ?? undefined) {
        if (!object.name.startsWith('Station_') && !object.name.startsWith('ReceptionDesk_')) continue;
        this.placementSystem.handleClickSelect(touchedObject ?? null, true);
        return;
      }
      if (this.raycaster.intersectObject(this.office.group, true).length) {
        this.openOffice();
        return;
      }
      if (e.pointerType === 'touch') {
        const floorPoint = this.raycaster.ray.intersectPlane(this.groundPlane, new THREE.Vector3());
        if (floorPoint) {
          const employee = this.employeeRoom;
          if (floorPoint.x >= employee.x && floorPoint.x <= employee.x + EMPLOYEE_ROOM_WIDTH &&
              floorPoint.z >= EMPLOYEE_ENTRY_WALL_Z && floorPoint.z <= 8) {
            this.stationInspector.closeAll();
            this.statsModal.openEmployeeRoom();
            return;
          }
          const annex = this.utilityAnnex.entrance;
          if (annex && (NETWORK_ENABLED || floorPoint.z >= EMPLOYEE_ENTRY_WALL_Z && floorPoint.x >= serviceWing(employee.x).power.minX) &&
              floorPoint.x >= annex.minX && floorPoint.x <= annex.maxX &&
              floorPoint.z >= annex.minZ && floorPoint.z <= annex.maxZ) {
            const local = this.serverRoom.group.worldToLocal(floorPoint.clone());
            this.openUtilities(NETWORK_ENABLED && local.x >= 0 && local.x <= 6 ? 'internet' : 'power');
            return;
          }
        }
      }
      if (this.utilitySuite.group.visible && this.raycaster.intersectObject(this.utilitySuite.group, true).length) {
        this.openUtilities('power');
        return;
      }
      if (NETWORK_ENABLED && this.serverRoom.group.visible && this.raycaster.intersectObject(this.serverRoom.group, true).length) {
        this.openUtilities('internet');
        return;
      }

      if (this.raycaster.intersectObject(this.employeeRoom.group, true).length) {
        this.stationInspector.closeAll();
        this.statsModal.openEmployeeRoom();
        return;
      }

      // 2. Normal selection raycast
      const selectedObject = e.pointerType === 'touch'
        ? touchedObject : this.raycaster.intersectObjects(pickTargets, true)[0]?.object;
      this.placementSystem.handleClickSelect(selectedObject ?? null, e.pointerType === 'touch');
    });

  }

  private readonly facilityOverview: FacilityOverview;
  private readonly stationOverview: StationOverview;
  private readonly monitor = new FrameMonitor();
  private readonly guestBatch: GuestBatch;
  private readonly debugPanel: PerformancePanel;
  private lastFrame = 0;
  private nextHud = 0;
  private readonly busArrivalScale = new BusArrivalScale();
  private readonly userAudio = new UserAudioScene();

  private updateView = (deltaTime: number): void => {
    const player = this.customerSystem.player;
    const follow = this.ready && !this.viewingArena && !this.workshopUI.isOpen &&
      !this.neighborhoodUI.isOpen && !this.training?.isOpen && !this.statsModal.isModalOpen() && !this.vipPanel.dialog.open && !this.officePanel.dialog.open && !this.utilityPanel.isOpen && !this.placementSystem.busy && !this.placementSystem.activeItem &&
      player.enabled && player.onDuty && player.moving;
    this.cameraController.update(deltaTime, follow ? player.group.position : undefined);
    this.neighborhoodUI.update(this.cameraController.viewCamera);
    const { dataset } = document.body;
    const cameraMoving = String(this.cameraController.isTransitioning);
    const streetCustomers = String(this.customerSystem.getStreetCount());
    const crossingCustomers = String(this.customerSystem.getCrossingCount());
    if (dataset.cameraMoving !== cameraMoving) dataset.cameraMoving = cameraMoving;
    if (dataset.streetCustomers !== streetCustomers) dataset.streetCustomers = streetCustomers;
    if (dataset.crossingCustomers !== crossingCustomers) dataset.crossingCustomers = crossingCustomers;
  };

  private drawFacilities = () => this.facilityOverview.render(this.cameraController.zoomLevel,
    this.placementSystem.facilities, this.drawScene, this.cameraController.viewCamera, this.firstPersonRooms.hiddenFacilities);

  private drawScene = () => this.guestBatch.render(this.customerSystem.guestModels, this.renderScene);
  private readonly hands = new FirstPersonHands();
  private readonly firstPersonInterior = new FirstPersonInterior();
  private readonly firstPersonRooms = new FirstPersonRooms();
  private renderScene = () => {
    const camera = this.cameraController;
    if (!camera.firstPerson) return this.sceneManager.render(camera.camera);
    const player = this.customerSystem.player.group;
    const visible = player.visible;
    const exterior = this.exteriorEnvironmentSystem.group;
    const sceneryVisible = exterior.visible, carVisible = this.vipCar.visible;
    if (this.zonedLobby && !this.rearHidden && this.debugPanel.active !== 'original' &&
        !this.firstPersonInterior.canSeeStreet(camera.viewCamera, this.expansionSystem.currentBounds)) {
      exterior.visible = this.vipCar.visible = false;
    }
    player.visible = false;
    try {
      this.firstPersonInterior.render(this.sceneManager.scene, this.expansionSystem.currentBounds,
        this.employeeRoom.x, this.zonedLobby, this.utilityAnnex, this.placementSystem.collisionSystem.vrWalls,
        () => this.sceneManager.render(camera.viewCamera));
    } finally {
      player.visible = visible;
      exterior.visible = sceneryVisible;
      this.vipCar.visible = carVisible;
    }
  };

  private drawOverview = () => this.stationOverview.render(this.cameraController.viewCamera,
    this.placementSystem.stations, this.drawFacilities);

  private hideRear = false;
  private readonly rearSection = new RearSection();
  private get rearHidden(): boolean {
    return this.hideRear && this.expansionSystem.currentBounds.minZ < REAR_CUT;
  }

  private get useRoomVisibility(): boolean {
    return this.cameraController.firstPerson && !!this.zonedLobby && !this.rearHidden &&
      !NETWORK_ENABLED && this.debugPanel.active !== 'original';
  }

  private updateVisibleRooms() {
    if (this.useRoomVisibility && this.zonedLobby) {
      this.firstPersonRooms.update(this.cameraController.viewCamera, this.zonedLobby.portals, this.employeeRoom.x, this.expansionSystem.currentBounds);
      return this.firstPersonRooms;
    }
    return undefined;
  }

  private drawView = (draw: () => void) => {
    if (this.useRoomVisibility) {
      return this.firstPersonRooms.render(this.placementSystem, this.customerSystem.guestModels,
        this.arenaFacade, draw);
    }
    if (!this.rearHidden) return draw();
    this.rearSection.render(this.sceneManager.renderer, this.sceneManager.scene, this.placementSystem,
      this.customerSystem.guestModels, this.arenaFacade, this.expansionSystem.fixtureLights, draw);
  };

  private drawDebugView = () => this.drawView(this.drawDiagnostic);

  private readonly branchBenchmark = new BranchBenchmark();

  private drawDiagnostic = () => {
    if (this.debugPanel.comparingBranches) {
      const profile = this.branchBenchmark.render(this.sceneManager.scene, this.sceneManager.renderer,
        this.debugPanel.needsProfile, this.drawOverview);
      if (profile) this.debugPanel.profile = profile;
      this.branchBenchmark.clear();
      return;
    }
    const test = this.debugPanel.active;
    if (test === 'original') return this.drawScene();
    if (!test || test === 'pixels' || test === 'poses' || test === 'badges') return this.drawOverview();
    const roots: THREE.Object3D[] = [];
    if (test === 'equipment') {
      for (const pc of this.placementSystem.stations.values()) roots.push(pc.group);
      for (const item of this.placementSystem.facilities.values()) roots.push(item.group);
      for (const desk of this.placementSystem.receptionDesks.values()) roots.push(desk.group);
    }
    if (test === 'exterior') roots.push(this.exteriorEnvironmentSystem.group, this.vipCar);
    if (test === 'lights') roots.push(this.equipmentGlow.group);
    // Skip both overview batches when the underlying machines are hidden.
    renderProbe(test, this.sceneManager.scene, roots, test === 'equipment' ? this.drawScene : this.drawOverview);
  };

  private trainingEquipment(id: string) {
    this.inspectedId = id;
    this.training?.progress.action('inspected');
    this.training?.progress.offer('upgrades');
  }

  private trainingFault() {
    const readings = this.trainingReadings;
    if (!readings) return;
    for (const severity of ['shortage', 'warning']) {
      const key = VISIBLE_RESOURCES.find(k => meterState(readings[k]) === severity);
      if (key) return { key, severity, reading: readings[key] };
    }
  }

  private updateTraining(now: number) {
    const guide = this.training;
    if (!guide) return;
    if (guide.progress.state.course) {
      this.trainingLevel = this.economySystem.level;
      if (this.ready && !this.loadingHall) guide.update(now, this.cameraController.viewCamera, true, this.viewingArena);
      else guide.suspend();
      return;
    }
    if (!guide.progress.state.enabled) this.trainingLevel = this.economySystem.level;
    if (!this.ready || (!guide.progress.state.enabled && !guide.showingTip)) {
      guide.update(now, this.cameraController.viewCamera, true, this.viewingArena);
      return;
    }
    const p = guide.progress;
    if (p.state.enabled && !this.loadingHall && !this.viewingArena && now >= this.trainingAt) {
      this.trainingAt = now + 500;
      const economy = this.economySystem;
      if (economy.level > this.trainingLevel) {
        const unlocks: [number, string][] = [[3, 'Community tournaments'], [EMPLOYEE_ROOM_LEVEL, 'Employee Room'],
          [ARENA_UNLOCK_LEVEL, 'Tournament Plaza'], [15, 'Third reception counter'], [20, 'TV advertising']];
        const names = unlocks.filter(([level]) => this.trainingLevel < level && economy.level >= level);
        if (names.length) guide.celebrate(names.map(([, name]) => name).join(' + '));
        this.trainingLevel = economy.level;
      }
      if (!p.state.actions.includes('arrived') && this.customerSystem.activeDesk) p.action('arrived');
      if (this.customerSystem.isOpen) p.action('opened');
      if (p.current !== 'move' && this.vip.state.active && p.current !== 'alerts') p.offer('vip', true);
      const fault = this.trainingFault();
      if (p.current !== 'move' && fault && (this.customerSystem.isOpen || p.state.status.move)) {
        const urgent = fault.severity === 'shortage';
        if (urgent || !p.current) p.offer('alerts', urgent, urgent ? 'shortage' : 'alerts');
      }
      if (p.current !== 'move' && economy.level >= ARENA_UNLOCK_LEVEL && !this.neighborhood.arena && p.current !== 'alerts' && p.current !== 'vip') p.offer('tournament', true, 'arena-unlock', 1);
      if (!p.current) {
        if (this.workforce.litter.some(l => !l.delay)) p.offer('maintenance');
        if (this.resourceAlerts.some(a => a.faults.some(f => f.icon === 'wrench'))) p.offer('maintenance', false, 'repair', 1);
        if (economy.level >= EMPLOYEE_ROOM_LEVEL) p.offer('staff');
        if (economy.level >= 3) {
          p.offer('expansion');
          if (economy.level < ARENA_UNLOCK_LEVEL) p.offer('tournament', false, 'community');
        }
        if (economy.reputation !== this.trainingStars) p.offer('popularity');
        if (economy.day !== this.trainingDay) p.offer('reports');
        if ([5, 10, 20].includes(economy.level) && p.state.status.office === 'done') {
          p.offer('office', false, 'ad-' + economy.level, 1);
        }
      }
    }
    guide.update(now, this.cameraController.viewCamera, this.loadingHall || this.workshopUI.isOpen ||
      this.statsModal.isModalOpen() || this.neighborhoodUI.isOpen || this.utilityPanel.isOpen ||
      !!this.placementSystem.activeItem || this.placementSystem.busy, this.viewingArena);
  }

  private trainingTip(id: LessonId, page: number): TrainingTip {
    const economy = this.economySystem;
    const pads = this.physicalCash.trainingPads;
    const desk = this.placementSystem.receptionDesk?.getStaffPosition();
    switch (id) {
      case 'move': {
        const touch = matchMedia('(pointer: coarse)').matches;
        return {
          point: page === 1 ? desk : undefined,
          button: page === 0 && touch ? '.reception-stick' : undefined,
          values: {
            move: touch ? 'Drag the glowing stick to walk. Swipe elsewhere to turn.' : 'Use the arrow keys to walk.',
            camera: touch ? 'Swipe left or right to turn. Swipe down to see floor pads.' : 'Drag to look around and find floor pads.'
          }
        };
      }
      case 'reception': {
        const open = this.customerSystem.isOpen;
        const atDesk = page === 1 && open && !!this.customerSystem.activeDesk;
        return { button: page === 0 || (page === 1 && !open) ? '.lounge-hours-button' : undefined,
          point: page === 1 && open && !atDesk ? desk : undefined, compact: atDesk,
          instruction: atDesk ? 'Stay here. The next guest will check in automatically.' : undefined,
          values: { checkin: open ? 'Stand behind the counter until a guest checks in.' : 'Open the lounge and stand behind the counter to check in a guest.' } };
      }
      case 'collect':
      case 'vip': {
        const key = Object.keys(economy.piles).find(k => economy.piles[k] > 0 && (id === 'collect' || k.startsWith('vip-')));
        return { compact: !key && id === 'collect' && page === 0, point: key && (id === 'vip' || page === 0) ? this.cashPoint(key) : undefined, values: { pile: key ? '$' + economy.piles[key] + ' is ready.' : 'Wait for a payment.' } };
      }
      case 'build': {
        const available = pads.filter(p => !p.fixedUtility && p.id !== 'arena' && !p.id.startsWith('expand_') &&
          p.price - (economy.deposits[p.id] ?? 0) <= economy.cash);
        const pad = available.find(p => economy.deposits[p.id] > 0) ?? available.find(p => p.label === 'PC') ?? available[0];
        const due = pad ? pad.price - (economy.deposits[pad.id] ?? 0) : 0;
        return { size: pad?.size, height: .04, compact: !pad && page < 2, point: page < 2 ? pad : undefined,
          instruction: !pad && page < 2 ? 'Wait for an affordable pad. Keep serving guests and collecting cash, or choose Later.' : undefined,
          values: { pad: pad ? pad.label + ' needs $' + due + ' more. Wallet $' + economy.cash + '.' : 'Wait for an affordable pad.' } };
      }
      case 'upgrades': {
        const layout = this.placementSystem;
        const item = (this.inspectedId && (layout.stations.get(this.inspectedId) ?? layout.facilities.get(this.inspectedId))) ||
          layout.stations.values().next().value;
        return { point: page < 2 ? item?.group.position : undefined, size: 1.65, height: .83, equipment: true };
      }
      case 'popularity': return { button: '#rep-value', values: { stars: 'You have ' + economy.reputation.toFixed(1) + '% popularity. Guest demand is ' + reputationDemand(economy.reputation).toFixed(2) + 'x before other bonuses.' } };
      case 'utilities': return { button: '[data-hud="utilities"]', locate: () => this.openUtilities() };
      case 'maintenance': return { point: page === 0 ? this.workforce.litter.find(l => !l.delay) :
        page === 1 ? this.resourceAlerts.find(a => a.faults.some(f => f.icon === 'wrench'))?.position : undefined };
      case 'alerts': {
        const issue = this.trainingFault();
        if (!issue) return { portrait: 'relieved', values: { fault: 'All visible meters are clear.' } };
        const { key, severity, reading } = issue;
        const portrait = key === 'cooling' || key === 'peopleCooling' ? 'sweating' : key === 'water' ? 'thirsty' :
          key === 'food' || key === 'drinks' ? 'restock' : severity === 'warning' ? 'worried' : 'alert';
        return { portrait, button: '.systems-pill', locate: () => this.openUtilities(key),
          values: { fault: RESOURCE_METERS[key].name + ' ' + severity + '. ' + reading.detail } };
      }
      case 'expansion': {
        const pad = pads.find(p => p.id.startsWith('expand_'));
        return { point: pad, size: pad?.size, height: .04, values: { expand: pad ? 'Expansion pad available for $' + pad.price + '.' :
          'From level 3, build PCs, snacks and drinks and keep utilities healthy to reveal available expansions.' } };
      }
      case 'staff': return { point: economy.level >= EMPLOYEE_ROOM_LEVEL ? { x: this.employeeRoom.x + 2.5, z: 4 } : undefined };
      case 'office': {
        const index = economy.level >= 20 ? 3 : economy.level >= 10 ? 2 : economy.level >= 5 ? 1 : 0;
        const ad = campaign(index, this.office.levels);
        return { point: this.office.deskPosition, values: { ad: ['Flyers', 'Newspaper ads', 'Web ads', 'TV ads'][index] + ' cost $' + ad.cost + ' for +' + ad.boost.toFixed(1) + '% traffic.' } };
      }
      case 'lab': return { button: page === 0 ? '[data-hud="gamelab"]' : page === 2 ? '[data-hud="store"]' : undefined,
        values: { drops: this.workshop.introductoryDropsRemaining + ' guaranteed drops remaining.' } };
      case 'tournament': return { point: page === 1 && !this.viewingArena && economy.level >= ARENA_UNLOCK_LEVEL ? PLAZA_RETURN : undefined,
        size: pads.find(p => p.id === 'arena')?.size, height: .05, values: {
        arena: this.neighborhood.arena ? 'Your arena is open.' : 'At XP level ' + ARENA_UNLOCK_LEVEL + ', build the arena for $' + ARENA_PRICES[0] + '.'
      } };
      case 'reports': return { button: '[data-hud="management"]', values: {
        report: 'Today you served ' + economy.business.today.served + ' and lost ' + economy.business.today.lost + ' guests.'
      } };
      default: return {};
    }
  }

  private awayRate(): number {
    return this.customerSystem.isOpen ? offlineHourlyRate(this.placementSystem, this.economySystem.business.priceMultiplier) : 0;
  }

  private markAway(): boolean {
    if (!this.ready || this.away || adInProgress()) return false;
    const rate = this.awayRate();
    if (!this.save()) return false;
    this.away = { at: Date.now(), rate };
    return true;
  }

  private returnFromAway(): void {
    if (!this.away || document.hidden || !this.ready || !internet.online) return;
    const { at, rate } = this.away;
    this.away = undefined;
    const amount = offlineEarnings(rate, at, Date.now());
    if (!amount) return;
    try {
      this.workshop.creditOfflineIncome(amount);
    } catch (error) {
      this.away = { at, rate };
      console.warn('Offline earnings could not be saved.', error);
      return;
    }
    this.floatingTextManager.spawn('Offline earnings +$' + amount.toLocaleString('en-US'),
      this.customerSystem.player.group.position.clone().add(new THREE.Vector3(0, 2, 0)), '#5af4cf');
  }

  private autoSave(seconds: number): void {
    this.autoSaveTimer += seconds;
    if (this.autoSaveTimer < 10) return;
    this.autoSaveTimer = 0;
    if (this.away) this.returnFromAway();
    else this.save();
  }

  private showProfile(journey = false): void {
    const economy = this.economySystem;
    openProfile(economy, this.neighborhood, this.workshop,
      arenaValue(economy.cash, this.placementSystem.stations.size, economy.reputation), journey);
  }

  private animate = () => {
    requestAnimationFrame(this.animate);

    const deltaTime = Math.min(this.clock.getDelta(), 0.1);
    const now = performance.now();
    const frameMs = now - this.lastFrame;
    this.lastFrame = now;
    if (!internet.online || document.hidden || adInProgress() || this.workshopUI.rewardOpen) return;
    if (playerDialogOpen()) return;
    const course = this.training?.progress.course;
    if (this.ready) this.economySystem.setTrainingActive(!!course && !course.replay);
    const level = this.economySystem.level;
    if (this.ready && level > this.journeyLevel && !this.loadingHall && !this.workshopUI.isOpen &&
      !this.neighborhoodUI.isOpen && !this.statsModal.isModalOpen() && !this.placementSystem.busy &&
      !this.placementSystem.activeItem && !document.querySelector('dialog[open], .startup-active, .alex-unlock:not([hidden])')) {
      const previous = this.journeyLevel;
      this.journeyLevel = level;
      if (!this.workshop.state.journeyClaims?.includes(level)) {
        levelUp(previous, level, this.workshop, () => this.showProfile(true));
        return;
      }
    }
    if (this.adRewards) {
      const playing = this.ready && !course && !this.loadingHall && !this.workshopUI.isOpen && !this.neighborhoodUI.isOpen &&
        !this.statsModal.isModalOpen() && !this.training?.isOpen && !this.placementSystem.busy &&
        !this.placementSystem.activeItem && !document.body.classList.contains('startup-active') &&
        !document.querySelector('dialog[open], .gzt-actions:not([hidden]), .floating-mode-popover:not([hidden]), .systems-pill[aria-expanded=true]');
      this.adRewards.update(frameMs, playing);
    }
    const elapsedTime = this.clock.elapsedTime;
    this.receptionUI.readInput();
    this.cameraController.orientInput(this.customerSystem.player.input);
    if (this.loadingHall) { this.updateTraining(now); return; }
    if (this.viewingArena) {
      this.updateHall(deltaTime,frameMs,now);
      this.updateTraining(now);
      return;
    }
    const visitor = this.customerSystem.player;
    const entry = visitor.group.position;
    if (this.ready && this.neighborhood.arena && visitor.onDuty && visitor.moving &&
        Math.abs(entry.x - PLAZA_ENTRY.x) < 1.15 && entry.z >= PLAZA_ENTRY.z - .55 && entry.z <= PLAZA_ENTRY.z) {
      void this.transitionHall(true);
      return;
    }
    if (this.workshopUI.isOpen || !this.ready || this.placementSystem.busy) {
      this.updateView(deltaTime);
      this.updateTraining(now);
    }
    this.expansionSystem.updateEntrance(deltaTime, this.customerSystem.isDoorwayBusy() || this.community.near(0, 8));
    this.zonedLobby?.updateDoors(deltaTime, this.customerSystem, (x, z) => this.community.near(x, z));
    if (this.ready && !this.workshopUI.isOpen) this.manager.update(deltaTime);
    this.office.updateDoor(deltaTime, this.customerSystem.player.group.position);
    if (this.debugPanel.running && (this.workshopUI.isOpen || !this.ready || this.placementSystem.busy)) {
      this.debugPanel.cancel();
    }
    this.utilityAnnex.updateDoor(deltaTime, this.customerSystem.player.group.position);
    if (this.workshopUI.isOpen) {
      // The paused lounge is static. Keep its composited frame behind the puzzle.
      if (this.pausedBackgroundDirty) {
        this.monitor.reset();
        this.updateVisibleRooms();
        this.drawView(this.renderScene);
        this.pausedBackgroundDirty = false;
      }
      return;
    }
    this.pausedBackgroundDirty = true;
    if (!this.ready || this.placementSystem.busy) {
      this.updateVisibleRooms();
      this.drawView(this.renderScene);
      return;
    }
    this.autoSave(deltaTime);

    // System Updates
    const period = this.neighborhood.getLighting(this.economySystem.timeMinutes);

    this.sceneManager.setLoungeBounds(this.expansionSystem.currentBounds);
    this.sceneManager.setLighting(period);
    this.expansionSystem.setLighting(period);
    const branch = this.debugPanel.branch;
    if (branch || this.debugPanel.needsProfile) {
      this.branchBenchmark.prepare(branch, this.placementSystem, this.customerSystem.guestModels,
        this.arenaFacade, this.equipmentGlow.group, this.exteriorEnvironmentSystem.group,
        this.debugPanel.needsProfile);
    }
    this.equipmentGlow.update(deltaTime, this.placementSystem, period,
      this.rearHidden ? inFront : branch ? this.branchBenchmark.filters[branch] : undefined);
    this.gridSystem.setFloorLighting(period);
    this.exteriorEnvironmentSystem.setLighting(period);
    this.refreshPower(deltaTime);
    this.economySystem.powerKw = this.gameZoneKw;
    this.economySystem.update(deltaTime, this.gameZoneKw);
    this.neighborhood.update(deltaTime);
    this.community.update(deltaTime, this.neighborhood, this.placementSystem, this.sceneManager.scene);
    if (!this.debugPanel.running) this.sceneManager.adapt(frameMs);
    const reducedEffects = this.sceneManager.budget.reducedEffects;
    this.entranceSign.update(this.customerSystem.isOpen, !this.customerSystem.isOpen, reducedEffects ? 0 : elapsedTime);
    this.topBar.updateLoungeHours(this.customerSystem.isOpen, this.isNight, !this.viewingArena);
    if (this.customerSystem.operations.rollover(this.economySystem.day)) this.statsModal.showShiftResult();
    this.refreshPurchasePads();
    this.customerSystem.update(deltaTime, this.cameraController.viewCamera, reducedEffects, this.updateView,
      this.debugPanel.active === 'poses', this.debugPanel.active !== 'original');
    this.updateVip(deltaTime);
    this.userAudio.update(deltaTime, this.customerSystem.player.group.position, this.customerSystem.player.moving,
      period === 'night', this.customerSystem.getActiveCustomerCount(), this.viewingArena, this.neighborhood.arena,
      this.vip.state.active?.id, this.office.group.children.length ? this.office.deskPosition : undefined,
      this.expansionSystem.currentBounds, this.cameraController.mode === 'neighborhood' && !this.viewingArena);
    this.updatePurchases(deltaTime);
    const operator = this.customerSystem.player;
    this.hands.update(this.sceneManager.scene, this.cameraController.viewCamera,
      operator.enabled && operator.onDuty ? operator.handAction ?? this.physicalCash.handAction : undefined,
      operator.handColors, deltaTime * operator.operationSpeed, this.customerSystem.handProgress,
      this.physicalCash.handSecondsLeft, this.customerSystem.handScreen);
    this.utilityAnnex.animateWater(this.customerSystem.operations.waterPanelProgress ??
      this.workforce.serviceProgress('water-refill'));
    const showBadges = this.debugPanel.comparingBadges ? this.debugPanel.active !== 'badges' : this.topBar.showBadges;
    const rooms = this.updateVisibleRooms();
    this.updateTraining(now);
    this.receptionUI.render(this.customerSystem, this.cameraController.viewCamera, showBadges, rooms,
      this.rearHidden ? REAR_CUT : undefined);
    this.equipmentAlerts.update(this.viewingArena || this.placementSystem.activeItem ? [] : this.resourceAlerts,
      this.cameraController.viewCamera, this.rearHidden ? REAR_CUT : undefined);
    this.stationInspector.updateStatus();
    this.staffSystem.update(deltaTime, this.customerSystem.isOpen);
    this.employeeRoom.setLocked(this.economySystem.level < EMPLOYEE_ROOM_LEVEL, this.staffSystem.employees.length > 0);
    this.statsModal.update(deltaTime);
    this.particleSystem.update(deltaTime);
    this.floatingTextManager.update(deltaTime, this.rearHidden ? REAR_CUT : undefined, this.cameraController.viewCamera);
    this.expansionSystem.update(reducedEffects ? 0 : elapsedTime);
    this.exteriorEnvironmentSystem.update(deltaTime, this.cameraController.viewCamera);

    // Update stations RGB animations
    const satisfactionBonus = this.neighborhood.getSatisfactionBonus();
    this.placementSystem.stations.forEach((station) => {
      station.neighborhoodSatisfactionBonus = satisfactionBonus;
      if (!reducedEffects && this.cameraController.zoomLevel < OVERVIEW_HEIGHT) station.update(elapsedTime);
    });

    // Update TopBar HUD
    if (now >= this.nextHud) {
      this.topBar.updateValues(this.customerSystem.getActiveCustomerCount());
      this.nextHud = now + 100;
    }

    // Render 3D Scene
    if (this.debugPanel.running) {
      this.debugPanel.measure(frameMs, now, branch ? this.branchBenchmark.guests : this.customerSystem.getActiveCustomerCount(),
        this.cameraController.zoomLevel, this.drawDebugView);
    } else this.drawView(this.drawOverview);
    if (this.monitor.enabled) this.monitor.sample(frameMs, this.sceneManager,
      this.customerSystem.getActiveCustomerCount(), this.cameraController.zoomLevel);
  };

  private switchView(view: WorldView): void {
    try { this.neighborhood.setView(view); this.applyView(view); }
    catch (error) { console.warn('View could not be saved:', error); }
  }

  private get generatorCount(): number {
    return Math.max(1, this.infrastructure.snapshot().providers.filter(provider => provider.kind === 'generator').length);
  }

  private get tankCount(): number {
    return this.infrastructure.snapshot().providers.filter(provider => provider.kind === 'waterTank').length;
  }

  private utilityCount(kind: 'server' | 'network'): number {
    return this.infrastructure.snapshot().providers.filter(provider => provider.kind === kind).length;
  }

  private rebuildLoungeRooms(): void {
    const old = this.zonedLobby;
    if (!old) return;
    this.placementSystem.alignChillFurniture(this.expansionSystem.currentStage);
    this.placementSystem.alignWaitingFurniture();
    const placement = this.placementSystem;
    const lobby = new ZonedLobby(this.employeeRoom.x === EMPLOYEE_ROOM_X, true,
      this.expansionSystem.currentBounds, !placement.usesLegacyVR, NETWORK_ENABLED ? undefined : this.employeeRoom.x);
    const collision = placement.collisionSystem;
    const original = collision.fixedObstacles;
    const objects = placement.getPlacedGeometries();
    const newWalls = lobby.obstacles.filter(wall => !old.obstacles.some(previous =>
      previous.id === wall.id && previous.minX === wall.minX && previous.minZ === wall.minZ &&
      previous.maxX === wall.maxX && previous.maxZ === wall.maxZ));
    const points = objects.flatMap(object => object.access).filter(point => placement.routeTo(point, objects).length);
    collision.fixedObstacles = [...original.filter(obstacle => !old.obstacles.includes(obstacle)), ...lobby.obstacles];
    if (objects.some(object => object.solids.some(solid => newWalls.some(wall => overlaps(solid, wall)))) ||
      points.some(point => !placement.routeTo(point, objects).length)) {
      collision.fixedObstacles = original;
      lobby.dispose();
      console.warn('Saved furniture blocks the expanded room partitions.');
      return;
    }
    old.dispose();
    this.zonedLobby = lobby;
    this.sceneManager.scene.add(lobby.group);
  }

  private placeUtilitySuite(bounds: WorldBounds): void {
    const generators = this.generatorCount, tanks = this.tankCount;
    const servers = NETWORK_ENABLED ? this.utilityCount('server') : 0;
    const routers = NETWORK_ENABLED ? this.utilityCount('network') : 0;
    const rooms = annexRooms(bounds, Math.max(generators, tanks, servers, routers), this.employeeRoom.x);
    this.utilitySuite.move(rooms.power, generators, tanks, true);
    this.serverRoom.move(NETWORK_ENABLED ? rooms.server : undefined, servers, routers, true);
    if (!NETWORK_ENABLED) this.office.fit(rooms.server.minX, rooms.server.maxX);
    else if (this.zonedLobby) this.office.fit(this.employeeRoom.x + EMPLOYEE_ROOM_WIDTH, bounds.maxX);
    this.manager.group.position.copy(this.office.group.position);
    this.manager.group.rotation.copy(this.office.group.rotation);
    this.sceneManager.setOfficeLamp(this.office.group.children.length
      ? this.office.group.localToWorld(new THREE.Vector3(this.office.group.userData.deskCenter + .79, 1.64, 5.42)) : undefined);
    this.utilityAnnex.move(rooms.server, rooms.power, bounds,
      Math.abs(this.employeeRoom.x + EMPLOYEE_ROOM_WIDTH - bounds.maxX) < .001, tanks);
    this.expansionSystem.setUtilityAnnexBounds(this.utilityAnnex.entrance);
    const collision = this.placementSystem.collisionSystem;
    collision.utilityEntrance = this.utilityAnnex.entrance;
    collision.utilityDoor = NETWORK_ENABLED
      ? { z: this.utilityAnnex.doorZ, width: this.utilityAnnex.doorWidth }
      : { z: 1.13, width: 1.8 };
    collision.fixedObstacles = [
      ...(this.zonedLobby?.obstacles ?? []), ...this.employeeRoom.obstacles, ...this.office.obstacles,
      ...(this.neighborhood.arena ? [{ ...ARENA_BOUNDS, minZ: PLAZA_ENTRY.z, id: 'arena-stage', type: 'wall' as const }] : []),
      ...this.utilitySuite.obstacles, ...this.serverRoom.obstacles, ...this.utilityAnnex.obstacles,
    ];
    this.placementSystem.refreshLayout();
  }

  private refreshPower(deltaTime: number): void {
    this.powerElapsed += deltaTime;
    if (deltaTime > 0 && this.powerElapsed < .25) return;
    const elapsed = this.powerElapsed;
    this.powerElapsed = 0;
    const state = this.infrastructure.snapshot();
    state.providers = state.providers.filter(unit => utilityEnabled(unit.kind));
    const gaming = this.community.activeIds(this.customerSystem.activeStationIds());
    const loads = [...gameZoneLoads(this.placementSystem, this.neighborhood.state.loungeDesign?.lighting ?? 1, gaming),
      ...infrastructureLoads(state)];
    const arena = this.neighborhood.arena;
    if (arena) {
      const demand = arenaElectricalDemand(arena.level, arena.equipment);
      loads.push({ id: 'tournament', currentKw: arena.active ? demand.peak : demand.idle,
        peakKw: demand.peak, priority: 2, commissionedOrder: 0 });
    }
    const stock = waterStock(state.providers);
    const pumpKw = INFRASTRUCTURE_DEMAND.pump.activeKw;
    const drinks = [...this.placementSystem.facilities.values()].filter(machine => machine.type === 'vending' && machine.vendingProduct === 'drink');
    const pumping = (this.customerSystem.isOpen && stock.litres > 0) || drinks.some(machine => machine.inUse && machine.group.visible);
    if (stock.capacity > 0) loads.push({ id: 'water-pump', currentKw: pumping ? pumpKw : 0, peakKw: pumpKw,
      priority: 0, commissionedOrder: 0 });
    const order = this.infrastructure.orderConsumers(loads.map(load => load.id));
    for (const load of loads) load.commissionedOrder = order.get(load.id)!;
    // Reserve peak capacity so an already authorized customer can start without displacing another station.
    const power = forecastGameZonePower(state, loads.map(load => ({ ...load, currentKw: load.peakKw })));
    if (elapsed > 0) {
      const shift = this.customerSystem.operations.shift;
      if (power.availableKw > 0) {
        shift.peakPowerPercent = Math.max(shift.peakPowerPercent ?? 0, power.peakKw / power.availableKw * 100);
      }
      if ([...this.placementSystem.facilities.values()].some(machine =>
        machine.type === 'vending' && machine.group.visible && machine.servingsAvailable === 0)) {
        shift.stockoutSeconds = (shift.stockoutSeconds ?? 0) + elapsed;
      }
    }
    const supplied = power.allocation.supplied;
    const poweredIds = new Set<string>();
    this.actualPowerKw.clear();
    this.offlinePower.clear();
    for (const load of loads) {
      const online = (supplied.get(load.id) ?? 0) + 1e-8 >= load.peakKw;
      if (online) {
        poweredIds.add(load.id);
        this.actualPowerKw.set(load.id, load.currentKw);
      }
      else this.offlinePower.add(load.id);
      const machine = this.placementSystem.stations.get(load.id) ?? this.placementSystem.facilities.get(load.id);
      if (machine) machine.powerAvailable = online;
    }
    const pumpPowered = stock.capacity > 0 && !this.offlinePower.has('water-pump');
    const use = loungeWaterDemand(this.placementSystem, state.providers, poweredIds, gaming,
      id => this.customerSystem.isCheckingIn(id), true, this.customerSystem.getActiveCustomerCount(), this.staffSystem.employees.length);
    const loungeRate = this.customerSystem.isOpen ? use.total : 0;
    const pumpRate = stock.tanks.reduce((total, tank) => total + tankPumpRate(tank.tier), 0);
    const gameHours = elapsed / SECONDS_PER_GAME_HOUR;
    this.drinkWaterFlow = pumpPowered ? this.drinkWaterFlow + elapsed * pumpRate : 0;
    const peakHeadroom = Math.max(0, power.availableKw - power.peakKw);
    const onlinePCs = NETWORK_ENABLED ? this.customerSystem.onlineStationIds() : new Set<string>();
    const onlineStations = onlinePCs.size;
    const poweredCounters = NETWORK_ENABLED ? [...this.placementSystem.receptionDesks.values()].filter(desk =>
      desk.group.visible && !this.offlinePower.has(desk.id)) : [];
    const counters = poweredCounters.length;
    const serverLoads = { pc: 0, reception: poweredCounters.reduce((sum, desk) =>
      sum + serverUnitsFor('reception', desk.currentTier.level), 0), vr: 0, arcade: 0, sessions: onlineStations };
    this.serverUnitsByDevice.clear();
    if (NETWORK_ENABLED) {
      for (const desk of poweredCounters) this.serverUnitsByDevice.set(desk.id, serverUnitsFor('reception', desk.currentTier.level));
      for (const id of onlinePCs) {
        const station = this.placementSystem.stations.get(id);
        if (station?.group.visible) {
          const demand = serverUnitsFor('pc', station.currentPC.level);
          serverLoads.pc += demand;
          this.serverUnitsByDevice.set(id, demand);
        }
      }
      for (const facility of this.placementSystem.facilities.values()) {
        const { type } = facility;
        if (!facility.inUse || !facility.group.visible || !facility.powerAvailable || (type !== 'vr' && type !== 'arcade')) continue;
        const demand = serverUnitsFor(type, facility.currentTier.level);
        serverLoads[type] += demand;
        if (demand) {
          serverLoads.sessions++;
          this.serverUnitsByDevice.set(facility.id, demand);
        }
      }
    }
    const devices = NETWORK_ENABLED && this.serverRoom.group.visible ? state.providers.filter(unit => poweredIds.has(unit.id)) : [];
    const forecast = (water: boolean) => !NETWORK_ENABLED ? unrestrictedService() : networkForecast(devices, state.ispTier ?? 1, Infinity,
      water, onlineStations, counters,
      gameHours > 0 ? Math.min(pumpRate * SECONDS_PER_GAME_HOUR,
        this.drinkWaterFlow / gameHours, this.infrastructure.waterLitres / gameHours) : pumpRate * SECONDS_PER_GAME_HOUR,
      serverLoads);
    let network = forecast(pumpPowered && this.infrastructure.waterLitres > 0);
    const coolingWater = network.waterPerHour * gameHours;
    if (coolingWater > 0) {
      if (this.drinkWaterFlow >= coolingWater && this.infrastructure.consumeWater(coolingWater)) {
        this.drinkWaterFlow -= coolingWater;
      } else network = forecast(false);
    }
    // Share the pump budget with cooling and vending. A partial draw can empty the tank.
    this.drinkWaterFlow -= this.infrastructure.drawLoungeWater(loungeRate, gameHours, this.drinkWaterFlow);
    // Cap after ongoing draws so a full seven-litre vending order can still be served.
    this.drinkWaterFlow = Math.min(Math.max(drinkWaterPerSale(5), pumpRate), this.drinkWaterFlow);
    for (const machine of drinks) {
      machine.waterAvailable = pumpPowered && this.infrastructure.waterLitres >= drinkWaterPerSale(machine.currentTier.level);
      machine.drawDrinkWater = this.drawDrinkWater;
    }
    const currentWater = this.infrastructure.snapshot();
    const meterStock = waterStock(currentWater.providers);
    this.utilityAnnex.setWaterMeter(meterStock.litres, meterStock.capacity, Number.MAX_SAFE_INTEGER);
    // The forecast includes the last game hour of actual sales, never a second debit.
    this.waterClock += gameHours;
    while (this.drinkDraws.length && this.drinkDraws[0].time <= this.waterClock - 1) this.drinkDraws.shift();
    const vendingRate = this.customerSystem.isOpen ? this.drinkDraws.reduce((total, sale) => total + sale.litres, 0) : 0;
    const demand = loungeRate + network.waterPerHour + vendingRate;
    this.projectedWaterRate = use.total + network.waterPerHour + vendingRate;
    const effects = waterEffects(meterStock.level);
    const forecastWater = waterForecast(meterStock.litres, demand, pumpPowered ? pumpRate * SECONDS_PER_GAME_HOUR : 0);
    this.customerSystem.waterComfortPenalty = effects.satisfactionPenalty;
    this.utilityPanel.updateWater(currentWater.providers, pumpPowered, this.workforce.hasAssignedJob('water-refill') ||
      this.customerSystem.operations.manualTarget === 'water-refill', this.customerSystem.isOpen ? use : undefined, network.waterPerHour, vendingRate, pumpRate);
    this.powerHeadroomKw = peakHeadroom;
    if (network.waterPerHour > 0) this.actualPowerKw.set('water-pump', pumpKw);
    for (const unit of devices) {
      if (unit.kind === 'network' || (unit.kind === 'server' && network.runningServers.has(unit.id))) {
        this.actualPowerKw.set(unit.id, electricalDemand(unit.kind, unit.tier).peak);
      }
    }
    this.gameZoneKw = [...this.actualPowerKw.values()].reduce((total, kw) => total + kw, 0);
    this.customerSystem.onlineSessionRate = network.sessionRate;
    this.customerSystem.facilityServerRate = network.serverRate;
    this.serverHeadroom = Math.max(0, network.serverCapacity - network.serverDemand);
    this.customerSystem.receptionOnline = network.bandwidth > 0 && network.serverCapacity > 0 && network.sessionRate > 0;
    if (this.gameZoneKw > 0 && power.availableKw > 0) {
      const wear = elapsed * (this.gameZoneKw / power.availableKw) * .012;
      this.infrastructure.wearGenerators(wear);
    }
    if (network.power > 0) this.infrastructure.wearEquipment('network', elapsed * .004);
    if (network.waterPerHour > 0) this.infrastructure.wearEquipment('server',
      elapsed * (.006 +
        (network.serverStatus === 'Overloaded' ? .008 : 0)));
    this.utilityPanel.update(power, this.gameZoneKw, this.offlinePower.size);
    if (!this.loungeUnloaded) {
      this.utilitySuite.update(state.providers);
      if (NETWORK_ENABLED) this.serverRoom.update(state.providers);
    }
    this.coolingElapsed += elapsed;
    if (deltaTime === 0 || this.coolingElapsed >= .25) {
      const bounds = this.expansionSystem.currentBounds;
      const pcs = [...this.placementSystem.stations.values()].filter(item => item.group.visible)
        .map(item => ({ id: item.id, tier: item.balance.heat }));
      for (const item of this.placementSystem.facilities.values()) {
        if (!item.group.visible || !(item.type === 'vr' || item.sport)) continue;
        const tier = item.rewards().heat;
        if (tier) pcs.push({ id: item.id, tier });
      }
      const roomSize = Math.max(1, ...['generator', 'waterTank', 'server', 'network'].map(kind =>
        state.providers.filter(unit => unit.kind === kind).length));
      const annex = annexRooms(bounds, roomSize, this.employeeRoom.x);
      const people = this.customerSystem.getCoolingOccupants([bounds, annex.power, annex.server]);
      const cooling = this.cooling.update(bounds, state.providers, people, pcs, poweredIds, this.employeeRoom.x, effects.coolingFactor);
      this.coolingHud = cooling;
      if (cooling.powered) this.infrastructure.wearEquipment('airConditioner', this.coolingElapsed * .004);
      this.coolingElapsed = 0;
    }
    this.utilityPanel.updateNetwork(network);
    const water = waterStock(currentWater.providers);
    const snacks = this.vendingTotals('food'), beverages = this.vendingTotals('drink');
    const readings: ResourceReadings = {
      power: { value: power.peakKw, capacity: power.availableKw, mode: 'demand',
        detail: `Peak required · ${this.gameZoneKw.toFixed(2)} kW in use`, shortage: this.offlinePower.size > 0 },
      water: { value: water.litres, capacity: water.capacity, mode: 'stock',
        detail: !pumpPowered && water.capacity > 0 ? 'Pump offline'
          : `${demand.toFixed(1)} L/game hr · ${forecastWater.remaining} · ${forecastWater.overloaded ? 'Pump overloaded' : water.level}`,
        warning: effects.refill || forecastWater.overloaded,
        shortage: !pumpPowered || water.level === 'empty' || water.level === 'critical' },
      internet: { value: network.bandwidthDemand, capacity: network.bandwidth, mode: 'demand', detail: network.connectivity },
      server: { value: network.serverDemand, capacity: network.serverCapacity, mode: 'demand', detail: network.serverStatus },
      cooling: { value: this.coolingHud.pcDemand, capacity: this.coolingHud.pcCapacity, mode: 'demand',
        detail: 'Each PC uses its tier in cooling units.' },
      peopleCooling: { value: this.coolingHud.peopleDemand, capacity: this.coolingHud.peopleCapacity, mode: 'demand',
        detail: 'Customers, employees and the player inside the Game Zone.' },
      food: { value: snacks.stock, capacity: snacks.capacity, mode: 'stock', detail: snacks.detail, warning: snacks.empty > 0 },
      drinks: { value: beverages.stock, capacity: beverages.capacity, mode: 'stock', detail: beverages.detail,
        shortage: drinks.some(machine => machine.group.visible && !machine.waterAvailable), warning: beverages.empty > 0 },
    };
    const needs = new Set<string>();
    if (this.projectedWaterRate * 24 > water.capacity) needs.add('waterTank');
    for (const [kind, keys] of [
      ['generator', ['power']], ['waterTank', ['water']], ['network', ['internet']],
      ['server', ['server']], ['airConditioner', ['cooling', 'peopleCooling']],
    ] as const) for (const key of keys) {
      const reading = readings[key];
      if (reading.shortage || reading.warning || (reading.mode === 'demand'
        ? reading.value > 0 && reading.value >= reading.capacity * .85
        : reading.capacity > 0 && reading.value <= reading.capacity * .3)) needs.add(kind);
    }
    const healthy = (['power', 'internet', 'server', 'cooling', 'peopleCooling', 'water'] as const).every(key => {
      const reading = readings[key];
      return !reading.shortage && (reading.mode !== 'demand' || reading.value <= reading.capacity);
    });
    if ([...needs].join('/') !== [...this.utilityPadNeeds].join('/') || healthy !== this.purchaseUtilitiesHealthy) this.padRevision = '';
    this.utilityPadNeeds = needs; this.purchaseUtilitiesHealthy = healthy;
    this.trainingReadings = readings;
    this.topBar.updateResources(readings);
    if (this.utilityPanel.isOpen) {
      this.utilityPanel.updateCooling(this.coolingHud);
      const groups = new Map<string, number>();
      for (const [id, kw] of this.actualPowerKw) {
        if (kw <= 0) continue;
        const machine = this.placementSystem.facilities.get(id);
        const kind = state.providers.find(unit => unit.id === id)?.kind;
        const name = this.placementSystem.stations.has(id) ? 'PC stations' : this.placementSystem.receptionDesks.has(id) ? 'Reception'
          : machine?.type === 'vending' ? machine.vendingProduct === 'food' ? 'Snacks' : 'Drinks'
          : machine?.type === 'vr' ? 'VR' : machine?.type === 'arcade' ? (machine.sport?.item.name ?? 'Arcade')
          : kind === 'airConditioner' ? 'AC' : kind === 'network' ? 'Routers' : kind === 'server' ? 'Servers'
          : id === 'water-pump' ? 'Water pump' : 'Lighting';
        groups.set(name, (groups.get(name) ?? 0) + kw);
      }
      const biggest = [...groups].sort((a, b) => b[1] - a[1]).slice(0, 4)
        .map(([name, kw]) => name + ' ' + kw.toFixed(2) + ' kW').join(' · ');
      this.utilityPanel.updateResources(readings, {
        power: biggest ? 'Largest current loads · ' + biggest : 'No equipment is currently drawing power.',
        water: `Lounge demand · ${loungeRate.toFixed(1)} L/game hr for guests, staff and equipment. Drink sales use additional water.` +
          (NETWORK_ENABLED ? ` Server cooling · ${network.waterPerHour.toFixed(1)} L/game hr.` : ''),
        internet: `Demand from ${onlineStations} online PCs and ${counters} powered reception counters. Effective bandwidth is capped by your ISP and working routers.`,
        server: `Demand breakdown · PCs ${serverLoads.pc} · Reception ${serverLoads.reception} · VR ${serverLoads.vr} · Arcade ${serverLoads.arcade} units. Capacity depends on power, cooling water and condition.`,
        cooling: 'Working ACs supply the whole Game Zone. PCs, studios, consoles, VR, racing and dance share equipment cooling.',
        peopleCooling: 'Working ACs supply the whole Game Zone. Add or upgrade ACs to cover more people.',
        food: snacks.breakdown,
        drinks: beverages.breakdown,
      });
    }
    this.updateInfrastructureFeedback(state.providers, network, water.level, water.litres, pumpPowered,
      power.availableKw, new Map(loads.map(load => [load.id, load.peakKw])));
  }

  private vendingTotals(product: 'food' | 'drink') {
    const machines = [...this.placementSystem.facilities.values()].filter(machine =>
      machine.group.visible && machine.type === 'vending' && machine.vendingProduct === product);
    const empty = machines.filter(machine => machine.servingsAvailable === 0).length;
    const servings = machines.reduce((total, machine) => total + machine.servingsAvailable, 0);
    return { stock: machines.reduce((total, machine) => total + machine.stock, 0),
      capacity: machines.reduce((total, machine) => total + machine.capacity, 0), empty,
      detail: empty ? `${empty} need refill · ${servings} servings left` : machines.length ? `${servings} servings left` : 'No machines',
      breakdown: machines.length ? machines.map((machine, index) =>
        `Machine ${index + 1} · ${machine.stock}/${machine.capacity} units · ${machine.servingsAvailable} servings · ${machine.stockUnitsPerSale} units per sale`).join(' · ') : 'No machines installed.' };
  }

  private updateInfrastructureFeedback(providers: ReturnType<InfrastructureSystem['snapshot']>['providers'],
    network: ReturnType<typeof networkForecast>, waterLevel: ReturnType<typeof waterStock>['level'], litres: number,
    pumpPowered: boolean, capacityKw: number, peakById: ReadonlyMap<string, number>): void {
    const issues: Activity[] = [], repairs: UtilityRepair[] = [];
    const alerts: EquipmentAlert[] = [];
    const onlineStations = NETWORK_ENABLED ? this.customerSystem.onlineStationIds() : new Set<string>();
    const powerFault = (id: string): ResourceFault => ({ resource: 'power', title: 'No electricity',
      detail: `Needs ${(peakById.get(id) ?? 0).toFixed(2)} kW at peak. The grid has ${capacityKw.toFixed(2)} kW usable. Restore generator condition or add capacity.` });
    const waterFault = (): ResourceFault => !pumpPowered && this.offlinePower.has('water-pump')
      ? { resource: 'power', title: 'Water pump has no electricity', detail: 'Restore power to the pump to resume water delivery.' }
      : { resource: 'water', title: 'Water unavailable',
        detail: `The tanks have ${litres.toFixed(1)} L. Stand on the refill marker or have a stock refiller refill the tanks.` };
    const connectionFaults = (): ResourceFault[] => {
      const faults: ResourceFault[] = [];
      if (network.bandwidth <= 0 || network.bandwidthDemand > network.bandwidth) faults.push({
        resource: 'internet', title: 'Internet service interrupted',
        detail: `${network.bandwidthDemand.toFixed(0)} Mbps required · ${network.bandwidth.toFixed(0)} Mbps available. Check router power and condition, then router and ISP capacity.`,
      });
      if (network.serverCapacity <= 0 || network.serverDemand > network.serverCapacity) faults.push({
        resource: 'server', title: 'Server service interrupted',
        detail: `${network.serverDemand.toFixed(0)} units required · ${network.serverCapacity.toFixed(0)} available. Check server power, cooling water, condition and capacity.`,
      });
      return faults;
    };
    const addAlert = (id: string, name: string, at: THREE.Vector3, height: number, faults: ResourceFault[]) => {
      if (faults.length) alerts.push({ id, name, position: at.clone().add(new THREE.Vector3(0, height, 0)), faults });
    };
    const issue = (id: string, position: THREE.Vector3, reasons: [string, string, string][]) => {
      const [first] = reasons;
      if (first) issues.push({ id: 'infra-' + id, position, label: first[0], icon: first[1],
        detail: reasons.map(([, , hint]) => hint).join(' · ') });
    };
    const machines = [...this.placementSystem.stations.values(), ...this.placementSystem.facilities.values(),
      ...this.placementSystem.receptionDesks.values()];
    let food = 0, drinks = 0;
    for (const machine of machines) {
      if (!machine.group.visible) continue;
      const reasons: [string, string, string][] = [];
      const faults: ResourceFault[] = [];
      const name = 'vendingProduct' in machine ? machine.currentTier.name
        : this.placementSystem.stations.has(machine.id) ? ('premium' in machine && machine.premium
          ? premiumNames[machine.premium.kind] : 'PC') + ' #' + machine.id.slice(-4).toUpperCase() : 'Reception counter';
      if (this.offlinePower.has(machine.id)) reasons.push(['No electricity', 'chart', 'Upgrade generator capacity or repair a failed generator']);
      if (this.offlinePower.has(machine.id)) faults.push(powerFault(machine.id));
      if ('vendingProduct' in machine && machine.type === 'vending') {
        if (machine.vendingProduct === 'food') food += machine.stock;
        else drinks += machine.stock;
        if (!machine.waterAvailable) reasons.push(['Water unavailable', 'water-bottle', 'Check the water pump and tanks']);
        if (!machine.servingsAvailable) reasons.push(['Out of stock', 'box', 'Restock from paid supplies']);
        if (!machine.waterAvailable) faults.push(waterFault());
        if (!machine.servingsAvailable) faults.push({ resource: machine.vendingProduct === 'food' ? 'food' : 'drinks',
          title: 'Refill needed', detail: `${machine.stock} units left, ${machine.stockUnitsPerSale} needed for one sale. Stand on the refill marker or have a vending attendant restock.` });
      }
      if (!this.offlinePower.has(machine.id) && ((onlineStations.has(machine.id) && network.sessionRate < 1) ||
        (this.placementSystem.receptionDesks.has(machine.id) && !this.customerSystem.receptionOnline))) {
        faults.push(...connectionFaults());
      }
      if ('inUse' in machine && 'type' in machine && (machine.type === 'vr' || machine.type === 'arcade') &&
        machine.inUse && machine.powerAvailable && serverUnitsFor(machine.type, machine.currentTier.level) > 0 && network.serverRate < 1) {
        faults.push({ resource: 'server', title: network.serverRate > 0 ? 'Server overloaded' : 'Server session interrupted',
          detail: `${network.serverDemand} units needed · ${network.serverCapacity.toFixed(0)} available. Check server condition and cooling or add capacity.` });
      }
      if ('needsService' in machine && machine.needsService) {
        reasons.push(['Maintenance required', 'wrench', 'Repair at the machine']);
        faults.push({ icon: 'wrench', title: 'Maintenance required',
          detail: 'Stand on the floor circle to repair the machine yourself, even if a technician is assigned.' });
      }
      if (this.cooling.isPcHot(machine.id)) {
        reasons.push(['Equipment cooling shortage', 'sun', 'Add or upgrade an AC']);
        faults.push({ resource: 'cooling', title: 'Equipment cooling shortage',
          detail: 'This equipment exceeds the shared cooling budget. Add or upgrade an AC.' });
      }
      issue(machine.id, machine.group.position, reasons);
      // Show the normal overhead icon for practice without creating a real service job.
      const practice = this.customerSystem.operations.practice;
      if (practice?.id === machine.id) {
        const repair = practice.pose === 'Repair' || ('needsService' in machine && machine.needsService);
        const index = faults.findIndex(fault => repair ? fault.icon === 'wrench' : fault.title === 'Refill needed');
        if (index > 0) faults.unshift(...faults.splice(index, 1));
        if (index < 0) {
          if (repair) {
            faults.unshift({ icon: 'wrench', title: 'Repair practice',
              detail: 'Stand on the blue circle to practice repairing this machine.' });
          } else if ('vendingProduct' in machine) {
            faults.unshift({ resource: machine.vendingProduct === 'food' ? 'food' : 'drinks', title: 'Refill practice',
              detail: 'Stand on the blue circle to practice restocking this machine.' });
          }
        }
      }
      addAlert(machine.id, name, machine.group.position, 'vendingProduct' in machine ? 2.35 : 1.85, faults);
    }
    if (waterLevel !== 'normal' || !pumpPowered) {
      const title = waterLevel === 'empty' ? 'Water empty' : !pumpPowered ? 'Water pump offline'
        : waterLevel === 'critical' ? 'Water critical' : 'Water low';
      issue('water', this.utilitySuite.group.position, [[title, 'water-bottle', 'Check pump power or refill the tanks']]);
      addAlert('water', 'Water supply', this.utilitySuite.group.position, 2.1, [!pumpPowered || waterLevel === 'empty'
        ? waterFault() : { resource: 'water', title, detail: `${litres.toFixed(1)} L remain. Use the blue refill circle or let a vending attendant refill the tanks.` }]);
    }
    if (network.connectivity !== 'Smooth' || network.serverStatus !== 'Ready') {
      const reasons: [string, string, string][] = [];
      if (network.connectivity !== 'Smooth') reasons.push(['Internet · ' + network.connectivity, 'computer', 'Check router and ISP capacity']);
      if (network.serverStatus !== 'Ready') reasons.push(['Server · ' + network.serverStatus, 'computer', 'Check server capacity, cooling water and power']);
      issue('network', this.serverRoom.group.position, reasons);
      const faults = connectionFaults();
      if (!faults.length) faults.push({ resource: 'internet', title: 'Internet near capacity',
        detail: `${network.bandwidthDemand.toFixed(0)} of ${network.bandwidth.toFixed(0)} Mbps reserved. Upgrade the router or ISP plan if demand rises.` });
      addAlert('network', 'Network & Server', this.serverRoom.group.position, 2.35, faults);
    }
    const counts = { generator: 0, network: 0, server: 0, airConditioner: 0 };
    for (const unit of providers) {
      const { kind } = unit;
      if (kind === 'waterTank') continue;
      const index = counts[kind]++;
      if (kind === 'airConditioner') {
        const mount = acMount(this.expansionSystem.currentBounds, unit.mount!, this.employeeRoom.x);
        const facing = new THREE.Vector3(mount.x, 0, mount.z);
        const point = new THREE.Vector3(mount.x + .9 * Math.sin(mount.angle), 0, mount.z + .9 * Math.cos(mount.angle));
        const label = 'AC ' + (index + 1);
        const faults: ResourceFault[] = [];
        if (this.offlinePower.has(unit.id)) faults.push(powerFault(unit.id));
        if (unit.condition < 80) faults.push({ resource: 'cooling', icon: 'wrench', title: 'AC needs service',
          detail: `Condition ${Math.floor(unit.condition)}%. Repair the unit before it stops supplying cooling capacity.` });
        addAlert(unit.id, label, facing, 2.55, faults);
        if (unit.condition >= 80) continue;
        const id = 'provider-' + unit.id;
        issue(id, facing, [[label + (unit.condition <= 0 ? ' broken' : ' worn'), 'wrench', 'Technician or manual repair restores condition']]);
        repairs.push({ id, label, point, facing, complete: () => this.restoreUtilityCondition(unit.id) });
        continue;
      }
      const room = kind === 'generator' ? this.utilitySuite : this.serverRoom;
      room.group.updateMatrixWorld(true);
      const slot = kind === 'generator' ? generatorSlot(index) : networkSlot(kind, index);
      const facing = room.group.localToWorld(new THREE.Vector3(slot.x, 0, slot.z));
      const point = room.group.localToWorld(new THREE.Vector3(3.27, 0, slot.z));
      const label = (kind === 'network' ? 'Router' : kind === 'server' ? 'Server' : 'Generator') + ' ' + (index + 1);
      const faults: ResourceFault[] = [];
      if (this.offlinePower.has(unit.id)) faults.push(powerFault(unit.id));
      if (kind === 'server' && unit.condition > 0 && !this.offlinePower.has(unit.id) && !network.runningServers.has(unit.id)) {
        faults.push(litres <= 0 || !pumpPowered ? waterFault() : { resource: 'water', title: 'Not enough cooling-water flow',
          detail: 'Upgrade the tanks or add another tank to increase pump delivery.' });
      }
      if (unit.condition < 80) faults.push({ resource: kind === 'generator' ? 'power' : kind === 'server' ? 'server' : 'internet',
        icon: 'wrench', title: label + (unit.condition <= 0 ? ' broken' : ' worn'),
        detail: `Condition ${Math.floor(unit.condition)}%. A technician or manual repair restores capacity.` });
      addAlert(unit.id, label, facing, kind === 'server' ? 1 + unit.tier * .32 : 1 + unit.tier * .15, faults);
      if (unit.condition >= 80) continue;
      const id = 'provider-' + unit.id;
      issue(id, facing, [[label + (unit.condition <= 0 ? ' broken' : ' worn'), 'wrench', 'Technician or manual repair restores condition']]);
      repairs.push({ id, label, point, facing, complete: () => this.restoreUtilityCondition(unit.id) });
    }
    if (waterStock(providers).capacity - litres >= 1 &&
      (this.waterRefillRequested || waterEffects(waterLevel).refill)) {
      const facing = this.utilityAnnex.waterPanelPosition;
      const point = this.waterRefillPoint();
      repairs.push({ id: 'water-refill', kind: 'refill', label: 'Water tanks', point, facing,
        complete: () => this.completeWaterRefill() });
    }
    this.resourceAlerts = alerts;
    this.customerSystem.operations.utilityRepairs = repairs;
    const satisfaction = this.customerSystem.averageSatisfaction;
    this.utilityPanel.updateOverview(`Popularity ${this.economySystem.reputation.toFixed(1)}% · Satisfaction ${satisfaction === undefined ? '—' : Math.round(satisfaction) + '%'} · Snacks ${food} · Drinks ${drinks} · ${issues.length} affected targets`, issues);
  }

  private waterRefillPoint(): THREE.Vector3 {
    return this.utilityAnnex.waterPanelPosition.clone().add(new THREE.Vector3(.48, 0, 0));
  }

  private completeWaterRefill(): void {
    const draft = new InfrastructureSystem(this.infrastructure.snapshot());
    let cost = 0;
    if (!draft.refillWater(Number.MAX_SAFE_INTEGER, amount => { cost = amount; return true; })) return;
    const economy = this.economySystem;
    const before = { cash: economy.cash, piles: { ...economy.piles }, business: structuredClone(economy.business) };
    economy.spend(cost, 'water');
    if (this.infrastructure.commit(draft.snapshot(), state => this.save(undefined, undefined, 0, 0,
      undefined, undefined, undefined, undefined, state))) this.waterRefillRequested = false;
    else Object.assign(economy, before);
  }

  private restoreUtilityCondition(id: string): void {
    const state = this.infrastructure.snapshot();
    const unit = state.providers.find(provider => provider.id === id);
    if (!unit || !utilityEnabled(unit.kind) || unit.condition >= 100) return;
    unit.condition = 100;
    this.infrastructure.commit(state, draft => this.save(undefined, undefined, 0, 0,
      undefined, undefined, undefined, undefined, draft));
  }

  private openUtilities(resource?: ResourceKey): void {
    if (!this.ready || this.workshopUI.isOpen || this.neighborhoodUI.isOpen || this.placementSystem.activeItem || this.viewingArena) return;
    this.stationInspector.closeAll();
    this.statsModal.close();
    if (resource === 'peopleCooling') resource = 'cooling';
    const state = this.infrastructure.snapshot();
    this.utilityPanel.open(state.providers, state.ispTier, resource === 'internet' || resource === 'server', resource);
    if (this.utilityPanel.isOpen) this.training?.progress.visit('utilities');
    this.refreshPower(0);
  }

  private readonly drawDrinkWater = (litres: number): boolean => {
    if (this.offlinePower.has('water-pump') || this.drinkWaterFlow < litres ||
      !this.infrastructure.consumeWater(litres)) return false;
    this.drinkWaterFlow -= litres;
    this.drinkDraws.push({ time: this.waterClock, litres });
    return true;
  };

  private changeUtility(action: UtilityAction, id?: string, prepaid = false, payment?: DiamondPayment): void {
    const state = this.infrastructure.snapshot();
    let popularity = 0;
    if (!NETWORK_ENABLED && (action === 'upgrade-isp' || action === 'buy-router' || action === 'buy-server' ||
      state.providers.some(unit => unit.id === id && !utilityEnabled(unit.kind)))) return;
    if (action === 'request-water-refill') {

      const { capacity, litres } = waterStock(state.providers);
      if (capacity - litres < 1) return;
      this.waterRefillRequested = true;
      this.utilityPanel.close();
      this.cameraController.setCenter(this.waterRefillPoint());
      this.refreshPower(0);
      return;
    }
    let cost: number;
    let annexChanged = false;
    const airConditioners = state.providers.filter(provider => provider.kind === 'airConditioner');
    if (action === 'upgrade-isp') {
      const tier = state.ispTier ?? 1;
      if (tier >= 5) return;
      cost = ISP_UPGRADE_PRICES[tier];
      state.ispTier = tier + 1;
    } else if (action === 'buy-ac' || action === 'move-ac') {
      const existing = airConditioners.find(provider => provider.id === id);
      if (action === 'move-ac' && !existing) return;
      const slots = AC_ORDER;
      const start = existing ? slots.indexOf(existing.mount!) + 1 : 0;
      const mount = [...slots.slice(start), ...slots.slice(0, start)]
        .find(slot => !airConditioners.some(unit => unit.mount === slot));
      if (mount === undefined) return;
      const { x, z } = acMount(this.expansionSystem.currentBounds, mount, this.employeeRoom.x);
      if (existing) {
        existing.mount = mount;
        existing.position = { x, z };
      } else {
        state.providers.push({ id: crypto.randomUUID(), kind: 'airConditioner', tier: 1, condition: 100,
          commissionedOrder: airConditioners.length, position: { x, z }, mount });
      }
      cost = existing ? 0 : AC_PRICES[0];
    } else if (action === 'buy' || action === 'buy-tank' || action === 'buy-router' || action === 'buy-server') {
      const kind = { buy: 'generator', 'buy-tank': 'waterTank', 'buy-router': 'network', 'buy-server': 'server' }[action] as
        'generator' | 'waterTank' | 'network' | 'server';
      const index = state.providers.filter(provider => provider.kind === kind).length;
      if (index >= INFRASTRUCTURE_CATALOG[kind].maxUnits) return;
      annexChanged = true;
      const position = kind === 'generator' ? generatorSlot(index) : kind === 'waterTank' ? tankSlot(index) : networkSlot(kind, index);
      state.providers.push({ id: crypto.randomUUID(), kind, tier: 1, condition: 100, commissionedOrder: index,
        position, ...(kind === 'waterTank' ? { waterLitres: 0 } : {}) });
      const prices = { generator: GENERATOR_PRICES, waterTank: WATER_TANK_PRICES, ...NETWORK_PRICES };
      cost = prices[kind][0];
    } else {
      const provider = state.providers.find(item => item.id === id);
      if (!provider) return;
      if (action === 'repair') {
        if (provider.kind === 'waterTank' || provider.condition >= 100) return;
        if (this.workforce.hasAssignedJob('provider-' + provider.id) ||
          this.customerSystem.operations.manualTarget === 'provider-' + provider.id) throw new Error('Repair already in progress.');
        provider.condition = 100;
        cost = 0;
      } else {
        if (provider.tier >= INFRASTRUCTURE_CATALOG[provider.kind].capacities.length) return;
        const prices = { waterTank: WATER_TANK_PRICES, generator: GENERATOR_PRICES, airConditioner: AC_PRICES, ...NETWORK_PRICES };
        cost = prices[provider.kind][provider.tier];
        provider.tier++;
        popularity = upgradePopularity(provider.tier);
        provider.condition = 100;
      }
    }
    if (prepaid) cost = 0;
    if (!payment && cost && !this.economySystem.canAfford(cost)) throw new Error('Not enough cash.');
    const commit = (workshop?: WorkshopState) => this.infrastructure.commit(state, draft =>
      this.save(workshop, undefined, payment ? 0 : -cost, popularity, undefined, undefined, undefined, undefined, draft));
    if (!(payment ? payment(cost, commit) : commit())) throw new Error('Could not save the utility change.');
    if (!payment && cost) this.economySystem.spend(cost);
    if (popularity) this.economySystem.addReputation(popularity);
    if (annexChanged) this.placeUtilitySuite(this.expansionSystem.currentBounds);
    this.utilityPanel.renderUnits(state.providers, state.ispTier);
    this.refreshPower(0);
  }

  private get isNight(): boolean {
    return lightPeriod(this.economySystem.timeMinutes) === 'night';
  }

  private toggleLounge(): void {
    if (!this.ready || this.workshopUI.isOpen || this.neighborhoodUI.isOpen ||
      this.statsModal.isModalOpen() || this.placementSystem.busy || this.placementSystem.activeItem || this.viewingArena) return;
    this.customerSystem.setOpen(!this.customerSystem.isOpen);
    this.save();
  }

  private applyView(_view: WorldView, immediate = false): void {
    const view: WorldView = 'lounge';
    if (this.viewingArena) {
      void this.transitionHall(false);
      return;
    }
    document.body.dataset.worldView = view;
    this.cameraController.setView(view, this.expansionSystem.currentBounds, immediate);
    this.expansionSystem.setCutaway(view === 'lounge');
    this.expansionSystem.markerGroup.visible = false;
    this.exteriorEnvironmentSystem.setView(view);
  }

  private applyPlayerPowerups(): void {
    const player = this.customerSystem.player;
    player.operationSpeed = playerSpeedMultiplier('operation', this.office.playerPowerups.operation);
    player.movementSpeed = playerSpeedMultiplier('movement', this.office.playerPowerups.movement);
  }

  private openOffice(host = false, game?: string): void {
    if (!this.ready || this.officePanel.dialog.open || this.workshopUI.isOpen || this.placementSystem.busy) return;
    this.stationInspector.closeAll();
    this.officePanel.open(this.office, this.neighborhood, (index, payment) => this.office.upgrade(index,
      payment ? this.office.price(index) : this.economySystem.cash, cost => {
        const bonus = upgradePopularity(this.office.levels[index]);
        if (payment ? !payment(cost, w => this.save(w, undefined, 0, bonus)) : !this.save(undefined, undefined, -cost, bonus)) return false;
        this.economySystem.addReputation(bonus);
        if (!payment) this.economySystem.spend(cost);
        return true;
      }), (kind, payment) => {
      const error = this.office.upgradePowerup(kind, payment ? this.office.powerupPrice(kind) : this.economySystem.cash,
        cost => payment ? payment(cost, w => this.save(w)) : this.economySystem.purchaseAndSave(cost, () => this.save()));
      if (!error) this.applyPlayerPowerups();
      return error;
    }, host, game, () => {
      if (this.neighborhood.arena?.active) this.neighborhoodUI.onArenaView?.();
      else {
        const ids = this.neighborhood.office.booking?.stations ?? [];
        const center = new THREE.Vector3();
        let count = 0;
        for (const id of ids) {
          const pc = this.placementSystem.stations.get(id);
          if (pc) { center.add(pc.group.position); count++; }
        }
        if (count) this.cameraController.setCenter(center.divideScalar(count));
      }
    });
    if (this.officePanel.dialog.open) this.training?.progress.visit('office');
  }

  private prepareArenaRoute(): boolean {
    return !!this.neighborhood.arena;
  }

  private loungeUnloaded = false;

  private unloadLounge(): void {
    this.loungeUnloaded = true;
    this.hands.hide();
    this.guestBatch.unloadVisual();
    this.customerSystem.unloadVisuals();
    this.community.unloadVisuals();
    this.workforce.unloadVisuals();
    this.manager.unloadVisual();
    this.physicalCash.setPads([]);
    this.firstPersonInterior.dispose();
    this.zonedLobby?.unloadInterior();
    this.sceneManager.scene.visible = false;
    this.sceneManager.renderer.renderLists.dispose();
    const geometries = new Set<THREE.BufferGeometry>();
    const textures = new Set<THREE.Texture>();
    const materials = new Set<THREE.Material>();
    this.sceneManager.scene.traverse(node => {
      if (!(node instanceof THREE.Mesh) || node instanceof THREE.SkinnedMesh) return;
      geometries.add(node.geometry);
      if (node instanceof THREE.InstancedMesh) node.dispose();
      for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
        materials.add(mat);
        if (mat.map instanceof THREE.Texture && !mat.map.isRenderTargetTexture) textures.add(mat.map);
      }
    });
    geometries.forEach(geometry=>geometry.dispose());
    textures.forEach(texture=>texture.dispose());
    materials.forEach(material=>material.dispose());
    this.stationOverview.unloadVisual();
    this.facilityOverview.unloadVisual();
    this.equipmentGlow.unloadVisual();
    this.placementSystem.unloadVisuals();
    this.expansionSystem.unloadVisual();
    this.employeeRoom.unloadVisual();
    this.office.unloadVisual();
    this.utilityAnnex.unloadVisual();
    this.utilitySuite.unloadVisual();
    this.serverRoom.unloadVisual();
    this.cooling.setBackground(true);
  }

  private async restoreLounge(): Promise<void> {
    if (!this.loungeUnloaded) return;
    const scene = this.sceneManager.scene;
    const bounds = this.expansionSystem.currentBounds;
    const rooms = annexRooms(bounds, Math.max(this.generatorCount, this.tankCount,
      NETWORK_ENABLED ? this.utilityCount('server') : 0, NETWORK_ENABLED ? this.utilityCount('network') : 0), this.employeeRoom.x);
    this.zonedLobby?.restoreInterior(scene);
    await this.expansionSystem.restoreVisual();
    await this.placementSystem.restoreVisuals();
    this.employeeRoom.group.removeFromParent();
    this.employeeRoom = new EmployeeRoom(this.employeeRoom.x);
    this.employeeRoom.setLocked(this.economySystem.level < EMPLOYEE_ROOM_LEVEL, this.staffSystem.employees.length > 0);
    scene.add(this.employeeRoom.group);
    this.office.restoreVisual();
    this.utilitySuite.move(rooms.power, this.generatorCount, this.tankCount, true);
    this.utilityAnnex.move(rooms.server, rooms.power, bounds,
      Math.abs(this.employeeRoom.x + EMPLOYEE_ROOM_WIDTH - bounds.maxX) < .001, this.tankCount);
    const providers = this.infrastructure.snapshot().providers;
    this.utilitySuite.update(providers);
    if (NETWORK_ENABLED) {
      this.serverRoom.move(rooms.server, this.utilityCount('server'), this.utilityCount('network'), true);
      this.serverRoom.update(providers);
    } else await this.manager.load();
    this.cooling.setBackground(false);
    await this.workforce.restoreVisuals();
    await this.customerSystem.restoreVisuals();
    await this.community.restoreVisuals();
    this.padRevision = '';
    this.loungeUnloaded = false;
    scene.visible = true;
  }

  private unloadHall() {
    this.surroundings?.dispose();
    this.surroundings = undefined;
    this.hands.hide();
    this.hallCash?.dispose();
    this.hall?.dispose();
    this.hallCash = this.hallScene = this.hall = undefined;
    this.sceneManager.renderer.renderLists.dispose();

  }

  private async transitionHall(enter: boolean) {
    const arena = this.neighborhood.arena;
    if (this.loadingHall || this.viewingArena === enter || !arena) return;
    this.loadingHall = true;
    const overlay = venueLoading(enter);
    const frame = async () => {
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      if (!internet.online) await internet.wait();
    };
    const player = this.customerSystem.player;
    const camera = this.cameraController;
    try {
      await frame();
      await frame();
      this.debugPanel.cancel();
      this.stationInspector.closeAll();
      this.neighborhoodUI.close();
      overlay.update(25);
      await frame();
      if (enter) {
        const { TournamentArenaScene } = await import('../systems/TournamentArenaScene.ts');
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x141928);
        const key = new THREE.DirectionalLight(0xfff4df,1.8);
        key.position.set(5,10,6);
        scene.add(key,new THREE.HemisphereLight(0xf6faff,0xb6a4dd,1.95));
        this.hallScene = scene;
        const bounds = this.expansionSystem.currentBounds;
        this.surroundings = new HallSurroundings(this.sceneManager.scene,scene,
          [this.exteriorEnvironmentSystem.group,this.entranceSign.group],bounds,annexRooms(bounds,5,this.employeeRoom.x).power,
          this.exteriorEnvironmentSystem.loungeTraffic);
        this.physicalCash.showBundle(false);
        scene.add(player.group);
        this.unloadLounge();
        overlay.update(55);
        await frame();
        this.hall = new TournamentArenaScene(scene);
        this.hallCash = new PhysicalCash(scene,this.economySystem,'arena');
        this.hallKey = '';
        this.hall.sync(arena);
        this.receptionUI.render(this.customerSystem,camera.viewCamera,false);
        this.equipmentAlerts.update([],camera.viewCamera);
        this.topBar.updateLoungeHours(this.customerSystem.isOpen,this.isNight,false);
        player.group.position.set(7,0,8.75);
        player.group.rotation.y = Math.PI;
        document.body.dataset.worldView = 'neighborhood';
      } else {
        this.physicalCash.showBundle(true);
        this.sceneManager.scene.add(player.group);
        player.group.position.set(PLAZA_RETURN.x,0,PLAZA_RETURN.z);
        player.group.rotation.y = Math.PI;
        this.unloadHall();
        overlay.update(55);
        await frame();
        await this.restoreLounge();
        camera.setView('lounge',this.expansionSystem.currentBounds,true);
        camera.setCenter(player.group.position, true);
        document.body.dataset.worldView = 'lounge';
        this.padRevision = '';
      }
      if (camera.firstPerson) camera.previewPlayer(player.group);
      this.viewingArena = enter;
      if (enter && this.training) {
        const p = this.training.progress;
        p.action('arena');
        if (!p.state.queue.includes('tournament')) p.offer('tournament', true, 'hall', 2);
      }
      player.moving = false;
      this.neighborhoodUI.setArenaViewing(enter);
      this.sceneManager.renderer.renderLists.dispose();
      overlay.update(85);
      await frame();
      if (enter) this.updateHall(0,0,performance.now());
      else this.drawView(this.drawOverview);
      this.monitor.reset();
      overlay.update(100);
      await frame();
      await frame();
    } catch (error) {
      console.error('Could not change venue',error);
      this.viewingArena = false;
      this.physicalCash.showBundle(true);
      this.sceneManager.scene.add(player.group);
      player.group.position.set(PLAZA_RETURN.x,0,PLAZA_RETURN.z);
      this.unloadHall();
      // Retry against the live simulation. Reloading a save could replay a payment.
      while (this.loungeUnloaded) {
        this.unloadLounge();
        try {
          await this.restoreLounge();
        } catch (restoreError) {
          console.error('Could not rebuild Game Zone visuals', restoreError);
          await overlay.waitForRetry();
        }
      }
      this.neighborhoodUI.setArenaViewing(false);
      this.applyView('lounge',true);
      this.floatingTextManager.spawn('Venue unavailable. Please retry.',player.group.position.clone(),'#ffbb55');
    } finally {
      this.loadingHall = false;
      overlay.remove();
    }
  }

  private updateHall(dt: number, frameMs: number, now: number) {
    const player = this.customerSystem.player, pos = player.group.position;
    const hall = this.hall!, camera = this.cameraController;
    const economy = this.economySystem;
    if (!this.workshopUI.isOpen) {
      this.neighborhood.update(dt);
      this.backgroundTime += dt;
      this.autoSave(dt);
      if (this.backgroundTime >= .2) {
        const step = this.backgroundTime;
        this.backgroundTime = 0;
        const { enabled,onDuty,moving } = player;
        player.enabled = player.onDuty = false;
        try {
          this.refreshPower(step);
          economy.powerKw = this.gameZoneKw;
          economy.update(step,this.gameZoneKw);
          this.customerSystem.operations.rollover(economy.day);
          this.customerSystem.update(step,undefined,true,undefined,true);
          this.staffSystem.update(step,this.customerSystem.isOpen);
          this.exteriorEnvironmentSystem.advanceBus(step);
          this.updateVip(step);
        } finally {
          Object.assign(player,{enabled,onDuty,moving});
        }
      }
    }
    const arena = this.neighborhood.arena!;
    const busy = !!(arena.rented || arena.active || arena.postMatchRemaining);
    const key = [arena.level,busy,...arena.equipment].join('/');
    if (key!==this.hallKey) {
      if (!this.hallKey || this.hallKey.split('/')[0]!==String(arena.level)) {
        const bounds = hallBounds(arena.level);
        camera.setView('lounge',{...bounds,maxX:bounds.maxX+6},true);
      }
      const pads: PurchasePad[] = [];
      for (const [id,[x,z]] of Object.entries(hallPads(arena.level))) {
        const i = Number(id);
        if (busy || arena.equipment[i] || arena.level<UNLOCK_HALL[i]) continue;
        const price = upgradeCost(arena,i), name = 'hall_'+i;
        pads.push({id:name,x,z,size:1.46,label:ARENA_EQUIPMENT[i].name,icon:'★',price,fixedUtility:true,
          complete: () => {
            if (economy.deposits[name]!==price) throw new Error('Incomplete payment');
            delete economy.deposits[name];
            try { this.neighborhood.upgradeArena(i,true); }
            catch(error) { economy.deposits[name] = price; throw error; }
          }});
      }
      this.hallCash!.setPads(pads);
      this.hallKey = key;
    }
    hall.shell.visible = camera.firstPerson;
    const layout = hall.layoutVersion;
    hall.update(arena,dt,pos);
    if (hall.layoutVersion !== layout) hall.clearFootprint(pos);
    player.update(dt,hall);
    pos.y = hall.floor(pos.x,pos.z,arena);
    player.animate(dt,false);
    if (pos.z>9.5 && Math.abs(pos.x-7)<1.18 && player.moving) {
      void this.transitionHall(false);
      return;
    }
    camera.update(dt,player.moving?pos:undefined);
    this.neighborhoodUI.update(camera.viewCamera);
    const circles = this.hallCash!.circles;
    const blocked = hall.createNavigationQuery(.28);
    circles.blocked = p => blocked(p,p);
    circles.floor = (x,z) => hall.floor(x,z,arena);
    this.hallCash!.update(dt,player.group,player.enabled && player.onDuty && !this.loadingHall &&
      !document.querySelector('dialog[open]'),player.moving,()=>new THREE.Vector3(7,0,8),
      ()=>this.save(),msg=>this.floatingTextManager.spawn(msg,pos.clone().add(new THREE.Vector3(0,2,0)),'#ffbb55'),
      player.operationSpeed);
    this.floatingTextManager.update(dt,undefined,camera.viewCamera);
    this.userAudio.update(dt,pos,player.moving,this.isNight,hall.visibleCount,true,arena,
      undefined,undefined,hallBounds(arena.level),false);
    if (now>=this.nextHud) {
      this.topBar.updateValues(this.customerSystem.getActiveCustomerCount());
      this.nextHud=now+150;
    }
    this.hands.update(this.hallScene!, camera.viewCamera, this.hallCash!.handAction, player.handColors,
      dt * player.operationSpeed, undefined, this.hallCash!.handSecondsLeft);
    player.group.visible = !camera.firstPerson;
    const period = this.neighborhood.getLighting(economy.timeMinutes);
    this.exteriorEnvironmentSystem.setLighting(period);
    this.entranceSign.update(this.customerSystem.isOpen,!this.customerSystem.isOpen,
      this.sceneManager.budget.reducedEffects ? 0 : this.clock.elapsedTime);
    this.exteriorEnvironmentSystem.updateScenery(dt,camera.viewCamera);
    try {
      this.sceneManager.renderer.render(this.hallScene!,camera.viewCamera);
    }
    finally { player.group.visible = true; }
    if(this.monitor.enabled) this.monitor.sample(frameMs,this.sceneManager,hall.visibleCount,camera.zoomLevel);
  }

  private updateNeighborhood(): void {
    const state = this.neighborhood.state;
    this.topBar.setAvatar(state.avatar);
    this.workshopUI.avatar = state.avatar;
    this.expansionSystem.setLoungeDesign(state.loungeDesign ?? {}, state.shopName);
    this.exteriorEnvironmentSystem.setProperty(this.expansionSystem.currentBounds, state);
    this.arenaFacade.visible = !!state.arena;
    this.exteriorEnvironmentSystem.updatePoster(state);
    document.body.dataset.worldView = this.viewingArena ? 'neighborhood' : state.view;
    document.body.dataset.frontageLevel = String(state.frontageLevel);
    if (!this.viewingArena && this.cameraController.mode !== state.view && this.ready) this.applyView(state.view);
  }

  private applyDevStatsPreset(preset: 'max' | 'starting' | 'zone'): void {
    const max = preset !== 'starting';
    const business = structuredClone(this.economySystem.business);
    delete business.trainingXp;
    business.xp = max ? 99 ** 2 * 100 : STARTING_BUSINESS_XP;
    business.devUseEarnedLevel = true;
    const cash = max ? 99_999_999 : STARTING_CASH;
    const reputation = max ? 100 : STARTING_REPUTATION;
    this.workshop.setDevDiamonds(max ? 999_999 : STARTING_DIAMONDS, draft => {
      if (!this.save(draft, this.neighborhood.state, cash - this.economySystem.cash,
        reputation - this.economySystem.reputation, business, undefined, undefined, undefined,
        undefined, undefined, undefined, preset === 'zone')) return false;
      if (preset === 'zone') {
        // Prevent pagehide from saving the old scene over the new layout.
        this.ready = false;
        return true;
      }
      this.economySystem.business = business;
      this.economySystem.cash = cash;
      this.economySystem.reputation = reputation;
      return true;
    });
    if (preset === 'zone') location.reload();
    else this.topBar.updateValues(this.customerSystem.getActiveCustomerCount());
  }

  private businessSnapshot(cashChange: number, settlement?: ArenaSettlement) {
    const business = structuredClone(this.economySystem.business);
    if (settlement) {
      business.today.arenaTickets = (business.today.arenaTickets ?? 0) + settlement.tickets;
      business.today.arenaSponsors = (business.today.arenaSponsors ?? 0) + settlement.sponsors;
      const prizes = (business.today.arenaPrizes ?? 0) + settlement.prize;
      business.today.arenaPrizes = Math.max(0, prizes);
      if (prizes < 0) business.today.otherIncome -= prizes;
      business.lifetimeRevenue += settlement.tickets + settlement.sponsors;
    } else if (cashChange < 0) business.today.purchases -= cashChange;
    else business.today.otherIncome += cashChange;
    return business;
  }

  private premiumOffers(): UpgradeOffer[] {
    const offers = this.viewingArena ? [] : loungeOffers(this.placementSystem, this.office, (price, level) => {
      const bonus = upgradePopularity(level);
      this.workshop.purchaseUpgrade(price, draft => this.save(draft, undefined, 0, bonus));
      this.economySystem.addReputation(bonus);
    });
    const utilities = {
      generator: ['Generator', 150, GENERATOR_PRICES],
      waterTank: ['Water tank', 100, WATER_TANK_PRICES],
      airConditioner: ['AC', 75, AC_PRICES]
    } as const;
    if (!this.viewingArena) this.infrastructure.snapshot().providers.forEach(({id, kind, tier}, i) => {
      if (kind !== 'generator' && kind !== 'waterTank' && kind !== 'airConditioner') return;
      const [name, full, costs] = utilities[kind];
      const price = maxPrice(full, [{ level: tier, costs }]);
      if (!price) return;
      offers.push({ id, name: name + ' #' + (i+1), price, buy: () => {
        const state = this.infrastructure.snapshot();
        state.providers.find(p => p.id === id)!.tier = costs.length;
        const bonus = upgradePopularity(costs.length);
        this.workshop.purchaseUpgrade(price, w => this.infrastructure.commit(state, draft =>
          this.save(w, undefined, 0, bonus, undefined, undefined, undefined, undefined, draft)));
        this.economySystem.addReputation(bonus);
        this.placeUtilitySuite(this.expansionSystem.currentBounds);
        this.refreshPower(0);
      } });
    });
    const arena = this.neighborhood.arena;
    if (arena && !arena.rented && !arena.active && !arena.postMatchRemaining) {
      arena.equipment.forEach((level, i) => {
        if (!level || level >= 5 || arena.level < UNLOCK_HALL[i]) return;
        const item = ARENA_EQUIPMENT[i];
        const full = Math.max(100, Math.min(250, Math.round(item.price / 60) * 20));
        const price = maxPrice(full, [{ level, costs: scaledCosts(item.price) }]);
        offers.push({ id: 'arena/' + i, name: 'Arena · ' + item.name, price, buy: () => {
          const bonus = upgradePopularity(5);
          this.neighborhood.maxArenaItem(i, state => {
            this.workshop.purchaseUpgrade(price, w => this.save(w, state, 0, bonus));
            return true;
          });
          this.economySystem.addReputation(bonus);
        } });
      });
    }
    return offers;
  }

  private save(workshop: WorkshopState = this.workshop.state, neighborhood: NeighborhoodState = this.neighborhood.state,
    cashChange = 0, reputationChange = 0, business = this.businessSnapshot(cashChange),
    vrCouponUpgrade?: { facilityId: string; componentIndex: number }, newCounter?: ReceptionDesk, newVRSystem?: FacilityEntity, infrastructure = this.infrastructure.snapshot(), newStation?: GamingStation, decoration?: THREE.Group, maxZone = false): boolean {
    if (!this.ready || this.away || (this.placementSystem.busy && !newVRSystem && !newStation && !decoration) || this.placementSystem.isMovingItem) return false;
    const snapshot: GameSaveState = {
      infrastructure,
      lobbyLayout: this.lobbyLayout,
      purchaseUnlocks: [...this.purchaseUnlocks],
      loungeOpen: this.customerSystem.isOpen,
      offlineHourlyRate: this.awayRate(),
      employeeRoomX: this.employeeRoom.x,
      studioLayout: 'east',
      officeLevels: this.office.levels.slice(),
      playerPowerups: { ...this.office.playerPowerups },
      vip: structuredClone(this.vip.state),
      business,
      workforce: this.workforce.snapshot(),
      shift: this.customerSystem.operations.shift, previousShift: this.customerSystem.operations.previous,
      receptionist: this.viewingArena ? { ...PLAZA_RETURN } : { x: this.customerSystem.player.group.position.x, z: this.customerSystem.player.group.position.z },
      version: 2, timestamp: Date.now(), workshop, neighborhood,
      economy: { piles: this.economySystem.piles, deposits: this.economySystem.deposits,
        cash: this.economySystem.cash + cashChange, reputation: Math.min(100, Math.max(0, this.economySystem.reputation + reputationChange)),
        day: this.economySystem.day, timeMinutes: this.economySystem.timeMinutes },
      expansionCount: this.expansionSystem.currentStage,
      stations: [...this.placementSystem.stations.values(), ...(newStation ? [newStation] : [])].map((station) => ({
        id: station.id, gridX: station.gridX, gridZ: station.gridZ, rotationIndex: station.rotationIndex,
        sessionsSinceService: station.sessionsSinceService, pcLevel: station.currentPC.level, chairLevel: station.currentChair.level, monitorLevel: station.currentMonitor.level,
        deskLevel: station.currentDesk.level, keyboardLevel: station.currentKeyboard.level,
        mouseLevel: station.currentMouse.level, speakerLevel: station.currentSpeaker.level,
        headphoneLevel: station.currentHeadphones.level, premium: station.premium
      })),
      receptions: [...this.placementSystem.receptionDesks.values(), ...(newCounter ? [newCounter] : [])].map((desk) => ({
        id: desk.id, gridX: desk.gridX, gridZ: desk.gridZ, rotationIndex: desk.rotationIndex, level: desk.currentTier.level
      })),
      facilities: [...this.placementSystem.facilities.values(), ...(newVRSystem ? [newVRSystem] : [])].map((facility) => ({
        id: facility.id, itemId: facility.type, gridX: facility.gridX, gridZ: facility.gridZ,
        vrWing: facility.vrWing ? true : undefined,
        vrEquipment: facility.type === 'vr' ? facility.vrEquipment.map((level, index) =>
          level + Number(vrCouponUpgrade?.facilityId === facility.id && vrCouponUpgrade.componentIndex === index)) : undefined,
        ...(facility.type === 'vending' ? { vendingStock: facility.stock, vendingProduct: facility.vendingProduct } : {}), playsSinceService: facility.playsSinceService, rotationIndex: facility.rotationIndex, level: facility.currentTier.level
      })),
      objects: [...this.placementSystem.buildingObjects, ...this.placementSystem.decorObjects, ...(decoration ? [decoration] : [])].map((object) => ({
        id: object.userData.persistentId ?? object.uuid, itemId: object.userData.item.id,
        gridX: object.userData.gridX, gridZ: object.userData.gridZ, rotationIndex: object.userData.rotationIndex
      })),
      staff: this.staffSystem.roles.map((role) => ({ id: role.id, hiredCount: role.hiredCount }))
    };
    if (maxZone) maximizeZone(snapshot);
    return SaveManager.getInstance().save(snapshot);
  }

  private canOpenVRWing(): boolean {
    return vrWingUnlocked(this.getVRWingStatus());
  }

  private getVRWingStatus(): VRWingStatus {
    return { count: this.placementSystem.vrSystemCount, expansion: this.expansionSystem.currentStage,
      experience: this.economySystem.level, reputation: this.economySystem.reputation };
  }

  private viewVRWing(): void {
    this.switchView('lounge');
    const system = [...this.placementSystem.facilities.values()].find((entry) => entry.vrWing);
    if (system) {
      this.cameraController.setCenter(system.group.position.clone());
      this.cameraController.zoomBy(.74);
    }
  }


  private vipEstimate(recovery = false) {
    let hourly = 0;
    for (const station of this.placementSystem.stations.values()) {
      if (station.group.visible) hourly = Math.max(hourly, station.getHourlyRevenue());
    }
    return this.vip.estimate(this.economySystem, hourly, recovery);
  }

  private refreshVipPanel(): void {
    const active = this.vip.state.active;
    const status = active ? 'VIP · ' + (this.customerSystem.vipStatus ?? active.phase) : '';
    this.vipPanel.render(this.vip.state, this.customerSystem.isOpen, status, this.vipEstimate());
  }

  private updateVip(dt: number): void {
    const e = this.economySystem, guests = this.customerSystem, car = this.vipCar;
    this.vip.roll(Math.floor(Date.now() / DAY_MS));
    if (guests.isOpen) this.vipOpenSeconds += dt;
    this.vipRefresh -= dt;
    this.vipRetry -= dt;
    if (this.vipRefresh <= 0) {
      this.vipRefresh = .5;
      this.workshop.checkSpareExpiry();
      if (this.vipPanel.dialog.open) this.refreshVipPanel();
      if (guests.isOpen && !this.vipPanel.busy && this.vipRetry <= 0) {
        const stations = this.placementSystem.stations.values();
        const canEarn = !!this.vip.state.active || [...stations].some(s => s.group.visible && s.powerAvailable && !s.needsService && !s.accessIssue) ||
          [...this.placementSystem.facilities.values()].some(f => f.group.visible && f.powerAvailable &&
            !f.needsService && f.type !== 'sofa' && (f.type !== 'vending' || f.servingsAvailable > 0 && f.waterAvailable));
        if (canEarn && !this.vip.state.active && this.workshop.vipPending) {
          this.vip.start('coupon', crypto.randomUUID(), this.vipEstimate(false), () => {
            try { return this.workshop.useArmedVIPInvitation(w => this.save(w)); }
            catch { return false; }
          });
        }
        const lesson = this.training?.progress.course;
        const introduction = lesson && !lesson.replay && !lesson.paidVIP && !lesson.vipCollected;
        const source = introduction && (lesson.step === 'vip' || lesson.step === 'vipCash') && this.vip.state.free
          ? 'free' : introduction && ['walk','turn','desk','open','guest','cash','hud'].includes(lesson.step)
            ? undefined : this.vip.due(this.vipOpenSeconds, e, canEarn);
        this.vipOpenSeconds = 0;
        if (source) this.vip.start(source, crypto.randomUUID(), this.vipEstimate(source === 'recovery'), () => this.save());
      }
    }
    const visit = this.vip.state.active;
    if (!visit || this.vipRetry > 0) return;
    if (visit.phase === 'payment') {
      const oldRep = e.reputation;
      if (!this.vip.pay(e, () => this.save())) { this.vipRetry = 1; return; }
      this.training?.progress.remember({ paidVIP: true });
      const point = this.cashPoint('vip-' + (visit.counter ?? 'front'));
      this.floatingTextManager.spawn('♛ VIP $' + visit.cash + '  ★ +' + (e.reputation - oldRep).toFixed(1),
        point.setY(2.4), '#ffd05b');
      guests.operations.shift.served++;
    }
    if (this.vipRiding) return;
    if (visit.phase === 'departing') {
      car.position.x += dt * 6;
      if (car.visible && car.position.x < 18) return;
      car.visible = false;
      car.position.x = -16;
      delete this.vip.state.active;
      this.save();
      return;
    }
    if (!guests.isOpen) { car.visible = false; car.position.x = -16; return; }
    car.visible = true;
    car.position.x = Math.min(VIP_STOP.x, car.position.x + dt * 5);
    if (car.position.x < VIP_STOP.x) return;
    this.vipRiding = true;
    void guests.welcomeVip(visit, () => {
      this.vipRiding = false;
      if (visit.phase === 'arrival') this.vipRetry = 3;
    }).catch(error => {
      this.vipRiding = false;
      this.vipRetry = 5;
      console.warn('VIP arrival will retry', error);
    });
  }

  private cashPoint(id: string): THREE.Vector3 {
    if (id.startsWith('vip-')) return this.cashPoint(id.slice(4)).clone().add(new THREE.Vector3(0, 0, .39));
    const layout = this.placementSystem;
    if (id === 'community') return this.office.deskPosition.clone().setZ(3.18);
    if (id === 'arena') return new THREE.Vector3(PLAZA_RETURN.x, 0, PLAZA_RETURN.z);
    return layout.receptionDesks.get(id)?.getStaffPosition() ??
      layout.stations.get(id)?.getApproachWorldPosition() ??
      layout.facilities.get(id)?.getApproachPosition() ??
      layout.receptionDesk?.getStaffPosition() ?? new THREE.Vector3();
  }

  private refreshPurchasePads(): void {
    const key = [this.placementSystem.layoutRevision, this.expansionSystem.currentStage, this.canOpenVRWing(),
      this.economySystem.level, !!this.neighborhood.arena, this.training?.progress.course?.step === 'acPad'].join('/');
    if (this.padRevision !== key) {
      this.physicalCash.setPads(this.purchasePads());
      this.padRevision = key;
    }
  }

  private updatePurchases(dt: number): void {
    const player = this.customerSystem.player;
    this.physicalCash.update(dt, player.group, player.enabled && player.onDuty && !player.handAction && !this.viewingArena &&
      !document.querySelector('dialog[open]') && !this.neighborhoodUI.isOpen && !this.utilityPanel.isOpen &&
      !this.training?.isOpen && !this.statsModal.isModalOpen(), player.moving, id => this.cashPoint(id), () => this.save(),
      message => this.floatingTextManager.spawn(message, player.group.position.clone().add(new THREE.Vector3(0, 2, 0)), '#ffbb55'),
      player.operationSpeed);
  }

  private purchaseWater(id: string) {
    const kind = recreationItems.has(id) ? 'sport' : id === 'station_bundle' ? 'pc'
      : id === 'vr_room' ? 'vr' : id === 'reception_counter' ? 'reception'
      : id.startsWith('arcade') ? 'arcade' : id.startsWith('vending_food') ? 'snack' : undefined;
    // Estimate one drink per game hour for a new dispenser with no sales history.
    return kind ? equipmentWater(kind, 1, true) : id.startsWith('vending') ? drinkWaterPerSale(1) : 0;
  }

  private purchasePads(): PurchasePad[] {
    const pads: PurchasePad[] = [];
    const layout = this.placementSystem;
    const bounds = this.expansionSystem.currentBounds;
    const player = this.customerSystem.player.group;
    const catalog = (id: string) => recreationItems.get(id) ?? BUILDABLE_ITEMS.find(item => item.id === id)!;
    const collision = layout.collisionSystem;
    const annex = collision.utilityEntrance;
    const reachable = entranceReachability({ ...bounds, maxX: annex?.maxX ?? bounds.maxX },
      collision.createNavigationQuery());
    const obstacles = collision.getObstacles();
    const add = (pad: PurchasePad, flexible = false) => {
      const needsRoom = pad.id.startsWith('expand_') || pad.id.startsWith('airConditioner_');
      const margin = pad.size / 2 + .22;
      if (needsRoom) {
        pad.x = THREE.MathUtils.clamp(pad.x, bounds.minX + margin, bounds.maxX - margin);
        pad.z = THREE.MathUtils.clamp(pad.z, bounds.minZ + margin, bounds.maxZ - margin);
      }
      const inAnnex = annex && pad.x >= annex.minX && pad.z >= annex.minZ;
      const clear = (x: number, z: number) => (!inAnnex || (x > annex.minX && x < annex.maxX &&
        (pad.z < 2 ? z < 1.5 : z > 2.5))) &&
        (!needsRoom || (x >= bounds.minX + margin && x <= bounds.maxX - margin &&
          z >= bounds.minZ + margin && z <= bounds.maxZ - margin &&
          !obstacles.some(box => x + margin > box.minX && x - margin < box.maxX &&
            z + margin > box.minZ && z - margin < box.maxZ))) &&
        !collision.isPointBlocked(x, z, .29) &&
        pads.every(p => Math.max(Math.abs(p.x - x), Math.abs(p.z - z)) >= (p.size + pad.size) / 2) &&
        reachable({ x, z });
      if (!clear(pad.x, pad.z)) {
        if (!flexible) return;
        const nearby = [1, 1.6, 2.3, 3].flatMap(d => [[d,0],[-d,0],[0,d],[0,-d],[d,d],[-d,d],[d,-d],[-d,-d]]);
        if (needsRoom) {
          // Search the rest of the lounge when a full row blocks the wall mount.
          for (let z = bounds.minZ + margin; z <= bounds.maxZ - margin; z++) {
            for (let x = bounds.minX + margin; x <= bounds.maxX - margin; x++) nearby.push([x - pad.x, z - pad.z]);
          }
          nearby.sort(([x, z], [u, v]) => x*x + z*z - u*u - v*v);
        }
        const shift = nearby.find(([dx,dz]) => clear(pad.x + dx, pad.z + dz));
        if (!shift) return;
        pad.x += shift[0];
        pad.z += shift[1];
      }
      pads.push(pad);
    };
    const furniture = (itemId: string, label: string, icon: string, x: number, z: number, rotation: number, paymentId?: string, kind?: PremiumKind) => {
      const item = catalog(itemId);
      const geometry = geometryFor(item, x, z, rotation, kind ? kind + '_candidate' : 'candidate');
      if (layout.validateGeometry(geometry, false, false, true)) return;
      const counter = itemId === 'reception_counter';
      const pc = item.category === 'station';
      const vr = itemId === 'vr_room';
      const id = paymentId ?? [itemId, x, z].join('_');
      // Wall-mounted rows need standing clearance on the aisle side of the pad.
      const againstWall = (x === bounds.minX && rotation === 1 && !counter) ||
        (z === bounds.minZ && rotation === 0 && itemId === 'arcade_lvl1') ||
        (z === bounds.maxZ - 1 && rotation === 2 && item.category === 'decor');
      const target = pc ? rotatedPoint(geometry.center, 0, .5, rotation) : againstWall
        ? rotatedPoint(geometry.center, 0, .2, rotation) : geometry.center;
      add({ id, label, icon, price: item.price, ...target, size: vr ? 2.5 : pc ? 1.8 : .98,
        waterLoad: kind ? equipmentWater(kind, 1, true) : this.purchaseWater(itemId),
        complete: async () => {
          // Move to the item's validated interaction side before its solid model appears.
          const exit = geometry.access[0] ?? rotatedPoint(geometry.center, 0, 1, rotation);
          if (!exit || !layout.routeTo(exit).length) throw new Error('Keep the approach clear.');
          player.position.set(exit.x, 0, exit.z);
          const rep = item.reputationBonus ?? 0;
          const persist = (station?: GamingStation, desk?: ReceptionDesk, facility?: FacilityEntity, decoration?: THREE.Group) => {
            const payments = this.economySystem.deposits;
            const amount = payments[id];
            delete payments[id];
            if (this.save(undefined, undefined, 0, rep, undefined, undefined, desk, facility, undefined, station, decoration)) return true;
            payments[id] = amount;
            return false;
          };
          if (pc) await layout.buyStation(item, station => persist(station), { x, z, kind });
          else if (counter) layout.addReceptionCounter(desk => persist(undefined, desk), true);
          else if (vr) await layout.addVRSystem(system => persist(undefined, undefined, system), true);
          else if (item.category === 'decor') await layout.installDecoration(item, x, z, rotation,
            model => persist(undefined, undefined, undefined, model));
          else await layout.installFacility(item, x, z, rotation, facility => persist(undefined, undefined, facility));
        } });
    };
    const desk = layout.receptionDesk;
    if (desk && layout.receptionDesks.size < MAX_RECEPTION_COUNTERS) {
      const slot = rotatedPoint({ x: desk.gridX, z: desk.gridZ },
        layout.receptionDesks.size * RECEPTION_COUNTER_SPACING, 0, desk.rotationIndex);
      furniture('reception_counter', 'COUNTER', '🛎', slot.x, slot.z, desk.rotationIndex);
    }
    const pc = catalog('station_bundle');
    for (const row of premiumRows(this.expansionSystem.currentBounds.maxX)) {
      if (this.expansionSystem.currentStage < row.stage || layout.usesLegacyVR) continue;
      const x = row.columns.find(column => ![...layout.stations.values()].some(station =>
        station.gridX === column && station.gridZ === row.z));
      // Deposits are keyed by the original column, including relocated studios.
      if (x !== undefined) furniture(pc.id, row.label, row.icon, x, row.z, 0, row.kind + '_' + premiumColumns[row.columns.indexOf(x)], row.kind);
    }
    const pending = Object.keys(this.economySystem.deposits).find(id => {
      if (!id.startsWith('station_bundle_')) return false;
      const [, , x, z] = id.split('_');
      return ![...layout.stations.values()].some(station => station.gridX === +x && station.gridZ === +z - 1);
    });
    const slot = pending ? { x: +pending.split('_')[2], z: +pending.split('_')[3] - 1 } : layout.findStationSlot(pc, true);
    if (slot) furniture(pc.id, 'PC', '🖥', slot.x, slot.z, STARTER_PC_ROW.rotation, [pc.id, slot.x, slot.z + 1].join('_'));
    if (this.canOpenVRWing() && layout.vrSystemCount < VR_MAX_SYSTEMS) {
      const bay = layout.nextVRSlot();
      furniture('vr_room', 'VR', '🥽', bay.gridX, bay.gridZ, 0);
    }
    if (this.canOpenVRWing() && !layout.usesLegacyVR) {
      for (const [item, label, icon, x, z, rotation, key] of vrRefreshments(this.expansionSystem.currentStage)) {
        furniture(item, label, icon, x, z, rotation, key);
      }
    }
    const offers = availableRecreation(this.expansionSystem.currentStage,
      this.canOpenVRWing() && !layout.usesLegacyVR, layout.facilities);
    for (const slot of offers) {
      furniture(slot.item.id, slot.item.name, '🎮', slot.x, slot.z, 0, slot.id);
    }
    const chillMachines = [...layout.facilities.values()].filter(f => f.gridX < 0 && f.gridZ >= -6);
    const offered = new Set<string>();
    const slots = chillSlots(this.expansionSystem.currentStage);
    const paid = this.economySystem.deposits;
    slots.sort((a, b) => Number(!!paid[b[6]]) - Number(!!paid[a[6]]));
    for (const [item, label, icon, x, z, rotation, key] of slots) {
      if (item.startsWith('vending') || item === 'arcade_lvl1') {
        if (offered.has(item)) continue;
        const machines = item === 'arcade_lvl1'
          ? [...layout.facilities.values()].filter(f => f.type === 'arcade' && !f.sport)
          : chillMachines.filter(f => f.type === 'vending' && f.vendingProduct === (item.startsWith('vending_food') ? 'food' : 'drink'));
        if (machines.length >= (item === 'arcade_lvl1' ? 4 : 3) ||
          machines.some(f => f.gridX === x && f.gridZ === z)) continue;
        offered.add(item);
      }
      furniture(item, label, icon, x, z, rotation, key);
    }
    // Keep the payment key so a partially funded sofa follows its new fixed slot.
    furniture('sofa_lvl1', 'SOFA', '🛋', WAITING_SOFA.gridX, WAITING_SOFA.gridZ, WAITING_SOFA.rotationIndex, 'sofa_lvl1_3_6');

    const next = this.expansionSystem.getCurrentStageDef();
    this.expansionSystem.markerGroup.visible = false;
    if (next && this.economySystem.level >= 3) {
      const { x, z } = this.expansionSystem.markerGroup.position;
      add({ id: 'expand_' + next.stage, label: 'EXPAND', icon: '⤢', price: next.price, x, z, size: 1.65,
        complete: async () => {
          if (!await this.expansionSystem.tryExpand(true)) throw new Error('Expansion is currently blocked.');
        } }, true);
    }
    const providers = this.infrastructure.snapshot().providers;
    for (const [kind, action, label, icon, price] of [
      ['generator', 'buy', 'POWER', '⚡', GENERATOR_PRICES[0]],
      ['waterTank', 'buy-tank', 'WATER', '💧', WATER_TANK_PRICES[0]],
      ['network', 'buy-router', 'ROUTER', '📶', NETWORK_PRICES.network[0]],
      ['server', 'buy-server', 'SERVER', '▤', NETWORK_PRICES.server[0]],
      ['airConditioner', 'buy-ac', 'AC', '❄', AC_PRICES[0]],
    ] as const) {
      if (!utilityEnabled(kind)) continue;
      const units = providers.filter(unit => unit.kind === kind);
      const index = units.length;
      if (index >= INFRASTRUCTURE_CATALOG[kind].maxUnits) continue;
      const purchase = {
        id: kind + '_' + index, label, icon, price, size: .96,
        complete: () => {
          this.changeUtility(action, undefined, true);
          this.padRevision = '';
        }
      };
      if (kind !== 'airConditioner') {
        pads.push({ ...purchase, ...utilityPadPosition(bounds, kind, this.employeeRoom.x), fixedUtility: true });
        continue;
      }
      const mount = AC_ORDER.find(m => !units.some(unit => unit.mount === m));
      if (mount === undefined) continue;
      const wall = acMount(bounds, mount, this.employeeRoom.x);
      add({ ...purchase, waterLoad: equipmentWater('ac', 1, true),
        x: wall.x + Math.sin(wall.angle), z: wall.z + Math.cos(wall.angle) }, true);
    }
    if (!this.neighborhood.arena && this.economySystem.level >= ARENA_UNLOCK_LEVEL) {
      pads.push({ id: 'arena', label: 'TOURNAMENT', icon: '🏆', price: ARENA_PRICES[0], ...PLAZA_RETURN,
        size: 1.9, fixedUtility: true, complete: () => {
          player.position.set(PLAZA_RETURN.x, 0, PLAZA_RETURN.z);
          this.neighborhood.buildArena(true);
          this.placeUtilitySuite(bounds);
        } });
    }
    // Lounge camera is orthographic at 45° yaw and atan(1/√2) elevation.
    // Ignore temporary rotations during transitions to the arena.
    const progress = {
      level: this.economySystem.level, pcs: layout.stations.size, counters: layout.receptionDesks.size,
      food: chillMachines.filter(f => f.type === 'vending' && f.vendingProduct === 'food').length,
      drinks: chillMachines.filter(f => f.type === 'vending' && f.vendingProduct === 'drink').length,
      arcade: chillMachines.filter(f => f.type === 'arcade').length,
      hasPCSlot: !!slot, utilitiesHealthy: this.purchaseUtilitiesHealthy,
      utilityNeeds: this.utilityPadNeeds, showOptional: this.showOptionalPurchases,
    };
    if (this.training?.progress.course?.step === 'acPad') progress.utilityNeeds = new Set([...progress.utilityNeeds, 'airConditioner']);
    const visible = pads.filter(pad => revealPurchase(pad.id, pad.label, progress,
      this.purchaseUnlocks, this.economySystem.deposits[pad.id] ?? 0));
    revealFloorPads(visible, obstacles, bounds, annex, { x: 1, z: 1 }, reachable);
    return visible;
  }
}
