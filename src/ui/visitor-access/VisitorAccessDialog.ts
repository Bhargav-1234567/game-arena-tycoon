const VISITOR_PANELS = {
  bus: {
    title: 'Bus Stop',
    heading: 'Circuit Line arrivals',
    icon: 'M5 17V6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v11H5zm0-6h14M7 17v3m10-3v3M8 14h1m6 0h1',
    details: 'Passenger numbers vary with time, popularity, pricing and lounge capacity. Passengers use the zebra crossing and wait outside until a reception place or lounge facility opens up.',
  },
  parking: {
    title: 'Visitor Parking',
    heading: 'Parking and bicycle racks',
    icon: 'M4 11l2-5h12l2 5m-16 0h16v7H4zm2 7v2m12-2v2M7 14h2m6 0h2',
    details: 'Visitors can park their cars or use the bicycle racks. The pavement and doorway remain clear for customers.',
  },
} as const;

export function renderVisitorAccessDialog(place: keyof typeof VISITOR_PANELS): string {
  const { title, heading, icon, details } = VISITOR_PANELS[place];
  return `<div class="utility-drawer-handle" aria-hidden="true"></div>
    <header class="modal-header">
      <div class="modal-title-wrap">
        <div class="hq-emblem"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icon}"/></svg></div>
        <h3 id="visitor-access-dialog-title">${title}</h3>
      </div>
      <button type="button" class="close-btn game-close-btn" data-world-action="close" aria-label="Close ${title}">✕</button>
    </header>
    <div class="utility-body">
      <section class="utility-unit-card visitor-access-card">
        <h4>${heading}</h4>
        ${place === 'bus' ? '<p class="visitor-service-status" data-bus-status></p>' : ''}
        <p>${details}</p>
      </section>
    </div>`;
}
