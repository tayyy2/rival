# look.sh "name=c=ronin,warden&v=front,side,back,head&slots=0,1" ...   -> shots/look_<name>.jpg  (one row per fighter, one column per view; 420x640 each)
# other options: only=<material,..> hide=<material,..> nw=1 (no weapon)
cd @REPO@; NODE_PATH="@REPO@/node_modules" @REPO@/node_modules/.bin/esbuild @TOOLS@/conv/look.ts --bundle --log-override:empty-import-meta=silent --outfile=@TOOLS@/conv/look.js --log-level=error || exit 1
args=(); for a in "$@"; do args+=("${a%%=*}=http://127.0.0.1:4599/s/conv/look.html?${a#*=}"); done
node @TOOLS@/run.cjs 1 100 1 "${args[@]}"
