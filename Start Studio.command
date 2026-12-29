#!/bin/zsh
cd "${0:A:h}"
export PATH="$HOME/.local/bin:$HOME/bin:/opt/homebrew/bin:/usr/local/bin:$HOME/.npm-global/bin:$PATH"
if ! command -v node >/dev/null; then
  echo '需要 Node.js 20 或更高版本：https://nodejs.org/'
  read '?按回车退出'; exit 1
fi
if /usr/sbin/lsof -nP -iTCP:8765 -sTCP:LISTEN >/dev/null 2>&1; then
  echo '端口 8765 已被占用：请返回旧 Studio 终端窗口按 Control+C 停止服务，再重新双击启动。'
  read '?按回车退出'; exit 1
fi
( sleep 1; open http://127.0.0.1:8765 ) &
node server.mjs
read '?按回车关闭'
