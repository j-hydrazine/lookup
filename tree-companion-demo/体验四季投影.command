#!/bin/bash
set -euo pipefail
tree_demo_dir="$(cd "$(dirname "$0")" && pwd)"
if command -v node >/dev/null 2>&1; then
  tree_node="$(command -v node)"
else
  tree_node=/Applications/ChatGPT.app/Contents/Resources/node
fi
exec "$tree_node" "$tree_demo_dir/tools/preview-immersive.mjs"
