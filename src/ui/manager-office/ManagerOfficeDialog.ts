import { OFFICE_ITEMS, type ManagerOffice } from '../../systems/ManagerOffice.ts';
import { dismissOnBackdrop, isOutsideDialog } from '../BackdropDismissal.ts';
import './ManagerOfficeDialog.css';

export class ManagerOfficeDialog {
  readonly dialog = document.createElement('dialog');

  constructor() {
    this.dialog.className = 'utility-panel stats-modal-card manager-office';
    this.dialog.setAttribute('aria-label', 'Manager office');
    this.dialog.innerHTML = `<div class="utility-drawer-handle"></div>
      <header class="modal-header"><div class="modal-title-wrap"><h3>Manager Office</h3></div>
      <button class="close-btn" aria-label="Close office">×</button></header>
      <div role="status"></div><div class="utility-body"></div>`;
    this.dialog.querySelector('button')!.onclick = () => this.dialog.close();
    dismissOnBackdrop(this.dialog, () => this.dialog.close(), e => isOutsideDialog(e, this.dialog));
  }

  open(office: ManagerOffice, upgrade: (index: number) => string): void {
    const body = this.dialog.querySelector('.utility-body')!;
    const status = this.dialog.querySelector('[role=status]')!;
    status.textContent = 'Upgrade the furnishings and equipment in your office.';
    body.replaceChildren();
    OFFICE_ITEMS.forEach(([name], index) => {
      const row = document.createElement('div');
      row.className = 'office-row';
      body.append(row);
      const render = () => {
        const level = office.levels[index];
        row.innerHTML = `<div><strong>${name}</strong><small>Lv. ${level} / 5</small>
          <progress value="${level}" max="5" aria-label="${name} level"></progress></div>
          <button ${level === 5 ? 'disabled' : ''}>${level === 5 ? 'Max level' : 'Upgrade $' + office.price(index).toLocaleString('en-US')}</button>`;
        row.querySelector('button')!.onclick = () => {
          const error = upgrade(index);
          status.textContent = error || name + ' upgraded to level ' + office.levels[index];
          if (!error) render();
        };
      };
      render();
    });
    if (!this.dialog.isConnected) document.body.append(this.dialog);
    this.dialog.showModal();
    body.scrollTop = 0;
  }
}
