# Paints the surroundings of stages anew (about 2 minutes each): NM=<node_modules with sharp> RAW=<empty folder, 400 MB per stage> bash bake.sh courtyard dusk dawn sky ocean
# What is painted: stages.cjs. How it is painted: pano.cjs. How bright and colourful it looks in the game: looks.cjs. bake.cjs writes public/assets/env
B=$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd); export NM RAW
for s in "$@"; do node "$B/pano.cjs" $s 0 8192 "$RAW/${s}0.raw" && node "$B/pano.cjs" $s 1 8192 "$RAW/${s}1.raw" && node "$B/pano.cjs" $s 2 4096 "$RAW/${s}2.raw" && node "$B/bake.cjs" $s; done
