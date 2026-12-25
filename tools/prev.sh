S="@TOOLS@"; cd "@REPO@"
NODE_PATH="@REPO@/node_modules" node_modules/.bin/esbuild "$S/conv/prev.ts" --bundle --log-override:empty-import-meta=silent --outfile="$S/conv/prev.js" --log-level=error && B="http://127.0.0.1:4599/s/conv/prev.html?" && J=() && for a in "$@"; do J+=("${a%%=*}=$B${a#*=}"); done && node "$S/run.cjs" 3 60 1 "${J[@]}"
