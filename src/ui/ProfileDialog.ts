import { AVATARS, avatarUrl, milestone, ranks } from '../data/TycoonJourney.ts';
import type { EconomySystem } from '../systems/EconomySystem.ts';
import type { NeighborhoodSystem } from '../systems/NeighborhoodSystem.ts';
import type { WorkshopSystem } from '../systems/WorkshopSystem.ts';
import { SoundManager } from '../services/SoundManager.ts';
import { arcadeIcon } from './ArcadeArt.ts';
import { describe } from './RewardDialog.ts';
import { playerDialog } from './PlayerDialog.ts';
import './TycoonJourney.css';

function rewards(level: number): string {
  return milestone(level).reverse().map(item => {
    const { art, title } = describe(item);
    return `<div class="journey-item">${art}<strong>${title}</strong></div>`;
  }).join('');
}

export function openProfile(economy: EconomySystem, zone: NeighborhoodSystem, workshop: WorkshopSystem,
  value: number, journey = false): void {
  const { dialog, body, select, attempt } = playerDialog('Player profile', ['Profile', 'Tycoon Journey']);
  const { shopName, avatar = 'happy' } = zone.state;
  const { level, business, nextLevelXp } = economy;
  const previousXp = (level - 1) ** 2 * 100;
  const tier = ranks.reduce((best, [min], index) => value >= min ? index : best, 0);
  const next = ranks[tier + 1];
  const claimed = new Set(workshop.state.journeyClaims);
  const count = level - [...claimed].filter(n => n <= level).length;
  body.innerHTML = `<form class="zone-profile">
    <aside><img alt="Current avatar"><strong class="zone-rank rank-${tier}">${arcadeIcon('premium')}${ranks[tier][1]}</strong>
      <span>Arena value</span><b>$${value.toLocaleString()}</b>
      <small>${next ? next[1] + ' at $' + next[0].toLocaleString() : 'Highest rank'}</small></aside>
    <div><h3>Level ${level} · ${business.xp.toLocaleString()} / ${nextLevelXp.toLocaleString()} XP</h3>
      <progress max="${nextLevelXp - previousXp}" value="${business.xp - previousXp}"></progress>
      <label>Game Zone name · 2–20 characters<input required minlength="2" maxlength="20" autocomplete="off"></label>
      <h4>Choose an avatar</h4><div class="zone-avatars">${AVATARS.map(id =>
        `<button type="button" data-avatar="${id}" aria-label="Alex ${id}"><img src="${avatarUrl(id)}" alt=""></button>`).join('')}</div>
      <button class="player-primary">Save profile</button></div>
    </form>
    <div class="journey"><div class="journey-toolbar"><b>${count} available</b>
      <button data-back aria-label="Earlier levels">‹</button><button data-current>Current level</button><button data-next aria-label="Later levels">›</button><button class="player-primary" data-all ${count ? '' : 'disabled'}>Claim all</button></div>
      <div class="journey-track" tabindex="0" aria-label="Level rewards"></div></div>`;
  const form = body.querySelector('form')!;
  const input = form.querySelector('input')!;
  input.value = shopName;
  let choice = avatar;
  const choose = (id: string) => {
    choice = id;
    form.querySelector('aside img')!.setAttribute('src', avatarUrl(id));
    form.querySelectorAll<HTMLButtonElement>('[data-avatar]').forEach(button =>
      button.setAttribute('aria-pressed', String(button.dataset.avatar === id)));
  };
  choose(avatar);
  form.querySelectorAll<HTMLButtonElement>('[data-avatar]').forEach(button => button.onclick = () => choose(button.dataset.avatar!));
  form.onsubmit = event => {
    event.preventDefault();
    attempt(() => { zone.rename(input.value, choice); dialog.close(); });
  };
  const claim = (n?: number) => attempt(() => { workshop.claimJourney(n); dialog.close(); });
  const track = body.querySelector<HTMLElement>('.journey-track')!;
  for (const [selector, direction] of [['[data-back]', -1], ['[data-next]', 1]] as const) {
    body.querySelector<HTMLButtonElement>(selector)!.onclick = () => {
      track.scrollBy({ left: direction * Math.max(track.clientWidth * .8, 140) });
    };
  }
  let rendered = false;
  const focusLevel = () => {
    if (!rendered) {
      rendered = true;
      track.innerHTML = Array.from({ length: Math.max(100, level + 10) }, (_, i) => {
        const n = i + 1;
        const state = claimed.has(n) ? 'Claimed' : n > level ? 'Locked' : 'Claim';
        return `<article aria-current="${n === level}"><h3>Level ${n}</h3>${rewards(n)}
          <button data-level="${n}" ${state === 'Claim' ? 'class="player-primary"' : 'disabled'}>${state}</button></article>`;
      }).join('');
      track.onclick = event => {
        const button = (event.target as Element).closest<HTMLButtonElement>('[data-level]');
        if (button) claim(Number(button.dataset.level));
      };
    }
    track.children[level - 1].scrollIntoView({ block: 'nearest', inline: 'center' });
  };
  body.querySelector<HTMLButtonElement>('[data-all]')!.onclick = () => claim();
  body.querySelector<HTMLButtonElement>('[data-current]')!.onclick = focusLevel;
  dialog.querySelectorAll('nav button')[1].addEventListener('click', focusLevel);
  select(journey ? 1 : 0);
  dialog.showModal();
  if (journey) focusLevel();
}

export function levelUp(previous: number, level: number, workshop: WorkshopSystem, journey: () => void): void {
  const { dialog, body, attempt } = playerDialog('Level up!');
  dialog.classList.add('journey-win');
  const multiple = level > previous + 1;
  body.innerHTML = `<div class="journey-sparks" aria-hidden="true"></div><h2>${multiple ? 'Levels ' + (previous + 1) + '–' : 'Level '}${level} unlocked</h2>
    <div class="journey-prize">${rewards(level)}</div>
    ${multiple ? '<p>See all earned rewards in Tycoon Journey.</p>' : ''}
    <button data-view>View Journey</button> <button class="player-primary">${multiple ? 'Claim all' : 'Claim'}</button>`;
  body.querySelector<HTMLButtonElement>('[data-view]')!.onclick = () => { dialog.close(); journey(); };
  body.querySelector<HTMLButtonElement>('.player-primary')!.onclick = () => attempt(() => {
    workshop.claimJourney(multiple ? undefined : level);
    dialog.close();
  });
  dialog.showModal();
  SoundManager.getInstance().playPuzzle('reward');
}
