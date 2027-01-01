# Alex reaction artwork

[Training plan](README.md)

**Runtime artwork** - All 22 reactions are available under `public/assets/training/`. The original brief follows. Sixteen of the supplied portraits were enlarged from a contact sheet and may have softer edges.

## Keep Alex recognizable

Use one friendly arcade manager with the same face, hair, skin tone, proportions and outfit throughout. Suggested signature outfit: navy jacket, teal shirt and gold star pin. Match the colorful, simple shapes of the game. Approve the welcome, sweating and disgusted sketches together before producing the full set.

- Draw a chest-up portrait on a transparent square, facing slightly toward the dialogue. Keep eyes and shoulders aligned between images. Leave 8% clear around the silhouette, including props.
- Suggested master: 1024 × 1024 transparent PNG, sRGB. Provide a layered source if available. Use the filenames below. Keep text, dialogue boxes, backgrounds, logos and arrows out of the art.
- Check readability at 72 and 96 pixels over both dark and light panels. Use brow, eye and mouth shapes to convey emotion even when a prop is hidden. Keep the disgust directed at the mess and never at a player.
- Runtime proposal: export 256 × 256 transparent WebP, load only the active portrait, reuse the same dialogue panel and fall back to text if an image is missing. Do not mirror lettering or directional instructions.
- The lesson image key is the filename without the alex- prefix and extension. Core images have no required substitute. Use the listed substitute until an optional portrait exists.

## Production checklist

### Core set

| Ready | File | Expression and pose | Moment | Lessons | Substitute |
|---|---|---|---|---|---|
| [ ] | `alex-welcome.png` | **Welcoming**. Open smile, lifted brows, one small wave. | First meeting and reopening Help | [1](01-movement.md) | Core |
| [ ] | `alex-guide.png` | **Guiding**. Calm smile, eyes and index finger pointing toward the text. | Movement, buttons, routes and doors | [1](01-movement.md), [2](02-reception.md), [3](03-collection.md), [4](04-purchasing.md), [5](05-vip.md), [6](06-upgrades.md), [7](07-popularity.md), [8](08-utilities.md), [9](09-maintenance.md), [10](10-alerts.md), [11](11-expansion.md), [12](12-employees.md), [14](14-game-lab.md), [15](15-tournament.md) | Core |
| [ ] | `alex-happy.png` | **Happy**. Relaxed eyes, broad closed smile, thumbs up. | Everyday success and resolved problems | [2](02-reception.md), [3](03-collection.md), [6](06-upgrades.md), [9](09-maintenance.md), [12](12-employees.md) | Core |
| [ ] | `alex-excited.png` | **Excited**. Wide eyes, open grin, raised fist. | First purchase, unlock and rare reward | [4](04-purchasing.md), [11](11-expansion.md), [14](14-game-lab.md), [15](15-tournament.md) | Core |
| [ ] | `alex-cash.png` | **Getting paid**. Delighted grin, one fan of green bills at chest height. | Cash stacks and income | [3](03-collection.md), [4](04-purchasing.md), [5](05-vip.md), [16](16-reports.md) | Core |
| [ ] | `alex-thinking.png` | **Thinking**. One raised brow, hand on chin, eyes slightly up. | Comparisons, choices and strategy | [2](02-reception.md), [4](04-purchasing.md), [6](06-upgrades.md), [7](07-popularity.md), [11](11-expansion.md), [12](12-employees.md), [13](13-office.md), [14](14-game-lab.md), [15](15-tournament.md), [16](16-reports.md) | Core |
| [ ] | `alex-alert.png` | **Alert**. Raised brows, wide eyes, small open mouth, palm up to stop. | Urgent faults and outages | [8](08-utilities.md), [10](10-alerts.md) | Core |
| [ ] | `alex-worried.png` | **Concerned**. Brows pinched upward, small frown, no panic. | Waiting guests, warnings and losses | [7](07-popularity.md), [10](10-alerts.md), [16](16-reports.md) | Core |
| [ ] | `alex-sweating.png` | **Overheating**. Flushed cheeks, several large sweat drops, hand fanning face. | Cooling lessons and overheating | [8](08-utilities.md) | Core |
| [ ] | `alex-disgusted.png` | **Disgusted**. Wrinkled nose, squint, fingers pinching nose, slight lean away. | Garbage and spills | [9](09-maintenance.md) | Core |
| [ ] | `alex-proud.png` | **Proud**. Chin up, confident smile, arms folded. | Popularity, milestones and team success | [5](05-vip.md), [7](07-popularity.md), [11](11-expansion.md), [14](14-game-lab.md), [16](16-reports.md) | Core |
| [ ] | `alex-celebrate.png` | **Celebrating**. Eyes squeezed shut, joyful grin, both fists raised. | Tutorial completion and tournament victory | [15](15-tournament.md) | Core |

### Optional variations

| Ready | File | Expression and pose | Moment | Lessons | Substitute |
|---|---|---|---|---|---|
| [ ] | `alex-vip.png` | **VIP welcome**. Respectful smile, slight bow, hand over heart, small gold lapel pin. | VIP visits and VIP seating | [5](05-vip.md) | welcome |
| [ ] | `alex-thirsty.png` | **Thirsty**. Dry lips, tired eyes, nearly empty water glass. | Low water supply | [8](08-utilities.md) | worried |
| [ ] | `alex-repair.png` | **Ready to repair**. Focused eyes, sleeves rolled, small wrench by shoulder. | Equipment breakdowns | [9](09-maintenance.md) | guide |
| [ ] | `alex-restock.png` | **Restocking**. Determined smile, open carton with a snack and a drink. | Refills and stock levels | [8](08-utilities.md), [9](09-maintenance.md) | guide |
| [ ] | `alex-manager.png` | **Team leader**. Attentive smile, clipboard and pen. | Hiring, office and staff performance | [12](12-employees.md), [13](13-office.md), [15](15-tournament.md) | proud |
| [ ] | `alex-promote.png` | **Promoting**. Energetic eyes, mouth calling out beside a megaphone. | Advertising campaigns | [13](13-office.md) | excited |
| [ ] | `alex-gamer.png` | **Gaming**. Focused smile, headset and gamepad held high. | Game Lab, hardware and games | [14](14-game-lab.md) | excited |
| [ ] | `alex-host.png` | **Tournament host**. Animated announcer smile, handheld microphone. | Tournament planning, live show and commentary | [15](15-tournament.md) | guide |
| [ ] | `alex-analyst.png` | **Reviewing results**. Reading glasses, looking at a small report with a simple chart. | Daily reports and profitability | [13](13-office.md), [15](15-tournament.md), [16](16-reports.md) | thinking |
| [ ] | `alex-relieved.png` | **Relieved**. Soft eyes, shoulders down, wiping brow with back of hand. | Recovery after a serious warning | [10](10-alerts.md) | happy |

## Delivery review

- [ ] Confirm all filenames, transparency and consistent crop.
- [ ] Check happy, excited and celebrating remain distinct at small sizes.
- [ ] Check warning, critical alert and cooling are distinguishable without relying on color.
- [ ] Record author, source and usage rights before adding assets to the game.
