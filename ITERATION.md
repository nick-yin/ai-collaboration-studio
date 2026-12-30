# 1.0.4-dev.1 — stability and task handoff candidate
Development and review only. Do not overwrite a working installation or distribute this candidate as a release.

## Task handoff
Open a task and select **Task handoff** (交接任务). Copy the compact Markdown into the receiving AI conversation, or download the full Markdown record and attach it. It contains the task ID, original request, user messages, saved plan (which may be stale), latest AI opinions, open questions, pending replies, attempt counts and file names. The full export also includes the chronological discussion. Review before sharing; text may itself contain sensitive information. File contents are not automatically included. No provider credential store is copied or remote upload performed. Enable local sync to maintain a private, atomically updated Markdown file at a stable path for local agents to read. The user chooses whether to share that path. It is not a live bidirectional sync across separate cloud services, automatic injection into another chat, or new approval.

## Stability
- Node 22+ source launcher: reuse the same data instance and resolve a conflicting port; open only after readiness. New data uses a stable user folder; a legacy source/data folder is preserved.
- Stop the old version completely before migrating. Keep a separate copy of its data. For a source-only test use a separate destination and run `node migrate-data.mjs OLD_DATA NEW_DATA` (destination must be an existing empty folder), then set STUDIO_DATA to that folder when launching. Desktop import also asks for confirmation. Duplicates abort; source is untouched aside from a temporary lock; a backup snapshot is made. Credentials are intentionally not migrated. Do not run the old and new version on the same data.
- Discussion: adjustable soft response length, compact recent AI context preserving user messages, multi-recipient @, manual continuation, round and execution checkpoints. Retrying a failed step may repeat partial side effects of the failed attempt; review output before approving retry.
- Source tests: `npm test` (six tests, using simulated API providers, no real account usage). Covers handoff/authentication, launch collision, migration, selective retry, multi-recipient reply, execution resume and baseline provider/task flows.

## Acceptance before release
- Muse: macOS Apple Silicon fresh install and existing V4 migration; actual Codex, Claude and Muse signed-in accounts; multi-turn discussion and independent external handoff; media/file deliverable permissions; compare real task token use against V4. No verified 50% reduction claim.
- Claude: review user flow, error messages, plan approval and remaining P1/P2 requirements.
- Native Apple Developer ID signing and notarization remain pending. Source launch is not a guarantee of Gatekeeper acceptance. Test-only DMGs are not approved for distribution.
- Do not publish or merge without acceptance. Workflow is test-only and manual build artifacts are explicitly not notarized.
