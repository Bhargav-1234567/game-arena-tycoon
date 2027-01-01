# Gaming Zone Tycoon — Store and premium economy

**In-game store implemented. Live payments and rewarded ads disabled pending configuration.**

### Current tuning and verification

- `src/data/PremiumStore.ts` defines chest prices, odds, coupons, login payouts, the replay cap and the remaining-cost calculation. Cash and diamond rolls use independent uniform integer draws within the ranges below. Each eligible item in the drawn tier has equal probability. Legendary game and spare counters are independent.
- Daily rewards advance on claim. Missed days do not erase progress. The cycle pays 3, 4, 5, 6, 7, 8 and 10 diamonds. Claims and the five-diamond replay allowance reset at midnight UTC using device time.
- Balance estimate without ads, pass rewards or chest spending — seven claims average 6.14 diamonds per day. Five rewarded replays and four first clears bring this to 31.14 per day while new puzzles remain. After all first clears, login and replays alone average 11.14. The 30–50 target still needs measured player data.
- Instant upgrades apply directly to the chosen owned item. Price equals full diamond price times remaining cash cost divided by total upgrade cash cost, rounded up. The initial purchase is excluded. An entire PC covers its eight station components. Game Lab inventory stays separate. Arena equipment prices scale with base cost within the listed range.
- Hall rental supplies a basic non-upgradable arena for one event, then expires after the event and exit. The International coupon is consumed only when skipping a locked rank. Normal booking expenses and other eligibility rules apply.
- Store purchases and grants persist with the affected game state. Test reloads and rollback with `tests/unit/premium-store.test.ts`. Verify landscape layout and touch controls manually.
- Real-money cards and ad offers are previews. No Ads stays hidden while there are no forced ads. The starter bundle preview assumes an Epic game chest. First-purchase bonuses remain off. Optional cosmetic products still need an asset and pricing plan.

This proposal covers rewarded ads, diamond spending and direct purchases. All prices, odds, rewards and limits are starting values for review and economy testing. $ means in-game cash, 💎 means diamonds and ₹ means Indian rupees.

## 1. Store tabs

| Tab | What players can find |
|---|---|
| Games | Existing PC games and individual licenses |
| Chests | Random game and spare-part rewards |
| Coupons | Consumable benefits, rentals and selection coupons |
| Upgrades | Instant equipment upgrades |
| Diamonds | Diamond packs purchased with real money |
| Premium | No Ads, Premium Game Pass and bundles |
| Free Rewards | Daily rewards and optional rewarded ads |

These tabs group the features for review. The player-facing layout, artwork and navigation will follow the owner's design proposal.

## 2. Consumable coupons

| Coupon | Benefit per use | 💎 |
|---|---|---:|
| VIP Arrival | Guarantee one actual VIP arrival | 15 |
| International Tournament | Host one international tournament without meeting the rank requirement | 250 |
| Tournament Lobby Rent | Access the tournament hall for one event | 100 |
| Flyers | Run one free flyer campaign | 5 |
| Newspaper | Run one free newspaper campaign | 10 |
| Web Ads | Run one free web campaign | 20 |
| TV Ads | Run one free TV campaign | 40 |
| Infinite Health | Unlimited Game Lab lives for 30 minutes | 30 |
| Game Rent | Rent one compatible game for 30 minutes | 15 |
| Spare Rent | Rent one spare part for 30 minutes | 10 |
| Health Refill | Restore all Game Lab lives | 10 |

The four campaigns advertise the player's lounge inside the game. Tournament coupons retain normal event expenses unless a coupon explicitly covers a cost. The existing prize coupon covers the winner's prize for one match. Rank access and hall rental are separate benefits.

## 3. Game and spare chests

Each opening grants one game license or one spare part according to the chest type, **plus both cash and diamonds**. Each license or part serves one PC. Duplicates are useful on additional PCs. Keep the rewards obtainable through regular gameplay.

| Chest | Game price (💎) | Spare price (💎) | Guaranteed cash range | Guaranteed diamond range |
|---|---:|---:|---:|---:|
| Rare | 40 | 30 | $250–$750 | 1–3 |
| Epic | 100 | 75 | $1,000–$3,000 | 3–8 |
| Legendary | 220 | 150 | $3,000–$8,000 | 8–15 |

### Base odds for the main item

| Item tier | Rare | Epic | Legendary |
|---|---:|---:|---:|
| Tier 1 | 35% | 0% | 0% |
| Tier 2 | 35% | 20% | 0% |
| Tier 3 | 22% | 45% | 15% |
| Tier 4 | 7% | 30% | 50% |
| Tier 5 | 1% | 5% | 35% |
| **Total** | **100%** | **100%** | **100%** |

Show the odds before purchase and opening. Guarantee a Tier 5 item within five Legendary openings. After four consecutive misses, the fifth opening has a 100% Tier 5 chance. Show when this guarantee applies. Decide whether game and spare chests share a counter before implementation.

## 4. Selection coupons

Players choose one specific item from the eligible tier.

| Coupon | Eligible tier | Game (💎) | Spare (💎) |
|---|---|---:|---:|
| Rare | 3 | 80 | 60 |
| Epic | 4 | 180 | 125 |
| Legendary | 5 | 400 | 250 |

## 5. Max-level upgrades

Each coupon takes one owned item to its maximum level. The entire PC station option covers one station. Reduce the price for prior upgrades based on the remaining upgrade cost. Confirm the discount formula and station inclusions before implementation.

| Equipment | Full price (💎) |
|---|---:|
| Keyboard or mouse | 15 |
| Headphones or speakers | 25 |
| Chair | 35 |
| Desk | 40 |
| Monitor | 50 |
| PC | 100 |
| Entire PC station | 250 |
| Reception counter | 60 |
| Sofa | 40 |
| Vending machine | 75 |
| Arcade machine | 90 |
| Pool table or air hockey | 100 |
| Racing simulator | 125 |
| Console station | 150 |
| Streaming station | 180 |
| VR system | 200 |
| AC | 75 |
| Generator | 150 |
| Water tank | 100 |
| Manager office item | 50 |
| Tournament equipment | 100–250 per item |

## 6. Real-money purchases in India

| Product | Contents | Price |
|---|---|---:|
| Starter diamond pack | 100 💎 | ₹49 |
| Small diamond pack | 250 💎 | ₹99 |
| Medium diamond pack | 600 💎 | ₹199 |
| Large diamond pack | 1,800 💎 | ₹499 |
| No Ads | Permanently remove forced ads | ₹199 |
| Premium Game Pass | Unlock the premium reward track | ₹249 |
| Starter Bundle | 200 💎, one Epic chest and one VIP coupon | ₹99 |

Offer No Ads only if the game includes forced ads. Keep optional rewarded ads available to owners. Preserve Premium Pass access for everyone who already unlocked it.

## 7. Optional rewarded ads

| Reward | Benefit per completed ad | Daily limit |
|---|---|---:|
| Free diamonds | 5 💎 | 5 |
| Free Rare chest | One chest | 1 |
| Restore health | One Game Lab life | 5 |
| Double offline earnings | 2× offline earnings | 2 |
| VIP invitation | One VIP arrival | 2 |
| Free repair | Repair one item | 3 |
| Double session earnings | 2× session earnings for 5 minutes | 3 |

## 8. Additional suggestions

- **Daily login rewards** — Use a seven-day reward cycle.
- **Coupon inventory** — Let players save coupons and activate them when needed.
- **Premium cosmetics** — Offer carpets, character outfits, PC skins and neon themes.
- **Equipment skins** — Keep visual customization independent of equipment stats.
- **Monthly diamond membership** — ₹149 for 15 diamonds each day for 30 days, up to 450 diamonds.
- **First-purchase bonus** — Double the diamonds on the first eligible purchase.

## 9. Economy changes and balance target

New players currently start with 25 diamonds. The existing Game Lab Pass already supports health refills, unlimited health, tournament prizes, internal PC component upgrades, VIP invitations, game rentals and VR upgrades. Reuse those systems and preserve previously earned benefits.

| Current behavior | Proposed change |
|---|---|
| Every puzzle win pays 5 diamonds, including replays | Award 5 on the first clear and 1 per replay win, with a daily replay reward cap |
| Premium Game Lab Pass costs 250 diamonds | Offer the premium track for ₹249 and retain existing owners' access |
| VIP invitation doubles the next paying guest's bill | Trigger an actual VIP arrival |

Target **30–50 free diamonds per active day on average** across ads, minigames, chest bonuses and other free rewards. Five diamond ads alone pay 25 diamonds. Test the combined payout before setting the replay cap.

## 10. Original proposal checklist

- [ ] Review the owner's store design and agree on the mobile layout.
- [ ] Approve prices, coupon effects, upgrade discounts and tournament access rules.
- [ ] Confirm chest odds, guarantee counters, bonus distributions and which chest types the free reward and Starter Bundle grant.
- [ ] Confirm daily limits, replay cap, membership terms and first-purchase eligibility.
- [ ] Decide whether forced ads will exist and whether to offer No Ads.
- [ ] Approve the Premium Pass transition and treatment of existing coupons.
- [ ] Approve implementation.
