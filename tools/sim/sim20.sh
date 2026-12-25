# sim.sh <rounds per pair> [difficulty]
S="@TOOLS@"; cd "@REPO@"
NODE_PATH="@REPO@/node_modules" node_modules/.bin/esbuild "$S/sim/sim20.ts" --bundle --log-override:empty-import-meta=silent --outfile="$S/sim/sim20.js" --log-level=error || exit 1
J=(); for i in 0 1 2 3 4 5; do J+=("sim$i=http://127.0.0.1:4599/s/sim/sim20.html?part=$i,6&r=$1&diff=${2:-master}"); done; sed 's/slice(0,6000)/slice(0,900000)/' "$S/run.cjs" > "$S/run_big.cjs"; node "$S/run_big.cjs" 6 110 1 "${J[@]}" > "$S/sim/raw.txt"; node "$S/sim/sum.cjs"
