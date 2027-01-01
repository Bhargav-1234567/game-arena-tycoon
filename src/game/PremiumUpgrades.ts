import { maxPrice, commitFields } from '../data/PremiumStore.ts';
import { pcUpgrades } from '../data/pc-upgrades.ts';
import { chairUpgrades } from '../data/chair-upgrades.ts';
import { deskUpgrades } from '../data/desk-upgrades.ts';
import { monitorUpgrades } from '../data/monitor-upgrades.ts';
import { keyboardUpgrades, mouseUpgrades, speakerUpgrades, headphoneUpgrades } from '../data/peripheral-upgrades.ts';
import { premiumCost, premiumNames } from '../data/PremiumStation.ts';
import { VR_EQUIPMENT } from '../data/VRRoom.ts';
import { vendingTier } from '../data/vending.ts';
import { RECEPTION_TIERS } from '../entities/ReceptionDesk.ts';
import { OFFICE_ITEMS, type ManagerOffice } from '../systems/ManagerOffice.ts';
import type { PlacementSystem } from '../systems/PlacementSystem.ts';
import type { UpgradeOffer } from '../ui/ArcadeStore.ts';

const components = [
  ['currentPC', pcUpgrades, 100], ['currentMonitor', monitorUpgrades, 50],
  ['currentChair', chairUpgrades, 35], ['currentDesk', deskUpgrades, 40],
  ['currentKeyboard', keyboardUpgrades, 15], ['currentMouse', mouseUpgrades, 15],
  ['currentSpeaker', speakerUpgrades, 25], ['currentHeadphones', headphoneUpgrades, 25]
] as const;
export const scaledCosts = (base: number) => [0, base, base * 2, base * 3, base * 4];

export function loungeOffers(placement: PlacementSystem, office: ManagerOffice, charge: (price: number, level: number) => void) {
  const offers: UpgradeOffer[] = [];
  const add = (id: string, name: string, price: number, buy: UpgradeOffer['buy']) => {
    if (price > 0) offers.push({ id, name, price, buy });
  };
  let n = 0;
  for (const pc of placement.stations.values()) {
    n++;
    if (pc.tournamentReserved || pc.serviceOwner || pc.isUpgrading) continue;
    const premium = pc.premium;
    if (premium) {
      const tracks = premium.levels.map((level,i) => ({ level, costs: [0,1,2,3,4].map(l => l && premiumCost(i,l)) }));
      const price = maxPrice(premium.kind === 'console' ? 150 : 180, tracks);
      add(pc.id, premiumNames[premium.kind] + ' #' + n, price, () => {
        if (pc.isOccupied) throw new Error('Wait until the station is free.');
        commitFields(premium, { levels: premium.levels.map(() => 5) }, () => charge(price, 5));
        pc.refreshPremium();
      });
      continue;
    }
    const tracks = components.map(([key, tiers, full]) => ({
      key, full, level: pc[key].level, costs: tiers.map(t => t.price), next: tiers.at(-1)!
    }));
    const station = (list: typeof tracks, full: number, label: string) => {
      const price = maxPrice(full, list);
      const changes = Object.fromEntries(list.filter(t => t.level < t.next.level).map(t => [t.key,t.next]));
      add(pc.id + '/' + label, 'PC ' + n + ' · ' + label, price, () => pc.maxComponents(changes,
        () => commitFields(pc, changes, () => charge(price, list[0].next.level))));
    };
    station(tracks, 250, 'Entire station');
    for (const track of tracks) station([track], track.full, track.key.slice(7));
  }
  n = 0;
  for (const desk of placement.receptionDesks.values()) {
    const price = maxPrice(60, [{ level: desk.currentTier.level, costs: RECEPTION_TIERS.map(t => t.price) }]);
    const tier = RECEPTION_TIERS.at(-1)!;
    add(desk.id, 'Reception #' + ++n, price, () => desk.upgrade(tier, () => {
      commitFields(desk, { currentTier: tier }, () => charge(price, tier.level));
      return true;
    }, true));
  }
  n = 0;
  for (const f of placement.facilities.values()) {
    const tiers = f.getTiers(), tier = tiers.at(-1)!;
    const tracks = [{ level: f.currentTier.level, costs: tiers.map(t => t.price) }];
    if (f.type === 'vr') f.vrEquipment.forEach((level,i) => tracks.push({ level, costs: scaledCosts(VR_EQUIPMENT[i].price) }));
    const full = f.sport ? (f.sport.paired ? 100 : 125) : { sofa: 40, vending: 75, arcade: 90, vr: 200 }[f.type];
    const price = maxPrice(full, tracks);
    add(f.id, (f.sport?.item.name ?? f.currentTier.name) + ' #' + ++n, price, () => f.maxFacility(() =>
      commitFields(f, { currentTier: tier,
        ...(f.type === 'vending' ? { salesSinceRefill: vendingTier(tier.level).stock - f.stock } : {}),
        ...(f.type === 'vr' ? { vrEquipment: f.vrEquipment.map(() => 5) } : {})
      }, () => charge(price, tier.level))));
  }
  if (office.group.children.length) OFFICE_ITEMS.forEach(([name, base],i) => {
    const price = maxPrice(50, [{ level: office.levels[i], costs: scaledCosts(base) }]);
    add('office/' + i, 'Office · ' + name, price, () => {
      const before = office.levels[i];
      office.levels[i] = 5;
      try { charge(price, 5); } catch (error) { office.levels[i] = before; throw error; }
      office.build();
    });
  });
  return offers;
}
