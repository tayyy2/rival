# mk_east.sh "class class": builds into S/east/out, two at a time
S=@TOOLS@; cd "$S"; mkdir -p east/log
echo $1 | tr ' ' '\n' | xargs -P 2 -I{} sh -c "blender/blender-4.5.18-windows-x64/blender.exe -b --factory-startup -t 3 --python bl/make_east.py -- {} > east/log/{}.log 2>&1; grep -E 'Error|error|line [0-9]+|WROTE|MADE|repaired|DBG' east/log/{}.log | sed 's#C:.*/##' | tail -14"
