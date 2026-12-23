export function venueLoading(enter: boolean) {
  const overlay = document.createElement('div');
  overlay.className = 'arcade-startup startup-loading venue-loading';
  overlay.innerHTML = `
    <section class="startup-content" role="status">
      <img class="startup-logo" src="/assets/startup/branding/game-logo.svg" alt="Gaming Zone Tycoon">
      <strong></strong>
      <div class="venue-meter"><div></div></div>
      <div class="startup-note">${enter ? 'TIP: Select an arena item to see its upgrades.' : 'TIP: Upgrade your PCs to improve earnings.'}</div>
    </section>`;
  const status = overlay.querySelector('strong')!;
  const fill = overlay.querySelector<HTMLElement>('.venue-meter div')!;
  const update = (percent: number) => {
    status.textContent = (enter ? 'Opening Tournament Plaza' : 'Returning to the Game Zone') + '... ' + percent + '%';
    fill.style.width = percent + '%';
  };
  update(5);
  document.body.append(overlay);
  const waitForRetry = () => new Promise<void>(resolve => {
    status.textContent = 'Game Zone assets could not be loaded.';
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Retry loading Game Zone';
    button.onclick = () => {
      button.remove();
      status.textContent = 'Restoring Game Zone...';
      resolve();
    };
    overlay.querySelector('.startup-content')!.append(button);
    button.focus();
  });
  return { update, waitForRetry, remove: () => overlay.remove() };
}
