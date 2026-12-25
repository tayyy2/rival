# refresh my preview copy of the outfits from the project
S=@TOOLS@
sed -e 's/^const OUTFITS: Record<FighterClass, /export const OUTFITS: Record<string, /' -e 's/^const FABRICS/export const FABRICS/' "@REPO@/src/game/rendering/outfits.ts" > $S/east/outfits.ts
