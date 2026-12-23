# Atlas and Atlas Finance — pre-APK checkpoint, 23 December 2026

## Scope and local evidence

- Speed-first built-in offline Android speech remains the default. Optional neural pack is excluded from the normal APKs; no paid speech or cloud voice is required. Actual response latency and installed voice availability remain phone tests.
- Atlas 2.4.2 (50) and standalone Finance 1.0.2 (3) are proposed update versions. Prior actual signed package/version must be verified; do not substitute an Atlas preview for Finance or change an installed package's ID or signing key.
- Fixed repeated native bridge registration, Finance companion idle polling, disabled-module test expectations, AI cancellation and task validation, conservative CompactifAI quota reservations and source-bundle isolation. GLM 5.3 previously reserved less than published pricing; new rate includes headroom (see https://docs.compactif.ai/pricing). Reservations are estimates, not billing telemetry. No provider calls.
- Prisma generation and schema validation, TypeScript and 750 TypeScript regression tests plus 17 mobile packaging tests passed. Final Atlas and Finance web bundles generated 252 and 74 assets respectively. Both bundle graphs pass the server-module exclusion guard. A web/backend production compilation passed using a dummy database; data-dependent public pages cannot be validated with that fixture. No generated artifacts were published.
- Android native compilation/tests and APK signer inspection cannot be run in this environment: no Android SDK or javac. No real-device or browser visual acceptance. Source assertions are not equivalent to those tests.

## Preserve existing signing and Google configuration

Previous Finance update workflow succeeded on 22 December: https://github.com/Saikrishna65/life-atlas/actions/runs/51056710562 . Use the actual previous signed APKs (not an arbitrary old repository APK); inspect installed Atlas ID (`com.lifeatlas.app` or `com.lifeatlas.app.next`) and Finance ID (`com.lifeatlas.finance`), existing certificate SHA-1 and SHA-256 and version codes. Use the existing Google project and web OAuth client ID, existing Android OAuth registrations and signing mechanism. Do not generate a new key or uninstall. The existing signing service/workflow authorization must be respected. Both apps share a signer for the in-app companion installer.

On a trusted build machine with preserved debug signing keystore, JDK/Android SDK build-tools 34, NDK and dependencies installed:

```sh
ATLAS_SIGNING_STORE=/secure/existing.keystore node scripts/release-pair.mjs --preflight /path/previous-atlas.apk /path/previous-finance.apk
# Only after separate build approval and preflight success:
ATLAS_SIGNING_STORE=/secure/existing.keystore node scripts/release-pair.mjs --build /path/previous-atlas.apk /path/previous-finance.apk work/release-pair
```

The local script checks existing identities, signing key and strictly increasing version codes, builds separate web and native packages, runs native tests, verifies both outputs, and writes checksums. It does not publish. If the existing signing key is only available through the authorized signing service, use that workflow with equivalent package/cert/version checks rather than exporting a key. These commands were not run here.

## Backend release gates (no live change)

Read-only production Neon inspection confirmed the initial migration, Finance sessions and account credentials are recorded; `20261223000300_atlas_inference_quota` and `20261223000400_native_google` are not recorded and their tables are absent. The older `20261117000100_website_studio` migration is not recorded although inspected columns/table shape are present; verify all its schema details and migration history before reconciling. Do not reset the database, blindly mark a migration, or change credentials. Test the additive migrations on an isolated database, then deploy only against the verified environment with authorization. Deploy native challenge/session routes and quota API before enabling native Google authentication. Verify actual Android OAuth package + SHA-1 registration before `ATLAS_NATIVE_GOOGLE_ENABLED=true`. Existing web sign-in and existing data must be preserved. No migration or deploy attempted.

Private AI stays disabled until the account/endpoint ZDR policy is confirmed, spending caps configured and an authorized synthetic request succeeds. Gemini public-only fixed-catalog routing must have operator-verified free quotas; no private fallback. No private or billable provider request was made. No personal database contents were read in this check.

## After APK build: device acceptance, before calling final release complete

1. Update both apps without uninstalling; confirm installed IDs, signatures and no unwanted launcher shortcuts. Test clean install on separate disposable test profile/account if available.
2. Native Google picker, cancellation, offline and expired session; successful sign-in must go Home, not cloud storage. Test lock, encrypted backup/restore and recovery after clean install using synthetic records.
3. Trip wishlist/date assignment and past trip import, local photo grouping, AI interview, preview/publish controls, interruption/restart upload dedupe and recovery on isolated test storage. Do not publish real photos for QA.
4. Finance: Kotak-only SMS permissions and parsing, dedupe, transfers/refunds, insights, opt-in roast/tone, notification action, lock-screen privacy, quiet hours and weekly/monthly summaries.
5. Atlas assistant: Bixby app/deep-link command (Samsung behavior), offline mic/TTS availability, interruption and continuous conversation, first-audio latency, startup and battery/memory profiling. No automatic cloud speech.
6. Confirm screen layout/contrast, slider gesture, reduced motion and haptics on S25 FE. Check real provider behavior only after explicit consent and verified retention/caps.

No APK assembled or published, no Vercel deployment, no Neon write, no new signing/OAuth credentials and no paid service usage during this checkpoint.
