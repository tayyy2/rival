# mk_west.sh "class class": builds western fighters into wout/fighters (not into the project)
S=@TOOLS@; cd "$S"
echo $1 | tr ' ' '\n' | xargs -P 2 -I{} sh -c "blender/blender-4.5.18-windows-x64/blender.exe -b --factory-startup -t 3 --python bl/make_west.py -- {} > out/w_{}.log 2>&1; grep -E 'Error|error|exploded|line [0-9]+|WROTE|MADE|repaired|->' out/w_{}.log | sed 's#C:.*/##' | tail -${2:-14}"
