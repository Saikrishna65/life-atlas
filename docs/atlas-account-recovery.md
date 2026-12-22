# Atlas account recovery — implementation status

This introduces account-owned **web app-data** backup. It is not yet a replacement for Android R2 media recovery, nor a complete Atlas account rollout. APK builds remain paused.

## Operator setup (once, not on each phone)

Configure these server-only variables on the deployed Atlas backend:

- `ATLAS_ACCOUNT_ORIGIN`: exact HTTPS origin, without trailing slash.
- `ATLAS_ACCOUNT_EMAIL`: the owner's verified Google email (provided privately in the setup conversation). Only this account is admitted; there is no public registration.
- `ATLAS_GOOGLE_CLIENT_ID` and `ATLAS_GOOGLE_CLIENT_SECRET`: Google OAuth web application credentials.
- `ATLAS_ACCOUNT_MASTER_KEY`: independent random 32-byte key represented as 64 hexadecimal characters. Keep an operator backup in a secret manager. Losing this key prevents account escrow recovery; do not rotate it without a re-encryption migration.

Register `<ATLAS_ACCOUNT_ORIGIN>/api/account/callback` as the exact Google OAuth redirect URI. The existing private Files storage backend and PostgreSQL configuration must also be working. Do not use NEXT_PUBLIC variables for secrets. No R2 credentials are migrated or sent to this service.

Open Control Room → Backup & Restore → Continue with Google → Connect app-data backup. Restore existing data before uploading from a replacement browser. Automatic app-data backup is opt-in and runs while Atlas is open. Phone originals and native gallery analysis are explicitly excluded from this new screen.

## Security and data boundaries

Google authorization-code flow uses state and PKCE. Profile identity comes directly from Google's authenticated userinfo endpoint, requiring a verified allowlisted email. Sessions are purpose-bound AES-GCM cookies: Secure, HttpOnly, SameSite=Lax, host-only, thirty-day expiry. Tokens are not retained. Mutations require the exact configured Origin and a custom header. Owner IDs derive from Google's stable subject, not a client-supplied email.

A random backup encryption secret is escrowed encrypted under the server master key at `atlas-system/accounts/<subject-hash>/recovery-v1.json`. PostgreSQL advisory locking serializes initial creation. A missing file can initialize a new account; unreadable or corrupt existing files fail rather than being replaced. Server access to recovery keys is an intentional change from device-only custody.

The new account vault endpoint binds every request to the session's vault. Existing quarantined sensitive APIs remain denied. Legacy backup links are preserved and cannot be automatically enrolled or replaced. The existing encrypted chunk and integrity-validation machinery is reused. Restoring replaces saved app-data sections, with explicit confirmation. Signing out clears this device's account backup connection, not its app data.

## Remaining before Android one-click recovery

- Native browser sign-in handoff with verified app links and securely stored device sessions (Google login must not run inside the embedded WebView).
- Enroll existing native private-media encryption keys and R2 connections with explicit migration consent, without creating incompatible replacement keys.
- Coordinate native originals, gallery organisation and app-data checkpoints into one restore manifest; distinguish partial from complete protection.
- Account device/session revocation, server key rotation, durable snapshot retention and migration/restore testing.
- Real provider/deployment verification and new-phone recovery testing. Unit tests are not evidence of these.

Public website publishing and existing private storage are unchanged. Do not discard existing recovery kits until a migrated backup has passed a restore rehearsal.

## Standalone Atlas Finance account recovery (feature branch, 22 December 2026)

Finance now has its own Google-account backup namespace. On a fresh phone, open Finance → Backup & restore → Continue with Google. Complete the external-browser login, return to the app, and tap Restore; no code, backup file, or user-managed encryption password is required. Automatic encrypted Finance snapshots are enabled for a new empty cloud vault, and held until Restore when a snapshot exists. Restore replaces local Finance records only with confirmation; sign-out preserves local records. Other Atlas sections retain their existing independent recovery behavior.

Before the **first signed APK release**, deploy the additive migration `20261222000100_finance_account_sessions` to Neon and deploy the corresponding account API over the configured HTTPS origin; verify existing Google OAuth settings above (never replace the operator master key). The two new tables contain temporary login grants and hashed revocable device sessions, not transaction records. The app uses an Android Keystore-protected session and Finance encryption secret; the browser never returns a bearer token in a URL. The app's return link merely opens the Finance screen. A one-time SHA-256 proof is redeemed through HTTPS. Sessions expire after 90 days; signing out revokes the current session. The existing server-held backup key remains necessary for restoring data. Automatic snapshots run while Finance is open/online, not as guaranteed background sync. Legacy standalone local links are never automatically migrated or erased; disconnecting them does not delete any data.

Release gates: verify the source bundle; deploy schema/backend with synthetic account fixtures; verify Google sign-in, wrong account, expiry, re-login, fresh-device restore, interrupted restore and SMS permission/delivery on the target Android device; verify the original Atlas signing certificate, companion manifest and Finance APK signature; then deliver a single coordinated signed release. Neither the migration nor the APK build is run by source-review commits.

### Kotak missed-message reconciliation

Automatic capture begins when you first enable tracking (or clear tracking metadata). It does not silently import older history; a manual date-range import is separate. Direct SMS capture scans the local inbox on Finance startup/resume using Android's receipt date and a stable row cursor; the original send time identifies the alert. Checkpoints persist only after rows were handled, with a 24-hour overlap to cover late provider writes and a bounded batch/queue. When the review queue is full, scanning stops without skipping the next row, then resumes when space is available. Google Messages previews are a fallback, not a simultaneous second feed when direct SMS permissions are granted. Banks may still not deliver an SMS at all; no tracker can reconstruct a missing bank message without an alternative source.

The parser recognizes explicit Kotak `on DD-MM-YY` / `on DD-MMM-YYYY` dates in IST and optional times; when only the date differs from the sent timestamp, the record uses a date-only anchor and notes the unknown time. Before the cutoff, older delayed alerts are excluded; same-day date-only alerts cannot be timed precisely. Direct messages without bank references use their durable message ID as the ledger external identifier rather than collapsing all same-day same-merchant/same-amount payments. Unsupported but potentially financial messages stay in local review for inspection. No SMS body, payment details, or personal spending aggregates are transmitted to free Gemini. The existing local merchant rule and similarity classifier is the offline-first implementation; free-tier Gemini terms prohibit submission of sensitive or personal information.

Native Android validation still requires an actual Android SDK and target device: permission grant/revocation, airplane-mode SMS delivered after reconnect, process force-stop and reopen, queue saturation, interrupted scan, explicit history import, and distinct repeated payments. Source tests use synthetic messages only.
