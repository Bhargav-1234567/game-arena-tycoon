import '../styles/StartupLoadingScreen.css';
import { GAME_LOGO } from './Branding.ts';

/** Mount the shared loading card inside the startup screen or a venue overlay. */
export function mountLoadingScreen(root: HTMLElement, message: string, hint: string, card?: HTMLElement) {
  root.classList.add('startup-launch-loading');
  const content = card ?? document.createElement('section');
  content.classList.add('startup-content', 'startup-loading-card');
  if (!card) {
    const logo = document.createElement('img');
    logo.className = 'startup-logo';
    logo.src = GAME_LOGO;
    logo.alt = 'Gaming Zone Tycoon';
    content.append(logo);
    root.append(content);
  }

  const alex = document.createElement('img');
  alex.className = 'startup-loading-alex';
  alex.src = '/assets/startup/branding/alex-main-menu.png';
  alex.alt = '';
  root.prepend(alex);

  const status = document.createElement('p');
  status.className = 'startup-loading-status';
  status.setAttribute('role', 'status');
  status.textContent = message;

  const meter = document.createElement('div');
  meter.className = 'startup-loading-meter';
  const progress = document.createElement('progress');
  progress.max = 1;
  progress.setAttribute('aria-label', 'Current loading step');
  const percent = document.createElement('span');
  percent.className = 'startup-loading-percent';
  percent.setAttribute('aria-hidden', 'true');
  percent.hidden = true;
  meter.append(progress, percent);

  const tip = document.createElement('p');
  tip.className = 'startup-loading-tip';
  tip.textContent = hint;
  content.append(status, meter, tip);

  return {
    update(message: string, completed?: number, total?: number): void {
      content.classList.remove('startup-loading-failed');
      status.textContent = message;
      meter.hidden = false;
      tip.hidden = false;
      if (completed !== undefined && total !== undefined && total > 0) {
        progress.max = total;
        progress.value = completed;
        percent.textContent = `${Math.round(100 * progress.value / total)}%`;
        percent.hidden = false;
      } else {
        progress.removeAttribute('value');
        percent.hidden = true;
      }
    },
    showFailure(message: string): HTMLElement {
      content.classList.add('startup-loading-failed');
      status.textContent = message;
      meter.hidden = true;
      tip.hidden = true;
      const actions = document.createElement('div');
      actions.className = 'startup-loading-recovery';
      content.append(actions);
      return actions;
    },
  };
}
