import { Vector3, type Camera } from 'three';
import type { Activity } from '../systems/LoungeOperations.ts';

interface Badge {
  nextRefresh?: number;
  latest?: Activity;
  hovering?: boolean;
  element: HTMLElement;
  button: HTMLButtonElement;
  icon: HTMLImageElement;
  fill: SVGCircleElement;
  summary: HTMLElement;
  title: HTMLElement;
  customer: HTMLElement;
  patience: HTMLProgressElement;
  customerFields: Map<string, HTMLElement>;
  meter: HTMLProgressElement;
  percentage: HTMLElement;
}

function activityIcon(label: string, fallback?: string): string {
  if (/paused/.test(label)) return 'clock';
  if (/^blocked/.test(label)) return 'build';
  if (/^waiting for reception|check.in|counter/.test(label)) return 'desk';
  if (/^repair/.test(label)) return 'wrench';
  if (/^operating water pump/.test(label)) return 'water-bottle';
  if (/^waiting for snacks|^snack/.test(label)) return 'sandwich';
  if (/^waiting for a drink|^drink/.test(label)) return 'coffee';
  if (/^refill|crate/.test(label)) return 'box';
  if (/wrapper|cup|mopping|spill|picking up|litter|emptying bag|using bin/.test(label)) return 'broom';
  if (/^vr session|^gaming|^arcade|^console gaming|^streaming/.test(label)) return 'gamepad';
  if (/performance pc/.test(label)) return 'electricity';
  if (/\bpc\b/.test(label)) return 'computer';
  if (/^sofa/.test(label)) return 'chair';
  if (/^entering|^heading|^walking/.test(label)) return 'run';
  if (/^job complete/.test(label)) return 'star';
  return fallback ?? 'clock';
}

export class ActivityBadges {
  private readonly badges = new Map<string, Badge>();
  private readonly point = new Vector3();
  private pinned?: Badge;

  constructor(private readonly root: HTMLElement) {
    root.ownerDocument.addEventListener('pointerdown', event => {
      if (!this.pinned?.element.contains(event.target as Node)) this.close();
    });
    root.addEventListener('keydown', event => { if (event.key === 'Escape') this.close(); });
  }

  close(): void {
    this.pinned?.button.setAttribute('aria-expanded', 'false');
    this.pinned = undefined;
  }

  private create(): Badge {
    const element = document.createElement('div');
    element.className = 'activity-badge';
    element.innerHTML = `<button type="button" class="activity-icon" aria-expanded="false">
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle cx="18" cy="18" r="14"/>
        <circle class="activity-ring-fill" cx="18" cy="18" r="14" pathLength="1"
          stroke-dasharray="1 1" stroke-dashoffset="1" transform="rotate(-90 18 18)"/>
      </svg><img alt="">
      </button><div class="activity-details">
        <div class="activity-summary"><strong class="activity-title"></strong><div class="activity-meter">
          <progress max="1"></progress><span></span>
        </div></div>
        <section class="activity-customer" aria-label="Customer details" hidden>
          <div class="activity-customer-profile">
            <span class="activity-avatar" data-field="initial" aria-hidden="true"></span>
            <div class="activity-customer-identity">
              <strong data-field="name"></strong><span class="activity-mood" data-field="mood"></span>
              <div class="activity-patience" hidden>
                <span data-field="meterLabel"></span><progress max="1"></progress><b data-field="patience"></b>
              </div>
            </div>
          </div>
          <dl class="activity-customer-stats">
            ${[['gamepad', 'Satisfaction'], ['sandwich', 'Hunger'], ['water-bottle', 'Thirst']].map(([icon, label]) =>
              `<div><dt><img src="/assets/icons/game-icons/${icon}.svg" alt="">${label}</dt>
                <dd data-field="${label.toLowerCase()}"></dd></div>`).join('')}
          </dl>
        </section>
      </div>`;
    const badge: Badge = {
      element, button: element.querySelector('button')!, icon: element.querySelector('img')!,
      fill: element.querySelector('.activity-ring-fill')!, summary: element.querySelector('.activity-summary')!, title: element.querySelector('.activity-title')!,
      customer: element.querySelector('.activity-customer')!,
      patience: element.querySelector('.activity-patience progress')!,
      customerFields: new Map([...element.querySelectorAll<HTMLElement>('[data-field]')].map(field => [field.dataset.field!, field])),
      meter: element.querySelector('.activity-meter progress')!,
      percentage: element.querySelector('.activity-meter span')!,
    };
    const refresh = () => {
      if (badge.latest) this.updateCustomer(badge, badge.latest, badge.title.textContent ?? '');
      badge.nextRefresh = 0;
    };
    badge.button.onpointerenter = () => { badge.hovering = true; refresh(); };
    badge.button.onpointerleave = () => { badge.hovering = false; };
    badge.button.onfocus = refresh;
    badge.button.onclick = () => {
      refresh();
      const wasPinned = this.pinned === badge;
      this.close();
      if (!wasPinned) {
        this.pinned = badge;
        badge.button.setAttribute('aria-expanded', 'true');
      }
    };
    this.root.append(element);
    return badge;
  }

  private updateCustomer(badge: Badge, row: Activity, activity: string): void {
    const { customer, patience } = row;
    if (badge.customer.hidden !== (!customer)) badge.customer.hidden = !customer;
    if (badge.summary.hidden !== (!!customer)) badge.summary.hidden = !!customer;
    if (!customer) return;
    const value = row.waiting ? patience : row.progress;
    const meterLabel = row.waiting ? 'Patience' : activity;
    const fields = {
      name: customer.name, initial: customer.name.charAt(0), mood: customer.mood,
      satisfaction: Math.round(customer.satisfaction) + '%', hunger: Math.round(customer.hunger) + '%',
      thirst: Math.round(customer.thirst) + '%', meterLabel, patience: Math.round((value ?? 0) * 100) + '%',
    };
    for (const [key, value] of Object.entries(fields)) {
      const field = badge.customerFields.get(key)!;
      if (field.textContent !== value) field.textContent = value;
    }
    const mood = customer.mood.toLowerCase();
    if (badge.customer.dataset.mood !== mood) badge.customer.dataset.mood = mood;
    if (badge.patience.parentElement!.hidden !== (value === undefined)) badge.patience.parentElement!.hidden = value === undefined;
    if (value !== undefined && badge.patience.value !== value) badge.patience.value = value;
    if (badge.patience.getAttribute('aria-label') !== meterLabel) badge.patience.setAttribute('aria-label', meterLabel);
  }

  render(rows: Activity[], camera: Camera): void {
    camera.updateMatrixWorld();
    const visible = new Set<string>();
    const now = performance.now();
    for (const row of rows) {
      const label = row.label.replace(/ \(-?\d+, -?\d+\)/g, '').replace(/ · \d+\/\d+$/, '');
      const action = (row.employee ? label.slice(label.indexOf(' · ') + 3) : label).toLowerCase();
      const blocked = row.employee && action.startsWith('blocked');
      const waiting = row.waiting || blocked;
      if (!waiting && (row.progress === undefined || action.includes('paused'))) continue;
      this.point.copy(row.position);
      this.point.y += action.startsWith('vr session') ? 2.13 : /^(gaming|sofa|console gaming|streaming)/.test(action) ? 1.45 : 1.85;
      this.point.project(camera);
      if (Math.abs(this.point.x) > 1 || Math.abs(this.point.y) > 1 || Math.abs(this.point.z) > 1) continue;
      visible.add(row.id);
      let badge = this.badges.get(row.id);
      if (!badge) {
        badge = this.create();
        this.badges.set(row.id, badge);
      }
      const x = (this.point.x + 1) * 50, y = (1 - this.point.y) * 50;
      const left = Number(x.toFixed(3)) + '%';
      if (badge.element.style.left !== left) badge.element.style.left = left;
      const top = Number(y.toFixed(3)) + '%';
      if (badge.element.style.top !== top) badge.element.style.top = top;
      badge.latest = row;
      if (badge.nextRefresh && now < badge.nextRefresh && badge.title.textContent === label) continue;
      badge.nextRefresh = now + 100;
      badge.element.classList.toggle('details-left', x > 50);
      badge.element.classList.toggle('details-below', y < 15);
      badge.element.classList.toggle('details-above', y > 65);
      const measured = waiting ? row.patience : row.progress;
      const fraction = Math.max(0, Math.min(1, measured ?? 1));
      const tone = blocked || (waiting && fraction <= .2) ? 'critical'
        : waiting && fraction <= .55 ? 'waiting' : 'active';
      const icon = activityIcon(action, row.icon);
      if (badge.icon.dataset.icon !== icon) {
        badge.icon.dataset.icon = icon;
        badge.icon.src = '/assets/icons/game-icons/' + icon + '.svg';
      }
      if (badge.element.dataset.tone !== tone) badge.element.dataset.tone = tone;
      const offset = String(1 - fraction);
      if (badge.fill.getAttribute('stroke-dashoffset') !== offset) {
        badge.fill.setAttribute('stroke-dashoffset', offset);
      }
      badge.fill.classList.toggle('empty', fraction === 0);
      if (badge.title.textContent !== label) {
        badge.title.textContent = label;
        badge.button.setAttribute('aria-label', label);
      }
      if (!badge.hovering && this.pinned !== badge && document.activeElement !== badge.button) continue;
      this.updateCustomer(badge, row, label);
      if (row.customer) continue;
      if (badge.meter.parentElement!.hidden !== (measured === undefined)) badge.meter.parentElement!.hidden = measured === undefined;
      if (measured !== undefined) {
        if (badge.meter.value !== fraction) badge.meter.value = fraction;
        const percentage = Math.round(fraction * 100) + '%';
        if (badge.percentage.textContent !== percentage) badge.percentage.textContent = percentage;
        const meterLabel = waiting ? 'Patience' : 'Activity progress';
        if (badge.meter.getAttribute('aria-label') !== meterLabel) badge.meter.setAttribute('aria-label', meterLabel);
      }
    }
    for (const [id, badge] of this.badges) {
      if (visible.has(id)) continue;
      if (this.pinned === badge) this.close();
      badge.element.remove();
      this.badges.delete(id);
    }
  }
}
