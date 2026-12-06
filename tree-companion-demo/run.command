#!/bin/bash
set -euo pipefail
tree_demo_dir="$(cd "$(dirname "$0")" && pwd)"
cd "$tree_demo_dir"
if command -v node >/dev/null 2>&1; then
  tree_node="$(command -v node)"
elif [[ -x /Applications/ChatGPT.app/Contents/Resources/node ]]; then
  tree_node=/Applications/ChatGPT.app/Contents/Resources/node
else
  echo '请先安装 Node.js，然后在此目录运行 pnpm install。'
  exit 1
fi
if [[ ! -x native/macos-status/bin/macos-status || native/macos-status/main.m -nt native/macos-status/bin/macos-status ]]; then
  bash tools/build-macos-status.sh
fi
exec "$tree_node" "$tree_demo_dir/node_modules/electron/cli.js" "$tree_demo_dir"
