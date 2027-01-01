import { COOKING_LEVELS, COOKING_RECIPES, components, getIngredient, getRecipe, objective, POWERUPS, STATIONS, stationName, type StationId } from './catalog.ts';
import type { CookingEngine, CookingJob } from './CookingEngine.ts';
import { foodArt, renderDishArt, renderIngredientArt } from './art.ts';
import type { MiniGameProgress } from '../../systems/WorkshopSystem.ts';
import { escapeHtml } from '../../ui/html.ts';
import './CookingRush.css';

const periodIcon = { morning: 'sunrise', afternoon: 'midday', evening: 'moon' };
const stars = (value: number) => '★'.repeat(value) + '☆'.repeat(3 - value);
const label = (id: string) => id.replaceAll('-', ' ').replace(/^./, letter => letter.toUpperCase());

export function renderShiftMap(number: number, progress?: MiniGameProgress): string {
  const level = COOKING_LEVELS[number - 1];
  const unlocked = Math.min(100, progress?.currentLevel ?? 1);
  const earned = progress?.cooking?.stars ?? {};
  const total = Object.values(earned).reduce((sum, value) => sum + value, 0);
  const newDishes = COOKING_RECIPES.filter(recipe => recipe.unlockShift === number);
  const equipment = Math.max(level.stationLevel, total >= 150 ? 3 : total >= 45 ? 2 : 1);
  const theme = level.type === 'morning-afternoon-evening' ? 'full-day' : level.type;
  return `<section class="cr-map">
    <div class="cr-grid" aria-label="Cooking Rush shifts">
      ${COOKING_LEVELS.map(shift => `<button data-cr-shift="${shift.number}" aria-pressed="${shift.number === number}"
        aria-label="Shift ${shift.number} · ${shift.type} · ${shift.number > unlocked ? 'Locked' : stars(earned[shift.id] ?? 0)}">
        ${foodArt(periodIcon[shift.sessions[0].period])}<b>${shift.number}</b>
        <small>${shift.number > unlocked ? 'Locked' : stars(earned[shift.id] ?? 0)}</small>
      </button>`).join('')}
    </div>
    <aside class="cr-description">
      ${foodArt(theme)}<h3>Shift ${number} · ${level.sessions.map(s => label(s.period)).join(' → ')}</h3>
      <p>${total} / 300 stars · Equipment Lv. ${equipment} · ${level.orders} orders</p>
      <p>${level.sessions.map(s => label(s.period) + ' ' + s.orders + ' orders · ' + s.maxConcurrent + ' guests max').join(' / ')}</p>
      <p>★ Finish · ★ ${level.scoreTarget} points · ★ ${objective(level)}</p>
      <p>Best ${progress?.cooking?.scores[level.id] ?? 0} · ${stars(earned[level.id] ?? 0)}</p>
      ${newDishes.length ? '<p>New · ' + newDishes.map(r => r.name).join(', ') + '</p>' : ''}
      ${level.sessions.map(session => `<div><b>${label(session.period)} menu</b><div class="cr-preview-menu">${session.recipes.map(id => `<span>${renderDishArt(id)}${getRecipe(id).name}</span>`).join('')}</div></div>`).join('')}
      <button class="workshop-primary" data-action="cr-play" ${number > unlocked ? 'disabled' : ''}>
        ${number > unlocked ? 'Finish shift ' + (number - 1) + ' first' : 'Play shift ' + number}</button>
    </aside>
  </section>`;
}

export function renderRecipeBook(unlocked: number): string {
  return `<section class="cr-book"><input type="search" aria-label="Search recipes" placeholder="Search by dish, ingredient, station or period" data-cr-search>
    <div class="cr-recipes">${COOKING_RECIPES.map(recipe => {
      const parts = components(recipe.id);
      const ingredients = parts.flatMap(part => part.ingredients.map(id => getIngredient(id).name));
      const stations = recipe.requiredStations.map(stationName);
      const keywords = [recipe.name, recipe.session, ...ingredients, ...stations].join(' ').toLowerCase();
      return `<article data-cr-keywords="${escapeHtml(keywords)}">
        <h3>${recipe.name} · ${label(recipe.session)} · Shift ${recipe.unlockShift}</h3>
        <div class="cr-stages">${parts.map(part => foodArt(part.steps[0].preparedAsset)).join('')}
        ${renderDishArt(recipe.id)}${parts.map(part => part.steps[0].burntAsset ? foodArt(part.steps[0].burntAsset!) : '').join('')}</div>
        <p>${parts.map(part => part.name + ' · ' + part.ingredients.map(id => getIngredient(id).name).join(' + ')).join(' / ')}</p>
        <p>${stations.join(' → ')}</p>
        <button data-cr-lesson="${recipe.id}" ${recipe.unlockShift > unlocked ? 'disabled' : ''}>${recipe.unlockShift > unlocked ? 'Locked' : 'How to make it'}</button>
      </article>`;
    }).join('')}</div></section>`;
}

export function renderLesson(id: string): string {
  const recipe = getRecipe(id);
  return `<div class="cr-modal" role="dialog" aria-label="Recipe tutorial"><section>
    ${renderDishArt(id)}<h3>${recipe.name}</h3>
    ${components(id).map(part => `<p><b>${part.name}</b> · ${part.ingredients.map(ing => getIngredient(ing).name).join(' + ')}</p>
      <p>${part.steps.map(step => stationName(step.station) + (step.interaction ? ' · ' + label(step.interaction) + ' when prompted' : '') + ' → Collect').join(' → ')}</p>`).join('')}
    <p>Tap the ingredients, finish prep, then tap the highlighted station. Tap ready food to plate it, then tap the guest to serve. Other orders keep cooking.</p>
    <button class="workshop-primary" data-action="cr-dismiss">Got it</button>
  </section></div>`;
}


function jobArt(job: CookingJob) {
  const step = job.recipe.steps[job.stage];
  if (job.state === 'burnt' && step.burntAsset) return foodArt(step.burntAsset);
  if (job.state === 'held' || job.state === 'stale') return renderDishArt(job.recipe.id);
  if (job.state === 'ready') return foodArt(step.intermediateReadyAsset ?? step.readyAsset);
  return foodArt(step.preparedAsset);
}

function guests(eng: CookingEngine) {
  return eng.customers.map(ticket => {
    const combo = getRecipe(ticket.recipeId).kind === 'combo';
    const badge = ticket.vip ? 'vip-order' : combo ? 'combo-order' : ticket.group ? 'group-order' : '';
    return `<article class="cr-ticket" data-ticket="${ticket.id}" data-state="${ticket.state}" aria-label="${ticket.name}">
      <button class="cr-guest" data-cook-customer="${ticket.id}" aria-label="Serve ${ticket.name}">
        <span class="cr-portrait" data-name="${ticket.name}"></span>
        ${badge ? foodArt(badge) : ''}<span data-mood></span>
      </button>
      <div class="cr-bubble" data-selected="${ticket.id === eng.selectedCustomerId}">
        <div class="cr-lines">${ticket.jobs.map(j => `<button data-cr-line="${j.id}" aria-label="${j.recipe.name}"
          aria-pressed="${eng.selectedJobId === j.id}" ${j.served ? 'disabled' : ''}>
          ${renderDishArt(j.recipe.id)}<b>${j.served || j.state === 'held' ? '✓' : '×1'}</b></button>`).join('')}</div>
        <button class="cr-patience" data-cook-customer="${ticket.id}">
          <span>${ticket.modifier || (ticket.state === 'ready' ? 'Serve' : ticket.name)}</span>
          <small data-cr-percent="${ticket.id}"></small>
          <progress data-cook-patience="${ticket.id}" max="${ticket.maxPatience}"></progress>
        </button>
      </div></article>`;
  }).join('');
}

function position(eng: CookingEngine, station: StationId, index: number, job?: CookingJob) {
  const plate = station === 'serving_counter';
  if (!job) return `<button class="cr-position" data-cr-station="${station}" data-slot="${index}"
    aria-label="${stationName(station)} ${index + 1}" ${plate ? 'disabled' : ''}>
    </button>`;
  return `<button class="cr-position cr-job" data-cr-job="${job.id}" data-state="${job.state}"
    aria-label="${job.recipe.name} · ${job.interaction || job.state}" aria-pressed="${eng.selectedJobId === job.id}">
    ${jobArt(job)}${job.interaction ? foodArt(job.interaction) : ''}
    <b data-cr-clock="${job.id}"></b><progress data-cr-time="${job.id}" max="1"></progress></button>`;
}

function equipment(eng: CookingEngine) {
  const jobs = eng.jobs;
  const draft = eng.job;
  const active = eng.stations;
  const machine = (id: StationId) => {
    const plate = id === 'serving_counter';
    const target = eng.job;
    const highlight = target && target.recipe.steps[target.stage].station === id &&
      (target.state === 'prepared' || target.state === 'raw');
    const count = eng.capacity(id);
    const custom = ['griddle','coffee_machine','oven','juice_machine','prep_board'].includes(id);
    const onBoard = id === 'prep_board' && draft && ['raw','prepared'].includes(draft.state) &&
      (draft.picked.length || draft.stage) && !jobs.some(j => j.slot !== undefined && j.recipe.steps[j.stage].station === id);
    const parts = onBoard && draft ? draft.picked.map(renderIngredientArt).join('') : '';
    return `<div class="cr-machine" title="${stationName(id)}" data-machine="${id}" data-highlight="${!!highlight}" data-cook-drop>
      <div class="cr-body">
      ${plate ? '' : custom ? '<span class="cr-appliance"></span>' : foodArt(STATIONS[id].asset)}
      ${onBoard && draft ? `<div class="cr-board-food">${draft.stage ? foodArt(draft.recipe.steps[draft.stage - 1].readyAsset) : ''}${parts}</div>` : ''}
      ${onBoard && draft && draft.prep.length && !eng.needed.length ? `<button class="cr-cut" data-cr-draft="${draft.id}">${draft.prep[0]}</button>` : ''}
      <div class="cr-slots" data-count="${count}">${Array.from({ length: count }, (_, i) => {
        const job = jobs.find(j => plate ? j.plate === i : j.slot === i && j.recipe.steps[j.stage].station === id);
        return position(eng, id, i, job);
      }).join('')}</div></div></div>`;
  };
  const order: StationId[] = ['fryer', 'stove', 'wok', 'grill', 'griddle', 'oven', 'warmer',
    'coffee_machine', 'juice_machine', 'blender', 'mocktail_station', 'soda_dispenser'];
  const row = order.filter(id => active.includes(id));
  const bowls = eng.ingredientIds.filter(id => id !== 'ice' && !['bread', 'bun', 'pizza_dough', 'tortilla'].includes(id)).slice(0, 4);
  return `<section class="cr-back-line" data-units="${row.length}">
    ${row.map(id => id === 'warmer' ?
      `<button class="cr-machine cr-hold" data-action="cr-warm" aria-label="Warmer" title="Warmer">${foodArt('warmer')}</button>` :
      machine(id)).join('')}
    </section>
    <section class="cr-prep-island">
      ${machine('serving_counter')}${machine('prep_board')}
      <div class="cr-bowls">${bowls.map(id => `<button data-action="cr-bowl" data-cr-bowl="${id}"
        aria-label="${getIngredient(id).name}" title="${getIngredient(id).name}">${renderIngredientArt(id)}</button>`).join('')}</div>
    </section>`;
}

// Each ingredient has one permanent bin. Empty bins disappear between services.
const ingredientBins: [string, string[]][] = [
  ['Bread & bases', ['bun', 'bread', 'flour', 'pancake_batter', 'pizza_dough', 'tortilla', 'nacho_chips', 'rice_raw', 'pasta_raw', 'noodles_raw']],
  ['Protein', ['patty', 'patty_raw', 'veg_sausage', 'paneer', 'paneer_marinated']],
  ['Vegetables', ['tomato', 'onion', 'lettuce', 'garlic', 'bell_pepper_green', 'bell_pepper_red', 'mushroom', 'carrot', 'peas', 'corn', 'cabbage', 'mint', 'vegetables_chopped', 'onion_battered']],
  ['Dairy & toppings', ['milk', 'butter', 'cheese', 'mozzarella_grated', 'yogurt', 'ice_cream', 'chocolate', 'maple_syrup', 'strawberry_syrup', 'sauce', 'tomato_puree']],
  ['Fruit', ['strawberry', 'banana', 'apple', 'orange', 'mango', 'lime']],
  ['Drinks', ['water', 'ice', 'tea_leaves', 'coffee_beans', 'cocoa', 'soda_syrup']],
  ['Others', []],
];

function ingredientRail(eng: CookingEngine) {
  const needed = eng.needed;
  const remaining = new Set(eng.ingredientIds);
  return ingredientBins.map(([title, ids]) => {
    const items = ids.length ? ids.filter(id => remaining.delete(id)) : [...remaining];
    if (!items.length) return '';
    return `<section class="cr-bin" aria-label="${title}"><strong>${title}</strong>
      <div class="cr-bin-food">${items.map(id => {
        const count = needed.filter(i => i === id).length;
        const name = getIngredient(id).name;
        return `<button draggable="true" data-cook-ing="${id}" title="${name}" aria-label="${name}" data-needed="${!!count}">
          ${id === 'ice' ? foodArt(STATIONS.ice_dispenser.asset) : ''}${renderIngredientArt(id)}${count ? '<b>×' + count + '</b>' : ''}</button>`;
      }).join('')}</div></section>`;
  }).join('');
}

function drafts(eng: CookingEngine) {
  const pending = eng.jobs.filter(j => !j.served && (j.state === 'raw' || j.state === 'prepared') &&
    (j.ticket === null || j.picked.length || j.stage));
  return pending.map(j => {
    const action = j.state === 'prepared' ? stationName(j.recipe.steps[j.stage].station) :
      j.picked.length === j.required.length ? j.prep[0] : j.picked.length + '/' + j.required.length;
    return `<button data-cr-draft="${j.id}" aria-label="${j.recipe.name} · ${action}" aria-pressed="${eng.selectedJobId === j.id}">
      ${renderDishArt(j.recipe.id)}<span>${action}</span></button>`;
  }).join('');
}

function guide(id: string) {
  return `<aside class="cr-guide"><button data-action="cr-hide" aria-label="Close guide">×</button>
    <strong>${getRecipe(id).name}</strong>
    ${components(id).map(part => `<div>${[...new Set(part.ingredients)].map(ing =>
      getIngredient(ing).name + ' ×' + part.ingredients.filter(i => i === ing).length).join(' · ')}
      ${part.steps.map(step => `<span>${stationName(step.station)} ${foodArt(step.preparedAsset)} → ${foodArt(step.readyAsset)}
      ${step.burntAsset ? foodArt(step.burntAsset) : ''}</span>`).join('')}</div>`).join('')}</aside>`;
}

export function renderCookingCounter(eng: CookingEngine, guideId = '', showMenu = false) {
  return `<div class="cr-tickets">${guests(eng)}</div>
    <div class="cr-work cr-kitchen"><div class="cr-machines">${equipment(eng)}</div></div>
    <div class="cr-supplies cr-pantry">
      <div class="cr-tools cr-recipe-tools">
        <button data-action="cr-menu" aria-label="Shift menu" aria-expanded="${showMenu}">${foodArt('recipe-book')}<span>Recipes</span></button>
      </div>
      <div class="cr-tray" data-scroll>${ingredientRail(eng)}</div>
      <div class="cr-tools cr-clean-tools">
        <button data-action="cook-clear" aria-label="Clear draft">${foodArt('clear-prep-board')}<span>Clear</span></button>
        <button data-action="cr-discard" aria-label="Discard selected item">${foodArt('discard')}<span>Discard</span></button>
      </div>
      <div class="cr-tools cr-boosts">
      ${POWERUPS.filter(p => eng.charges.has(p.id)).map(p =>
        `<button class="cr-power" data-cr-power="${p.id}" aria-label="${label(p.id)}" title="${label(p.id)}" ${eng.charges.get(p.id) ? '' : 'disabled'}>
          ${foodArt(p.id)}<progress data-cr-effect="${p.id}" max="${p.duration ?? 1}" hidden></progress></button>`).join('')}
    </div></div>
    ${showMenu || guideId ? `<div class="cr-footer">
      <button data-cr-page="-1" aria-label="Previous recipes">‹</button>
      <div class="cr-menu" data-scroll>${guideId ? guide(guideId) : ''}${drafts(eng)}${eng.availableRecipeIds.map(id =>
        `<button data-cr-recipe="${id}" title="${getRecipe(id).name}" aria-label="${getRecipe(id).name}" aria-pressed="${eng.job?.recipe.id === id}">${renderDishArt(id)}<span>${getRecipe(id).name}</span></button>`).join('')}</div>
      <button data-cr-page="1" aria-label="More recipes">›</button>
    </div>` : ''}`;
}
