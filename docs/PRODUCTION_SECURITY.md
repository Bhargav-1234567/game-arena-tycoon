# Gaming Zone Tycoon production security and connectivity

Ordinary gameplay stays on the device. The account service owns paid balances and purchase records.

Use this checklist with the [payment guide](Payment/PRODUCTION.md) and [ads guide](Ads/PRODUCTION.md). The planned server controls below are release requirements. Live payments and ads remain disabled.

## Internet requirement

[InternetConnection](../src/services/InternetConnection.ts) controls the [connection screen](../src/ui/ConnectionScreen.ts). Startup waits for the connection before opening the splash and creating the game. Loss of connectivity blocks input, pauses simulation, timed minigames and audio, and interrupts automatic ad scheduling. Reconnection resumes the current session. An outage in a foreground session does not initiate an offline earnings claim. Existing real-time expiry rules still use elapsed wall time.

| Environment | Behavior |
| --- | --- |
| Vite development without a configured URL | Uses the browser's online status and online/offline events. This avoids false failures from blocked external probes on localhost. A connected LAN without internet can still report online. |
| Android without a configured URL | The native `InternetStatus` plugin checks Android's validated default route and listens for network changes. Wi-Fi, cellular and VPN routes are supported. No public probe or WebView online flag is required. |
| Production web without a configured URL | Checks the browser's status and probes the Google connectivity endpoint, then Cloudflare if the first fails. A successful opaque response is a reachability signal only. The browser cannot read its HTTP status. |
| Web with `VITE_CONNECTIVITY_URL` | Try a 204 probe first, then independent connectivity probes. Android uses its validated route. |

Network events trigger immediate checks. Production checks every 15 seconds while visible. Each HTTP probe has a four-second timeout, with retries five seconds after a failed check. Retry connection starts an immediate check. A late response from an interrupted request cannot override a newer offline event.

Use a dedicated public HTTPS connectivity endpoint independent of account infrastructure. Never include private credentials in Vite variables.

The Android bundle includes the connection screen. On production web, the [service worker](../public/connection-worker.js) caches only the fallback screen and its assets after the first successful visit. A browser that has never downloaded the site cannot display the game screen without a connection. The fallback reloads on the browser's online event or Retry connection.

### Connectivity acceptance checks

- [ ] Launch the installed app in airplane mode. Check that the connection screen appears before the menu and that Retry cannot bypass it.
- [ ] Reconnect and verify the menu appears once. Disconnect during a shift, arena match, City Rush and Cooking Rush. Verify movement, game time and rewards pause. Reconnect without reloading or duplicating progress.
- [ ] Test a Wi-Fi network with no upstream internet, captive portal, DNS failure and a blocked primary probe. With the owned endpoint configured, test 204, 503, redirect, timeout and CORS failure.
- [ ] Check a checkout or rewarded ad interrupted by loss of network. Verify that recovery uses the original order or ad intent and that pending rewards arrive only once.
- [ ] Check localhost with internet available and with the browser set offline. Test a return from background and rapid network switching.
- [ ] On a previously visited HTTPS deployment, reload without a network. Verify the cached fallback, then reconnect. Verify that the worker never caches account records or payment responses.

## Protecting the economy

1. **Local progress.** Save earned diamonds, lounge state and inventory in the versioned device save. Keep a validated backup. Use a separate Google Play Games slot for each connected profile and let the player choose between conflicting saves.
2. **Purchased currency.** Verify orders on the server and use a transactional ledger with unique action IDs. A local save can never increase a purchased balance.
3. **Recovery.** Restore purchased balances and entitlements from the account service. Preserve the exact random rewards for delivery after a crash. Back up the financial records independently of device progress. Test restoring into an isolated database.
4. **Availability.** An account service outage disables online operations while ordinary play continues with internet access.
5. **Release gates.** Keep membership disabled until the owner approves its terms. Keep live checkout disabled through verification and recovery testing.
6. **Android integrity.** Use [Play Integrity](https://developer.android.com/google/play/integrity/overview) for sensitive requests. Bind the verdict to the specific action and verify it on the backend. Apply risk-based controls with support for legitimate devices. Use release signing, R8 and resource shrinking after testing plugin compatibility. Keep debug tools and test grant paths out of release builds.

## Release security checklist

- [ ] Enforce HTTPS, authenticated requests, strict input schemas, rate limits, account isolation, bounded request sizes and least-privilege access. Restrict CORS and allowed WebView destinations. Block cleartext transport in production.
- [ ] Keep provider credentials, signing material and database access in managed secret storage. Rotate and revoke credentials. Redact receipts, personal identifiers and tokens from logs.
- [ ] Review Android backup policy. Exclude sensitive tokens and local entitlement caches from backup. Test reinstall, restore and simultaneous devices.
- [ ] Check crash recovery, duplicate requests, delayed provider callbacks, stale revisions and failed saves. Verify atomic grants and that every ledger entry has a traceable reason.
- [ ] Confirm that edited local saves cannot credit a purchased balance or obtain another account’s receipts.
- [ ] Monitor anomalous earning rates, repeated verification failures, refunds and outstanding purchases. Use reversible restrictions and a support review path. Keep audit records and encrypted backups with tested restoration.
- [ ] Run dependency and release artifact checks. Confirm debug checkout, sample ad units and bypass controls are absent from production. Review Google Play policies, privacy disclosures and the app's target age group.
- [ ] Keep independent server controls for pausing purchases, ads and individual reward types. Continue processing verified orders and earned rewards when new sales are paused.
