. @TOOLS@/west/lock.sh
cd "@REPO@"; NODE_PATH="@REPO@/node_modules" node_modules/.bin/esbuild $S/west/conv.ts --bundle --outfile=$S/west/conv.js --log-level=error; J=(); for n in "$@"; do J+=("cv_$n=http://127.0.0.1:4599/s/west/conv.html?n=$n"); done; node $S/run.cjs 2 90 0 "${J[@]}"
