# AI Collaboration Studio · 本地 AI 协作工作台

V1.0.4-dev.3 (development candidate / 开发候选版) 本地浏览器测试版。DMG 安装暂时停止推荐，待完成 Apple Developer ID 签名、公证和真机验证后再恢复。允许自由配置 AI 服务、自定义角色，独立执行或由 2–8 位成员组成团队。

## 安装与启动（macOS 本地测试版）

**[下载 ZIP 本地运行版](https://github.com/nick-yin/ai-collaboration-studio/archive/refs/heads/iteration/stability-handoff-1.0.4.zip)**

1. 如未安装 Node.js 22 或更新版本，请从 [nodejs.org](https://nodejs.org/) 安装。
2. 安装你想使用的官方 AI 命令行工具（CLI）。点击下方的官方安装指南，安装后在终端启动一次，按官方流程登录账户，然后退出该工具。以前已经完成安装和登录的用户可跳过这一步。
3. 解压 ZIP，双击 `Start Studio.command`，保持终端窗口运行。浏览器会打开 http://127.0.0.1:8765。
4. 打开「AI 服务管理」，刷新并测试连接；选择单人或多人协作模式。默认英文界面，可切换简体中文。

### 官方 AI 安装及登录入口

| AI | 官方安装指南 | 安装后启动命令 |
| --- | --- | --- |
| Codex | [OpenAI 安装说明](https://github.com/openai/codex#quickstart) | `codex` |
| Claude Code | [Anthropic 快速开始](https://code.claude.com/docs/en/quickstart) | `claude` |
| Muse Code | [Meta Muse Code 指南](https://dev.meta.ai/docs/muse-code) | `muse` |
| Gemini CLI（可选） | [Google Gemini CLI 指南](https://geminicli.com/docs/get-started/) | `gemini` |

无需安装所有 AI：一个即可使用单人模式，两个及以上可组建协作团队。账户必须符合相应厂商的授权、订阅、额度与收费规则；平台不提供模型额度。支持本地 CLI 的连接方式无需另外注册 OpenRouter 或安装 Local Bridge。

Apple Silicon 与 Intel Mac 使用同一份源码 ZIP，Node.js 应选择适合电脑的版本。本地浏览器版没有桌面客户端的内嵌 CLI 安装控制台。macOS 仍可能拦截下载的启动脚本；请先核验来源并参照 [Apple 安全说明](https://support.apple.com/en-us/102445)，不要关闭系统安全保护。若本地服务已启动，直接访问 [http://127.0.0.1:8765](http://127.0.0.1:8765)。熟悉终端的用户也可在解压目录使用 `node server.mjs` 运行已核验源码；不要运行被报告损坏的文件或关闭 macOS 安全保护。

**暂时请勿下载或安装旧 DMG。** 当前安装包未经过 Apple 公证，已有用户遇到 macOS 拦截。历史候选版仅作为开发记录；待签名、公证和全新设备验证完成后恢复正式客户端。

AI 服务管理提供豆包、Kimi、DeepSeek、Qwen、GLM 等 API 预设，需要自己的 API 凭证。API 费用与原客户端订阅独立；纯文本 API 不具备原生电脑操作、媒体生成和附件读取能力。自定义 CLI 权限与沙箱由供应商决定。

## 任务模式
单人 1–2 次调用；N 人精简 N+1 次，标准 5N+1 次，深度 7N+1 次。用户提问、邀请、额外制作、失败和模型内部调用会增加实际用量。选定团队、负责人、角色后提交任务；评议后由用户批准。支持改任务名称、继续发言、指定成员、素材、交付预览。

## V4 迁移
先停止旧服务，备份旧版 data/；在桌面「AI 服务管理」点击导入 V4 任务数据并选择旧 data 文件夹。重复任务不会被覆盖。浏览器兼容版可保留原 data/。
开发者构建桌面程序需要 Node.js 22.12+ 和 npm：`npm ci`、`npx install-electron`、`npm start`。浏览器兼容版仍可双击 Start Studio.command（本测试版要求 Node.js 22+ 与已安装的 CLI）。

## 安全与测试
任务、配置和附件保留在本地，仅向你选择的模型提供任务上下文。CLI 媒体授权属于提示层约束，实际工具权限以供应商为准。API 密钥在桌面模式优先使用系统加密；不可用时仅由本地文件权限保护。请勿将 data/、密钥或个人文件发布到 GitHub。
已通过模拟 API 的流程自动化测试。真实三家账号、图像视频工具、macOS 桌面登录与安装包、Windows/Linux 均待验证。本项目独立于各 AI 厂商，使用 MIT 开源协议。


### 账户连接
本地浏览器版需要先在各厂商官方 CLI 中完成安装及登录，然后回到 AI 服务管理测试连接。内嵌安装控制台仅为尚未恢复发布的桌面版功能。
