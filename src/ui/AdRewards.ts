import { chestChoice, type ChoiceControl } from './GameChoice.ts';
import { AD_OFFERS, DAY_MS } from '../data/PremiumStore.ts';
import type { WorkshopSystem } from '../systems/WorkshopSystem.ts';
import { adInProgress, showAutomaticTestAd, watchTestAd } from '../services/Monetization.ts';
import { arcadeIcon } from './ArcadeArt.ts';
import { chestArtwork } from './ChestPreview.ts';
import { upgradeIcon } from './UpgradeIcons.ts';
import './AdRewards.css';

const interval = 15 * 60_000;
const icons = [
  arcadeIcon('gem'), arcadeIcon('chests'),
  '<span class="ad-heart">♥</span>', arcadeIcon('cash'), arcadeIcon('star'),
  upgradeIcon('action_repair'), arcadeIcon('upgrades'),
];

export class AdRewards {
  private readonly rail = document.createElement('nav');
  private readonly dialog = document.createElement('dialog');
  private readonly feedback = document.createElement('p');
  private readonly watch = document.createElement('button');
  private readonly repair = document.createElement('button');
  private readonly type = document.createElement('div');
  private readonly title = document.createElement('h2');
  private readonly detail = document.createElement('p');
  private readonly buttons: HTMLButtonElement[] = [];
  private index = 0;
  private busy = false;
  private elapsed = 0;
  private refreshAt = 0;
  private lastDay = -1;

  constructor(parent: HTMLElement, private readonly workshop: WorkshopSystem, private readonly repairOne: () => string) {
    this.rail.className = 'ad-reward-rail';
    this.rail.setAttribute('aria-label', 'Daily ad rewards');
    this.rail.hidden = true;
    this.dialog.className = 'ad-reward-dialog';
    this.dialog.setAttribute('aria-label', 'Daily ad reward');
    this.dialog.innerHTML = '<header><strong>Daily rewards</strong><button class="game-close-btn" aria-label="Close reward">✕</button></header>';
    this.dialog.querySelector('button')!.onclick = () => this.dialog.close();
    this.type.innerHTML = chestChoice();
    this.feedback.setAttribute('role', 'status');
    this.watch.className = 'ad-watch';
    this.watch.onclick = () => void this.claim();
    this.repair.onclick = () => {
      try { this.feedback.textContent = 'Repaired · ' + this.repairOne(); }
      catch (error) { this.feedback.textContent = String(error); }
      this.refresh();
    };
    this.dialog.append(this.title, this.detail, this.type, this.watch, this.repair, this.feedback);
    for (const [index, [label]] of AD_OFFERS.entries()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.innerHTML = (index === 1 ? chestArtwork('game', 0) : icons[index] ?? arcadeIcon('cash')) + '<b></b>';
      button.title = label;
      button.onclick = () => {
        this.index = index;
        this.feedback.textContent = '';
        this.title.textContent = label;
        this.type.hidden = index !== 1;
        this.refresh();
        this.dialog.showModal();
      };
      this.buttons.push(button);
      this.rail.append(button);
    }
    parent.append(this.rail, this.dialog);
    workshop.subscribe(() => this.refresh());
    this.refresh();
  }

  private refresh(): void {
    this.lastDay = Math.floor(Date.now() / DAY_MS);
    const credits = this.workshop.repairCredits;
    this.buttons.forEach((button, i) => {
      const left = this.workshop.adRemaining(i);
      button.hidden = !left;
      button.querySelector('b')!.textContent = i >= 7 ? AD_OFFERS[i][0].split(' · ')[1] : String(left);
      button.setAttribute('aria-label', AD_OFFERS[i][0] + ' · ' + left + ' remaining today');
    });
    const remaining = this.workshop.adRemaining(this.index);
    const blocked = this.workshop.adBlock(this.index);
    this.detail.textContent = this.index === 3 && this.workshop.offlineBonus ?
      'You earned $' + this.workshop.offlineBonus.toLocaleString('en-US') + ' while away. Watch to earn that amount again.' :
      remaining + ' of ' + AD_OFFERS[this.index][1] + ' left today · Resets at midnight UTC';
    this.watch.hidden = !remaining;
    this.watch.disabled = this.busy || !!blocked;
    this.watch.textContent = this.busy ? 'Loading ad…' : blocked || 'Watch ad';
    this.repair.hidden = this.index !== 5 || !credits;
    this.repair.disabled = this.busy;
    this.repair.textContent = 'Use repair credit · ' + credits;
  }

  private async claim(): Promise<void> {
    if (this.busy || this.workshop.adBlock(this.index)) return;
    this.busy = true;
    this.refresh();
    try {
      const earned = await watchTestAd();
      const spare = this.type.querySelector<ChoiceControl>('game-choice')?.value === 'spare';
      this.feedback.textContent = this.workshop.rewardTestAd(this.index, crypto.randomUUID(), earned, spare);
      if (earned) this.dialog.close();
    } catch (error) {
      this.feedback.textContent = error instanceof Error ? error.message : 'Ad unavailable.';
    } finally {
      this.busy = false;
      this.refresh();
    }
  }

  update(frameMs: number, playing: boolean): void {
    this.rail.hidden = !playing || this.busy;
    const now = Date.now();
    if (now >= this.refreshAt || this.lastDay !== Math.floor(now / DAY_MS)) {
      this.refreshAt = now + 1000;
      this.refresh();
    }
    if (!playing || this.busy || adInProgress() || !this.workshop.automaticAdsEnabled) return;
    this.elapsed += Math.min(1000, Math.max(0, frameMs));
    if (this.elapsed < interval) return;
    this.elapsed = 0;
    void showAutomaticTestAd().catch(() => { this.elapsed = interval - 60_000; });
  }
}
