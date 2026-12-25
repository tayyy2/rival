# ev.sh key "query" : preview of unfinished fighters from S/east/out, GPU lock held during the browser run
S=@TOOLS@
node $S/east/build.cjs || exit 1
until mkdir $S/gpu.lock 2>/dev/null; do sleep 1; done; trap "rmdir $S/gpu.lock" EXIT
node $S/run.cjs 1 60 1 "$1=http://127.0.0.1:4599/s/east/east.html?$2"
