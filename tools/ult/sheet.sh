# sheet.sh "<query>"  e.g. "cls=ronin,warden&stage=dawn&sfx=_d"
S=@TOOLS@; cd $S/ult
NODE_PATH="@REPO@/node_modules" "@REPO@/node_modules/.bin/esbuild" sheet.ts --bundle --log-override:empty-import-meta=silent --outfile=sheet.js --log-level=error || exit 1
for a in "$@"; do until mkdir $S/gpu.lock 2>/dev/null; do sleep 1; done; trap "rmdir $S/gpu.lock 2>/dev/null" EXIT
node $S/run.cjs 1 55 1 "ult=http://127.0.0.1:4599/s/ult/sheet.html?$a" | cut -c1-2500; rmdir $S/gpu.lock; trap - EXIT; sleep 1; done
