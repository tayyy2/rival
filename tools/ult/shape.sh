S=@TOOLS@; cd $S/ult
NODE_PATH="@REPO@/node_modules" "@REPO@/node_modules/.bin/esbuild" shape.ts --bundle --log-override:empty-import-meta=silent --outfile=shape.js --log-level=error || exit 1
until mkdir $S/gpu.lock 2>/dev/null; do sleep 1; done; trap "rmdir $S/gpu.lock" EXIT; node $S/run.cjs 1 30 1 "shp=http://127.0.0.1:4599/s/ult/shape.html?n=$1&sfx=$2"
