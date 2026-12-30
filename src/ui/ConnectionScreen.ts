import { internet } from '../services/InternetConnection.ts';
import { GAME_LOGO } from './Branding.ts';

export function installConnectionScreen(): void {
  const screen = document.createElement('dialog');
  screen.className = 'connection-screen';
  screen.setAttribute('aria-labelledby', 'connection-title');
  screen.setAttribute('aria-describedby', 'connection-status');
  screen.innerHTML = `<section>
    <img src="${GAME_LOGO}" alt="Gaming Zone Tycoon">
    <h1 id="connection-title"></h1>
    <p id="connection-status" role="status"></p>
    <button type="button">Retry connection</button>
  </section>`;
  const heading = screen.querySelector('h1')!;
  const status = screen.querySelector('p')!;
  const retry = screen.querySelector('button')!;
  retry.onclick = () => internet.check();
  screen.addEventListener('cancel', event => event.preventDefault());
  document.body.append(screen);
  let failed = false;
  const refresh = () => {
    if (internet.online) {
      failed = false;
      if (screen.open) screen.close();
      return;
    }
    if (!internet.checking) failed = true;
    heading.textContent = failed ? 'No internet connection' : 'Connecting…';
    status.textContent = failed ? 'Check your Wi-Fi or mobile data. The game will resume automatically.' : 'Checking your internet connection.';
    retry.disabled = internet.checking;
    retry.textContent = internet.checking ? 'Checking…' : 'Retry connection';
    if (!screen.open) screen.showModal();
  };
  internet.addEventListener('change', refresh);
  // Native dialogs block pointer input. Capture keyboard shortcuts registered on window too.
  window.addEventListener('keydown', event => {
    if (screen.open) event.stopImmediatePropagation();
  }, true);
  internet.start();
}
