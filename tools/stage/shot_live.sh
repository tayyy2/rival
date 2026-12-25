# shot.sh [-old] key="query" ... ; renders with my src copy (or with the repo's own for -old)
S=@TOOLS@; R="@REPO@"; cd "$R"
SRC="@REPO@/src"; O=shot_live; PT=4611; [ "$1" = -old ] && { shift; SRC="$S/stage/orig"; O=shot_old; }
NODE_PATH="$R/node_modules" node_modules/.bin/esbuild "$S/stage/shot.ts" --bundle --alias:SRC="$SRC" --log-override:empty-import-meta=silent --outfile="$S/stage/$O.js" --log-level=error || exit 1
J=(); for a in "$@"; do J+=("${a%%=*}=http://127.0.0.1:$PT/g/shot.html?js=$O&${a#*=}"); done
until mkdir $S/gpu.lock 2>/dev/null; do sleep 1; done; trap "rmdir $S/gpu.lock" EXIT
timeout 100 node $S/run.cjs 1 45 1 "${J[@]}"
