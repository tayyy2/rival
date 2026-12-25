# สร้างโมเดลคน 25 ตัว โดยไม่ใช้ Blender

`build.mjs` ประกอบตัวละครจากชิ้นส่วนของโมเดลรุ่นแรก (หัว ตัว ผ้า เกราะ) แล้วเขียนไฟล์ glb ใหม่ สูตรของแต่ละตัวอยู่ใน `R` ส่วนสีผ้าอยู่ใน `src/game/rendering/outfits.ts`

โมเดลรุ่นแรกไม่อยู่ในโฟลเดอร์เกมแล้ว ดึงจาก git (commit `42caa12`):

```bash
cd tools/people
npm install --prefix . @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions sharp three
mkdir -p originals && git -C ../.. archive 42caa12 public/assets/fighters | tar -x -C originals --strip-components=2
node build.mjs krabi,impi          # ไม่ใส่ชื่อ = ทุกตัว เขียนทับ public/assets/fighters
node comps.mjs monk sash 20        # ดูชิ้นส่วนของโมเดลรุ่นแรก
node fingers.mjs ../../public/assets/fighters   # นับนิ้วมือของทุกตัว
```

อย่า commit `originals/` และ `node_modules/`
