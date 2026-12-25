S=@TOOLS@; cd "@REPO@"; NODE_PATH="$PWD/node_modules" node_modules/.bin/esbuild $S/conv/act.ts --bundle --log-override:empty-import-meta=silent --outfile=$S/conv/act.js --log-level=error || exit 1
until mkdir $S/gpu.lock 2>/dev/null; do sleep 1; done; trap "rmdir $S/gpu.lock" EXIT
J=(); for a in "$@"; do J+=("${a%%=*}=http://127.0.0.1:4599/s/conv/act.html?j=${a#*=}"); done; node $S/run.cjs 1 45 1 "${J[@]}"
