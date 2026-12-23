# Atlas recovery checkpoint — 2026-12-23

Recovered source baseline: `9917f50cd15b124ffb1b44143aee50176a301ae1` (standalone Finance branch). Later local-only development commits were unavailable from the restored workspace or remote. This is a reconstruction, not an exact restoration of those commits.

## Reconstructed
- Offline Finance spending reactions (108 templates), eligibility rules, preferences, quiet hours, daily cap, local Android notifications with lock-screen privacy. No provider request for normal reactions.
- Explicit Finance AI commentary using only the entered question and aggregate monthly amounts; no SMS or individual ledger rows.
- Public-only Gemini routing from a finite catalog, separate unbilled credential, fixed prompts, public response cache, bounded retry, no paid fallback without explicit selection. CompactifAI Carina for explicitly consented private questions; GLM only for explicitly selected deeper public guides.
- Account usage panel and conservative cost reservation limits with database-backed provider gates. Limits count reserved attempts, not provider billing. Both provider integrations are disabled by default; activation requires separate owner credentials, verification of the Gemini unbilled project and CompactifAI ZDR eligibility, and configured free quota values. No key is included.
- Disabled older direct browser/native generative cloud paths and legacy itinerary generator to avoid bypassing the new routing policy. Local assistant remains accessible.
- Additive database migration, not yet applied to a live database.

## Remaining
- Restore the later main Atlas trip lifecycle redesign (saved destinations, dated plans, photo selection, voice interview, reviewed web publication), remove obsolete Gallery/Video entry points and install shortcuts, simplify control center.
- Restore later native Google sign-in and full assistant entry/voice workflow and notification inbox refinements. New public guide UI is in the browser account panel; paid private chat is not yet wired to main mobile voice/chat.
- Validate provider endpoints/model IDs and quotas using owner-configured accounts, confirm data retention terms, test database locking/migration and Android install/notification behavior. No production changes or APK generated here.
- The existing date-sensitive upcoming-trip fixture was corrected to use relative dates; check current test output before release.

## Trip redesign checkpoint
- Rebuilt the mobile trip collection and destination creation/detail UI with panoramic photography, glass surfaces, high-contrast controls and three lifecycle shelves (Saved, Upcoming, Memories). Name is required, image and dates are optional. Dates can be added later.
- Completed trips now have a resumable, local story editor: native photo picker grouped by place, four offline interview questions with typing, optional on-device dictation and speech playback, skippable answers, local draft and explicit website publication approval. Optional local-model polish or owner-authenticated private AI on web; no automatic cloud request or photo upload. This is guided turn-taking, not a continuous Live voice session.
- Simplified home/companion app entry points; Finance stays separate, Music stays accessible, Gallery and Video no longer appear as shortcuts; Android launcher aliases default disabled. Existing routes, old data, advanced trip tools and website publishing safeguards remain for compatibility. Previously pinned Android shortcuts may need manual removal.
- Mobile web bundle and TypeScript checks succeeded. Lifecycle tests passed. Browser screenshots and full interactive checks require Chromium, unavailable in this workspace; native Android, private provider connectivity and real R2 publishing remain unverified. No APK built, production migration or deployment made.
