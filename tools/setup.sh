#!/usr/bin/env bash
# Usage (Git Bash):  bash tools/setup.sh C:/strikebound-tools [path to rival-tools-data]
# Copies these scripts to a work folder without spaces and fills in this machine's paths.
set -e
[ -n "$1" ] || { echo "give a work folder, e.g. C:/strikebound-tools"; exit 1; }
REPO="$(cd "$(dirname "$0")/.." && { pwd -W 2>/dev/null || pwd; })"
mkdir -p "$1"; WORK="$(cd "$1" && { pwd -W 2>/dev/null || pwd; })"
cp -r "$REPO/tools/." "$WORK/"
mkdir -p "$WORK"/{shots,dist,prof,east/log,east/out,east/wout,east/tex_out,wout/fighters,wout/outfits,wout/weapons,out}
[ -n "$2" ] && cp -r "$2/." "$WORK/"
find "$WORK" -type f \( -name '*.py' -o -name '*.ts' -o -name '*.cjs' -o -name '*.js' -o -name '*.sh' -o -name '*.html' -o -name '*.ps1' \) ! -name setup.sh -size -300k ! -path '*/blender/*' \
  -exec sed -i "s#@TOOLS@#$WORK#g; s#@REPO@#$REPO#g" {} +
echo "ready: $WORK (repo: $REPO)"
