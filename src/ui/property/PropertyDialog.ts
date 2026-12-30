import { upgradeIcon, type UpgradeIcon } from '../UpgradeIcons.ts';
import { upgradePopularity } from '../../data/EquipmentBalance.ts';
import { LOUNGE_FINISHES } from '../../data/LoungeDesign.ts';
import { FRONTAGE_NAMES, FRONTAGE_PRICES } from '../../systems/NeighborhoodSystem.ts';
import type { NeighborhoodSystem } from '../../systems/NeighborhoodSystem.ts';
import { escapeHtml } from '../html.ts';

const FINISH_ART = {
  entrance: 'property_entrance', walls: 'property_walls', decor: 'property_display_wall', lighting: 'property_lighting'
} as const;
function action(id: string, label: string, upgrade = false): string {
  return `<button type="button" data-world-action="${id}" class="staff-action-btn ${upgrade ? 'utility-btn-upgrade' : 'utility-btn-secondary'}">${upgrade ? upgradeIcon('action_upgrade') : ''}${escapeHtml(label)}</button>`;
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

const STOREFRONT_FEATURES = ['Striped awnings', 'Window planters', 'Illuminated entrance and neon trim'];

export function renderPropertyDialog(state: NeighborhoodSystem['state'], error: string): string {
  const level = state.frontageLevel;
  const content = card({
    icon: 'property_storefront', title: 'Storefront', subtitle: FRONTAGE_NAMES[level],
    meter: { current: level, maximum: 3, label: `Lv. ${level}` },
    actions: level < 3 ? action('frontage', `Upgrade $${FRONTAGE_PRICES[level].toLocaleString()}`, true) : undefined,
    details: level < 3 ? `Next upgrade · ${STOREFRONT_FEATURES[level]}. +2 reputation and +8% base customer appeal.`
      : 'Fully upgraded · Awnings, window planters and illuminated entrance.',
  })
  + (['entrance', 'walls', 'lighting', 'decor'] as const).map(key => {
    const item = LOUNGE_FINISHES[key];
    const tier = state.loungeDesign?.[key] ?? 1;
    return card({
      icon: FINISH_ART[key], title: item.label, subtitle: item.tiers[tier - 1],
      meter: { current: tier, maximum: 5, label: `Lv. ${tier}` },
      actions: tier < 5 ? action(`finish-${key}`, `Upgrade $${(item.price * tier).toLocaleString()}`, true) : undefined,
      details: tier < 5 ? `Next upgrade adds ${item.tiers[tier]} and +${upgradePopularity(tier + 1)}% popularity.` : 'Fully upgraded.',
    });
  }).join('');

  return `<div class="utility-drawer-handle" aria-hidden="true"></div>
    <header class="modal-header">
      <div class="modal-title-wrap"><div class="hq-emblem">${upgradeIcon('tab_property')}</div><h3 id="property-dialog-title">Property Upgrades</h3></div>
      <button type="button" class="close-btn game-close-btn" aria-label="Close Property Upgrades" data-world-action="close">✕</button>
    </header>
    <div class="utility-body">
      <p class="utility-error" role="alert" ${error ? '' : 'hidden'}>${escapeHtml(error)}</p>
      <div class="utility-units">${content}</div>
    </div>`;
}
