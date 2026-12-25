S="@TOOLS@"
for w in "$@"; do ( "$S/blender/blender-4.5.18-windows-x64/blender.exe" -b --factory-startup --python "$S/weap/weapons.py" -- $w 2>&1 | grep -v "^Blender\|^$\|quit\|Saved" | tail -12 ) & done; wait
