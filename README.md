# AI Collaboration Studio

A local-first workspace for coordinating multiple independent AI providers, from requirements and debate to approved implementation and review. **Version 1.0.4-dev.3 (development candidate / 开发候选版) — local browser preview. macOS DMG installation is suspended pending verified Developer ID signing and notarization.**

[Download local preview (ZIP)](https://github.com/nick-yin/ai-collaboration-studio/archive/refs/heads/iteration/stability-handoff-1.0.4.zip) · [中文说明](README.zh-CN.md)

## Quick start (macOS local preview)

**[Download local preview (ZIP)](https://github.com/nick-yin/ai-collaboration-studio/archive/refs/heads/iteration/stability-handoff-1.0.4.zip)**

1. Install Node.js 22+ from [nodejs.org](https://nodejs.org/) if needed.
2. Install only the official AI command-line tools (CLIs) you want to use. Follow the links below, launch each tool in Terminal once, complete its official sign-in flow, and exit the tool before starting Studio. Skip this step for accounts you have already set up.
3. Extract the ZIP, double-click `Start Studio.command`, and keep Terminal running. The app opens in your browser at http://127.0.0.1:8765.
4. Open AI services, refresh connections and test each AI. Choose Solo or a collaboration mode and start a task.

### Official AI installation and sign-in guides

| AI | Official setup | Start after installation |
| --- | --- | --- |
| Codex | [OpenAI instructions](https://github.com/openai/codex#quickstart) | `codex` |
| Claude Code | [Anthropic quickstart](https://code.claude.com/docs/en/quickstart) | `claude` |
| Muse Code | [Meta Muse Code guide](https://dev.meta.ai/docs/muse-code) | `muse` |
| Gemini CLI (optional) | [Google Gemini CLI guide](https://geminicli.com/docs/get-started/) | `gemini` |

You do not need every AI. Start with one for solo mode or two for collaboration. A compatible installed CLI and eligible account are required. Provider policies, plan limits and fees apply; Studio does not provide AI credits. No separate OpenRouter account or Local Bridge is required for supported local CLI connections.

Both Apple Silicon and Intel Macs use the same source ZIP with the appropriate Node.js runtime. The local browser preview is not a native desktop installer, and cannot use the desktop's embedded CLI setup console. macOS may still block a downloaded launcher; if blocked, verify the source and follow [Apple's security guidance](https://support.apple.com/en-us/102445). Never disable Gatekeeper. If the local server is already running, open [http://127.0.0.1:8765](http://127.0.0.1:8765). For experienced users only, the reviewed source can alternatively be run with `node server.mjs` from the extracted directory; do not run a file reported damaged or disable macOS protections. Existing task folders are not overwritten by this download; back them up before migrating.

**DMG downloads are not recommended or supported for installation at present.** Older release candidates remain for development history, not for general use. The current DMG is ad-hoc signed but not notarized, and users have reported macOS blocking it. A formal desktop installer will return after Developer ID signing, notarization and clean-Mac installation tests.

## What it does

- Choose a solo agent or a team of 2–8 configured agents, pick a lead, and assign roles.
- Four execution modes: solo, lightweight, standard, deep. For a team of N members, approximate baseline calls are N+1, 5N+1, and 7N+1; solo uses 1–2. Actual provider usage may be higher.
- Let members analyze independently, critique real replies, ask user questions, wait for approval and collaborate on actual files. Invite additional members for review without changing the approved execution team.
- Share attachments, rename tasks, see run status and preview or download real outputs.
- Built-in CLI adapters: Codex, Claude Code, Muse Code, optional Gemini CLI. Their versions, account permissions, media tools and sandbox behavior depend on the installed vendor tools. Custom CLI adapters use an executable and JSON argument array containing `{prompt}`.
- One-click editable API presets for Doubao (Volcengine Ark), Kimi (China and international), DeepSeek, Qwen, and GLM. Supply your own API key and confirm your account’s supported model ID and regional endpoint (GLM model ID is intentionally blank). API usage is billed by the provider, separately from consumer subscriptions. Add other OpenAI-compatible text endpoints, including Ollama. Text endpoints save responses as Markdown during implementation; they cannot access binary attachments, operate the computer, execute code or generate media through this adapter.

## Run from source

Development only, Node.js 22.12+ and npm (Node 24 recommended). On Mac:
```sh
npm ci
npx install-electron
npm start
```
To build:
```sh
npm run dist:mac
```
The supplied GitHub Actions workflow builds ad-hoc signed, unnotarized macOS installers. Windows/Linux build targets are present but unsupported/unverified in this beta. Native terminal dependency may require platform build tools. English is the default interface language on first launch. Switch to 简体中文 using the language menu; the preference is saved locally.

Browser-only compatibility mode (Node 22+ for this preview): double-click `Start Studio.command` on macOS or run `node server.mjs` and open http://127.0.0.1:8765. Browser mode needs locally installed CLIs and cannot launch the embedded setup console.

## Migration, security and privacy

Stop the old V4 server; back up its `data/` folder. In the desktop service manager use “导入 V4 任务数据” to choose the original **data directory**. No old data is overwritten; duplicate task IDs are rejected. The app copies task records and workspaces and refreshes task history without a restart. Browser-only upgrade can retain the old data folder.

The app has a loopback-only service, per-session token, isolated Electron renderer, local task storage and no central model proxy. The CLI's own sandbox and tools determine permissions; media approval is prompt guidance, not a guaranteed technical boundary. Custom executable adapters are trusted local code, not sandboxed by Studio. Only configure trusted providers and never put credentials in attachments. API keys are stored locally (OS encryption when available in the desktop app; otherwise file permissions only), never returned from the settings endpoint or committed to Git. CLI credentials remain controlled by the vendor CLI. No provider API key is included with the app.

Review what you share with each model; task text and discussion context are sent to selected providers. A snapshot copy is available to CLI reviewers, while API reviewers only receive text and file-list metadata. Do not grant blanket permissions, publish from a task, or point tools at sensitive directories. On a multi-user machine, use separate OS accounts. This beta has not been independently security-audited.

## Development and status

`npm test` tests the actual HTTP orchestration against a mocked local API with selected participants, approval, solo mode, secret redaction, and renaming. Vendor accounts, GUI flows, production media generation and macOS packaging require real-device validation. The installer workflow is intentionally a prerelease until tested.

MIT license. AI brand names identify compatibility targets; this is an independent project, not an official product of those vendors.
