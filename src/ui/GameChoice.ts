import { escapeHtml } from './html.ts';
import { upgradeUrl } from './UpgradeIcons.ts';

type Mode = 'step' | 'segments' | 'chips' | 'items' | 'levels';
interface Option {
  value: string;
  label: string;
  detail?: string;
  image?: string;
  disabled?: boolean;
  completed?: boolean;
  price?: number;
}
export interface ChoiceControl extends HTMLElement {
  value: string;
  selected?: Option;
  setOptions(items: Option[]): void;
  disabled: boolean;
}

export function choice(mode: Mode, title: string, attrs: string, items: Option[], value?: string | number): string {
  return `<game-choice ${attrs} role="group" aria-label="${escapeHtml(title)}" data-mode="${mode}"
    data-items="${escapeHtml(JSON.stringify(items))}" data-initial="${escapeHtml(String(value ?? items[0]?.value ?? ''))}"></game-choice>`;
}

export function chestChoice(): string {
  return choice('segments', 'Rare chest type', 'data-chest-type', [
    { value: 'game', label: 'Game chest' }, { value: 'spare', label: 'Spare chest' },
  ]);
}

export function pcChoice(title: string, attrs: string, pcs: readonly { id: string; name: string }[], value?: string): string {
  return choice('items', title, attrs, pcs.map(p => ({ value: p.id, label: p.name, image: upgradeUrl('pc_rig') })), value);
}

export function installGameChoices(): void {
  if (customElements.get('game-choice')) return;
  customElements.define('game-choice', class extends HTMLElement implements ChoiceControl {
    private items: Option[] = [];
    private index = -1;
    private popup?: HTMLDialogElement;
    get selected() { return this.items[this.index]; }
    get value() { return this.selected?.value ?? ''; }
    get disabled() { return !this.selected; }
    private get titleText() { return this.getAttribute('aria-label') ?? ''; }

    connectedCallback() {
      if (this.hasChildNodes()) return;
      this.onclick = event => {
        event.preventDefault();
        event.stopPropagation();
        const button = (event.target as Element).closest('button');
        if (!button || button.disabled) return;
        if (button.dataset.pick !== undefined) this.pick(Number(button.dataset.pick));
        else this.open();
      };
      this.setOptions(JSON.parse(this.dataset.items ?? '[]'), this.dataset.initial);
    }

    disconnectedCallback() {
      this.popup?.close();
      this.popup?.remove();
    }

    setOptions(items: Option[], value?: string) {
      this.items = items;
      this.index = items.findIndex(item => item.value === value && !item.disabled);
      if (this.index < 0) this.index = items.findIndex(item => !item.disabled);
      this.draw();
    }

    focus(options?: FocusOptions) {
      const current = this.querySelector<HTMLButtonElement>('button[aria-pressed=true]');
      (current ?? this.querySelector<HTMLButtonElement>('button:not(:disabled)'))?.focus(options);
    }

    private pick(index: number) {
      const item = this.items[index];
      if (!item || item.disabled || index === this.index) return;
      const active = this.contains(document.activeElement);
      const direction = Math.sign(index - this.index);
      this.index = index;
      this.draw();
      if (active) {
        const next = this.dataset.mode === 'step'
          ? this.querySelector<HTMLButtonElement>(direction > 0 ? 'button:last-child:enabled' : 'button:first-child:enabled')
          : this.querySelector<HTMLButtonElement>('button[aria-pressed=true]');
        (next ?? this).focus({ preventScroll: true });
      }
      this.dispatchEvent(new Event('input', { bubbles: true }));
      this.dispatchEvent(new Event('change', { bubbles: true }));
    }

    private draw() {
      const mode = this.dataset.mode;
      const label = escapeHtml(this.selected?.label ?? 'No options');
      const title = escapeHtml(this.titleText);
      if (mode === 'step') {
        const arrow = (dir: number) => {
          let i = this.index + dir;
          while (this.items[i]?.disabled) i += dir;
          return `<button type="button" aria-label="${dir < 0 ? 'Previous' : 'Next'} ${title}" data-pick="${i}"
            ${this.items[i] ? '' : 'disabled'}>${dir < 0 ? '‹' : '›'}</button>`;
        };
        this.innerHTML = arrow(-1) + `<output aria-live="polite">${label}</output>` + arrow(1);
      } else if (mode === 'segments' || mode === 'chips') {
        this.innerHTML = this.items.map((item, i) => `<button type="button" data-pick="${i}" aria-pressed="${i === this.index}"
          ${item.disabled ? 'disabled' : ''}>${escapeHtml(item.label)}</button>`).join('');
        if (mode === 'chips') {
          this.onwheel = event => {
            if (!event.deltaY || event.deltaX || this.scrollWidth <= this.clientWidth) return;
            event.preventDefault();
            this.scrollLeft += event.deltaY;
          };
          requestAnimationFrame(() => {
            const current = this.querySelector<HTMLElement>('[aria-pressed=true]');
            if (current) this.scrollLeft = current.offsetLeft - this.clientWidth / 2 + current.offsetWidth / 2;
          });
        }
      } else {
        this.innerHTML = `<button type="button" aria-haspopup="dialog" aria-label="${title} · ${label}" ${this.disabled ? 'disabled' : ''}>
          <b>${label}</b><i aria-hidden="true">›</i></button>`;
      }
    }

    private open() {
      if (this.popup?.open || this.disabled) return;
      const dialog = document.createElement('dialog');
      this.popup = dialog;
      dialog.className = 'choice-dialog';
      dialog.dataset.mode = this.dataset.mode;
      dialog.setAttribute('aria-label', this.titleText);
      dialog.innerHTML = `<header><h2>${escapeHtml(this.titleText)}</h2>
        <button type="button" class="game-close-btn" aria-label="Close">✕</button></header>
        <div class="choice-options">${this.items.map((item, i) =>
          `<button type="button" data-pick="${i}" aria-pressed="${i === this.index}" ${item.disabled ? 'disabled' : ''}>
            ${item.image ? `<img loading="lazy" src="${escapeHtml(item.image)}" alt="">` : ''}
            <span><strong>${escapeHtml(item.label)}</strong>${item.detail ? `<small>${escapeHtml(item.detail)}</small>` : ''}</span>
            ${item.disabled ? '<small>Locked</small>' : item.completed ? '<b>✓</b>' : i === this.index ? '<b>●</b>' : ''}
          </button>`).join('')}</div>`;
      dialog.onclick = event => {
        const button = (event.target as Element).closest('button');
        if (!button && event.target !== dialog) return;
        dialog.close();
        if (button?.dataset.pick !== undefined && this.isConnected) this.pick(Number(button.dataset.pick));
      };
      dialog.onclose = () => dialog.remove();
      document.body.append(dialog);
      dialog.showModal();
      const current = dialog.querySelector<HTMLButtonElement>('[aria-pressed=true]');
      current?.focus({ preventScroll: true });
      current?.scrollIntoView({ block: 'center' });
    }
  });
}
