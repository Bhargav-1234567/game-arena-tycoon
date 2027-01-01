# Gaming Zone Tycoon UI Theme Guide

The Store is the visual reference for new screens and popups. Its color values and layout come from [arcade-store.css](../src/styles/arcade-store.css), and its header, rail, cards and controls come from [ArcadeStore.ts](../src/ui/ArcadeStore.ts). This guide defines new UI work. Existing CSS stays in place when adding a new feature.

## Theme chart

| Role | Store reference | Use |
| --- | --- | --- |
| Backdrop | `#070e25` | Full-screen layer behind the modal |
| Main surface | `#081a3a → #060d23`, with a `#1e245d` radial accent | Modal shell and main content area |
| Navigation rail | `#142953 → #0b1834`, border `#305a9a` | Left rail for sections and tabs |
| Title badge | `#7926de → #351075` | Screen title with bold italic text |
| Card surface | `#242775 → #111a3e → #0a1430`, border `#ac7aff` | Item tiles, previews and content panels |
| Artwork backing | `#06132d` | Image well when an asset has transparent edges |
| Text | `#f5f8ff` primary, `#deebff` secondary, `#abecff` section headings | Labels, descriptions and section titles |
| Secondary controls | `#1d366a → #0c1b3c`, border `#365b99` | Navigation, Back, Close and neutral actions |
| Selected control | `#9c45ff → #5314cc → #361182`, border `#99f6ff` | Active tab, section or filter |
| Primary action | `#fff3a2 → #ffd417 → #ffad05`, border `#ffe788`, text `#351803` | Buy, upgrade and other main commitment actions |
| Apply or redeem | `#9afbe8 → #2bd1be`, border `#a8fff3`, text `#062840` | Apply an item or redeem an owned reward |
| Disabled control | `#25385c`, border `#475d84`, text `#c7d7f2` | Unavailable action with a readable label |
| Form field | `#10254b`, border `#549adb`, text `#f5fbff` | Store dropdown and the reference for new text fields |
| Focus | `#35d8ff` | Keyboard focus ring |
| Cash, popularity, diamonds | `#39dc8e`, `#f1a51a`, `#cd50ff` | Currency and popularity pill borders |
| Rare, Epic, Legendary | `#50ccff`, `#ac7aff`, `#ffd459` | Rarity card borders |
| Success notice | `#0a3246` surface, `#5af4cf` border, `#9bffe7` text | Claim or action completed |
| Warning | `#ffc83d` accent on `#0b142c` | Requires attention |
| Error | `#72213c` alert surface, `#f5f8ff` text | Error or blocked action with an explanation |

Gradients are listed from the first stop to the last. Use the current Store rule for its exact angle and stop percentages. For simple controls and small panels, use the related solid surface and border. Reserve gold for the main action and use text or an icon alongside colors that communicate state.

## Layout

- Put the title, navigation controls and essential status in the header. Keep Back or Close reachable when content scrolls.
- Use the Store's two-column structure for screens with sections. Start near a 17% left rail and let the content take the remaining width. Give the rail enough space for readable labels. A quick confirmation can use one content column.
- Use a card grid for catalogs and a list with a details pane where item selection needs more information. In a details pane, keep the current item and primary action easy to find while longer text scrolls.
- Use flexible tracks such as `minmax(0, 1fr)`, safe-area padding and `100dvh` sizing. Let the rail and content scroll inside the shell when necessary. In portrait, put the rail above the content when there is insufficient horizontal space.
- Start with the Store gap of `clamp(6px, 1vw, 18px)`. Use rounded controls near 9–12px and slightly larger radii for panels. Keep labels readable and art proportional. Let headers and form rows wrap when widths are constrained.
- Keep focus, selected borders and labels visible in a layout-only pass. Add decorative glow or shadow only when the task calls for it.

## Common styles and controls

Use `.game-close-btn` for icon-only Close controls on every menu, dialog, and popup. Keep the Management-style red 44px button with a white ✕, an accessible name, and the component's existing close action.

| Utility class | Expected styling and behavior |
| --- | --- |
| `.gzt-ui-panel` | Dark modal surface with the Store border and comfortable padding. Keep overflow within the intended scrolling region. |
| `.gzt-ui-card` | Raised navy card with a violet border. Use rarity colors for items that have a rarity. |
| `.gzt-ui-button` | Blue base control, rounded corners, inherited type, readable label and a 44px target for touch actions. Keep icon-only controls at least 44px wide and give them an accessible name. |
| `.gzt-ui-button--primary` | Gold commitment action. Use the dark text from the chart. |
| `.gzt-ui-button--apply` | Aqua action for using an owned item or redeeming a reward. |
| `.gzt-ui-button--danger` | Use the Store error surface and light text for destructive actions. Include a specific action label. |
| `.gzt-ui-input`, `.gzt-ui-select`, `.gzt-ui-textarea` | Use the form field colors, a visible label, inherited typography and a clear focus ring. Allow full-width fields to shrink within a grid. Use `color-scheme: dark` for native selects and preserve their dropdown arrow. |
| `.gzt-ui-choice` | Use a native checkbox or radio with a visible label and an enlarged clickable area. Apply the selected or aqua color to the checked state. |
| `.gzt-ui-range` | Style the slider with the Store gold accent. Show the current value and provide a usable touch area. |
| `.gzt-ui-meter` | Use a native `progress` element with `value` and `max` when the feature already calls for a visible meter. The Store XP reference uses a `#324264` track and `#fff69a → #ffc51a → #ff9300` fill. |
| `.gzt-ui-notice` | Use the success, warning or error colors with text that explains the state. Keep validation feedback close to the affected control. |

These names are conventions for future utilities. Check for an existing equivalent before creating one. Use `:focus-visible` for the cyan focus ring, `:disabled` for unavailable native controls and `aria-pressed` for toggle buttons. Keep native semantics, label associations and keyboard behavior. Preserve `[hidden]` behavior when a component uses grid or flex.

## Writing CSS

1. Start with a named component class such as `.inventory-details-model`. Scope rules to that component or use a deliberate shared utility class. Use classes for styling hooks and reserve IDs for relationships and existing code contracts. State selectors may extend a class.
2. Put styling in a stylesheet. Do not add inline `style` attributes, `element.style` assignments or HTML style tags for new UI. Use classes for variants and visual states. Use native element attributes for values when available.
3. Reuse existing CSS variables in scope. Where a new component needs the Store palette and has no shared theme tokens in scope, define component-scoped custom properties named by purpose. Keep palette values together and reference them with `var()` from the rest of the file.
4. Name new stylesheets after the component, such as `InventoryDialog.css`, `TrainingCenter.css` or `ManagerOfficeDialog.css`. Prefer the applicable directory's existing naming convention. Import the new file from the feature entry point or the established style entry point. Keep new upgrade-dialog rules in the agreed `UpgradModels.css` when the task targets that shared stylesheet.
5. Put tokens and shared layout first, followed by component sections, states and responsive adjustments. Add valid CSS section comments such as `/* Inventory toolbar */` and `/* Mobile landscape */`. Use two-space indentation and group related declarations.
6. For new CSS, leave existing stylesheet rules and selectors untouched. Add the new rules to a component stylesheet or to a dedicated new section of the agreed stylesheet. Scope overrides to the new component so they do not restyle existing screens. Change existing rules only when the user explicitly asks to fix or revise them.
7. Review desktop and mobile landscape separately. Check short landscape heights, safe areas, long labels, empty and populated states, disabled controls, dropdowns and scroll access to the final action. Follow the repository's testing guidance for browser verification.

```css
/* Example — inventory dialog tokens and controls */
.inventory-details-model {
  --inventory-field: #10254b;
  --inventory-field-border: #549adb;
  --inventory-field-text: #f5fbff;
  --inventory-focus: #35d8ff;
}

.inventory-details-model .gzt-ui-select {
  min-width: 0;
  min-height: 44px;
  padding: 6px 8px;
  border: 1px solid var(--inventory-field-border);
  border-radius: 9px;
  background: var(--inventory-field);
  color: var(--inventory-field-text);
  color-scheme: dark;
  font: inherit;
}

.inventory-details-model .gzt-ui-select:focus-visible {
  outline: 3px solid var(--inventory-focus);
  outline-offset: -3px;
}
```
