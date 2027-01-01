import './ProfileDialog.css';

let active: HTMLDialogElement | undefined;
export const playerDialogOpen = () => !!active?.open;

export function playerDialog(title: string, tabs: string[] = []) {
  const dialog = document.createElement('dialog');
  dialog.className = 'player-dialog';
  dialog.setAttribute('aria-label', title);
  dialog.innerHTML = `<header><h2>${title}</h2><button class="game-close-btn" aria-label="Close">✕</button></header>
    <nav>${tabs.map(tab => '<button>' + tab + '</button>').join('')}</nav>
    <section class="player-body"></section><p role="alert"></p>`;
  const body = dialog.querySelector<HTMLElement>('.player-body')!;
  const buttons = dialog.querySelectorAll<HTMLButtonElement>('nav button');
  const error = dialog.querySelector<HTMLElement>('[role=alert]')!;
  const select = (index: number) => {
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(index === i)));
    Array.from(body.children).forEach((panel, i) => panel.toggleAttribute('hidden', index !== i));
    error.textContent = '';
  };
  buttons.forEach((button, index) => button.onclick = () => select(index));
  dialog.querySelector('header button')!.addEventListener('click', () => dialog.close());
  dialog.onclose = () => {
    if (active === dialog) active = undefined;
    dialog.remove();
  };
  active = dialog;
  document.body.append(dialog);
  return { dialog, body, select, attempt: (action: () => void) => {
    try { action(); } catch (e) { error.textContent = e instanceof Error ? e.message : 'Please retry.'; }
  } };
}
