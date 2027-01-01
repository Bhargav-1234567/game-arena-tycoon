import { type ChoiceControl } from './GameChoice.ts';
import type { Camera } from 'three';
import { chapters, chapterOf, grants, type Step, type TrainingGrant } from '../data/BeginnerTraining.ts';
import { stationStats } from '../data/EquipmentBalance.ts';
import { INFRASTRUCTURE_CATALOG } from '../data/infrastructure.ts';
import { utilityEnabled } from '../data/NetworkPolicy.ts';
import { PART_SLOTS, SLOT_LABELS } from '../data/parts.ts';
import { acCapacity } from '../systems/GameZoneCooling.ts';
import type { TrainingProgress } from '../systems/TrainingProgress.ts';
import type { CustomerSystem } from '../systems/CustomerSystem.ts';
import type { EconomySystem } from '../systems/EconomySystem.ts';
import type { PlacementSystem } from '../systems/PlacementSystem.ts';
import type { Workforce } from '../systems/Workforce.ts';
import type { InfrastructureSystem } from '../systems/InfrastructureSystem.ts';
import type { PhysicalCash } from '../systems/PhysicalCash.ts';
import type { WorkshopSystem } from '../systems/WorkshopSystem.ts';
import type { StationInspector } from './StationInspector.ts';
import type { TrainingTip } from './TrainingGuide.ts';
import { CoursePanel } from './CoursePanel.ts';

interface TrainingContext {
  success: () => void;
  guests: CustomerSystem;
  economy: EconomySystem;
  layout: PlacementSystem;
  staff: Workforce;
  utilities: InfrastructureSystem;
  cash: PhysicalCash;
  lab: WorkshopSystem;
  inspector: StationInspector;
  room: () => { x: number; z: number };
  cashPoint: (id: string) => { x: number; z: number };
  workshopOpen: () => boolean;
  vipActive: () => boolean;
}
const resources = {
  power: 'Compare kW used with available power. Overloaded equipment goes offline.',
  water: 'Check litres remaining. Refill water for cooling and drinks before it runs out.',
  cooling: 'Check both equipment cooling and guest comfort. AC needs power and water.',
  internet: 'Compare bandwidth demand with the capacity of your connection.',
  server: 'Servers support connected devices. Add capacity before demand exceeds supply.',
  food: 'Low snack stock means fewer sales. Refill at the blue circle.',
  drinks: 'Check drink stock and water. The machine needs both to sell drinks.'
};
const close = '.game-close-btn, #close-inspector-btn, [data-action="close"]';
const build = { pcPad: 'PC', acPad: 'AC', snackPad: 'SNACKS', drinkPad: 'DRINKS', arcadePad: 'ARCADE' } as const;
const pose = { clean: 'PickUp', mop: 'Mop', repair: 'Repair', refill: 'Restock' } as const;

export class BeginnerCoach {
  private progress: TrainingProgress;
  private game: TrainingContext;
  private panel: CoursePanel;
  private origin?: { x: number; z: number };
  private heading?: number;
  private lastStep?: Step;
  private since = 0;
  private lastDrop = 0;
  private error = '';
  private manual = false;
  private nextCheck = 0;
  private lastTip?: TrainingTip;

  constructor(progress: TrainingProgress, game: TrainingContext) {
    this.progress = progress;
    this.game = game;
    this.panel = new CoursePanel(() => this.next(), () => this.pause(), () => this.skip());
    game.guests.operations.onManualComplete = (id, action) => {
      const c = progress.course;
      if (c && c.step in pose && c.target === id && pose[c.step as keyof typeof pose] === action) this.advance();
    };
  }

  hide() {
    this.panel.hide();
    this.game.guests.operations.practice = undefined;
    this.nextCheck = 0;
    this.lastTip = undefined;
  }

  pause() { this.progress.remember({ paused: true }); this.hide(); }
  skip() { this.advance(true); }
  next() { if (this.manual) this.advance(); }

  private advance(skip = false) {
    const c = this.progress.course;
    if (!c) return;
    if (!skip && !c.replay && !c.skipped && c.step in grants && !(c.step === 'graduate' && c.incomplete)) {
      try { this.game.lab.grantTraining(c.step as TrainingGrant); }
      catch { this.error = 'Could not save. Tap Next to retry.'; this.nextCheck = 0; return; }
    }
    this.manual = false;
    this.error = '';
    this.hide();
    this.progress.advance(skip);
    this.game.success();
  }

  update(now: number, camera: Camera): TrainingTip | undefined {
    const c = this.progress.course;
    if (!c) return;
    if (now < this.nextCheck && this.lastStep === c.step) return this.lastTip;
    this.nextCheck = now + 160;
    const { guests, layout, economy, lab, staff, cash, inspector, utilities } = this.game;
    const player = guests.player.group.position;
    const step = c.step;
    if (step !== this.lastStep) {
      this.since = now;
      this.lastStep = step;
      this.origin = player.clone();
      this.heading = camera.quaternion.y;
      this.error = '';
    }
    const chapter = chapterOf(step);
    const title = (chapter + 1) + '/7 · ' + chapters[chapter];
    const modal = Array.from(document.querySelectorAll<HTMLElement>('dialog[open]')).at(-1) ??
      (this.game.workshopOpen() ? document.querySelector<HTMLElement>('.workshop-backdrop') : document.querySelector<HTMLElement>('.management-backdrop:not([hidden])'));
    const ask = (instruction: string, button?: string, next = false, portrait = 'guide', point?: TrainingTip['point'], floor = false) => {
      this.manual = next;
      instruction = this.error || instruction;
      if (modal) {
        if (button && modal.querySelector(button)?.classList.contains('diamond-upgrade')) {
          instruction = 'Short on cash. Close this screen and collect earnings, then return. Diamonds are optional.';
          button = close;
        }
        this.panel.show(modal, 'Alex · ' + title, instruction, button, next, portrait);
        this.lastTip = undefined;
      } else {
        this.panel.hide();
        if (now - this.since > 15000 && point && !next && step !== 'room' && !(step in build)) {
          instruction += floor ? ' Look down at the floor.' : ' Turn toward the arrow.';
        }
        this.lastTip = { instruction, button, portrait, point, title, next, height: floor ? .06 : .9,
          size: point ? (floor ? .9 : 1.4) : undefined, equipment: !!point && !floor };
      }
      return this.lastTip;
    };
    const done = () => { this.advance(); return undefined; };
    const back = () => ask('Close this screen to return to your lesson.', close);
    const paid = Object.keys(economy.piles).filter(id => economy.piles[id] > 0);
    const desk = layout.receptionDesk && (guests.operations.circles.positionFor('desk-' + layout.receptionDesk.id) ??
      layout.receptionDesk.getStaffPosition());
    const pcs = [...layout.stations.values()].filter(s => !s.premium);
    const facilities = [...layout.facilities.values()];
    const snacks = facilities.filter(f => f.type === 'vending' && f.vendingProduct === 'food');
    const drinks = facilities.filter(f => f.type === 'vending' && f.vendingProduct === 'drink');
    const arcades = facilities.filter(f => f.type === 'arcade' && !f.sport);
    const providers = utilities.snapshot().providers;
    const acs = providers.filter(u => u.kind === 'airConditioner');
    const pc = pcs.find(s => s.id === c.target) ?? pcs.at(-1);
    const snack = snacks.find(f => f.id === c.target) ?? snacks.at(-1);
    const arcade = arcades.find(f => f.id === c.target) ?? arcades.at(-1);
    const ac = acs.find(u => u.id === c.target) ?? acs.at(-1);
    const generator = providers.find(u => u.kind === 'generator');
    const open = () => ask('Tap Open lounge to welcome guests.', '.lounge-hours-button');
    const utility = (tab: string) => {
      if (!modal) return ask('Open Menu → Utilities to check ' + tab + '.', '[data-hud="utilities"]');
      const target = '[data-resource="' + tab + '"]';
      if (!modal.querySelector(target)) return back();
      if (!modal.querySelector(target + '[aria-pressed=true]')) return ask('Select ' + tab + '.', target);
      return false as const;
    };
    if (step in grants) {
      if (c.skipped && step !== 'graduate') return done();
      const summary = {
        pcResult: 'PC Rig · $' + pc?.balance.hourly + '/hr, +' + pc?.balance.popularity + '% popularity per session.',
        acResult: 'AC capacity · ' + acCapacity(ac?.tier ?? 1).pc + ' equipment units. Check the power draw too.',
        vendingResult: 'Snacks now pay $' + snack?.payment + ' per sale. Supplies cost money. Collect sales beside the machine.',
        arcadeResult: 'Arcade · $' + arcade?.payment + ' per play. Guests play automatically. Watch for the repair wrench.',
        graduate: 'Training complete! Check alerts for shortages and use Menu → Training Center to review.'
      }[step as TrainingGrant];
      const bonus = c.replay || (step === 'graduate' && c.incomplete) ? '' : '  +$' + grants[step as TrainingGrant].toLocaleString() +
        (step === 'pcResult' ? ' & Tier 2 CPU' : step === 'graduate' ? ' & 5 diamonds' : '');
      const xp = step === 'graduate' && economy.business.trainingXp ? ' +' + economy.business.trainingXp + ' saved XP.' : '';
      return ask(summary + bonus + xp, undefined, true, 'celebrate');
    }
    if (step === 'indicators') {
      if (modal) return modal.querySelector('[data-resource=power][aria-pressed=true]') ? done() : back();
      if (document.querySelector('.systems-pill[aria-expanded=true]')) {
        return ask('Green means healthy. Amber warns of low supply. Red needs attention. Tap Power.',
          '[data-training-meter=power]');
      }
      return ask('Tap the bell to see resource indicators and shortages.', '.systems-pill', false, 'alert');
    }
    if (step in resources) {
      if (!utilityEnabled(step)) return done();
      const prompt = utility(step);
      if (prompt !== false) return prompt;
      return ask(resources[step as keyof typeof resources] + ' Tap Next or close to continue.', '[data-selected=true] .um-benefits, .utility-summary', true);
    }
    if (step === 'generator' || step === 'ac') {
      const unit = step === 'ac' ? ac : generator;
      if (!unit) return ask('No unit installed yet. Buy one on the floor or skip this step.');
      if (unit.tier >= 2) return done();
      const prompt = utility(step === 'ac' ? 'cooling' : 'power');
      if (prompt !== false) return prompt;
      const slot = '[data-provider-slot="' + CSS.escape(unit.id) + '"]';
      if (modal?.querySelector(slot + '[aria-pressed=false]')) return ask('Select the highlighted unit.', slot);
      const capacity = INFRASTRUCTURE_CATALOG[unit.kind].capacities;
      const change = step === 'ac' ? acCapacity(1).pc + ' → ' + acCapacity(2).pc + ' cooling units' :
        capacity[0] + ' → ' + capacity[1] + ' kW';
      return ask('Upgrade this unit for more capacity · ' + change + '.', '[data-provider-upgrade="' + CSS.escape(unit.id) + '"]');
    }
    if (['inventory','library','wallet'].includes(step)) {
      if (!modal) return ask('Open Menu → Inventory to see your game and parts.', '[data-hud="inventory"]');
      if (!modal.querySelector('[data-action=inventory-wallet]')) return back();
      const tab = step === 'inventory' ? 'parts' : step === 'library' ? 'games' : 'wallet';
      const button = '[data-action="inventory-' + tab + '"]';
      if (!modal.querySelector(button + '[aria-pressed=true]')) {
        const instruction = step === 'library' ? 'Each PC has six part slots. Now select Games.' :
          step === 'wallet' ? 'One copy runs on one PC. Open Reward Wallet to find coupons.' : 'Select Parts to see your hardware.';
        return ask(instruction, button);
      }
      return done();
    }

    if (['pc','parts','install','rig','processor'].includes(step)) {
      if (step === 'processor' && (c.replay || c.skipped || !pc || (lab.installedTiers(pc.id).cpu ?? 0) >= 2)) return done();
      if (!pc) return ask('Build a PC on the marked floor pad first.', undefined, false, 'guide', cash.trainingPads.find(p => p.label === 'PC'), true);
      if (inspector.trainingId !== pc.id || !modal) return modal ?
        ask('Coupons stay in Reward Wallet until used. Close this screen and return to the highlighted PC.', close) :
        ask('Tap the highlighted Gaming Station to inspect it.', undefined, false, 'gamer', pc.group.position);
      if (step === 'pc') return done();
      const tab = step === 'parts' || step === 'processor' ? 'parts' : step === 'install' ? 'games' : 'upgrades';
      const button = '[data-pc-tab="' + tab + '"]';
      if (!modal.querySelector(button + '[aria-pressed=true]')) return ask('Open ' + tab + ' on this PC.', button);
      if (step === 'processor') {
        const part = lab.state.parts.find(p => !p.stationId && p.partId === 'cpu_t2');
        if (!part) return done();
        const select = modal.querySelector<ChoiceControl>('[data-hardware-select=cpu]');
        if (select?.value !== part.id) return ask('Select the Tier 2 processor you just earned.', '[data-hardware-select=cpu]');
        const upgraded = stationStats(pc.componentLevels(), { ...pc.installedParts, cpu: 2 });
        return ask('Replace the CPU. Revenue changes from $' + pc.balance.hourly + ' to $' +
          upgraded.hourly + '/hr. The old part returns to Inventory.', '[data-hardware-attach=cpu]');
      }
      if (step === 'parts') {
        const installed = lab.installedTiers(pc.id);
        const slot = PART_SLOTS.find(key => !installed[key] && modal.querySelector('[data-hardware-attach="' + key + '"]'));
        if (!slot) {
          const missing = PART_SLOTS.filter(key => !installed[key]);
          if (missing.length && !c.replay) return ask('No free ' + SLOT_LABELS[missing[0]] + '. Detach it from another PC or skip this step.');
          return done();
        }
        return ask('Equip the ' + SLOT_LABELS[slot] + '. The lowest of six tiers determines your build.',
          '[data-hardware-attach="' + slot + '"]');
      }
      if (step === 'install') {
        const copies = lab.gameLicenses().filter(copy => copy.gameId === 'minecrafters');
        if (copies.some(copy => copy.stationId === pc.id)) return done();
        const copy = copies.find(entry => !entry.stationId);
        if (!copy) return ask('No free MINECRAFTERS copy. Uninstall it from another PC or skip this step.', undefined, !!c.replay);
        return ask('Install MINECRAFTERS. Compatible games boost income and popularity.',
          '[data-pc-install="' + CSS.escape(copy.id) + '"]');
      }
      if (pc.currentPC.level >= 2 && !pc.isUpgrading) return done();
      const slot = '.um-grid .utility-equipment-slot:first-child';
      if (modal.querySelector(slot + '[aria-pressed=false]')) return ask('Choose PC Rig.', slot);
      const levels = pc.componentLevels();
      levels[0] = 2;
      const next = stationStats(levels, pc.installedParts);
      return ask('Upgrade PC Rig · $' + pc.balance.hourly + ' → $' + next.hourly + '/hr. Popularity +' +
        pc.balance.popularity + '% → +' + next.popularity + '%.', '#upgrade-pc-btn');
    }
    if (step === 'vending' || step === 'arcade') {
      const item = step === 'vending' ? snack : arcade;
      if (!item) return ask('Purchase the machine first or skip this lesson.');
      if (item.currentTier.level >= 2 && !item.isUpgrading) return done();
      if (!modal) return ask('Tap the highlighted ' + (step === 'vending' ? 'snack machine' : 'arcade cabinet') + '.',
        undefined, false, 'guide', item.group.position);
      if (inspector.trainingId !== item.id) return back();
      const next = item.rewards(item.getTiers()[1]);
      return ask('Upgrade · $' + item.payment + ' → $' + next.payment + '/use. Popularity +' +
        item.rewards().popularity + '% → +' + next.popularity + '%.', '#upgrade-facility-btn');
    }
    if (modal) return back();
    if (step in build) {
      const label = build[step as keyof typeof build];
      const owned = { PC: pcs.length >= 3 && pc, AC: acs.length >= 2 && ac, SNACKS: snack, DRINKS: drinks.at(-1), ARCADE: arcade }[label];
      if (owned) {
        if (label !== 'DRINKS') this.progress.remember({ target: owned.id });
        return done();
      }
      const pad = cash.trainingPads.find(p => p.label === label);
      if (!pad) return ask('No ' + label + ' pad available. Check earlier purchases or skip this objective.');
      const cost = Math.ceil(pad.price - (economy.deposits[pad.id] ?? 0));
      const text = { PC: 'Expand to three PCs.', AC: 'PCs generate heat. Add another AC.', SNACKS: 'Sell food to hungry guests.',
        DRINKS: 'Add drinks. Keep water available.', ARCADE: 'Offer guests a new activity.' }[label];
      if (cost > economy.cash && paid.length) return ask('Collect earnings for the ' + label + ' pad. You need $' + cost + '.',
        undefined, false, 'cash', this.game.cashPoint(paid[0]), true);
      return ask(text + ' Stand on ' + label + ' · $' + cost + ' left.' +
        (cost > economy.cash ? ' Serve guests for more cash.' : now - this.since > 15000 ? ' Stay still to pay.' : ''),
        undefined, false, step === 'acPad' ? 'sweating' : 'guide', cash.circles.positionFor('buy-' + pad.id) ?? pad, true);
    }
    if (step in pose) {
      const ops = guests.operations;
      const machine = step === 'repair' ? pc : step === 'refill' ? snack : undefined;
      if (machine) {
        const action = step === 'repair' ? 'Repair' : 'Restock';
        this.progress.remember({ target: machine.id });
        ops.practice = { id: machine.id, pose: action };
        return ask((action === 'Repair' ? 'Repair the PC' : 'Refill snacks') +
          ' on the blue circle. If busy, wait for the guest to leave.', undefined, false,
          action === 'Repair' ? 'repair' : 'restock', ops.circles.positionFor(machine.id) ?? machine.group.position, true);
      }
      if (step !== 'clean' && step !== 'mop') return ask('No machine available for practice.', undefined, true);
      const litter = staff.litter.find(d => d.id === c.target && (d.kind === 'spill') === (step === 'mop')) ??
        staff.litter.find(d => (d.kind === 'spill') === (step === 'mop'));
      if (litter) this.progress.remember({ target: litter.id });
      else if (now - this.lastDrop > 2000) {
        this.lastDrop = now;
        staff.drop(step === 'clean' ? 'wrapper' : 'spill', player);
      }
      return ask((step === 'clean' ? 'Pick up litter' : 'Mop the spill') + ' by standing still on the blue circle.',
        undefined, false, 'disgusted', litter && (ops.circles.positionFor(litter.id) ?? litter), true);
    }
    const touch = matchMedia('(pointer: coarse)').matches;
    switch (step) {
      case 'walk':
        if (Math.hypot(player.x - this.origin!.x, player.z - this.origin!.z) > .55) return done();
        return ask('Welcome! ' + (touch ? 'Drag the joystick' : 'Use the arrow keys') + ' to walk.', touch ? '.reception-stick' : undefined, false, 'welcome');
      case 'turn':
        if (Math.abs(camera.quaternion.y - this.heading!) > .04) return done();
        return ask(touch ? 'Swipe away from the joystick to turn.' : 'Drag to turn your view left or right.');
      case 'desk':
        return guests.activeDesk ? done() : ask('Stand behind reception on the blue circle.', undefined, false, 'guide', desk, true);
      case 'open': return guests.isOpen ? done() : open();
      case 'guest':
        if (c.checked) return done();
        if (!guests.isOpen) return open();
        return ask('Stay behind reception. Check-in starts automatically when a guest arrives.', undefined, false, 'guide', desk, true);
      case 'cash':
      case 'vipCash': {
        const vip = step === 'vipCash';
        if (vip ? c.vipCollected : c.collected) return done();
        const key = paid.find(k => k.startsWith('vip-') === vip);
        if (!key && !guests.isOpen) return open();
        if (key) return ask('Walk beside the ' + (vip ? 'VIP ' : '') + '$' + economy.piles[key] + ' stack to collect it.', undefined, false, 'cash', this.game.cashPoint(key), true);
        return ask(vip ? 'Keep reception staffed while the VIP finishes. Their tip adds popularity.' :
          'Guests pay after playing. Check in more guests while you wait.', undefined, false, 'happy', desk, true);
      }
      case 'hud': return ask('Cash pays for upgrades. Stars attract guests. XP unlocks features. Diamonds buy premium items.', '.gzt-hud', true, 'cash');
      case 'vip':
        if (c.replay && !this.game.vipActive() && !paid.some(k => k.startsWith('vip-'))) {
          this.progress.remember({ vipCollected: true });
          return ask('VIP guests wear a crown. Check them in and collect their tip at reception for bonus cash.', undefined, true, 'vip');
        }
        if (this.game.vipActive() || c.paidVIP || paid.some(k => k.startsWith('vip-'))) return done();
        return guests.isOpen ? ask('Look for a crown. Keep reception staffed for the VIP.', undefined, false, 'vip', desk, true) : open();
      case 'room': {
        const room = this.game.room();
        return Math.hypot(room.x - player.x, room.z - player.z) < 2.4 ? done() :
          ask('Follow the arrow to the Utility Room. Check the warning indicators here.', undefined, false, 'guide', room, true);
      }
    }
    return undefined;
  }
}
