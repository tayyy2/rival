S="@TOOLS@"; cd "@REPO@"
NODE_PATH="@REPO@/node_modules" node_modules/.bin/esbuild "$S/sim/gap.ts" --bundle --log-override:empty-import-meta=silent --outfile="$S/sim/gap.js" --log-level=error || exit 1
J=(); for i in 0 1 2 3 4 5; do J+=("gap$i=http://127.0.0.1:4599/s/sim/gap.html?part=$i,6&r=$1&diff=master"); done; node "$S/run_big.cjs" 6 80 1 "${J[@]}" > "$S/sim/gapraw.txt"; node "$S/sim/gapsum.cjs"
