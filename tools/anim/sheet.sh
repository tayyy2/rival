# sheet.sh key 'jobs' [extra query]
S=@TOOLS@; cd "@REPO@"; NODE_PATH="$PWD/node_modules" node_modules/.bin/esbuild $S/anim/sheet.ts --bundle --log-override:empty-import-meta=silent --outfile=$S/anim/sheet.js --log-level=error || exit 1
until mkdir $S/gpu.lock 2>/dev/null; do sleep 1; done; trap "rmdir $S/gpu.lock" EXIT
node $S/run.cjs 1 70 1 "an_$1=http://127.0.0.1:4599/s/anim/sheet.html?j=$2&$3"
