# view.sh "name=w=daab,rapier&v=0.4:0.7:0:0,0:0.2:180:20&cols=1"  -> shots/name.jpg   (needs conv/server.cjs running)
S=@TOOLS@; cd "@REPO@"; NODE_PATH="@REPO@/node_modules" "@REPO@/node_modules/.bin/esbuild" $S/weapons/view.ts --bundle --outfile=$S/weapons/view.js --log-level=error || exit 1
J=(); for a in "$@"; do J+=("${a%%=*}=http://127.0.0.1:4599/s/weapons/view.html?${a#*=}"); done; node $S/run.cjs 1 60 1 "${J[@]}"
