cd @TOOLS@/stage/paint
J=();for s in "$@"; do node pano.cjs $s 8192 $s.png; J+=("$s=http://127.0.0.1:4611/g/paint/toweb.html?i=$s.png&q=0.9&o=public/assets/env/$s.webp"); done; node ../../run.cjs 1 60 0 "${J[@]}"
