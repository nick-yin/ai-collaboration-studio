#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="$HOME/.local/bin:$HOME/bin:/opt/homebrew/bin:/usr/local/bin:$HOME/.npm-global/bin:$PATH"
if ! command -v node >/dev/null || ! node -e 'process.exit(Number(process.versions.node.split(".")[0])>=22?0:1)'; then
  echo 'Node.js 22+ required / 需要 Node.js 22+ : https://nodejs.org/'
  read -r -p 'Press Return to close / 回车退出'; exit 1
fi
node launcher.mjs
status=$?
if [ "$status" -ne 0 ]; then read -r -p 'Press Return to close / 回车退出'; fi
exit "$status"
