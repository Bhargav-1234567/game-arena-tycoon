import { COOKING_INGREDIENTS, getIngredient, getRecipe } from './catalog.ts';
import type { CookingEngine } from './CookingEngine.ts';
import { renderCustomerSvg, renderDishArt, renderIngredientArt } from './art.ts';

export function renderCookingCounter(engine: CookingEngine): string {
  const outside = engine.status !== 'playing';
  const selected = engine.customers.find((customer) => customer.id === engine.selectedCustomerId);
  const waiting = selected?.state === 'waiting' ? selected : undefined;
  const prepared = new Set(engine.selectedIngredients);
  const available = new Set(engine.level.recipes.flatMap((id) => getRecipe(id).ingredients));
  const stations = COOKING_INGREDIENTS.filter(({ id }) => available.has(id));
  const cooking = engine.customers.filter((customer) => customer.state === 'cooking');
  const ready = engine.customers.filter((customer) => customer.state === 'ready');
  return `<section class="cook-dining-room" aria-label="Customer orders">
    <div class="cook-cafe-windows" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="cook-cafe-lights" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="cook-cafe-booths" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="cook-tickets">
    ${engine.customers.map((customer) => {
      const order = getRecipe(customer.recipeId);
      const active = customer.id === selected?.id;
      const state = customer.state;
      return `<article class="cook-ticket ${active ? 'cook-ticket-selected' : ''} cook-ticket-${state}">
        <div class="cook-order-bubble">
          <div class="cook-ticket-top">${renderDishArt(order.id)}<strong>${order.name}</strong></div>
          ${state === 'waiting' ? `<div class="cook-ticket-ingredients" aria-label="Ingredients for ${order.name}">
            ${order.ingredients.map((id) => `<span class="${active && prepared.has(id) ? 'cook-ticket-ingredient-picked' : ''}" title="${getIngredient(id).name}">${renderIngredientArt(id)}</span>`).join('')}
          </div>` : ''}
          <progress data-cook-patience="${customer.id}" value="${customer.patience}" max="${customer.maxPatience}" aria-label="${customer.name}'s patience"></progress>
          ${state === 'cooking' ? `<progress data-cook-prep="${customer.id}" value="${customer.prepTotal - customer.prepRemaining}" max="${customer.prepTotal}" aria-label="Cooking progress for ${order.name}"></progress>` : ''}
          ${state === 'ready' ? `<button class="workshop-primary cook-serve-button" data-cook-serve="${customer.id}" ${outside ? 'disabled' : ''}>Serve ${order.name}</button>`
            : state === 'waiting' ? `<button class="workshop-secondary" data-cook-customer="${customer.id}" aria-pressed="${active}" ${outside ? 'disabled' : ''}>${active ? 'On prep board' : 'Select order'}</button>` : '<small>Cooking</small>'}
        </div>
        <div class="cook-cafe-customer">${renderCustomerSvg(customer.id, state === 'ready' ? 'ready' : 'waiting')}<span>${customer.name}</span></div>
      </article>`;
    }).join('') || '<p class="cook-empty-queue">The next guest is on the way.</p>'}
    </div>
  </section>
  <div class="cook-counter-deck"><section class="cook-worktop" aria-label="Cooking controls">
    <div class="cook-ingredient-tray" aria-label="Ingredient rack">${stations.map(({ id, name }) =>
      `<button class="cook-ingredient" data-cook-ing="${id}" aria-pressed="${prepared.has(id)}" ${outside || !waiting ? 'disabled' : ''}>${renderIngredientArt(id)}<span>${name}</span></button>`).join('')}</div>
    <div class="cook-prep-counter" aria-label="Prep board">
      <div class="cook-prep-surface ${prepared.size ? 'cook-prep-surface-filled' : ''}">
        ${Array.from(prepared).map((id) => `<span class="cook-prep-item" data-cook-prepared="${id}" role="img" aria-label="${getIngredient(id).name}">${renderIngredientArt(id)}</span>`).join('')}
      </div>
    </div>
    <div class="cook-appliance ${cooking.length ? 'cook-burner-active' : ''}">
      <div class="cook-pan" aria-hidden="true">${cooking.length ? `${renderDishArt(cooking[0].recipeId)}<span class="cook-pan-steam"><i></i><i></i><i></i></span>` : ''}</div>
      <button class="workshop-primary" data-action="cook-start" ${outside || !waiting || !prepared.size ? 'disabled' : ''}>Cook order</button>
    </div>
    <div class="cook-pass-station ${ready.length ? 'cook-pass-ready' : ''}">
      <div class="cook-pass-plate" aria-hidden="true">${ready.length ? renderDishArt(ready[0].recipeId) : ''}</div>
      <button class="workshop-primary" data-action="cook-pass" ${outside || !ready.length ? 'disabled' : ''}>Serve${ready.length > 1 ? ` · ${ready.length}` : ''}</button>
      <button class="workshop-secondary cook-trash-button" data-action="cook-clear" ${outside || !prepared.size ? 'disabled' : ''}>Clear board</button>
    </div>
  </section></div>`;
}
