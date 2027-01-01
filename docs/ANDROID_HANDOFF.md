# Gaming Zone Tycoon · Android testing and launch

The local testing APK runs the game and requests Google demo ads. Its current build has no Google client ID, Saved Games project, support mailbox or checkout. Client configuration is compiled into each APK or AAB. Rebuild and reinstall after changing it. Restart or redeploy the backend after server configuration changes.

## 1. Pick the environment

| Purpose | Client file | Backend file | Command from root |
| --- | --- | --- | --- |
| Browser with simulated orders | .env.development.local | backend/.env | npm run dev |
| Local Android debug | .env.development.local | backend/.env | npm run android:development |
| Testing APK | .env.testing.local | backend/.env.testing | npm run android:testing |
| Play internal test AAB | .env.testing.local | backend/.env.testing | npm run android:internal |
| Release AAB | .env.production.local | backend/.env.production | npm run android:production |

Use npm run check:testing or npm run check:production to list missing configuration without printing values. The testing check targets a full internal test including purchases. The APK and first internal upload can be built with checkout disabled. The release bundle command checks production settings before building. Store signing material outside the repo. The client reads only VITE_ fields. See [.env.example](../.env.example) and [backend/.env.example](../backend/.env.example). Local overrides and APK outputs are ignored by Git.

## 2. Backend and databases

- The desktop launcher starts the persistent MongoDB replica on 127.0.0.1 port 27127. Compass URI for desktop development is `mongodb://127.0.0.1:27127/gzt_accounts_dev?replicaSet=gzt_local`. Leave the unrelated default MongoDB service on 27017 alone.
- For local API testing, keep npm run dev running and in a second terminal use `npm --prefix backend run start:testing`. This API uses port 4001 on loopback and a separate database named gzt_accounts_test on the same local replica. The health route is /health. Google actions remain disabled without credentials. The default development URL /local-game works only behind Vite. A phone needs a reachable HTTPS API and cannot use the PC's localhost.
- For hosted tests deploy the backend with its shared src/data dependencies from this repo, a dedicated replica or Atlas, APP_ENV=testing, NODE_ENV=production and database gzt_accounts_test. Use a separate server, secrets and gzt_accounts_prod for production. Run npm --prefix backend start with injected environment values. Keep MongoDB private. CLIENT_ORIGINS must include https://localhost for Capacitor. Set VITE_GAME_API to the API origin without /api. Normal gameplay checks internet independently. VITE_CONNECTIVITY_URL is an optional independent 204 probe. VITE_SAVE_NAMESPACE is optional and changing it opens a separate save.
- Local testing keys were generated in backend/.env.testing. Provision durable independent JWT_ACCESS_SECRET and PURCHASE_ACCOUNT_HASH_SECRET values (at least 32 random bytes each) and PURCHASE_TOKEN_ENCRYPTION_KEY (32 random bytes in hex) in the deployment secret manager. Preserve the encryption and account keys for outstanding orders. Do not paste any keys into chat.
- The accounts database stores players, purchased_wallets, financial_ledger, paid_grants and play_orders. A guest playing normally creates no payment rows. Progress and earned diamonds stay on the device. Manual Play Games backups are separate. Set FINANCIAL_BACKUP_PATH to a fresh file on encrypted restricted storage and run npm --prefix backend run backup with the correct APP_ENV. Schedule managed snapshots and run restore drills.

## 3. Items for the owner

1. Register com.gamingzonetycoon.app in Play Console. Choose Play App Signing, secure the upload key, set ANDROID_KEYSTORE_PATH (absolute path), ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD and an increasing ANDROID_VERSION_CODE. ANDROID_VERSION_NAME is optional. The testing APK uses a debug key and the same package as Play. Use a separate device/profile for Play installs if signatures differ. The debug SHA-1 for the supplied APK is 1D:A3:0B:55:4A:AE:98:AC:1F:7D:43:33:2F:8D:18:A9:6B:30:C2:BE. Register the Play app signing certificate separately.
2. Configure Android OAuth clients for the package and certificates. Set the same OAuth **web** client ID in VITE_GOOGLE_CLIENT_ID and GOOGLE_CLIENT_ID. Configure Google consent screen and test users. Enable Play Games Saved Games, associate the Android credentials and set VITE_PGS_GAME_ID to the numeric project ID. Add Play Games testers. Each linked game profile has its own save. Verify that the intended Play Games account is selected on the phone.
3. Set VITE_SUPPORT_EMAIL, VITE_PRIVACY_POLICY_URL and VITE_TERMS_URL. Contact support opens email or copies support details when unconfigured. For the read-only console register the HTTPS API origin as an authorized JavaScript origin, set ADMIN_ALLOWED_ORIGIN to that origin and ADMIN_GOOGLE_SUB_ALLOWLIST to comma-separated authorized Google subject IDs. Open /support/ on that host. Google subject IDs are the verified sub claims, not email addresses. Lookup requires the linked 24-character player ID from Settings → Game. Guests have no server purchase history.
4. Complete payments profile, create one-time products diamonds_100, diamonds_250, diamonds_600, diamonds_1800, starter_bundle, premium_pass and no_ads. Only the four packs are consumable. Set prices, territories and purchase options. Configure Play license testers, internal-track testers and TEST_GOOGLE_SUB_ALLOWLIST separately. Install through Play internal testing and verify the test payment label and test card before approving any order. A test build alone cannot prevent Google charging an incorrectly configured account.
5. Enable the Android Publisher API and grant minimum app-level purchase permissions. Store GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY on the server. Keep GOOGLE_PLAY_PACKAGE_NAME=com.gamingzonetycoon.app. Configure Play notifications through Pub/Sub with signed push to /api/play/notifications and set GOOGLE_PUBSUB_AUDIENCE and GOOGLE_PUBSUB_PUSH_SERVICE_ACCOUNT. Verify delivery and redelivery.
6. After tester setup, use VITE_BILLING_MODE=google and VITE_PAID_STORE_ENABLED=true in testing. Set BILLING_MODE=google and PAID_STORE_ENABLED=true on the testing API. Leave both billing modes disabled for production. To stop new test purchases while preserving restoration, keep Google mode and turn both paid-store switches off.
7. Test ads use Google sample IDs. For live ads configure AdMob verification, privacy messages, audience policy, app-ads.txt, VITE_ADMOB_APP_ID, VITE_ADMOB_REWARDED_ID and VITE_ADMOB_INTERSTITIAL_ID. Only production accepts VITE_ADS_MODE=live. Leave it disabled until consent, placement and reward delivery are verified.
8. Decide the refund policy for spent diamonds and one-time unlocks, what a deliberate lounge reset should preserve, and whether monthly membership will exist. It remains disabled.

## 4. Verification before release

- Google controls applicable developer verification, consent review, Play production access, app review and AdMob approval.
- On real devices test sign-in, switching, guest separation, two-device cloud conflicts, interrupted writes, corrupt saves and restore. Verify privacy options, ad dismissal, no-fill and no-ads ownership.
- Exercise approval, cancellation, delayed payments, duplicate delivery, interrupted consumption, reinstall, mixed diamond purchases, upgrade credit, chest rewards, Play refunds, revocations and signed notifications. Verify financial backups and a 16 KB Android device. ZIP alignment does not prove runtime compatibility.
- Production billing is deliberately locked in the client, Android plugin and API. The verifier accepts only Google test orders. Signed refund notices and a six-hourly voided purchase scan flag the wallet for review and block spending. Implement and verify the agreed reversal policy, missed-notification recovery on Google and reset/restore behavior before enabling real purchases. Test server-side ad verification if rewards will require it. No monthly membership or real transactions are enabled by these checks.

