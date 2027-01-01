import { upgradeIcon } from './UpgradeIcons.ts';

const positions = new WeakMap<HTMLElement, Map<string, { selected: number; grid: number; detail: number }>>();

function box(name: string, text?: string) {
  const node = document.createElement('div');
  node.className = 'um-' + name;
  if (text) node.textContent = text;
  return node;
}

function meter(value: number, max: number) {
  const bar = box('meter');
  const fill = document.createElement('i');
  fill.style.width = Math.min(100, 100 * value / max) + '%';
  bar.append(fill);
  bar.setAttribute('aria-hidden', 'true');
  return bar;
}

export function upgradeShell(root: HTMLElement, kind: string) {
  for (const name of [...root.classList]) if (name.endsWith('-details-model')) root.classList.remove(name);
  root.classList.add('upgrade-model', kind + '-details-model');
  const header = root.querySelector<HTMLElement>('.modal-header');
  if (!header) return;
  const close = header.querySelector<HTMLButtonElement>('button.close-btn, button[data-world-action="close"]');
  if (close) {
    // Existing inspectors keep their own close handler and accessible label.
    close.classList.add('game-close-btn');
    if (close.textContent !== '✕') close.textContent = '✕';
  }
  const title = header.querySelector('h3');
  if (title && !title.children.length) {
    const parts = title.textContent?.match(/^(.*) (#[^ ]+)$/);
    if (parts) {
      const id = document.createElement('em');
      id.textContent = parts[2];
      title.replaceChildren(parts[1] + ' ', id);
    }
  }
  const status = root.querySelector('.inspector-status-card');
  const metrics = root.querySelector('.metrics-grid');
  if (status && metrics) {
    header.querySelector('.modal-title-wrap')?.after(status, metrics);
    metrics.querySelectorAll('.metric-item').forEach((item, i) => {
      item.insertAdjacentHTML('afterbegin', upgradeIcon(i ? 'stat_satisfaction' : 'stat_revenue'));
    });
  }
  if (!root.querySelector(':scope > .utility-tabs, :scope > .management-tabs')) {
    const nav = document.createElement('nav');
    nav.className = 'utility-tabs um-single';
    nav.innerHTML = '<button type="button" aria-pressed="true">' + upgradeIcon('tab_upgrades') + '<span>Upgrades</span></button>';
    nav.querySelector('button')!.onclick = () => root.querySelector<HTMLElement>('.um-grid button')?.focus();
    header.after(nav);
  }
}

function levelOf(card: HTMLElement) {
  const pips = card.querySelector<HTMLElement>('.tier-pips, .property-level-pips');
  if (pips) return [Number(pips.dataset.level ?? pips.querySelectorAll('.filled').length), pips.children.length];
  const progress = card.querySelector('progress');
  if (progress && card.matches('.office-row')) return [progress.value, progress.max];
  const tier = card.querySelector('.utility-tier-pill')?.textContent?.match(/\d+/);
  return tier ? [Number(tier[0]), 5] : [0, 0];
}

function stepRail(level: number, max: number) {
  const rail = box('rail');
  rail.setAttribute('aria-label', 'Level ' + level + ' of ' + max);
  for (let i = 1; i <= max; i++) {
    const step = document.createElement('span');
    step.className = i <= level ? 'um-earned' : '';
    if (i > level + 1) step.innerHTML = upgradeIcon('action_locked');
    else step.textContent = String(i);
    rail.append(step);
  }
  return rail;
}

// Move the existing controls intact. Their price checks, actions and live updates stay with the original owners.
export function upgradeBoard(root: HTMLElement, scope: HTMLElement, heading: string,
  selector = '.inspector-upgrade-card, .utility-unit-card[data-selected]', key = heading) {
  const cards = [...scope.querySelectorAll<HTMLElement>(selector)];
  if (!cards.length || scope.querySelector('.um-board')) return;
  let cache = positions.get(root);
  if (!cache) positions.set(root, cache = new Map());
  const state = cache.get(key) ?? { selected: 0, grid: 0, detail: 0 };
  cache.set(key, state);
  const board = box('board');
  const master = box('master');
  const head = box('heading');
  const label = box('label', heading);
  label.insertAdjacentHTML('afterbegin', upgradeIcon('tab_upgrades'));
  head.append(label);
  const grid = scope.querySelector<HTMLElement>('.utility-equipment-list') ?? box('grid');
  grid.classList.add('um-grid');
  const slots = [...grid.querySelectorAll<HTMLButtonElement>('.utility-equipment-slot')];
  const detail = scope.querySelector<HTMLElement>('.utility-equipment-detail, .upgrade-list') ?? box('detail');
  detail.classList.add('um-detail');
  // Keep one live summary, including any bound utility readings and warnings.
  const telemetry = scope.querySelector<HTMLElement>('.utility-telemetry-bar') ??
    root.querySelector<HTMLElement>(':scope > .utility-telemetry-bar');
  telemetry?.remove();
  for (const details of telemetry?.querySelectorAll('details') ?? []) details.open = true;
  const levels = cards.map(levelOf);
  const total = levels.reduce((sum, [,max]) => sum + max, 0);
  const built = levels.reduce((sum, [level]) => sum + level, 0);
  if (total) {
    const progress = box('overall');
    progress.append(box('count', 'Overall Progress'), box('fraction', built + ' / ' + total), meter(built, total));
    head.append(progress);
  }
  const select = (index: number, restore = false) => {
    state.selected = index;
    cards.forEach((card, i) => {
      card.dataset.selected = String(i === index);
      slots[i].setAttribute('aria-pressed', String(i === index));
    });
    const pane = cards[index].querySelector<HTMLElement>('.um-benefits')!;
    if (telemetry) pane.append(telemetry);
    pane.scrollTop = restore ? state.detail : 0;
    if (!restore) {
      state.detail = 0;
      slots[index].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  };
  const initial = cards.findIndex(card => card.dataset.selected === 'true');
  cards.forEach((card,i) => {
    const [level,max] = levels[i];
    const title = slots[i]?.querySelector('strong') ?? card.querySelector('.utility-card-titles strong, .inspector-card-info strong, .office-row strong, .staff-name, .component-tag');
    const name = title?.textContent?.replace(/\s*[·-]\s*Lv\.?\s*\d+.*$/i, '').trim() || heading;
    const image = slots[i]?.querySelector('img') ?? card.querySelector('img.inspector-card-art, .inspector-card-art img, .utility-card-icon img, .office-row img, .staff-icon-badge img, .reception-vr-icon img, .cafe-card-art svg');
    const slot = slots[i] ?? document.createElement('button');
    if (!slots[i]) {
      slots.push(slot);
      slot.type = 'button';
      slot.className = 'utility-equipment-slot';
      grid.append(slot);
    }
    const art = image?.cloneNode(true) as HTMLElement | undefined;
    const caption = document.createElement('strong');
    caption.textContent = name;
    slot.replaceChildren();
    if (art) slot.append(art);
    slot.append(caption);
    const levelText = 'Lv. ' + level + ' / ' + max;
    if (max) slot.append(box('level', levelText), meter(level, max));
    slot.addEventListener('click', e => { e.stopPropagation(); select(i); });
    const hero = box('hero');
    const preview = box('preview');
    if (art) preview.append(art.cloneNode(true));
    const description = box('description');
    description.append(box('name', name));
    const subtitle = card.querySelector('.component-name:not(.power-preview), .utility-card-titles > span, .inspector-card-info > small')?.textContent;
    if (subtitle && subtitle !== name) description.append(box('subtitle', subtitle));
    if (max) description.append(box('badge', levelText));
    hero.append(preview, description);
    if (cards.length > 1) for (const direction of [-1,1]) {
      const arrow = document.createElement('button');
      arrow.type = 'button';
      arrow.className = direction === 1 ? 'um-next' : 'um-prev';
      arrow.setAttribute('aria-label', direction === 1 ? 'Next item' : 'Previous item');
      arrow.textContent = direction === 1 ? '›' : '‹';
      arrow.onclick = event => {
        event.stopPropagation();
        const next = (i + direction + slots.length) % slots.length;
        slots[next].click();
        cards[next].querySelector<HTMLButtonElement>('.' + arrow.className)?.focus({ preventScroll: true });
      };
      hero.append(arrow);
    }
    const actions = card.querySelector<HTMLElement>('.utility-card-actions, .staff-actions-row') ?? box('actions');
    actions.classList.add('um-actions');
    const office = card.querySelector<HTMLButtonElement>('button[data-office]');
    if (office) actions.append(office);
    if (max && level >= max && !actions.childElementCount && !actions.textContent.trim()) {
      const badge = document.createElement('span');
      badge.className = 'max-badge';
      badge.textContent = 'Max level';
      actions.append(badge);
    }
    const benefits = box('benefits');
    const benefitTitle = box('benefit-title', 'Details');
    benefitTitle.insertAdjacentHTML('afterbegin', upgradeIcon('action_upgrade'));
    benefits.append(benefitTitle);
    for (const child of [...card.children]) if (child !== actions) benefits.append(child);
    for (const details of benefits.querySelectorAll('details')) details.open = true;
    benefits.onscroll = () => { if (state.selected === i) state.detail = benefits.scrollTop; };
    card.classList.add('um-card');
    card.append(hero, benefits);
    if (max) card.append(stepRail(level,max));
    card.append(actions);
    detail.append(card);
  });
  grid.dataset.columns = String(Math.min(4, Math.max(2,grid.children.length)));
  master.append(head, grid);
  for (const el of [...scope.children]) {
    if (el.matches('.section-title, .utility-section-head, .utility-mobile-add')) el.remove();
    else if (!el.matches('.utility-error, .tournament-lock, .upgrade-error')) master.append(el);
  }
  board.append(master,detail);
  scope.append(board);
  grid.onscroll = () => { state.grid = grid.scrollTop; };
  const restore = () => {
    grid.scrollTop = state.grid;
    select(initial < 0 ? Math.min(state.selected, slots.length - 1) : initial, true);
  };
  restore();
  if (!root.matches('[open]')) requestAnimationFrame(() => { if (board.isConnected) restore(); });
}
