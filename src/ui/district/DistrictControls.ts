import { choice } from '../GameChoice.ts';
import type { WorldView } from '../../systems/NeighborhoodSystem.ts';
import { escapeHtml } from '../html.ts';

const LOUNGE_ICON = 'M3 11l9-7 9 7m-3-2v12h-5v-6h-2v6H6V9';
const DISTRICT_ICON = 'M3 21h18M5 21V10h6v11m0-13V4h8v17M14 8h2m-2 4h2m-2 4h2';

function icon(path: string): string {
  return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
}

export function renderDistrictControls(shopName: string, view: WorldView): string {
  return `<div class="utility-drawer-handle" aria-hidden="true"></div>
    <header class="modal-header">
      <div class="modal-title-wrap"><div class="hq-emblem">${icon(DISTRICT_ICON)}</div><h3 id="district-controls-title">District and Camera</h3></div>
      <button type="button" class="close-btn game-close-btn" data-world-action="close-district-controls" aria-label="Close District and Camera">✕</button>
    </header>
    <nav class="utility-tabs" aria-label="Camera view">
      <button type="button" data-view="lounge" aria-pressed="${view === 'lounge'}">${icon(LOUNGE_ICON)}<span>Lounge</span></button>
      <button type="button" data-view="neighborhood" aria-pressed="${view === 'neighborhood'}">${icon(DISTRICT_ICON)}<span>Neighborhood</span></button>
    </nav>
    <div class="utility-body">
      <div class="utility-units">
        <section class="utility-unit-card district-controls-summary">
          <h4 data-shop-name>${escapeHtml(shopName)}</h4>
          <p data-district-status></p>
        </section>
        <section class="utility-unit-card district-controls-settings">
          <h4>Camera &amp; district</h4>
          <div class="district-camera-settings">
            <span>Lighting</span>
            ${choice('step', 'Lighting', 'id="district-lighting"', [
              { value: 'evening', label: 'Evening' }, { value: 'day', label: 'Day' },
              { value: 'night', label: 'Night' }, { value: 'auto', label: 'Day / night cycle' },
            ])}
            <div class="utility-card-actions">
              <button type="button" class="staff-action-btn utility-btn-repair" data-zoom="0.8" aria-label="Zoom in">+</button>
              <button type="button" class="staff-action-btn utility-btn-repair" data-zoom="1.25" aria-label="Zoom out">−</button>
            </div>
          </div>
          <div class="utility-card-actions">
            <button type="button" class="staff-action-btn utility-btn-repair" data-world-action="guide">District guide</button>
            <button type="button" class="staff-action-btn utility-btn-repair" data-place="expansion">Property</button>
          </div>
        </section>
      </div>
    </div>`;
}
