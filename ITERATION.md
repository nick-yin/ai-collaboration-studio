# 1.0.4-dev.3 — stability and task handoff candidate
Development and review only. Do not overwrite a working installation or distribute this candidate as a release.

## Task handoff
Open a task and select **Task handoff** (交接任务). Copy the compact Markdown into the receiving AI conversation, or download the full Markdown record and attach it. It contains the task ID, original request, user messages, current confirmed plan status (stale plans are not presented as current decisions), latest AI opinions, open questions, pending replies, attempt counts and file names. The full export also includes the chronological discussion. Review before sharing; text may itself contain sensitive information. File contents are not automatically included. No provider credential store is copied or remote upload performed. Enable local sync to maintain a private, atomically updated Markdown file at a stable path for local agents to read. The user chooses whether to share that path. It is not a live bidirectional sync across separate cloud services, automatic injection into another chat, or new approval.

## Stability
- Node 22+ source launcher: reuse the same data instance and resolve a conflicting port; open only after readiness. New data uses a stable user folder; a legacy source/data folder is preserved.
- Stop the old version completely before migrating. Keep a separate copy of its data. For a source-only test use a separate destination and run `node migrate-data.mjs OLD_DATA NEW_DATA` (destination must be an existing empty folder), then set STUDIO_DATA to that folder when launching. Desktop import also asks for confirmation. Duplicates abort; source is untouched aside from a temporary lock; a backup snapshot is made. Credentials are intentionally not migrated. Do not run the old and new version on the same data.
- Discussion: adjustable soft response length, compact recent AI context preserving user messages, multi-recipient @, manual continuation, round and execution checkpoints. Retrying a failed step may repeat partial side effects of the failed attempt; review output before approving retry.
- Source tests: `npm test` (regression tests, using simulated API providers, no real account usage). Covers handoff/authentication, launch collision, migration, selective retry, multi-recipient reply, execution resume and baseline provider/task flows.

## Acceptance before release
- Muse: macOS Apple Silicon fresh install and existing V4 migration; actual Codex, Claude and Muse signed-in accounts; multi-turn discussion and independent external handoff; media/file deliverable permissions; compare real task token use against V4. No verified 50% reduction claim.
- Claude: review user flow, error messages, plan approval and remaining P1/P2 requirements.
- Native Apple Developer ID signing and notarization remain pending. Source launch is not a guarantee of Gatekeeper acceptance. Test-only DMGs are not approved for distribution.
- Do not publish or merge without acceptance. Workflow is test-only and manual build artifacts are explicitly not notarized.

## dev.2 — verification fixes
Claude's source review identified broken invite/production routes, stale plan and missing critical selections in the compact handoff, no web migration UI and single-provider onboarding. Fixed the undefined text variable; added explicit current decisions and selectable original messages; invalidated plans after feedback; added a local import dialog with explicit stop/backup confirmation; automatically select Solo when exactly one provider is available. Import checks for source record changes and symlink task directories, refuses duplicate IDs, and leaves the source intact. Older V4 has no process lock: stopping it is still required. CLI review copies files but cannot guarantee vendor sandbox read-only isolation. No user data or credentials included in the candidate archive.

Acceptance: use a fresh disposable STUDIO_DATA folder and arbitrary port with Node 22+, never replace the running installation. For easiest source verification, unzip the candidate and run `npm test` (no dependencies needed for source tests); open the candidate with `STUDIO_DATA=/path/to/new-test-data PORT=0 node server.mjs` and open its printed URL. Use only backed-up or synthetic old task data for migration. Test terminated/occupied launches, invite and production, single-provider onboarding, handoff marked decisions, old-plan rejection, migration, and real account access. No public release until Muse and Claude complete independent acceptance.

## dev.3 — Claude independent retest
- Infer missing legacy plan-review markers from stored proposal provenance and subsequent user feedback; ambiguous legacy proposals require review. Never automatically approve historic work. A stale awaiting-approval task returns to discussion. Preserve approved execution history and original source data.
- Preserve the complete previous proposal in AI discussion context, labelled stale/unapproved; re-synthesize before confirming a revised plan, rather than sending obsolete discussion material as a current approval. Compact handoff warns and prevents copying unconfirmed stale decisions; full history stays exportable.
- Both import entry points use the same migration dialog, with a warning if another service listens on the default 8765 port. This is only a signal, not proof that V4 is running/stopped; the user must still stop old Studio and back up data.
- No macOS notarization, real-account validation or release claimed.
