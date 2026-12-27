# Gaming Zone Tycoon production security and connectivity

The game currently saves progress in browser storage. Android debug purchases and ads use a local ledger. A player controls the device, the local clock and the client. Internet access alone cannot protect balances or prove that a player earned a reward. The highest priority is to make the server authoritative for valuable state.

Use this checklist with the [payment guide](Payment/PRODUCTION.md) and [ads guide](Ads/PRODUCTION.md). The planned server controls below are release requirements. Live payments and ads remain disabled.

## Internet requirement

[InternetConnection](../src/services/InternetConnection.ts) controls the [connection screen](../src/ui/ConnectionScreen.ts). Startup waits for the connection before opening the splash and creating the game. Loss of connectivity blocks input, pauses simulation, timed minigames and audio, and interrupts automatic ad scheduling. Reconnection resumes the current session. An outage in a foreground session does not initiate an offline earnings claim. Existing real-time expiry rules still use elapsed wall time.

| Environment | Behavior |
| --- | --- |
| Vite development without a configured URL | Uses the browser's online status and online/offline events. This avoids false failures from blocked external probes on localhost. A connected LAN without internet can still report online. |
| Android without a configured URL | The native `InternetStatus` plugin checks Android's validated default route and listens for network changes. Wi-Fi, cellular and VPN routes are supported. No public probe or WebView online flag is required. |
| Production web without a configured URL | Checks the browser's status and probes the Google connectivity endpoint, then Cloudflare if the first fails. A successful opaque response is a reachability signal only. The browser cannot read its HTTP status. |
| Build with `VITE_CONNECTIVITY_URL` | Requires a successful HTTP 204 from the configured endpoint. This overrides the development behavior and public probes. |

Network events trigger immediate checks. Production checks every 15 seconds while visible. Each HTTP probe has a four-second timeout, with retries five seconds after a failed check. Retry connection starts an immediate check. A late response from an interrupted request cannot override a newer offline event.

For release, configure `VITE_CONNECTIVITY_URL` before building the web bundle and syncing Android. Use an owned HTTPS endpoint such as `https://api.example.com/health/ready`. Return 204 only when the game API can serve requests. Use `Cache-Control: no-store`, no redirects, and CORS for the deployed web origin and the actual Capacitor origin. Keep this endpoint public, lightweight and free of player data. A Vite variable is public. Never put credentials in it. Include the connectivity checks in the privacy review when using third-party endpoints.

The Android bundle includes the connection screen. On production web, the [service worker](../public/connection-worker.js) caches only the fallback screen and its assets after the first successful visit. A browser that has never downloaded the site cannot display the game screen without a connection. The fallback reloads on the browser's online event or Retry connection.

### Connectivity acceptance checks

- [ ] Launch the installed app in airplane mode. Check that the connection screen appears before the menu and that Retry cannot bypass it.
- [ ] Reconnect and verify the menu appears once. Disconnect during a shift, arena match, City Rush and Cooking Rush. Verify movement, game time and rewards pause. Reconnect without reloading or duplicating progress.
- [ ] Test a Wi-Fi network with no upstream internet, captive portal, DNS failure and a blocked primary probe. With the owned endpoint configured, test 204, 503, redirect, timeout and CORS failure.
- [ ] Check a checkout or rewarded ad interrupted by loss of network. Verify that recovery uses the original order or ad intent and that pending rewards arrive only once.
- [ ] Check localhost with internet available and with the browser set offline. Test a return from background and rapid network switching.
- [ ] On a previously visited HTTPS deployment, reload without a network. Verify the cached fallback, then reconnect. Verify that the worker never caches account records or payment responses.

## Protecting the economy

1. **Account identity and recovery.** Authenticate each player with a recoverable account, including a supported guest-to-account upgrade. Bind every request to the authenticated account on the server. Use short-lived sessions, rotation, revocation and secure storage for refresh credentials. Verify ownership of every station, license, coupon and transaction.
2. **Authoritative balances.** Keep cash, diamonds, purchases, inventory, upgrades, pass claims, VIP quotas, ads and timed entitlements in a transactional database. Treat local saves as a cache. Accept action requests with an account revision and idempotency key. Validate the cost, ownership, limits and prerequisites. Return the updated balance and receipt from the server.
3. **Trusted time and rewards.** Use server UTC for ad limits, membership, daily claims, VIP cycles and timers. Compute offline income from the last trusted open-lounge snapshot and elapsed server time. Enforce the existing minimum, rate and eight-hour cap. Consume each return ID once. Keep the double-income bonus tied to that ID. Roll chests on the server using a secure random source and persist odds version, pity counters and the final result atomically.
4. **Gameplay validation.** Validate session start, equipment availability, upgrade cost, elapsed play and plausible rewards. Use verified checkpoints or a server-side simulation for income and high-value outcomes. Reject impossible progression. A client-reported score or cash delta is insufficient evidence for a grant.
5. **Migration and recovery.** Keep existing saves intact. Define a one-time migration for legacy progress with bounded, reviewed imports. Exclude debug grants and unverified premium ownership from production. Restore purchases from Google Play and the server ledger. Separate New Game from paid entitlements.
6. **Android integrity.** Use [Play Integrity](https://developer.android.com/google/play/integrity/overview) for sensitive requests. Bind the verdict to the specific action and verify it on the backend. Apply risk-based controls with support for legitimate devices. Use release signing, R8 and resource shrinking after testing plugin compatibility. Keep debug tools and test grant paths out of release builds.

## Release security checklist

- [ ] Enforce HTTPS, authenticated requests, strict input schemas, rate limits, account isolation, bounded request sizes and least-privilege access. Restrict CORS and allowed WebView destinations. Block cleartext transport in production.
- [ ] Keep provider credentials, signing material and database access in managed secret storage. Rotate and revoke credentials. Redact receipts, personal identifiers and tokens from logs.
- [ ] Review Android backup policy. Exclude sensitive tokens and local entitlement caches from backup. Test reinstall, restore and simultaneous devices.
- [ ] Check crash recovery, duplicate requests, delayed provider callbacks, stale revisions and failed saves. Verify atomic grants and that every ledger entry has a traceable reason.
- [ ] Test modified local balances, changed device time, invalid ownership, impossible scores and excessive actions against a staging account. Confirm the server rejects invalid outcomes without overwriting valid progress.
- [ ] Monitor anomalous earning rates, repeated verification failures, refunds and outstanding purchases. Use reversible restrictions and a support review path. Keep audit records and encrypted backups with tested restoration.
- [ ] Run dependency and release artifact checks. Confirm debug checkout, sample ad units and bypass controls are absent from production. Review Google Play policies, privacy disclosures and the app's target age group.
- [ ] Keep independent server controls for pausing purchases, ads and individual reward types. Continue processing verified orders and earned rewards when new sales are paused.

**First milestone** — build authenticated account sync and the authoritative ledger, then add Play verification and AdMob verification. Move the remaining economy and progression checks onto the server before enabling paid currency. A game cannot be made completely tamper-proof, but these controls prevent client edits from directly creating trusted purchases or rewards.
