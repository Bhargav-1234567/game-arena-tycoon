import { CAFE_PRICE } from '../../systems/NeighborhoodSystem.ts';
import { escapeHtml } from '../html.ts';

const CUP_ICON = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h13v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zm13 1h2a2 2 0 0 1 0 4h-2M3 21h16M8 6V3m5 3V3"/></svg>';

export function renderCafeDialog(partnered: boolean, error: string): string {
  return `<div class="utility-drawer-handle" aria-hidden="true"></div>
    <header class="modal-header">
      <div class="modal-title-wrap"><div class="hq-emblem">${CUP_ICON}</div><h3 id="cafe-dialog-title">Pixel Bites Café</h3></div>
      <button type="button" class="close-btn game-close-btn" data-world-action="close" aria-label="Close Pixel Bites Café">✕</button>
    </header>
    <div class="utility-body">
      <p class="utility-error" role="alert" ${error ? '' : 'hidden'}>${escapeHtml(error)}</p>
      <div class="utility-units">
        <section class="utility-unit-card inspector-upgrade-card">
          <div class="inspector-card-art cafe-card-art">${CUP_ICON}</div>
          <div class="inspector-card-info"><strong>Café partnership</strong><small>+5 satisfaction per gaming customer</small></div>
          ${partnered ? '<span class="inspector-card-level good">Active</span>' :
            `<div class="utility-card-actions"><button type="button" class="staff-action-btn utility-btn-upgrade" data-world-action="cafe">Partner $${CAFE_PRICE.toLocaleString()}</button></div>`}
          <details class="inspector-card-details"><summary>Details</summary><p>Partner with Pixel Bites to offer snacks to your players. Every gaming customer receives +5 satisfaction while the partnership is active.</p></details>
        </section>
      </div>
    </div>`;
}
