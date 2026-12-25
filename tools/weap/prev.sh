S="@TOOLS@"; cd "@REPO@"
NODE_PATH="@REPO@/node_modules" node_modules/.bin/esbuild "$S/weap/prev.ts" --bundle --log-override:empty-import-meta=silent --outfile="$S/weap/prev.js" --log-level=error && B="http://127.0.0.1:4599/s/weap/prev.html?" && J=() && for a in "$@"; do J+=("${a%%=*}=$B${a#*=}"); done && node "$S/run.cjs" 3 60 1 "${J[@]}"
