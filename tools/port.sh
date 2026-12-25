cd "@REPO@"; NODE_PATH="$PWD/node_modules" node_modules/.bin/esbuild @TOOLS@/conv/port.ts --bundle --log-override:empty-import-meta=silent --outfile=@TOOLS@/conv/port.js --log-level=error || exit 1
until mkdir @TOOLS@/gpu.lock 2>/dev/null; do sleep 1; done; trap "rmdir @TOOLS@/gpu.lock" EXIT
node @TOOLS@/run.cjs 1 60 1 "p0=http://127.0.0.1:4599/s/conv/port.html?part=0,2" "p1=http://127.0.0.1:4599/s/conv/port.html?part=1,2"
