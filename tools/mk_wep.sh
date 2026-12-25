S=@TOOLS@; cd "$S"
echo $1 | tr ' ' '\n' | xargs -P 2 -I{} sh -c "blender/blender-4.5.18-windows-x64/blender.exe -b --factory-startup -t 3 --python weap/weapons_east.py -- {} 2>&1 | grep -E 'Error|error|line [0-9]+|BUILT' | tail -8"
