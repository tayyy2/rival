# install.sh class... : copies finished models, their textures and dyes into the project in one go
S=@TOOLS@; P="@REPO@"
for f in $S/wout/outfits/*.jpg; do cmp -s $f "$P/public/assets/outfits/$(basename $f)" || cp $f "$P/public/assets/outfits/"; done
ONLY="$*" node $S/west/patch.cjs "$P/src/game/rendering/outfits.ts" $S/west/new_outfits.ts && cmp -s $S/west/new_outfits.ts "$P/src/game/rendering/outfits.ts" || cp $S/west/new_outfits.ts "$P/src/game/rendering/outfits.ts"
for c in "$@"; do cp $S/wout/fighters/$c.glb "$P/public/assets/fighters/"; done
