#!/bin/zsh
set -eu
cd "${0:A:h}/web"
export PATH="/opt/homebrew/opt/node@24/bin:/usr/local/opt/node@24/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null || ! command -v pnpm >/dev/null; then
  echo "請先安裝 Node.js 24 與 pnpm，詳見 README.md。"
  exit 1
fi
if [[ ! -x node_modules/.bin/vite ]]; then
  pnpm install --frozen-lockfile --ignore-scripts
fi
pnpm build
echo "PlateWise 本機預覽 http://127.0.0.1:4187 ，按 Ctrl+C 結束。"
exec pnpm preview --host 127.0.0.1 --port 4187 --strictPort --open
