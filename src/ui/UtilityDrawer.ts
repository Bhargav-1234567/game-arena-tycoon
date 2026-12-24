export function bindDrawerHandle(handle: HTMLElement, close: () => void) {
  let startY = 0;
  handle.addEventListener('pointerdown', event => {
    startY = event.clientY;
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointerup', event => {
    if (event.clientY - startY > 45) close();
  });
}

export function bindMobileDetails(card: HTMLElement) {
  const details = card.querySelector<HTMLDetailsElement>('.utility-details');
  if (!details) return;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'utility-mobile-details-toggle';
  const sync = () => {
    toggle.textContent = details.open ? 'Details ⌃' : 'Details ⌄';
    toggle.setAttribute('aria-expanded', String(details.open));
  };
  toggle.onclick = event => {
    event.stopPropagation();
    details.open = !details.open;
    sync();
  };
  details.addEventListener('toggle', sync);
  sync();
  card.append(toggle);
}