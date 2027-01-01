interface PromptOptions {
  title: string;
  message: string;
  action: string;
  cancel?: string;
  danger?: boolean;
}

let active: HTMLDialogElement | undefined;
export const gamePromptOpen = () => !!active?.open;

/** Only the explicit action approves a request. Escape, Back and Close decline it. */
export async function gamePrompt(options: PromptOptions): Promise<boolean> {
  if (active) return false;
  const dialog = document.createElement('dialog');
  dialog.className = 'game-prompt';
  dialog.classList.toggle('game-prompt-danger', !!options.danger);
  dialog.setAttribute('aria-labelledby', 'game-prompt-title');
  dialog.setAttribute('aria-describedby', 'game-prompt-message');
  dialog.innerHTML = `<header>
    <h2 id="game-prompt-title"></h2>
    <button type="button" class="game-close-btn" aria-label="Close">✕</button>
  </header>
  <p id="game-prompt-message"></p>
  <footer><button type="button" class="game-prompt-action"></button></footer>`;
  dialog.querySelector('h2')!.textContent = options.title;
  dialog.querySelector('p')!.textContent = options.message;
  const action = dialog.querySelector<HTMLButtonElement>('.game-prompt-action')!;
  action.textContent = options.action;
  action.onclick = () => dialog.close('approved');
  const dismiss = () => dialog.close('cancelled');
  dialog.querySelector('button')!.onclick = dismiss;
  if (options.cancel) {
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = options.cancel;
    cancel.autofocus = true;
    cancel.onclick = dismiss;
    action.before(cancel);
  } else action.autofocus = true;

  active = dialog;
  document.body.append(dialog);
  try {
    const closed = new Promise<void>(resolve => dialog.onclose = () => resolve());
    dialog.showModal();
    await closed;
    return dialog.returnValue === 'approved';
  } finally {
    active = undefined;
    dialog.remove();
  }
}
