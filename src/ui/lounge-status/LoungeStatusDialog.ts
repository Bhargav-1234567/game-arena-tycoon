export const LOUNGE_STATUS_CONTENT = `
  <div class="utility-drawer-handle" aria-hidden="true"></div>
  <header class="modal-header">
    <div class="modal-title-wrap">
      <div class="hq-emblem"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/></svg></div>
      <h3 id="lounge-status-title">Lounge Status</h3>
    </div>
    <button type="button" class="close-btn game-close-btn" aria-label="Close Lounge Status">✕</button>
  </header>
  <div class="utility-body">
    <section class="utility-unit-card lounge-status-card">
      <div class="time-scene" data-period="morning" aria-hidden="true"><span class="time-celestial"></span><span class="time-cloud"></span><span class="time-cloud time-cloud-two"></span><span class="time-hills"></span></div>
      <div class="time-copy"><strong class="hud-period"></strong><span class="hud-details-clock"></span><span class="hud-details-guests"></span></div>
    </section>
  </div>`;
