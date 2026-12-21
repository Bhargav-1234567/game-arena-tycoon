# Game library progression

Game Lab wins earn individual parts. Each owned component belongs to at most one PC, and each game license belongs to at most one PC. Hardware compatibility continues to use the lowest of the six internal component tiers.

## First five wins

The first five wins across Game Lab share one saved hardware reward limit. Replays count. Each win grants one random inventory component in the same transaction as the win. Existing Game Pass XP, spare credits, coupons, tracks and rewards are unchanged.

Raw tier probabilities are 60%, 25%, 11%, 3.5%, and 0.5%. The maximum eligible tier follows progression at pass levels 0, 10, 20, 34, and 46. Rolls above the eligible tier become the highest eligible tier. Component slots are uniformly selected within that tier. These are five introductory drops, not a repeating reward cycle. Existing exchange and pass rewards remain available afterward.

## PC sessions and popularity

Customers randomly select one compatible, unexpired installed game when assigned a PC. The compatible library bonus is `min(1, log2(1 + titles) / 4) * 25%`. The selected title adds 2.5% income per tier above tier 1. No bonus applies without an installed compatible title.

Only fully delivered paying PC sessions count toward publisher interest. A completed session with satisfaction at least 70 awards an additional 0.02 popularity, up to 0.06 for library variety and 0.01 per game tier above tier 1. Installation alone cannot be repeatedly farmed for popularity.

Visit settlement still occurs once per complete visit. Satisfaction of 70 or above awards 0.08 plus 0.004 per point above 70. Scores from 45 through 69 hold popularity steady. Below 45 loses 0.012 per missing point. Lost customers retain the existing 0.35 penalty. Popularity remains bounded from 0 to 100. Nighttime alone never reduces popularity.

## Publisher collaborations

Tournament controls show per-title completed sessions and publisher offers. Eligibility starts at `25 + game tier * 5` completed sessions. Each completed collaboration adds 25 required sessions before the next event for that title.

Investment is the arena prize plus `600 + game tier * 400`. The publisher contributes `1800 + game tier * 900`, in addition to ordinary tickets and arena sponsor revenue. Successful settlement grants 8 popularity instead of the ordinary 2. Cash investment, match state, publisher completion and rewards use the existing neighborhood save transaction and physical tournament cash collection. A failed save cannot charge investment or publish a reward twice. Tournament Pass behavior for ordinary events is unchanged, and passes do not cover publisher investment.

Character rendering, navigation, customer counts, equipment placement and Game Pass mechanics are outside this change. Browser verification remains manual.
