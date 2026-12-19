# Customer arrivals and visit plans

Customer demand is calculated once per second from purchased, visible, usable equipment. Occupied equipment remains eligible so queues can form. Unpowered equipment, equipment being upgraded or serviced, and equipment requiring service are excluded until usable again.

## Capacity and arrival defaults

- Each PC, console station, streaming station, VR system, sofa, and solo recreation machine contributes one simultaneous user.
- Paired pool and hockey equipment contributes two users.
- Service estimates use session duration, reception check-in speed, and server processing rates.
- Ordinary crowd admission allows approximately 1.6 times equipment capacity, plus reception queue allowance, with a starter minimum of 12.
- Reputation, frontage, variety, pricing, peak hours, and congestion adjust demand.
- The shared demand budget supplies both buses and street customers. Daytime credit generation is limited to two customers per second.
- Bus requests scale with capacity, up to 40 before the peak or night adjustment. The actual group is limited by available shared demand credits.
- Bus passengers retain the existing sequential unloading behavior.
- Night demand and bus group requests are 20% of the equivalent daytime rate. Tune `NIGHT_DEMAND_MULTIPLIER` in `src/systems/GuestDemand.ts` to adjust both together. The lounge stays open across midnight and reloads, unless the player closes it.

## Visit plans

First activities alternate between PC and non-PC when both groups are offered. The non-PC activity is selected according to equipment capacity divided by session duration. If only one group is available, all visitors choose from that group.

The suggested distribution is 60% one activity, 30% two activities, and 10% three activities. Plans contain distinct activities and are limited to the available variety.

Pool, hockey, racing, hoops, dance, claw, boxing, arcade cabinets, console gaming, streaming, VR, sofas, and PCs are separate activities. Snacks, drinks, and waste disposal remain incidental.

Only the current activity is reserved. After its existing exit animation finishes, a visitor joins the next service queue at the back. Non-PC admissions remain independent of the reception queue. A planned non-PC customer waits for the desired service instead of being reassigned to a PC.

When a queue exceeds the existing patience limit, or a route fails, the visitor skips to the next activity. A visitor leaves when the plan is completed or exhausted. Charges apply to delivered services through the existing revenue callbacks. VIP tours and tournament attendance keep their existing separate behavior.

## Performance scope

These changes do not modify character geometry, LOD, skeleton sharing, animation update rates, renderer quality, collision snapshots, or cached navigation searches. Equipment demand is refreshed outside the per-character animation loop, and visit plans advance on service events or waiting timeouts.
