# AI Collaboration Studio

A local-first workspace for coordinating multiple independent AI providers, from requirements and debate to approved implementation and review. **Version 1.0.2 — ad-hoc signed desktop release candidate; real-device validation is still required.**

[中文说明](README.zh-CN.md) · [Releases](https://github.com/nick-yin/ai-collaboration-studio/releases)

## What it does

- Choose a solo agent or a team of 2–8 configured agents, pick a lead, and assign roles.
- Four execution modes: solo, lightweight, standard, deep. For a team of N members, approximate baseline calls are N+1, 5N+1, and 7N+1; solo uses 1–2. Actual provider usage may be higher.
- Let members analyze independently, critique real replies, ask user questions, wait for approval and collaborate on actual files. Invite additional members for review without changing the approved execution team.
- Share attachments, rename tasks, see run status and preview or download real outputs.
- Built-in CLI adapters: Codex, Claude Code, Muse Code, optional Gemini CLI. Their versions, account permissions, media tools and sandbox behavior depend on the installed vendor tools. Custom CLI adapters use an executable and JSON argument array containing `{prompt}`.
- One-click editable API presets for Doubao (Volcengine Ark), Kimi (China and international), DeepSeek, Qwen, and GLM. Supply your own API key and confirm your account’s supported model ID and regional endpoint (GLM model ID is intentionally blank). API usage is billed by the provider, separately from consumer subscriptions. Add other OpenAI-compatible text endpoints, including Ollama. Text endpoints save responses as Markdown during implementation; they cannot access binary attachments, operate the computer, execute code or generate media through this adapter.

## Install (desktop beta)

Once a DMG is available in Releases, download the build for your Mac architecture, open it, drag the app into Applications, and launch it. Version 1.0.2 uses an ad-hoc integrity signature verified during CI; it is not Developer ID-signed or notarized. macOS may still block a download. Do not disable system security. If macOS reports damage, do not run that copy; report it. A trusted public installer requires a Developer ID certificate and notarization.

Open **AI services** and select **Connect account**. The app installs a supported CLI if needed, then starts the official login flow in the embedded console or official browser. Advanced API and custom CLI configuration is collapsed by default. Kimi Code is included as an optional account-based adapter. Existing compatible CLI installations can be reused. Muse uses its official macOS installer through the same embedded console. A configured endpoint or installed CLI is not proof of authentication; use the explicit Test Connection button (one real minimal model request) or a small solo task. Your subscriptions, API usage and charges are separate.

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

Browser-only compatibility mode (Node 20+): double-click `Start Studio.command` on macOS or run `node server.mjs` and open http://127.0.0.1:8765. Browser mode needs locally installed CLIs and cannot launch the embedded setup console.

## Migration, security and privacy

Stop the old V4 server; back up its `data/` folder. In the desktop service manager use “导入 V4 任务数据” to choose the original **data directory**. No old data is overwritten; duplicate task IDs are rejected. The app copies task records and workspaces, then restarts. Browser-only upgrade can retain the old data folder.

The app has a loopback-only service, per-session token, isolated Electron renderer, local task storage and no central model proxy. The CLI's own sandbox and tools determine permissions; media approval is prompt guidance, not a guaranteed technical boundary. Custom executable adapters are trusted local code, not sandboxed by Studio. Only configure trusted providers and never put credentials in attachments. API keys are stored locally (OS encryption when available in the desktop app; otherwise file permissions only), never returned from the settings endpoint or committed to Git. CLI credentials remain controlled by the vendor CLI. No provider API key is included with the app.

Review what you share with each model; task text and discussion context are sent to selected providers. A snapshot copy is available to CLI reviewers, while API reviewers only receive text and file-list metadata. Do not grant blanket permissions, publish from a task, or point tools at sensitive directories. On a multi-user machine, use separate OS accounts. This beta has not been independently security-audited.

## Development and status

`npm test` tests the actual HTTP orchestration against a mocked local API with selected participants, approval, solo mode, secret redaction, and renaming. Vendor accounts, GUI flows, production media generation and macOS packaging require real-device validation. The installer workflow is intentionally a prerelease until tested.

MIT license. AI brand names identify compatibility targets; this is an independent project, not an official product of those vendors.
