# Phase 04 — Internet and server infrastructure

**Required:** [Base guide](00-BASE.md).

**Prerequisites:** [01](01-foundation.md), [02](02-electricity.md), [03](03-water-cooling.md).

**Scope:** Implement network and server capacity using existing power, water and thermal contracts.

## Original plan requirements

### 4.2 Internet and server room

One combined room, independent network and server capacities. Start with basic equipment. Each has five upgrade models and individual condition.

| Level | Network | Mbps | Server | Capacity units |
|---|---|---:|---|---:|
| 1 | Basic router | 100 | Basic | 100 |
| 2 | Gaming router | 300 | Gaming | 250 |
| 3 | Commercial | 1000 | Performance | 600 |
| 4 | Advanced fiber | 2500 | Enterprise | 1500 |
| 5 | Enterprise fiber | 10000 | Super | 3000 |

Effective bandwidth = min(operational network equipment capacity, subscribed ISP plan). Server capacity is separate fictional processing units. Servers need power, water and cooling; online services also need internet. Avoid circular dependency: network equipment does not require a functioning server to supply bandwidth.

### Internet

Below 80% smooth; 80–100% warning; >100–120% occasional lag; >120–150% frequent lag; >150% severe lag/disconnect. Allocate bandwidth fairly or by activity priority; show actual affected sessions. Offline games unaffected. Reception falls back to manual mode. Game catalog should declare online/offline requirements.

### Server

Separate server overload causes login/loading delays, multiplayer interruptions and tournament result delays even when internet is healthy. Effective capacity depends on power, condition and temperature. Show distinct server overload and connectivity issues; propagate only to dependent services.

## Completion gate

- Verify all requirements in this phase and relevant cases in [final acceptance tests](10-economy-testing.md).
- Build and run applicable tests; verify existing behavior and save compatibility.
- Record completed work, test results, and unresolved blockers in the implementation report.
- Do not start the next phase automatically.

**Next:** [Food and drink amenities](05-vending.md).

## Implementation status

The Game Zone's back-left service room has a starter router and server, with space for up to five of each. Each has five model tiers. The room panel offers independent equipment and ISP upgrades, reports bandwidth and server capacity separately, and persists purchases through the infrastructure save.

Guests play the first compatible installed title when assigned. Active online sessions share bandwidth and server capacity. Overload slows progress and a continuous interruption of ten seconds ends the session with payment for delivered play time. Offline titles continue normally. Reception staff process manual check-ins during a network outage, and the player assigns PCs from the check-in desk.

Router and server power draw goes into the electricity bill. Running servers consume cooling water from the shared supply, and server capacity also depends on room temperature and equipment condition. Tournament Plaza is outside this implementation. Visual verification is manual.
