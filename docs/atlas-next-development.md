# Atlas — next development scope (23 December 2026)

Personal, offline-first Atlas and separate Finance app; do not expand into a general assistant. No paid speech API or automatic online speech fallback. API billing for optional text generation is separate. No credentials, publishing or production deployment needed for development.

| Workstream | Baseline / next acceptance gate |
|---|---|
| Adaptive travel interviewer | Implemented rule-based follow-ups, opt-in installed local model refinement, skip/finish/back, 4 questions with up to 6 and stored question/answer associations. Verify conversation and reload on phone. |
| Photo organisation | Existing manual grouping and original-photo picker. Add local date/GPS-derived suggestions with missing metadata fallback, user review, and no implicit uploads or location publication. |
| Trip planning | Add destination, itinerary, points of interest and indicative expenses with dates/currency, clearly distinguish estimates; generic destination research can use explicitly allowed public AI requests, not personal trip records. |
| Resumable uploads | Existing native persisted transfer queue; test network loss, process kill, relaunch, expired upload URLs, revoked photo access and duplicate prevention on real device. |
| Expressive voice (zero paid calls) | Installed offline TTS selector, quality/locale ranking and bounded adaptive pitch/rate implemented. Next: evaluate a free open-weight offline neural TTS pack (e.g. Kokoro via a compatible Android runtime); check exact model/voice licensing, hashes, storage/RAM, first speech latency, temperature, battery and intelligibility on Galaxy S25 FE. No neural pack bundled yet. Explicit opt-in download, no paid fallback; user can audition voices, including warm/sweet delivery. |
| Continuous conversation | Existing individual speech turns; implement opt-in speak/listen loop with interruption, timeout, visible mic state, audio focus, no self-transcription, stop on background/lock, and typed fallback. Unify wake path with the chosen offline engine. |
| Native private API | Wire authenticated Android text generation to configured private provider, verify authorization per request and fail closed. No provider keys in APK. |
| Gemini free tier | Existing guarded public-task routing foundation; enforce quotas, bounded cache/retry and backoff. Never forward finance, private travel, transcripts, personal identifiers or private context. Verify with synthetic payloads. |
| Spending limits / monitoring | Existing server budget/routing foundation; verify per-account hard limits, usage counters, failure handling, and user-facing monitoring, independently of voice. |
| Local context | Use scoped module summaries locally, no unrelated module access, lock/logout clears in-memory sensitive context. |
| Bixby | Verify ordinary app-open command on S25 FE and one-tap/voice activation of Atlas assistant; test direct entry where supported. Do not promise permanent developer capsule access. |
| Finance notifications | Local spending alert foundation exists. Refine grouped, stylish expandable notifications, actions into authenticated transaction detail, quiet hours, weekly summaries, dedupe and adjustable tone/frequency. Respect lock-screen privacy; action labels and optional lines must fit system notification templates. |
| Finance insights | Existing unusual-spend, recurring-payment, savings and forecast services. Add weekly/monthly locally calculated summaries, optional consented private AI language polish, recurring/possible subscription confirmation and forecast confidence. Ensure income, refunds and transfers aren't misclassified. Never shame essential or hardship-related spending; roast discretionary patterns only, no banned word from user's preference. |
| Google auth / backup | Complete native account picker and direct home routing; verify restore on clean installation using disposable test account/records, not live data. Test cancel, expiry, offline and wrong account. |
| ZDR and retention | Validate CompactifAI account/endpoint coverage and any exceptions before enabling private traffic. Voice stays offline; if cloud speech were ever proposed it would require separate retention evidence and explicit policy change. Provider failure must never route private data to Gemini or other unapproved services. |
| Design | Preserve chosen Finance visual identity; refine shared type, spacing, motion (reduced-motion support), haptics, loading/empty/error states, Control Center simplicity and accessibility. Trip visual direction remains image-led and frosted glass; no standalone gallery/video. |
| Performance | Baseline and measure startup, frame smoothness, UI memory, background/battery consumption, gallery thumbnail limits, file transfers and native model loading on phone. Fix regressions before release. |

## Release gates
1. Unit and build tests for both apps, no secret leakage; confirm project checkpoint.
2. Test signed APKs on Galaxy S25 FE: auth, backup, privacy, offline mic and voice, interruption/resume, upload and Bixby. Verify download-free core flows and no paid voice billing.
3. Validate real account/provider setup only when user chooses to configure it. Use synthetic test data until verified.
4. Final release candidate after device testing; no public deployment or publication without approval.

## Second development checkpoint
- Source: optional in-process Kokoro/Sherpa adapter with 11 documented English speaker IDs, default candidate Bella, offline speech formatting/prosody, memory-only audio, explicit digest-verified build assets; no paid voice API. Pack binaries and device benchmarks are still absent. See [neural voice setup](atlas-neural-voice.md).
- Source: continuous half-duplex conversation, session/request matching, distinct natural-completion event, bounded timeouts, foreground/lock cleanup; no automatic microphone on Bixby deep link. Added `atlas://assistant` route without adding a module launcher. Samsung voice routing is device-dependent and remains unverified.
- Source: opt-in EXIF grouping on selected photos, transient metadata, confirm/rename/discard suggestions. No automatic uploads. Explicit local AI trip plan (up to seven days), vetted shape and clear draft status; removed automatic legacy API transmission of personal itinerary.
- Source: local weekly/monthly reviewed-ledger summaries; spending notification action opens a matching local transaction. Existing private commentary, recurrence, savings, forecast and public-only free-tier server controls remain in place.
- Still requires native build/device tests, model acquisition/compatibility, real provider ZDR evidence, native Credential Manager Google auth (existing browser flow retained), clean-device recovery, process-death upload validation, comprehensive design/performance polish, and native Atlas account support distinct from the existing Finance-only session. No production change or billable requests.
