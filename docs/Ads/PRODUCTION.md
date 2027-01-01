# AdMob production integration

**Live ads are off by default.** Android testing uses Google sample rewarded and interstitial units. [GameAds](../../android/app/src/main/java/com/gamingzonetycoon/app/GameAds.java) checks UMP consent before requesting live ads and supports privacy options. Browser development simulates completion. Ad rewards currently use the SDK callback on device. See [environment setup](../ANDROID_HANDOFF.md) before enabling live ads.

See the [payment integration](../Payment/PRODUCTION.md), [shared security and connectivity checklist](../PRODUCTION_SECURITY.md) and [development setup](../MONETIZATION_DEV.md).

## Production setup

1. Register `com.gamingzonetycoon.app` in AdMob and link the Play listing. Configure the developer website and [app-ads.txt](https://support.google.com/admob/answer/9363762), complete app verification and check serving status.
2. Create distinct rewarded and interstitial units. Configure the production application ID in the release manifest and keep the sample ID in the debug manifest. Use the supported Google Mobile Ads and UMP SDK versions in the release configuration. Application and unit IDs are public configuration. Store backend credentials only on the server.
3. Configure Privacy & Messaging for the intended markets and age groups. At each launch, refresh consent information, present required forms and expose the privacy options entry point when required. Request ads only when permitted by UMP. Apply child-directed and under-age treatment and content ratings as appropriate. [Android privacy setup](https://developers.google.com/admob/android/privacy)
4. Register a production Capacitor plugin in the release activity. Connect it through a separate provider in [Monetization](../../src/services/Monetization.ts). Initialize once, preload eligible ads, present only in a resumed activity and release each full-screen ad after use. Use separate loading, showing, completed, dismissed and failed states.
5. Configure the rewarded unit's HTTPS server-side verification callback. Allow only production units on the production backend. Register test devices and use test units during development. Never click live ads for testing. [Google test ads](https://developers.google.com/admob/android/test-ads)

## Rewarded ads

Show each offer's benefit, remaining count and eligibility before the player opts in. Use the same account ledger for the Store, the left-hand reward rail and VIP invitations. Derive the UTC day from server time. The [current catalog](../../src/data/PremiumStore.ts) defines these limits.

| Reward | Daily cap | Grant behavior |
| --- | ---: | --- |
| 5 diamonds | 5 | Credit the wallet. |
| Rare game or spare chest | 1 shared | Bind the selected type before the ad. Grant the rolled item, cash and diamonds together. |
| Restore one life | 5 | Require a missing life. Never exceed the maximum. |
| Double offline earnings | 2 | Add the original payout once per eligible return. |
| VIP arrival | 2 | Queue the invitation for an eligible open lounge. Share the limit across entry points. |
| Free repair | 3 | Add a repair credit to the Reward Wallet. |
| Double session earnings for five minutes | 3 | Use a server expiry. Prevent overlapping boosts. |
| $250, $500 and $1,000 | 1 each | Credit the selected cash amount. |

### Verified reward flow

1. The authenticated client calls `POST /v1/ads/intents` with the offer ID and chest choice if applicable. The server checks eligibility, daily quota and any active reservation. Return a short-lived opaque intent ID. Reserve availability without spending a daily claim.
2. The native plugin sets the opaque account reference and intent ID in the rewarded ad's server-side verification options. Keep personal data out of callback fields. Show the ad only after a deliberate player action.
3. Treat the SDK's earned callback as a pending confirmation. Dismissal alone grants nothing. On early close, no fill or failure, release the reservation or let it expire. A valid delayed verification must still be reconciled with its original intent.
4. At `GET /v1/ads/ssv`, follow Google's [server-side verification guide](https://developers.google.com/admob/android/ssv). Validate the signed callback with Google's published keys and a maintained verification library. Check the unit, transaction ID, timestamp, account reference, intent, and configured reward metadata. Handle key rotation and reject invalid or mismatched callbacks.
5. In a single database transaction, enforce uniqueness for the AdMob transaction ID and intent, check the reserved quota, apply the server-selected grant, update the daily count and write a receipt. Return success only after durable recording. A repeated valid callback returns success for the original receipt.
6. Resolve the intent via `GET /v1/ads/intents/{id}` or the account sync response. Show the saved reward popup and remove exhausted offers. Recover pending results when returning from an ad, reconnecting or restarting. Never fall back to simulated rewards on a live error.

Use the same verified reward rules for all surfaces. Bind offline doubles to a particular payout ID. Store original chest rolls with the receipt. If eligibility changes during a completed ad, honor the promised benefit through a documented recovery path, such as a saved credit for a life that has already regenerated.

## Automatic interstitials

Use 15 minutes of active play as the earliest eligibility point. The debug timer currently attempts an interstitial at that threshold. For production, wait for a natural break such as closing a shift or returning to the lounge after a result. Avoid interrupting FPS play, tutorials, minigames, loading, purchases, reward screens and active tournaments. Avoid app launch, exit, or a tap that appears to trigger an unrelated ad. [Interstitial guidance](https://developers.google.com/admob/android/interstitial)

Count only foreground, connected, interactive time. Recheck No Ads ownership, consent, frequency caps and screen state immediately before display. If a unit fails or has no fill, continue gameplay and wait for a later eligible break. Never issue a reward for an automatic interstitial. Keep optional rewarded ads available to No Ads owners.

## Production readiness and security

- [ ] Verify the release manifest, package, production units, SDK versions, Play target audience, Data safety form, privacy policy and ads declaration.
- [ ] Test consent granted, denied, unavailable and withdrawn. Confirm no ad request before permission and no unexpected ad after purchasing No Ads.
- [ ] Verify early close, load failure, unavailable inventory, activity recreation, disconnect, app kill and delayed callback. Confirm the player can recover an earned grant exactly once.
- [ ] Verify the server rejects unverified callbacks, wrong units, mismatched users, expired intents and duplicate transactions. Confirm sandbox receipts cannot enter production.
- [ ] Test shared limits across devices, UTC rollover, simultaneous requests, both chest types, repair credits and offline payout IDs.
- [ ] Test interstitial frequency and natural-break placement. Verify the timer pauses during backgrounding, outages, other ads and blocked gameplay.
- [ ] Keep ad eligibility and grant amounts server-controlled. Redact user references and callback details in logs. Alert on abnormal grant rates, invalid traffic, verification failures and pending rewards.
- [ ] Configure a remote stop switch for new ads. Keep verification and reconciliation active for already-earned rewards. Review [AdMob policies](https://support.google.com/admob/answer/6128543) before rollout.
