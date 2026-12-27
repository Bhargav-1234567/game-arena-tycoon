# Google Play payments and purchase handling

**Release status — live checkout is disabled.** The Android debug app uses `com.gamingzonetycoon.app.dev`. The release package is `com.gamingzonetycoon.app`. The current checkout in [WorkshopUI](../../src/ui/WorkshopUI.ts) simulates outcomes and [WorkshopSystem](../../src/systems/WorkshopSystem.ts) stores test receipts locally. The project needs a Play Billing bridge, an authenticated verification service and a durable account ledger before enabling real purchases.

Read the [shared security and connectivity checklist](../PRODUCTION_SECURITY.md), [ads guide](../Ads/PRODUCTION.md) and [development test guide](../MONETIZATION_DEV.md).

## Product setup

Create the production app in Play Console, configure the merchant profile, tax, supported countries, Play App Signing and an internal test track. Link the Android Publisher API to a backend identity with the minimum purchase and order permissions. Keep the identity and signing keys outside the APK and repository.

The IDs below are proposed Play product IDs using the current [test catalog](../../src/data/PremiumStore.ts). Confirm the IDs and commercial terms before publishing. Use Google Play's localized formatted price and currency for checkout. The rupee examples in development are placeholders.

| Product | Play configuration | Server grant |
| --- | --- | --- |
| `diamonds_100`, `diamonds_250`, `diamonds_600`, `diamonds_1800` | Consumable one-time products | Credit the named number of diamonds once per purchase token. |
| `no_ads` | Non-consumable | Disable automatic interstitials. Keep optional rewards available. |
| `premium_pass` | Non-consumable for the current pass | Unlock premium claims for reached and future levels. Decide the season policy before creating future passes. |
| `starter_bundle` | Non-consumable, one per account | 200 diamonds, one VIP coupon and an Epic game chest with its actual game, cash and additional diamonds. |
| `monthly_membership` | 30-day prepaid entitlement with no automatic renewal | 15 diamonds immediately and one claim per UTC day for the next 29 days. Decide whether to support extensions before offering a prepaid subscription. |

For membership, use a supported prepaid Play subscription with a matching term and renewal policy, or a one-time product consumed after fulfillment with a server-enforced expiry. If using a one-time product, block another checkout while the entitlement is active and define how an unexpected overlapping paid order is resolved. Show the exact term, missed-day policy and renewal behavior before payment. The existing debug implementation has no recurring billing.

## Integration order

1. Add an actively supported [Play Billing Library](https://developer.android.com/google/play/billing/integrate) to the production Android build in `android/app/build.gradle`. Verify the current Play deadline and target SDK requirements when publishing. Keep `TestMonetization` in the debug source set.
2. Register a production Capacitor plugin from `MainActivity`. Use a single `BillingClient`, enable pending transactions and handle service reconnection. Expose catalog lookup, launch, purchase updates and restore to TypeScript. Query fresh `ProductDetails` and use the matching offer token when required.
3. Authenticate the game account before checkout. The server creates an order intent for that account and the selected SKU. Send a stable opaque account identifier via `setObfuscatedAccountId`. Keep personal data out of this field. Show the existing Store confirmation with the localized amount and then launch Google's purchase sheet.
4. Route the listener and `queryPurchasesAsync` results through the same verification path. Query supported product types on connection, foreground return and Restore Purchases. Persist a small retry queue for unresolved tokens. Reconcile missing callbacks after a restart.
5. Send the purchase token and order reference to the server over authenticated HTTPS. The backend selects the production package and catalog, queries the [Google Play Developer API](https://developers.google.com/android-publisher/api-ref/rest) and verifies the purchase state, product, quantity, account binding, expiry and eligibility. Use the one-time product purchase API for one-time orders and `purchases.subscriptionsv2.get` for subscriptions.
6. Grant only a verified purchased order. Commit the ledger entry, owned items, financial changes, receipt and account revision together. Return the stored result for retries. Record the original rolled chest contents so a retry cannot roll again.
7. After that durable commit, consume consumables or acknowledge non-consumables and initial subscriptions through Play. Retry failed finalization independently of the grant. Track the acknowledgement deadline from the transition to purchased. Google generally refunds unacknowledged purchases after three days, with shorter deadlines in testing and some prepaid plans.
8. Refresh the client from the authoritative response and display the existing reward popup once per grant ID. Keep an order history for recovery if the player closes the app before seeing the popup. Reconcile [real-time developer notifications](https://developer.android.com/google/play/billing/rtdn-reference) and [voided purchases](https://developers.google.com/android-publisher/voided-purchases) with the provider before changing entitlements.

## Proposed backend contract

| Endpoint | Purpose |
| --- | --- |
| `POST /v1/checkout/intents` | Bind account, SKU and an idempotency key to an order. Return an order ID and opaque account reference. |
| `POST /v1/checkout/verify` | Accept order ID and token. Return pending, granted, already granted or rejected with a stable receipt and account revision. |
| `GET /v1/account/entitlements` | Restore the wallet, inventory, durable products and membership state on any signed-in device. |
| `POST /v1/play/notifications` | Receive authenticated Pub/Sub messages, deduplicate and queue a fresh provider lookup. |

Use a unique constraint on the provider, package and purchase token. Store full tokens only in restricted encrypted storage where needed for verification. Never log tokens or expose them in analytics. Limit each account to one Starter Bundle and one entitlement per permanent product. Use an outbox or equivalent durable retry mechanism for Play finalization. Keep pending, granted, finalized, refunded and revoked states auditable.

| Situation | Player experience and recovery |
| --- | --- |
| Cancelled, declined or unavailable | Close checkout, explain the result and leave balances unchanged. |
| Pending payment | Show pending status. Wait for a verified purchase before fulfillment. |
| Network loss after payment | Show verification pending. Recover the original purchase on reconnect without asking the player to pay again. |
| Duplicate callback or lost response | Return the original receipt. Do not issue another reward. |
| Refund or chargeback | Confirm the provider state, revoke affected benefits and apply the published reversal policy. Route already-spent balances to support or a documented reconciliation process. |
| New Game or reinstall | Preserve account purchases and claims. Reset only the lounge progress covered by the player's confirmation. |

## Production readiness and security

- [ ] Separate debug and production package IDs, catalogs, endpoints, signing identities and data. Verify a release build cannot invoke simulated approval.
- [ ] Set up licensed testers and an internal track using the correct package. Test each localized price, cancellation, successful payment and pending-to-purchased transition. [Billing tests](https://developer.android.com/google/play/billing/test)
- [ ] Test process death before verification, after database commit and before acknowledgement. Verify one credit across concurrent devices and delayed notifications.
- [ ] Reject a mismatched product, package, account, invalid token or unexpected quantity. Check replay protection after reinstall.
- [ ] Restore permanent products and consumable balances from the server. Check that New Game cannot erase paid ownership or reissue a bundle.
- [ ] Verify refunds, expired memberships, missing notification recovery and support access to redacted receipts.
- [ ] Show the actual tier odds and guaranteed outcomes before every paid random-item purchase, including when using purchased diamonds. Review regional rules, age ratings and [Google Play payments policy](https://support.google.com/googleplay/android-developer/answer/9858738).
- [ ] Complete the shared security checklist. Monitor verification errors, pending orders, unacknowledged purchases and refund reconciliation. Have a server switch to pause new orders while keeping restore and fulfillment available.
- [ ] Roll out to a small audience first. Compare provider orders with ledger entries before expanding.
