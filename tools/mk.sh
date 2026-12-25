# mk.sh "class class" : builds the outfits in parallel (max 5 at a time) and copies them into the project
S=@TOOLS@; cd "$S"
echo $1 | tr ' ' '\n' | xargs -P 5 -I{} sh -c "blender/blender-4.5.18-windows-x64/blender.exe -b --factory-startup -t 3 --python bl/make.py -- {} > out/{}.log 2>&1; grep -E 'Error|error|exploded|line [0-9]+|WROTE|MADE' out/{}.log | sed 's#C:.*/##' | tail -8; [ -f out/{}.glb ] && grep -q MADE out/{}.log && cp out/{}.glb '@REPO@/public/assets/fighters/'"
