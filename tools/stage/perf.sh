G=@TOOLS@/stage; cd "@REPO@"
for v in src orig; do NODE_PATH="$PWD/node_modules" node_modules/.bin/esbuild $G/perf.ts --bundle --alias:SRC=$G/$v --log-override:empty-import-meta=silent --outfile=$G/perf_$v.js --log-level=error; done
until mkdir $G/../gpu.lock 2>/dev/null; do sleep 1; done; trap "rmdir $G/../gpu.lock" EXIT
node $G/../run.cjs 1 40 1 "old=http://127.0.0.1:4611/g/shot.html?js=perf_orig" "new=http://127.0.0.1:4611/g/shot.html?js=perf_src"
