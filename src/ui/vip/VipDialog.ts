import { VIP_RULES, type VipState } from '../../data/Vip.ts';
import { dismissOnBackdrop, isOutsideDialog } from '../BackdropDismissal.ts';
import './VipDialog.css';

import { requestVipReward, type VipRewardProvider } from '../../services/VipReward.ts';

declare global {
  interface Window { vipRewardProvider?: VipRewardProvider; }
}

export class VipDialog {
  readonly dialog = document.createElement('dialog');
  private readonly action = document.createElement('button');
  private readonly feedback = document.createElement('div');
  busy = false;
  private canInvite = false;
  invite: (id: string) => boolean = () => false;

  constructor() {
    const d = this.dialog;
    d.className = 'stats-modal-card utility-panel vip-panel';
    d.setAttribute('aria-label', 'VIP invitations');
    d.innerHTML = `<div class="utility-drawer-handle"></div>
      <header class="modal-header"><div class="modal-title-wrap"><h3>♛ VIP Invitations</h3></div>
      <button class="close-btn" aria-label="Close VIP invitations">×</button></header>
      <div class="utility-body">
        <svg viewBox="0 0 360 100" role="img" aria-label="VIP guest in a gold-trimmed jacket beside a luxury sedan">
          <ellipse cx="177" cy="92" rx="153" ry="5" fill="#11192c"/>
          <path fill="#121929" stroke="#d9ae56" stroke-width="2" d="M26 80V55L70 48L101 23H184L220 48L267 57V80Z"/>
          <path fill="#587393" d="M81 48L105 28H141V48ZM148 48V28H182L209 48Z"/>
          <path stroke="#ffcd60" stroke-width="3" d="M26 58H265"/>
          <g fill="#152136" stroke="#ffcf60" stroke-width="4"><circle cx="69" cy="79" r="15"/><circle cx="220" cy="79" r="15"/></g>
          <text x="128" y="75" fill="#ffcf60" font-weight="900">VIP</text>
          <path fill="#121929" stroke="#ffcf60" stroke-width="2" d="M278 93L281 62L301 53L324 62L329 93ZH M291 59L303 76L314 59"/>
          <rect x="289" y="27" width="27" height="30" rx="11" fill="#db996c"/>
          <path fill="#191821" d="M287 39V25H319V39L306 33ZM288 41H317L313 47H305L302 43L299 47H291Z"/>
          <path fill="#ffcd60" d="M289 21L285 6L297 13L303 2L310 13L321 6L317 21Z"/>
        </svg>
        <section><b>Automatic visits</b><p data-free></p><p data-status></p></section>
        <section><b>Estimated visit reward</b><p data-reward></p>
        <small>Collect the gold stack behind reception. Popularity is added after the visit.</small></section>
      </div>`;
    d.querySelector('button')!.onclick = () => d.close();
    dismissOnBackdrop(d, () => d.close(), event => isOutsideDialog(event, d));
    this.feedback.setAttribute('role', 'status');
    this.action.className = 'vip-invite';
    this.action.onclick = () => void this.watch();
    d.querySelector('.utility-body')!.append(this.action, this.feedback);
  }

  open(): void {
    if (!this.busy) this.feedback.textContent = '';
    if (!this.dialog.isConnected) document.body.append(this.dialog);
    this.dialog.showModal();
  }

  render(state: VipState, open: boolean, status: string, estimate: { cash: number; stars: number }): void {
    const a = state.active;
    const reward = a ?? estimate;
    const text = (key: string, value: string) => {
      const el = this.dialog.querySelector('[data-' + key + ']')!;
      if (el.textContent !== value) el.textContent = value;
    };
    text('free', state.free + ' free remaining today' + (state.free ? ' · Next in ' + Math.ceil(state.next) + 's of open play' : ''));
    text('status', status || (open ? 'Ready for guests' : 'Open the lounge to welcome VIPs'));
    text('reward', '$' + reward.cash.toLocaleString('en-US') + ' cash · ★ +' + reward.stars + ' popularity');
    const remaining = VIP_RULES.adLimit - state.ads.length;
    const available = navigator.onLine && (window.vipRewardProvider?.available() ?? import.meta.env.DEV);
    this.canInvite = open && !a && remaining > 0 && available;
    this.action.disabled = !this.canInvite || this.busy;
    const label = this.busy ? 'Loading…' : !available ? 'Rewarded ads unavailable' :
      (import.meta.env.DEV && !window.vipRewardProvider ? 'Test ad' : 'Watch Ad') + ' & Invite VIP (' + remaining + '/5)';
    if (this.action.textContent !== label) this.action.textContent = label;
  }

  private async watch(): Promise<void> {
    if (this.busy || !this.canInvite) return;
    this.busy = this.action.disabled = true;
    const provider = window.vipRewardProvider ?? (import.meta.env.DEV ? {
      available: () => navigator.onLine,
      show: async (id: string, reward: (token: string) => void) => {
        if (window.confirm('Development test ad. Simulate a completed rewarded video?')) reward(id);
      }
    } : undefined);
    try {
      const result = navigator.onLine && provider
        ? await requestVipReward(provider, crypto.randomUUID(), this.invite) : 'failed';
      this.feedback.textContent = result === 'confirmed' ? 'VIP invitation confirmed.' :
        result === 'failed' ? 'Ad unavailable. No invitation used.' : 'No reward confirmed. No invitation used.';
    } finally {
      this.busy = false;
    }
  }
}
