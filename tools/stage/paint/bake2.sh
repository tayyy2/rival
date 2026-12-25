cd @TOOLS@/stage/paint
CROP=0,90,0,45 node pano.cjs puffs 8192 pf.png; CROP=0,90,0,45 node pano.cjs puffsa 8192 pfa.png
node ../../run.cjs 1 60 0 "puffs=http://127.0.0.1:4611/g/paint/puffs.html"
bash bake.sh sky ocean
