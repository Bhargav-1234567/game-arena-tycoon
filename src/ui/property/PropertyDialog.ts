import { upgradeIcon, type UpgradeIcon } from '../UpgradeIcons.ts';
import { upgradePopularity } from '../../data/EquipmentBalance.ts';
import { LOUNGE_FINISHES, LOUNGE_FINISH_KEYS } from '../../data/LoungeDesign.ts';
import { VR_MAX_SYSTEMS, VR_UNLOCK_LEVEL, VR_UNLOCK_REPUTATION, VR_UNLOCK_WING } from '../../data/VRRoom.ts';
import { MAX_LOUNGE_EXPANSIONS } from '../../data/world-layout.ts';
import { FRONTAGE_NAMES, FRONTAGE_PRICES } from '../../systems/NeighborhoodSystem.ts';
import type { NeighborhoodSystem } from '../../systems/NeighborhoodSystem.ts';
import { escapeHtml } from '../html.ts';

const ICONS = { property: 'tab_property', design: 'tab_design', vr: 'tab_vr_wing' } as const;
const FINISH_ART = {
  entrance: 'property_entrance', walls: 'property_walls', decor: 'property_display_wall', lighting: 'property_lighting'
} as const;
const TABS = { property: 'Property', design: 'Design', vr: 'VR Wing' } as const;
export type PropertyTab = keyof typeof TABS;

function action(id: string, label: string, upgrade = false, disabled = false): string {
  return `<button type="button" data-world-action="${id}" class="staff-action-btn ${upgrade ? 'utility-btn-upgrade' : 'utility-btn-secondary'}" ${disabled ? 'disabled' : ''}>${upgrade ? upgradeIcon('action_upgrade') : ''}${escapeHtml(label)}</button>`;
}

interface PropertyCard {
  icon: UpgradeIcon;
  title: string;
  subtitle?: string;
  meter?: { current: number; maximum: number; label: string };
  actions?: string;
  details?: string;
}

function card({ icon: art, title, subtitle, meter, actions, details }: PropertyCard): string {
  return `<section class="utility-unit-card inspector-upgrade-card">
    <div class="inspector-card-art property-card-art">${upgradeIcon(art)}</div>
    <div class="inspector-card-info">
      <strong>${escapeHtml(title)}</strong>
      ${subtitle ? `<small>${escapeHtml(subtitle)}</small>` : ''}
      ${meter ? `<div class="property-level-pips" role="img" aria-label="${meter.current} of ${meter.maximum}">${Array.from({ length: meter.maximum }, (_, index) => `<i class="${index < meter.current ? 'filled' : ''}"></i>`).join('')}</div>` : ''}
    </div>
    ${meter ? `<span class="inspector-card-level">${meter.label}</span>` : ''}
    ${actions ? `<div class="utility-card-actions">${actions}</div>` : ''}
    ${details ? `<details class="inspector-card-details"><summary>Details</summary><p>${escapeHtml(details)}</p></details>` : ''}
  </section>`;
}

export function renderPropertyDialog(
  tab: PropertyTab,
  state: NeighborhoodSystem['state'],
  expansion: { stage: number; price: number; name: string },
  vr: { count: number; unlocked: boolean },
  error: string,
  expanding: boolean,
): string {
  let content: string;
  if (tab === 'design') {
    content = LOUNGE_FINISH_KEYS.map(key => {
      if (key === 'cooling') return card({ icon: 'utility_air_conditioner', title: 'Air conditioning', actions: action('cooling', 'Manage air conditioning') });
      const item = LOUNGE_FINISHES[key];
      const tier = state.loungeDesign?.[key] ?? 1;
      return card({
        icon: FINISH_ART[key], title: item.label, subtitle: item.tiers[tier - 1],
        meter: { current: tier, maximum: 5, label: `Lv. ${tier}` },
        actions: tier < 5 ? action(`finish-${key}`, `Upgrade $${(item.price * tier).toLocaleString()}`, true) : undefined,
        details: tier < 5 ? `Next upgrade adds ${item.tiers[tier]} and +${upgradePopularity(tier + 1)}% popularity.` : 'Fully upgraded.',
      });
    }).join('');
  } else if (tab === 'vr') {
    content = card({
      icon: 'vr_system', title: 'Virtual Reality', subtitle: `${vr.count} / ${VR_MAX_SYSTEMS} systems`,
      actions: action('vr-reception', 'Open Reception') + (vr.count ? action('vr-view', 'View VR Wing') : ''),
      details: vr.unlocked ? 'Stand on the floor pad in the VR Wing to add a system.'
        : `Requires expansion ${VR_UNLOCK_WING}, experience level ${VR_UNLOCK_LEVEL}, and ${VR_UNLOCK_REPUTATION}% reputation.`,
    });
  } else {
    const level = state.frontageLevel;
    const { stage, price, name } = expansion;
    content = card({
      icon: 'property_storefront', title: 'Storefront', subtitle: FRONTAGE_NAMES[level],
      meter: { current: level, maximum: 3, label: `Lv. ${level}` },
      actions: level < 3 ? action('frontage', `Upgrade $${FRONTAGE_PRICES[level].toLocaleString()}`, true) : undefined,
      details: 'Neon signs, awnings, planters and entrance lights make your lounge a district landmark. Each upgrade adds +2 reputation and attracts visitors faster.',
    }) + card({
      icon: 'property_expansion', title: 'Building expansion', subtitle: stage < MAX_LOUNGE_EXPANSIONS ? name : 'All wings complete',
      meter: { current: stage, maximum: MAX_LOUNGE_EXPANSIONS, label: `${stage}/${MAX_LOUNGE_EXPANSIONS} wings` },
      actions: stage < MAX_LOUNGE_EXPANSIONS ? action('expand', expanding ? 'Building…' : `Locate pad · $${price.toLocaleString()}`, true, expanding) : undefined,
      details: `Unlock up to ${MAX_LOUNGE_EXPANSIONS} wings on your reserved lot. New wings add floor space and a larger roof. Existing PCs and attached parts stay in place.`,
    }) + `<section class="utility-unit-card property-rename">
      <label for="lounge-name">Lounge name</label>
      <input id="lounge-name" maxlength="28" value="${escapeHtml(state.shopName)}" autocomplete="off">
      ${action('rename', 'Save lounge name')}
    </section>`;
  }

  return `<div class="utility-drawer-handle" aria-hidden="true"></div>
    <header class="modal-header">
      <div class="modal-title-wrap"><div class="hq-emblem">${upgradeIcon('tab_property')}</div><h3 id="property-dialog-title">Property and Expansion</h3></div>
      <button type="button" class="close-btn game-close-btn" aria-label="Close Property and Expansion" data-world-action="close">✕</button>
    </header>
    <nav class="utility-tabs" aria-label="Property sections">${(Object.keys(TABS) as PropertyTab[]).map(key =>
      `<button type="button" data-property-tab="${key}" aria-pressed="${key === tab}">${upgradeIcon(ICONS[key])}<span>${TABS[key]}</span></button>`).join('')}</nav>
    <div class="utility-body">
      <p class="utility-error" role="alert" ${error ? '' : 'hidden'}>${escapeHtml(error)}</p>
      <div class="utility-units">${content}</div>
    </div>`;
}
