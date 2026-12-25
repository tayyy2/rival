S=@TOOLS@; o=$1; shift; $S/blender/blender-4.5.18-windows-x64/blender.exe -b --factory-startup -t 2 --python $S/west_mont.py -- $S/shots/$o.png "$@" 2>&1 | grep -i error
