import { exchangeCash, upgradeDiamonds, UPGRADE_DISCOUNT, EXCHANGE_BONUS, type DiamondPayment } from '../data/DiamondEconomy.ts';
import type { WorkshopSystem } from '../systems/WorkshopSystem.ts';
import { onlineAccount } from '../services/OnlineAccount.ts';
import { arcadeIcon } from './ArcadeArt.ts';
import { escapeHtml } from './html.ts';
import '../styles/DiamondPayments.css';

export class DiamondPayments {
  private quotes = new WeakMap<HTMLButtonElement, { price: number; name: string; original: string }>();
  private pending = false;
  get isOpen(): boolean { return this.pending; }

  constructor(private readonly workshop: WorkshopSystem, private readonly recharge: () => void) {}

  offer(button: HTMLButtonElement, price: number, name = ''): void {
    if (!price) return;
    button.dataset.upgradePrice = String(price);
    this.quotes.set(button, { price, name, original: button.innerHTML });
    this.refreshButton(button);
  }

  refresh(): void {
    for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-upgrade-price]')) {
      this.refreshButton(button);
    }
  }

  private refreshButton(button: HTMLButtonElement): void {
    const quote = this.quotes.get(button);
    if (!quote) return;
    const diamonds = this.workshop.getCash() < quote.price;
    if (diamonds === button.classList.contains('diamond-upgrade')) return;
    button.classList.toggle('diamond-upgrade', diamonds);
    button.innerHTML = diamonds
      ? '<span class="diamond-line">Upgrade' + arcadeIcon('gem') + upgradeDiamonds(quote.price).toLocaleString() + '</span>'
      : quote.original;
  }

  async authorize(button: HTMLButtonElement): Promise<DiamondPayment | false | undefined> {
    const quote = this.quotes.get(button);
    if (!quote) return undefined;
    if (this.workshop.getCash() >= quote.price) {
      if (!button.classList.contains('diamond-upgrade')) return undefined;
      this.refreshButton(button);
      return false;
    }
    const name = quote.name || button.closest('.um-card, .utility-unit-card, .office-row, .upgrade-row')?.querySelector('.um-name, h4, strong')?.textContent || 'Equipment';
    const cost = upgradeDiamonds(quote.price);
    const accepted = await this.confirm(cost, 'Upgrade with diamonds?', escapeHtml(name) +
      ' · $' + quote.price.toLocaleString() + ' · ' + UPGRADE_DISCOUNT + '% off<br>Pay entirely in diamonds. Your cash stays unchanged.', 'Upgrade');
    if (!accepted || !button.isConnected || button.disabled || this.quotes.get(button) !== quote ||
      this.workshop.getCash() >= quote.price) return false;
    await onlineAccount.fundUpgrade(this.workshop, cost);
    if (!button.isConnected || button.disabled || this.quotes.get(button) !== quote) return false;
    return this.workshop.upgradePayment(quote.price);
  }

  async exchange(quantity: number): Promise<void> {
    const cash = exchangeCash(quantity);
    if (await this.confirm(quantity, 'Exchange diamonds?', 'Receive $' + cash.toLocaleString() +
      ' in lounge cash including the ' + EXCHANGE_BONUS + '% bonus.', 'Exchange')) {
      await onlineAccount.purchase(this.workshop, { kind: 'exchange', quantity }, () => this.workshop.exchangeDiamonds(quantity));
    }
  }

  private async confirm(cost: number, title: string, description: string, action: string): Promise<boolean> {
    if (this.pending) return false;
    this.pending = true;
    try {
      if (onlineAccount.hasHistory && !onlineAccount.purchased && this.workshop.state.diamonds < cost) await onlineAccount.recover(this.workshop);
      const balance = this.workshop.state.diamonds + onlineAccount.purchased + (action === 'Upgrade' ? this.workshop.store.upgradeCredit ?? 0 : 0);
      const remaining = balance - cost;
      const purchased = Math.max(0, cost - (balance - onlineAccount.purchased));
      if (purchased && remaining >= 0) {
        description += '<br>Uses ' + purchased + ' purchased diamonds.' +
          (action === 'Upgrade' ? ' If interrupted, these stay available as upgrade credit.' : '');
      }
      if (!await this.ask(title, description, cost, balance, action + ' · ' + cost.toLocaleString(),
        remaining < 0 ? 'Short by ' + (-remaining).toLocaleString() : 'Remaining ' + remaining.toLocaleString())) return false;
      const current = this.workshop.state.diamonds + onlineAccount.purchased + (action === 'Upgrade' ? this.workshop.store.upgradeCredit ?? 0 : 0);
      if (current >= cost) return true;
      if (await this.ask('Insufficient diamonds', 'Recharge diamonds in Store → Currency?', cost, current, 'Recharge',
        'Short by ' + (cost - current).toLocaleString())) this.recharge();
      return false;
    } finally {
      this.pending = false;
    }
  }

  private ask(title: string, description: string, cost: number, balance: number, action: string, result: string): Promise<boolean> {
    const dialog = document.createElement('dialog');
    dialog.className = 'diamond-payment';
    dialog.setAttribute('aria-label', title);
    dialog.innerHTML = '<h2>' + title + '</h2><p>' + description + '</p><div>' + arcadeIcon('gem') +
      '<strong>Required ' + cost.toLocaleString() + '</strong><span>Available ' + balance.toLocaleString() +
      '</span><b>' + result + '</b></div><form method="dialog"><button value="cancel" autofocus>Cancel</button>' +
      '<button value="ok">' + action + '</button></form>';
    document.body.append(dialog);
    return new Promise(resolve => {
      dialog.addEventListener('close', () => {
        dialog.remove();
        resolve(dialog.returnValue === 'ok');
      }, { once: true });
      dialog.showModal();
    });
  }
}
