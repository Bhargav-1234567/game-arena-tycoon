import { mountLoadingScreen } from './StartupLoadingScreen.ts';

export function venueLoading(enter: boolean) {
  const overlay = document.createElement('div');
  overlay.className = 'arcade-startup startup-loading venue-loading';
  const message = enter ? 'Opening the Tournament Arena…' : 'Returning to the Game Zone…';
  const tip = enter ? 'Tip: Select an arena item to see its upgrades.' : 'Tip: Upgrade your PCs to improve earnings.';
  const loading = mountLoadingScreen(overlay, message, tip);
  const update = (percent: number) => loading.update(message, percent, 100);
  update(5);
  document.body.append(overlay);
  const waitForRetry = () => new Promise<void>(resolve => {
    const actions = loading.showFailure('Game Zone assets could not be loaded.');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'startup-button startup-primary';
    button.textContent = 'Retry loading Game Zone';
    button.onclick = () => {
      actions.remove();
      loading.update('Restoring the Game Zone…');
      resolve();
    };
    actions.append(button);
    button.focus();
  });
  return { update, waitForRetry, remove: () => overlay.remove() };
}
