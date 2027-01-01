import { Capacitor, registerPlugin } from '@capacitor/core';
import { CHESTS, COUPONS, chestOdds, type ChestKind, type PaidGrant, type PaidItem, type PaidOrder } from '../data/PremiumStore.ts';
import type { WorkshopSystem } from '../systems/WorkshopSystem.ts';
import { SaveManager } from './SaveManager.ts';

interface PurchaseRecord { id: string; token: string; pending: boolean }
const play = registerPlugin<{
  queryOwned(): Promise<{ records: PurchaseRecord[] }>;
  quote(input: { id: string }): Promise<{ price: string }>;
  checkout(input: { id: string; account: string }): Promise<{ records: PurchaseRecord[] }>;
}>('PlayPurchases');
export const playTesting = import.meta.env?.MODE === 'testing' && import.meta.env.VITE_BILLING_MODE === 'google' && Capacitor.isNativePlatform();
export const checkoutEnabled = playTesting && import.meta.env.VITE_PAID_STORE_ENABLED === 'true';
export const mockCheckout = (!import.meta.env || import.meta.env.MODE === 'development') && import.meta.env?.VITE_BILLING_MODE !== 'disabled';

interface Wallet {
  review?: boolean;
  purchased: number;
  revision: number;
  misses: Record<ChestKind, number>;
}
interface Receipt { grant: PaidGrant; revision: number }
type Order = Exclude<PaidItem, { kind: 'chest' }> | { kind: 'chest'; type: ChestKind; index: number };
const api = import.meta.env?.VITE_GAME_API?.trim().replace(/\/$/, '');
const development = import.meta.env?.MODE === 'development';

export class OnlineAccount {
  readonly enabled = !!api;
  private access = '';
  private busy = false;
  private wallet?: Wallet;
  get purchased(): number { return this.wallet?.purchased ?? 0; }
  get hasHistory(): boolean {
    return playTesting && this.linked || development && localStorage.getItem(SaveManager.getInstance().key + ':wallet') === '1';
  }
  get linked(): boolean { return SaveManager.getInstance().key.includes(':account-'); }

  private async request<T>(path: string, body?: unknown): Promise<T> {
    if (!api) throw new Error('Account service is not configured.');
    const response = await fetch(api + '/api/' + path, {
      method: body ? 'POST' : 'GET', credentials: 'include', signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': 'application/json', ...(this.access ? { Authorization: 'Bearer ' + this.access } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    if (!response.ok) {
      if (response.status === 401) this.access = '';
      const code = (await response.json().catch(() => ({}))).error;
      if (response.status === 409 && ['stale_wallet','odds_changed','already_owned','insufficient_diamonds','invalid_split'].includes(code)) {
        throw new OrderRejected(code.replaceAll('_', ' '));
      }
      throw new Error('Wallet unavailable. Retry from the Store.');
    }
    return response.json() as Promise<T>;
  }

  async google(idToken: string): Promise<void> {
    const user = await this.request<{ playerId: string; access: string }>('auth/google', { idToken });
    sessionStorage.setItem('gzt-access:' + user.playerId, user.access);
    if (SaveManager.getInstance().key.endsWith(':account-' + user.playerId)) this.access = user.access;
    else SaveManager.switchProfile('account-' + user.playerId);
  }

  async verifyProfile(): Promise<void> {
    if (!this.linked) throw new Error('Sign in with Google in Settings → Game first.');
    const id = SaveManager.getInstance().key.split(':account-').at(-1)!;
    this.access ||= sessionStorage.getItem('gzt-access:' + id) ?? '';
    try {
      if (this.access && (await this.request<{ playerId: string }>('player/profile')).playerId === id) return;
    } catch { this.access = ''; }
    const refreshed = await this.request<{ playerId: string; access: string }>('auth/refresh', {});
    if (refreshed.playerId !== id) throw new Error('Sign in again with the correct Google profile.');
    this.access = refreshed.access;
    sessionStorage.setItem('gzt-access:' + id, this.access);
  }

  async quote(id: string): Promise<string> {
    if (!checkoutEnabled) throw new Error('Google Play checkout disabled.');
    await this.verifyProfile();
    return (await play.quote({ id })).price;
  }

  private async verifyPurchases(records: PurchaseRecord[]): Promise<void> {
    for (const { id, token, pending } of records) {
      if (pending) continue;
      const result = await this.request<{ status: string }>('play/verify', { id, token });
      if (result.status !== 'finalized') throw new Error('Purchase awaiting review.');
    }
  }

  private async connect(): Promise<void> {
    if (playTesting) return this.verifyProfile();
    if (!development || this.linked) throw new Error('Test checkout is available only on a local development profile.');
    if (!this.access) {
      const id = SaveManager.getInstance().key.split(':').at(-1)!.replace(/^GZ-/, '');
      this.access = (await this.request<{ access: string }>('auth/mock', { id })).access;
    }
  }

  misses(system: WorkshopSystem, kind: ChestKind, index: number): number {
    return system.state.diamonds >= CHESTS[index][kind] ? system.store.misses[kind] : this.wallet?.misses[kind] ?? 0;
  }

  odds(system: WorkshopSystem, kind: ChestKind, index: number): string {
    return chestOdds(index, this.misses(system, kind, index));
  }

  private async submit(system: WorkshopSystem, order: PaidOrder): Promise<void> {
    if (!development && !playTesting) throw new Error('Checkout disabled.');
    try {
      const result = await this.request<Receipt & { wallet: Wallet }>(playTesting ? 'wallet/spend' : 'dev/order', order);
      if (result.grant.actionId !== order.actionId || result.revision !== order.revision + 1) throw new Error('Invalid receipt.');
      this.wallet = result.wallet;
      system.applyPaidGrant(result.grant, result.revision);
    } catch (error) {
      if (error instanceof OrderRejected) system.cancelOrder(order.actionId);
      throw error;
    }
  }

  private async sync(system: WorkshopSystem): Promise<void> {
    await this.connect();
    const pending = system.store.pendingOrder;
    if (pending) await this.submit(system, pending);
    this.wallet = await this.request<Wallet>('wallet');
    while ((system.store.paidRevision ?? 0) < this.wallet.revision) {
      const after = system.store.paidRevision ?? 0;
      const receipts = await this.request<Receipt[]>('grants?after=' + after);
      for (const row of receipts) system.applyPaidGrant(row.grant, row.revision);
      if ((system.store.paidRevision ?? 0) <= after) throw new Error('Purchase recovery incomplete.');
    }
  }

  async recover(system: WorkshopSystem): Promise<void> {
    if (playTesting && !this.linked) throw new Error('Sign in to restore purchases.');
    if (this.busy) throw new Error('Wallet busy. Retry.');
    if (!system.sandbox || !this.enabled || (this.linked && !playTesting)) return;
    this.busy = true;
    try {
      await this.sync(system);
      if (playTesting) {
        const records = (await play.queryOwned()).records;
        if (records.length) { await this.verifyPurchases(records); await this.sync(system); }
      }
    }
    finally { this.busy = false; }
  }

  async fundUpgrade(system: WorkshopSystem, cost: number): Promise<void> {
    const missing = cost - (system.store.upgradeCredit ?? 0) - system.state.diamonds;
    if (missing > 0) await this.purchase(system, { kind: 'upgrade', quantity: missing });
  }

  async purchase(system: WorkshopSystem, item: Order, local?: () => void): Promise<void> {
    const price = item.kind === 'chest' ? CHESTS[item.index][item.type] :
      item.kind === 'coupon' ? COUPONS[item.id][1] : item.kind === 'exchange' || item.kind === 'upgrade' ? item.quantity : 0;
    if (item.kind !== 'upgrade' && price && system.state.diamonds >= price) { local!(); return; }
    if (!system.sandbox || (!development && !playTesting)) throw new Error('Not enough earned diamonds. Checkout disabled.');
    if (this.busy) throw new Error('Wallet is busy. Please retry.');
    this.busy = true;
    try {
      const pending = system.store.pendingOrder;
      const misses = item.kind === 'chest' ? this.misses(system, item.type, item.index) : 0;
      await this.sync(system);
      if (pending) throw new Error('Previous order recovered. Confirm your new purchase again.');
      if (this.wallet?.review) throw new Error('Wallet under review. Contact support.');
      if (item.kind === 'product' && playTesting) {
        if (!checkoutEnabled) throw new Error('Checkout disabled.');
        const { account } = await this.request<{ account: string }>('play/intent', { id: item.id });
        const { records } = await play.checkout({ id: item.id, account });
        await this.verifyPurchases(records);
        await this.sync(system);
        if (records.some(row => row.pending)) throw new Error('Payment pending. Reopen the Store after approval.');
        return;
      }
      if (item.kind === 'product' && !mockCheckout) throw new Error('Checkout disabled.');
      if (item.kind === 'chest' && item.index === 2 && misses !== this.misses(system, item.type, item.index)) {
        throw new Error('Chest odds changed. Review the new odds and confirm again.');
      }
      const earned = item.kind === 'upgrade' ? 0 : Math.min(price, system.state.diamonds);
      if (price && earned === price) throw new Error('Balance changed. Confirm again.');
      if (earned + this.purchased < price) throw new Error('Not enough diamonds.');
      const order: PaidOrder = {
        actionId: crypto.randomUUID(), revision: this.wallet!.revision, earned,
        item: item.kind === 'chest' ? { ...item, misses } : item
      };
      localStorage.setItem(SaveManager.getInstance().key + ':wallet', '1');
      system.reserveOrder(order);
      await this.submit(system, order);
    } finally { this.busy = false; }
  }
}

class OrderRejected extends Error {}
export const onlineAccount = new OnlineAccount();
