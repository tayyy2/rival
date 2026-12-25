S=@TOOLS@
node $S/west/build.cjs || exit 1; . $S/west/lock.sh
OV=over=fighters/valkyrie,fighters/warden,fighters/valiant,fighters/dragoon,fighters/breaker,fighters/executioner,weapons/sky_spear,weapons/bronze_shield,outfits/hair,outfits/feather,outfits/polish,outfits/knot,outfits/ornate,outfits/ember,outfits/horn
J=(); for a in "$@"; do J+=("${a%%=*}=http://127.0.0.1:4599/s/west/prev.html?$OV&${a#*=}"); done; node "$S/run.cjs" 2 45 1 "${J[@]}"
