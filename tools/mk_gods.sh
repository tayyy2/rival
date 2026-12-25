S=@TOOLS@; cd "$S"
echo $1 | tr ' ' '\n' | xargs -P 2 -I{} sh -c "blender/blender-4.5.18-windows-x64/blender.exe -b --factory-startup -t 3 --python bl/make_gods.py -- {} > east/log/{}.log 2>&1; grep -E 'Error|error|line [0-9]+|WROTE|MADE|DBG|knuckle' east/log/{}.log | sed 's#C:.*/##' | cut -c1-900 | tail -14"
