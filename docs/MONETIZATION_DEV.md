# Development purchases and ads

## Install

Build from the repository root with `npm run android:apk`. Install `android/app/build/outputs/apk/debug/app-debug.apk` on an Android device with network access. The launcher label is **GZT Dev**. Its package `com.gamingzonetycoon.app.dev` has a separate save from the main game. A new install starts fresh. Reinstalling over the same development package with the same signing key retains test progress.

For a desktop simulation run `npm run dev -- --host 127.0.0.1 --port 3000 --strictPort`. This uses a separate local save and a confirmation prompt to simulate ad completion. A Vite production preview has no sandbox.

## Test checklist

- [ ] Open Store → Diamonds. Tap a Test price. Try Cancel, Pending and Decline. Nothing should be granted. Pending is a simulated outcome only. Start another checkout to test approval.
- [ ] Approve a diamond pack. Check that only its listed amount arrives. Repeat to test a second purchase.
- [ ] In Premium, approve the Starter Bundle. Expect 200 diamonds, one VIP coupon and the contents of one Epic game chest, including the chest's cash and extra diamonds. A second purchase is blocked.
- [ ] Approve the Premium Pass. Open the pass to claim earned premium rewards. No Ads records an entitlement only. This game has no forced ads.
- [ ] Membership gives 15 diamonds immediately and one claim per UTC day for the next 29 days. No automatic renewal or real billing is involved.
- [ ] Open Store → Free Rewards. On Android, scroll to Google test ads. Complete an ad to receive its reward. Early closure without the SDK reward callback must leave the balance and count unchanged. A failed load never falls back to a simulated reward.
- [ ] Verify daily limits for diamonds (5), Rare chest (1 shared by game and spare), life (5), sample offline payout (2), VIP (2 shared with the VIP panel), repair (3) and double session income (3). Reset is at midnight UTC.
- [ ] Spend a life before testing restoration. VIP invitations wait for an open lounge with available equipment. Use a saved repair credit on the first eligible broken PC or machine via Free Rewards.
- [ ] Check the five-minute boost on PC, arcade and VR session payments. Vending and tournament income are unchanged.
- [ ] Offline income is a sandbox fixture only. The sample doubles $100 to $200. The game has no independent offline earnings calculation.
- [ ] Restart the development app and verify inventory, purchases, credits, timers and daily limits persist.

## Boundaries

The Android debug variant alone contains the Google Mobile Ads SDK, sample application ID and rewarded demo unit. The release source set registers no test plugin. Checkout is local simulation, with no Google Play Billing calls, real cards, live ad units or backend. Limits and purchase records are local test data, unsuitable for production. Clearing app data also clears the test ledger.

See [Google test ads](https://developers.google.com/admob/android/test-ads) and [rewarded ads](https://developers.google.com/admob/android/rewarded).
