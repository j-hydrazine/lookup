#!/bin/bash
set -euo pipefail
tree_demo_dir="$(cd "$(dirname "$0")" && pwd)"
# A persistent demo garden, separate from the existing garden and hardware config.
export TREE_DEMO_DATA="$tree_demo_dir/.data/intro-connected-preview"
exec bash "$tree_demo_dir/run.command"
