# Remakes scanned pictures of the stages. Needs a static server on :4603 that serves this work folder at /s/ and takes POST /out and /log (see ../server.cjs).
#   T=<work folder> NM=<node_modules with sharp> bash bake.sh trees <stage>... | scans | waves
# T/dl/mod: glTF trees, 2k. T/dl/tex: scanned surfaces. T/bakeout: <stage>.hdr as in public/assets/env. Names in trees.ts and scans.cjs. The painted skies are made by ../paint/bake.sh
B=$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd); export NM RAW=$T/bakeout OUT=${OUT:-$B/../../../public/assets/env} TEX=$T/dl/tex; what=$1; shift
page() { npx esbuild "$B/$1.ts" --bundle --outfile="$T/conv/$1.js" --log-level=error && echo "<body><script src=\"/s/conv/$1.js\"></script>" > "$T/conv/$1.html" && node "$T/run.cjs" 1 120 1 "$1=http://127.0.0.1:4603/s/conv/$1.html?$2"; }
case $what in
  # Pictures of the models, then turned into paint
  trees) for s in "$@"; do page trees "st=$s"; done; node "$B/trees.cjs" "$@"; for s in "$@"; do mv "$OUT/trees_$s.webp" "$T/bakeout/" && node "$B/../paint/trees.cjs" "$T/bakeout/trees_$s.webp" "$OUT/trees_$s.webp"; done ;;
  scans) node "$B/scans.cjs" "$@" ;;
  waves) node "$B/waves.cjs" ;;
esac
