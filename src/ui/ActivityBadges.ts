import { Vector3, type Camera } from 'three';
import type { FirstPersonRooms } from '../systems/FirstPersonRooms.ts';
import type { Activity } from '../systems/LoungeOperations.ts';
import { customerActivity } from './CustomerActivity.ts';

interface Badge {
  x?: number;
  y?: number;
  latest?: Activity;
  hovering?: boolean;
  element: HTMLElement;
  button: HTMLButtonElement;
  icon: HTMLImageElement;
  outline: SVGPathElement;
  fill: SVGCircleElement;
  summary: HTMLElement;
  title: HTMLElement;
  customer: HTMLElement;
  request: HTMLElement;
  artwork: HTMLImageElement;
  patience: HTMLProgressElement;
  customerFields: Map<string, HTMLElement>;
  meter: HTMLProgressElement;
  percentage: HTMLElement;
}

// White line symbols inside the patience ring. Keep the existing PC glyph.
const waitingIcons: Record<Exclude<NonNullable<Activity['requested']>, 'pc'>, string> = {
  console: 'M7 6H17Q21 6 22 17Q22 22 16 16H8Q2 22 2 17Q3 6 7 6ZM6 11H10M8 9V13M15 12h.1M18 10h.1',
  stream: 'M2 5H15V19H2ZM15 10L22 6V18L15 14',
  arcade: 'M3 15H21V21H3ZM10 15V9M10 9a3 3 0 1 0 0-6 3 3 0 1 0 0 6M17 12h2',
  vr: 'M5 6H19Q22 6 22 10V16Q22 19 16 18L12 14L8 18Q2 19 2 16V10Q2 6 5 6ZM7 11h1M16 11h1',
  sofa: 'M5 10V5H19V10M2 10H7V14H17V10H22V19H2ZM5 19v2M19 19v2',
  food: 'M3 10Q4 3 12 3T21 10ZM2 14H22M4 18Q4 21 7 21H17Q20 21 20 18Z',
  drink: 'M4 8H20L18 22H6ZM12 8L14 2H19M3 8H21',
  racing: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M2 10H22M12 22V14L4 10M12 14L20 10',
  pool: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5',
  hockey: 'M3 14Q12 10 21 14V19Q12 23 3 19ZM3 14Q12 18 21 14M8 9V5Q12 1 16 5V9',
  hoops: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M2 12H22M12 2V22M5 5Q11 12 5 19M19 5Q13 12 19 19',
  dance: 'M9 17V6L20 3V14M9 17a3.5 3 0 1 0-7 0 3.5 3 0 1 0 7 0M20 14a3.5 3 0 1 0-7 0 3.5 3 0 1 0 7 0',
  claw: 'M12 2V8L3 14L6 21M12 8L21 14L18 21M12 8V17',
  boxing: 'M7 21V17Q3 13 3 9Q3 2 11 2Q19 2 18 10Q23 8 21 14L17 17V21ZM7 17H17'
};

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

interface Marker {
  row: Activity;
  request?: ReturnType<typeof customerActivity>;
  label: string;
  action: string;
  blocked: boolean;
  waiting: boolean;
  height: number;
  rank: number;
}

const MOBILE_BADGE_LIMIT = 16;

// Only compare with the small set of markers already on screen.
function overlapsBadge(x: number, y: number, occupied: number[]): boolean {
  for (let i = 0; i < occupied.length; i += 2) {
    if (Math.abs(x - occupied[i]) < 46 && Math.abs(y - occupied[i + 1]) < 52) return true;
  }
  return false;
}

export class ActivityBadges {
  private readonly mobile = window.matchMedia('(any-pointer: coarse)');
  private readonly occupied: number[] = [];
  private readonly visible = new Set<string>();
  private readonly pool: Badge[] = [];
  private readonly markers: Marker[] = [];
  private nextSample = 0;
  private readonly badges = new Map<string, Badge>();
  private readonly point = new Vector3();
  private pinned?: Badge;

  private readonly root: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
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
        <path class="waiting-outline" transform="translate(6 6)"/>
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
          <div class="activity-request" hidden><img alt=""><div><strong data-field="request"></strong>
            <span data-field="bonus"></span></div></div>
        </section>
      </div>`;
    const badge: Badge = {
      element, button: element.querySelector('button')!, icon: element.querySelector('img')!,
      outline: element.querySelector('.waiting-outline')!,
      fill: element.querySelector('.activity-ring-fill')!, summary: element.querySelector('.activity-summary')!, title: element.querySelector('.activity-title')!,
      customer: element.querySelector('.activity-customer')!,
      request: element.querySelector('.activity-request')!,
      artwork: element.querySelector('.activity-request img')!,
      patience: element.querySelector('.activity-patience progress')!,
      customerFields: new Map([...element.querySelectorAll<HTMLElement>('[data-field]')].map(field => [field.dataset.field!, field])),
      meter: element.querySelector('.activity-meter progress')!,
      percentage: element.querySelector('.activity-meter span')!,
    };
    const refresh = () => {
      if (badge.latest) this.updateCustomer(badge, badge.latest, badge.title.textContent ?? '');
      badge.latest = undefined;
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
    return badge;
  }

  private updateCustomer(badge: Badge, row: Activity, activity: string): void {
    const { customer, patience } = row;
    if (badge.customer.hidden !== (!customer)) badge.customer.hidden = !customer;
    if (badge.summary.hidden !== (!!customer)) badge.summary.hidden = !!customer;
    if (!customer) return;
    const detail = customerActivity(row);
    badge.request.hidden = !detail;
    if (detail && badge.artwork.getAttribute('src') !== detail.image) badge.artwork.src = detail.image;
    const value = row.waiting ? patience : row.progress;
    const meterLabel = row.waiting ? 'Patience' : activity;
    const fields = {
      request: detail?.title ?? '', bonus: detail?.subtitle ?? '',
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

  private recycle(id: string, badge: Badge): void {
    if (this.pinned === badge) this.close();
    badge.element.remove();
    badge.latest = undefined;
    badge.hovering = false;
    this.badges.delete(id);
    if (this.pool.length < MOBILE_BADGE_LIMIT) this.pool.push(badge);
  }

  clear(): void {
    if (!this.nextSample) return;
    for (const [id, badge] of this.badges) this.recycle(id, badge);
    this.markers.length = 0;
    this.nextSample = 0;
  }

  private sample(rows: Activity[], camera: Camera): void {
    this.markers.length = 0;
    for (const row of rows) {
      const label = row.label.replace(/ \(-?\d+, -?\d+\)/g, '').replace(/ · \d+\/\d+$/, '');
      const action = (row.employee ? label.slice(label.indexOf(' · ') + 3) : label).toLowerCase();
      const blocked = !!row.employee && action.startsWith('blocked');
      const waiting = !!row.waiting || blocked;
      if (!waiting && (row.progress === undefined || action.includes('paused'))) continue;
      const height = action.startsWith('vr session') ? 2.13 : /^(gaming|sofa|console gaming|streaming)/.test(action) ? 1.45 : 1.85;
      const urgent = blocked || (waiting && (row.patience ?? 1) <= .2);
      const rank = (urgent ? -100000 : 0) + camera.position.distanceToSquared(row.position);
      const request = row.requested ? customerActivity(row) : undefined;
      this.markers.push({ row, label, action, blocked, waiting, height, rank, request });
    }
    if (this.mobile.matches) this.markers.sort((a, b) => a.rank - b.rank);
  }

  render(source: { activities(): Activity[] }, camera: Camera, rooms?: FirstPersonRooms, rearCut?: number): void {
    camera.updateMatrixWorld();
    const now = performance.now();
    if (now >= this.nextSample) {
      this.sample(source.activities(), camera);
      this.nextSample = now + 200;
    }
    const mobile = this.mobile.matches;
    const visible = this.visible;
    visible.clear();
    this.occupied.length = 0;
    const width = window.innerWidth, viewportHeight = window.innerHeight;
    // Reserve the first slot for an open detail card, even in a packed queue.
    if (mobile && this.pinned) {
      const index = this.markers.findIndex(marker => this.badges.get(marker.row.id) === this.pinned);
      if (index > 0) this.markers.unshift(this.markers.splice(index, 1)[0]);
    }
    for (const { row, action, label, height, waiting, blocked, request } of this.markers) {
      if (mobile && visible.size >= MOBILE_BADGE_LIMIT) break;
      if (rearCut !== undefined && row.position.z < rearCut) continue;
      this.point.copy(row.position);
      this.point.y += height;
      this.point.project(camera);
      if (Math.abs(this.point.x) > 1 || Math.abs(this.point.y) > 1 || Math.abs(this.point.z) > 1) continue;
      if (rooms && !rooms.visible(row.position.x, row.position.z, .1)) continue;
      const x = Math.round((this.point.x + 1) * width / 2);
      const y = Math.round((1 - this.point.y) * viewportHeight / 2);
      if (mobile) {
        if (overlapsBadge(x, y, this.occupied)) continue;
        this.occupied.push(x, y);
      }
      visible.add(row.id);
      let badge = this.badges.get(row.id);
      if (!badge) {
        badge = this.pool.pop() ?? this.create();
        this.root.append(badge.element);
        this.badges.set(row.id, badge);
      }
      if (badge.x !== x || badge.y !== y) {
        badge.element.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,calc(-100% - 8px))';
        badge.x = x;
        badge.y = y;
      }
      if (badge.latest === row) continue;
      badge.latest = row;
      badge.element.classList.toggle('details-left', x > width / 2);
      badge.element.classList.toggle('details-below', y < viewportHeight * .15);
      badge.element.classList.toggle('details-above', y > viewportHeight * .65);
      const measured = waiting ? row.patience : row.progress;
      const fraction = Math.max(0, Math.min(1, measured ?? 1));
      const tone = blocked || (waiting && fraction <= .2) ? 'critical'
        : waiting && fraction <= .55 ? 'waiting' : 'active';
      const icon = row.requested ? 'waiting-' + row.requested : activityIcon(action, row.icon);
      if (badge.icon.dataset.icon !== icon) {
        badge.icon.dataset.icon = icon;
        const path = row.requested && row.requested !== 'pc' ? waitingIcons[row.requested] : undefined;
        badge.icon.hidden = !!path;
        if (path) badge.outline.setAttribute('d', path);
        else {
          badge.outline.removeAttribute('d');
          badge.icon.src = '/assets/icons/game-icons/' + (row.requested === 'pc' ? 'computer' : icon) + '.svg';
        }
      }
      if (badge.element.dataset.tone !== tone) badge.element.dataset.tone = tone;
      const offset = (1 - fraction).toFixed(2);
      if (badge.fill.getAttribute('stroke-dashoffset') !== offset) {
        badge.fill.setAttribute('stroke-dashoffset', offset);
      }
      badge.fill.classList.toggle('empty', fraction === 0);
      const description = request?.title ?? label;
      if (badge.title.textContent !== description) {
        badge.title.textContent = description;
        badge.button.setAttribute('aria-label', description);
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
      this.recycle(id, badge);
    }
  }
}
