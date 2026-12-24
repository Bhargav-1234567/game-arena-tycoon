# Gaming Zone Tycoon training plan

**Implementation** - Training runs in first person only. Touch devices that launch in landscape start in first person. Switching to isometric suspends the guide and its action tracking. Mode > Restart Training enters first person and starts the opening lesson.

On landscape phones Alex docks at a clear edge. Tap the minus button to minimize, Alex to reopen and the three dots for Help, Later or Skip. The guide collapses automatically if the target and controls leave no space. Swipe outside the stick to look around. The gold arrow points toward off-screen destinations.

New games start with Alex in first person. Existing games can opt in through More > Training Center. All 16 topics are available for review. The opening sequence checks actual reception, payment and purchase events. The guide also tracks equipment inspection, completed upgrades, Utilities, Employee Room, Manager Office, Manage and arena visits. Other advanced pages are informational. Optional missions and new reward grants remain out of scope.

Lesson copy lives in `src/data/Training.ts`. Progress uses the local game save key plus `.training`, independently of gameplay transactions. Later keeps the current step. Skip dismisses the topic. Select the lesson in Training Center and choose Resume or Guide me to bring it back. Reading the pages there does not require doing the actions again.

Choose Mode > Restart Training to clear only the guide progress, including skipped lessons, and enable tips again. Existing facilities and the current open or closed state are preserved.

Tap cash, popularity or XP for a quick tip without advancing the tour. The guide uses the first-person camera for floor markers. Gold highlights mark required actions and cyan marks equipment. Existing fixed pads remain the only way to purchase the highlighted items. The coach avoids the movement stick when space allows and respects reduced motion. Unlock banners appear on crossing XP milestones.

The following sections describe the design targets and manual review checklist.

[Alex portrait checklist and art direction](alex-artwork.md) · [Optional beginner missions](optional-missions.md)

## First visit

Aim for 60 to 120 seconds of active guidance, excluding real waiting time. Begin with Alex waving. Let the player walk to reception, open the lounge, serve a real guest, see what they requested, collect a payment and inspect a PC pad. Offer a purchase only when affordable. End with Alex celebrating and an invitation to revisit Help.

If the player is waiting for the first customer or payment, collapse the prompt and let them explore. VIPs and faults interrupt only when they actually happen. Never delay, create or speed up an event for training.

## Lesson directory

The numbers organize the Training Center. They are not prerequisites.

| Phase | Lesson | Trigger |
|---|---|---|
| Getting started | [1. Movement and camera](01-movement.md) | First playable frame after onboarding screens close. |
| Getting started | [2. Open the lounge and check in a guest](02-reception.md) | First visit to a counter, or first unserved arrival. |
| Getting started | [3. Collect earnings](03-collection.md) | First positive, reachable cash pile in the current venue. |
| Getting started | [4. Spend cash on a build pad](04-purchasing.md) | After first pickup, when an affordable build pad is visible. |
| Getting started | [5. Welcome a VIP](05-vip.md) | First organic or invited VIP arrival in the Game Zone. |
| Operations | [6. Upgrade equipment](06-upgrades.md) | First selection of an owned, upgradable gaming item. |
| Operations | [7. Popularity and demand](07-popularity.md) | First meaningful change in popularity, after the initial cash lesson. |
| Operations | [8. Utilities and supplies](08-utilities.md) | First Utilities visit or first warning, whichever occurs first. |
| Operations | [9. Cleaning, repair and restocking](09-maintenance.md) | First visible litter, service request or empty machine. |
| Operations | [10. Understand and resolve alerts](10-alerts.md) | First occurrence of each actionable warning or critical alert. |
| Growth | [11. New items, XP and expansion](11-expansion.md) | First newly visible purchase pad or first XP unlock. |
| Growth | [12. Employee Room and automation](12-employees.md) | XP level 5 or the first opening of an already unlocked Employee Room. |
| Growth | [13. Manager Office and advertising](13-office.md) | First Manager Office interaction. Offer again when a new campaign unlocks. |
| Advanced | [14. Game Lab, parts, inventory and Store](14-game-lab.md) | First Game Lab visit. Resume after actual wins, part rewards and installation. |
| Advanced | [15. Community tournaments and Tournament Plaza](15-tournament.md) | Offer community hosting at level 3. Independently reveal arena construction at level 10. |
| Review | [16. Daily report and profitability](16-reports.md) | First completed day when the player opens results. |

## Delivery order

| Priority | Deliverable |
|---|---|
| P0 | One reusable guide, event listeners, saved checkpoints, skip and resume |
| P1 | Movement, reception, collection and purchases |
| P2 | VIPs, equipment comparisons and popularity |
| P3 | Utilities, maintenance and alert resolution |
| P4 | Unlocks and expansion |
| P5 | Employee Room and Manager Office |
| P6 | Game Lab, hardware, licenses and publisher interest |
| P7 | Community events, arena construction and hosting |
| P8 | Daily results and Training Center |
| P9 | Optional missions, pending economy review |
| P10 | Mobile, desktop, accessibility, performance and regression checks |

## Guide behavior

- Place Alex to the left of one short instruction. Include an accessible action name, step count, Later, Skip and Help. Only show Next for informational steps. Real actions advance automatically on confirmation.
- For example, a cooling prompt could read **"It's getting hot! Check Equipment Cooling."** Offer **Show me where** and **Got it**. Highlight the live meter, then the available action. Keep the panel clear of controls.
- Keep one prompt visible. Prioritize critical alerts, time-limited VIPs, the current lesson, then unlocks. Return to the interrupted step only if still relevant. Deduplicate by issue and target. Respect open dialogs, loading and other venues.
- Use a world marker in isometric mode and a directional hint in first person. Offer a route to the destination without moving the player or camera. Keep the game responsive and avoid permanent arrows.
- Keep the first lesson optional. Use **More → Training Center** for proposed replay, resume, disabled tips and skipped topics. Show completed, available and upcoming lessons with a reason for each lock. A completed lesson never locks a feature.
- Use live data for prices, capacity, status, available controls and rewards. Preserve game saves, inventory, timers, earnings, traffic, animations and Game Pass. Observe confirmed state changes. Tutorial code must never run purchase, reward or settlement actions.

## Progress and recovery

Record lesson version, status, current step key and seen subtopics per save. Use statuses unseen, active, deferred, skipped and completed. Save only on transitions. Ignore unknown lesson keys. For established saves, recognize completed actions and offer an optional tour. Never overwrite invalid saves. If a progress write fails, keep session progress and retry independently of gameplay transactions.

## Release checks

- [ ] Test new, returning, maxed and partially upgraded lounges. Check XP 3, 5, 9, 10 and 15. A starter lounge at level 10 must show the arena pad.
- [ ] Test portrait, landscape, both joystick placements, mouse and keyboard, both cameras, text enlargement and reduced motion. Include Skip, Later and replay.
- [ ] Test simultaneous alerts, VIP arrival, an active tournament, switching venues, unavailable funds and reload after a failed save.
- [ ] Compare identical scenarios with guidance on and off at fixed camera, zoom, guest count and lighting. Record FPS, p95 frame time, draw calls, triangles and memory on a low-end device. Check for stale listeners after repeated venue changes.
- [ ] Verify no extra 3D rigs, full-scene scans, per-frame tutorial polling or retained inactive interiors. Confirm no duplicated payments or rewards.
