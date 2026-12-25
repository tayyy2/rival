# Strikebound: งานที่ทำแล้วและงานที่ต้องทำต่อ

อัปเดต 26 ธันวาคม 2026 โค้ดผ่าน `npm run lint` และ build ได้

## เริ่มบนเครื่องใหม่

1. ติดตั้ง Node.js และ Git แล้ว clone โปรเจกต์
2. รัน `npm install` แล้ว `npm run dev`
3. เปิด http://localhost:3000
4. ถ้าให้ Claude Code ทำต่อ ให้เปิดในโฟลเดอร์นี้แล้วพิมพ์ว่า "อ่าน HANDOFF.md แล้วทำต่อ"

แค่เล่นหรือแก้โค้ดเกม ทำตามนี้พอ ถ้าจะสร้างหรือแก้โมเดล 3D ให้ดูหัวข้อ "เครื่องมือ" ด้านล่าง

## มีอะไรในเกมแล้ว

- **ตัวละคร 31 ตัว** ทุกตัวเป็น**คนธรรมดา** ต่างกันที่ชุด อาวุธ และท่าทาง (ผู้ใช้ขอ ห้ามใส่เทพ ปีศาจ หรือเอฟเฟกต์ธาตุกลับ) ยกเว้นตัวพิเศษตัวเดียวคือ **Blaze** นักมวยหมัดไฟ (ผู้ใช้ขอ)
- เมนูแบ่ง 6 หมวด (`src/game/fighterGroups.ts`)

| หมวด | ตัวละคร (รหัสในโค้ด ถ้าไม่ตรงชื่อ) |
|---|---|
| Swords | Ronin, Vanguard, Shinobi, Valiant, Medjay (`anubis`), Smith (`surtr`), Fencer, Corsair, Gladiator |
| Polearms | Warden, Kensai, Monk, Dragoon, Shieldmaiden (`valkyrie`), Harvester (`reaper`), Mariner (`poseidon`), Impi |
| Heavy | Breaker, Executioner, Quarryman (`gaia`), Ocelotl (`jaguar`), Crusader |
| Twin | Berserker, Drummer (`raijin`), Dancer (`fujin`), Krabi, Ryukyu, Rajput |
| Fists | Pugilist (`asura`), Nak Muay |
| Special | Blaze |

- แต่ละตัวมีของตัวเองครบ: จุดเด่น (`src/game/combat/traits.ts`) คอมโบ ท่าหนัก ไม้ตาย ท่า blink ฉากจบ เสียง (`src/game/audio/fighterSounds.ts`) และรูปหน้าในเมนู (`public/assets/portraits/`)
- ไฟของ Blaze: ภาพอยู่ใน `src/game/rendering/fistFire.ts` ผลไฟไหม้อยู่ใน `src/game/combat/fire.ts`
- ไม้ตายทุกตัววิ่งเข้าไปหาคู่ต่อสู้ก่อนฟัน (`run` ใน `src/game/combat/ultimates.ts`) ล็อกเป้า ภาพช้าลงเล็กน้อย คู่ต่อสู้ขยับช้าลง **การ์ดกันได้** แต่ parry ไม่ได้ (ผู้ใช้ขอ)
- การตีใช้สเตมินา 30% ของค่าที่ตั้งไว้ (`STRIKE_COST` ใน `src/game/combat/attack.ts`) ค้างชาร์จกินช้าลง อย่างอื่นจ่ายเต็ม (ผู้ใช้ขอสองครั้ง)
- ตอนง้าง ตัวละครหันตามคู่ต่อสู้ (`TRACKING` ใน `attack.ts`) วิ่งวนหนีไม่พ้น แต่กลิ้งหรือ blink ยังหลบได้ (ผู้ใช้ขอ)
- ไม่มีป้าย P1/P2 บนหัว (ผู้ใช้ขอ) ดูว่าใครเป็นใครจากวงสีที่เท้า
- รอยฟันและประกายเป็นสีเหล็กบาง ๆ เหมือนกันทุกตัว (`swingTrail.ts`, `STEEL_SPARK` ใน `engine.ts`)
- **ท่าตีหนักแน่นและอ่านง่าย** (ผู้ใช้ขอ): ง้างไกลและค้างให้เห็นชั่วครู่ ฟันเร็ว ตัวจมลงตามแรง แล้วค้างปลายท่า ทำจากส่วนกลางครั้งเดียวได้ทุกตัวทุกท่า (`setClock`, `findLoadedPose`, `addWeight` ใน `src/game/animation/poseTrack.ts`) จังหวะหยุดตอนโดนอยู่ที่ `HITSTOP_RATE` ใน `engine.ts` ฝุ่นที่เท้าตอนตีหนักอยู่ใน `soundSwing`
- **ไม่มีการจับเวลาในยก** (ผู้ใช้ขอ) ยกจบเมื่อมีคนล้มเท่านั้น หน้าจอแสดง ∞
- 5 สนามเป็น**ภาพวาดแบบแอนิเมชันที่เคลื่อนไหว** ผู้ใช้ขอไม่เอาภาพถ่ายจริง: Courtyard ทุ่งหญ้ากับซากุระ, Dusk ทะเลสาบตอนพระอาทิตย์ตก, Dawn หุบเขาหมอกใต้แสงจันทร์, Sky ลานหินอ่อนเหนือเมฆ, Ocean ทะเลกับเกาะ
  - แต่ละสนามมี 3 ภาพใน `public/assets/env`: ฟ้ากับแผ่นดิน (`ชื่อ.webp`), เมฆไกล (`_far`), เมฆสูงกับเมฆใต้เท้า (`_near`) และแสง (`.hdr`) ภาพวาดด้วยโปรแกรมใน `tools/stage/paint`
  - การเคลื่อนไหว (เมฆลอย ขอบภาพขยับเบา ๆ ดาวกะพริบ ลมพัดทุ่งหญ้า) อยู่ใน `PANORAMA_GLSL` ของ `src/game/rendering/stageLight.ts` ความเร็วลมและแสงของแต่ละสนามอยู่ในตาราง LOOKS ของ `stageEnvironment.ts` ถ้าแก้ exposure หรือ grade ต้องแก้ `tools/stage/paint/looks.cjs` ให้ตรงกันแล้วทำภาพใหม่
  - พื้น เสา โคม และหินยังเป็นพื้นผิวละเอียด (`scans.ts`) ระดับคุณภาพภาพอยู่ใน `cinematicPipeline.ts` (QUALITY)
- สนาม Ocean ยืนสู้บนผิวน้ำจริง ไม่มีลานหิน (ผู้ใช้ขอ) ตัวน้ำอยู่ใน `src/game/maps/water.ts` วงคลื่นใต้เท้าอยู่ใน `src/game/rendering/waterSurface.ts`
- ช่วง "Ready" ก่อนเริ่มยกจะรอให้การ์ดจอเตรียมตัวละครและเอฟเฟกต์เสร็จก่อน ไม่เกิน 6 วินาที (`prepareAhead` ใน `engine.ts`) เพื่อไม่ให้กระตุกตอนสู้
- โหมด 2 คน สู้คอมพิวเตอร์ และฝึกซ้อม เล่นด้วยจอยได้

## ผลวัดล่าสุด (26 ธันวาคม 2026)

- สมดุล 31 ตัว (5,580 ยก คอมสู้คอมทุกคู่ คลาดเคลื่อนได้ราว 5%): ชนะ 44–56% ความยาวยกค่ากลาง 79 วินาที
- เป้าหมาย: ทุกตัวชนะ 42–58% และความยาวยก 60–85 วินาที ผู้ใช้ย้ำเรื่องนี้และไม่อยากให้เกมจบเร็วเกินไป
- อาวุธแตะตัวจริงตอนโดน (ห่างไม่เกิน 0.1 ม.): 98% จาก 77,846 ครั้ง
- ความลื่นที่ 1080p บน GTX 1650 (สู้จริงกับคอมพิวเตอร์): Courtyard 76, Dusk 72, Dawn 75, Sky 77, Ocean 63 ภาพ/วินาที เฟรมช้าสุดระหว่างสู้ราว 0.04 วินาที
- เบราว์เซอร์ใหม่เอี่ยมก็ไม่สะดุดแล้ว: เฟรมช้าสุดในแมตช์แรก 0.04 วินาที (เดิม 0.24) เพราะเมนูแอบวาดหน้าจอตอนสู้ล่วงหน้า (`src/components/FightHudRehearsal.tsx`)
- จอยเลือกได้ครบทุกตัวในทุกหมวด เมนูพอดีจอที่ 1920×1080, 1366×768 และ 1280×720

## ทำต่อได้

- เสียงวัดด้วยโปรแกรมแล้ว (จังหวะตรง ไม่แตก) แต่ยังไม่มีคนฟังตัดสินว่าเข้ากับตัวละครไหม รอความเห็นจากผู้ใช้
- ท่ากระโดดตีของ Crusader วัดได้แตะตัว 78% ไม่ใช่บั๊ก: ที่เหลือคือครั้งที่อีกฝ่ายยกการ์ดหรือ parry ซึ่งรับอาวุธห่างตัวได้ถึง 0.4 ม. ส่วนการโดนจริงเกมบังคับไม่เกิน 0.1 ม. (`CONTACT_GAP` ใน `engine.ts`)
- กดไล่ดูตัวละครครบ 31 ตัวครั้งแรก มีเฟรมค้างเกิน 0.1 วินาทีแค่ 2 ครั้ง (นานสุด 0.4 วินาที) รอบที่สองไม่มีเลย

## ปุ่มควบคุม (ผู้ใช้เลือกเอง ห้ามเปลี่ยน)

| | เดิน | ตีเบา | ตีหนัก | กระโดด | หลบ | ป้องกัน | Parry | วิ่ง | ไม้ตาย |
|---|---|---|---|---|---|---|---|---|---|
| จอย | LS / D-pad | X | Y | A | B | RB | LB | RT | LT |
| P1 | WASD | F, J | G, K | Space | LShift | C, H | V, L | กด LShift ค้าง | R, Q, E |
| P2 | ลูกศร | I | O | Enter, Num0 | RShift | P, Num3 | [, Num5 | กด RShift ค้าง | U |

ป้องกันพร้อมเดินคือ blink ป้องกันพร้อมตีเบาคือทุ่ม กดหลบตอนโดนตีคือ Flash หนีออก

## เครื่องมือ

สคริปต์ทดสอบและสร้างโมเดลอยู่ใน `tools/` ใช้กับ Git Bash บน Windows และต้องมี Chrome ที่ `C:/Program Files/Google/Chrome/Application/chrome.exe`

```bash
bash tools/setup.sh C:/strikebound-tools
cd C:/strikebound-tools && node conv/server.cjs                       # เปิดค้างไว้ พอร์ต 4599
```

จากนั้นรันในอีกหน้าต่าง (S คือ `C:/strikebound-tools`):

| คำสั่ง | ใช้ทำอะไร |
|---|---|
| `bash $S/sim/sim20.sh 5` | จำลองคอมสู้คอมทุกคู่ ดูอัตราชนะ |
| `bash $S/sim/gap.sh 6` | วัดว่าอาวุธถึงตัวจริงตอนโดนหรือไม่ |
| `node $S/bal.cjs asura=0.93 monk=0.94` | ตั้งค่า `damageMul` |
| `bash $S/act.sh "ชื่อ=a:asura:ronin:LLH:4,20,40,70"` | ถ่ายภาพการต่อสู้ลง `shots/ชื่อ.jpg` แบบอื่น: run, runaway, guard, parry, jump, throw, blink |
| `node $S/devshot2.cjs` | ถ่ายหน้าเมนูและหน้าสู้จาก localhost:3000 |
| `sim/moves.ts`, `sim/flash.ts`, `sim/heavy.ts` | ทดสอบคอมโบ Flash และตีหนัก |
| `node tools/people/build.mjs krabi,impi` | สร้างโมเดลตัวละคร ไม่ใช้ Blender อ่าน `tools/people/README.md` |
| `bash $S/look.sh "ชื่อ=c=ronin,krabi&v=front,side,back,head"` | ถ่ายภาพตัวละครทุกมุม |
| `node $S/sim/tune31.cjs 1 12` | จำลองทุกคู่ 5,580 ยก (ราว 4 นาที) ใส่ `write` ท้ายสุดให้ปรับ `damageMul` เอง |
| `WEAPON_LIBS=<โฟลเดอร์ที่มี node_modules> node tools/weapons/build.mjs daab rapier` | สร้างอาวุธลง `public/assets/weapons` โดยไม่ใช้ Blender (ต้องมี three, sharp, @gltf-transform/core ไม่ใส่ชื่อ = ทุกชิ้น) |
| `bash $S/weapons/view.sh "ชื่อ=w=daab,rapier&v=0.4:0.7:0:0"` | ถ่ายภาพอาวุธใกล้ ๆ |
| `bash $S/port.sh` | ถ่ายรูปหน้าตัวละครใหม่สำหรับเมนู |
| `node $S/padnav.cjs` | ทดสอบเลือกตัวละครด้วยจอยจำลอง |
| `sound/` | ตัดและวัดเสียง อ่าน `sound/README.md` |
| `NM=<node_modules ที่มี sharp> RAW=<โฟลเดอร์ว่าง> bash tools/stage/paint/bake.sh courtyard dusk` | วาดฉากหลังใหม่ (ราว 2 นาทีต่อสนาม) สิ่งที่วาดอยู่ใน `stages.cjs` |
| `stage/bake/` | ทำภาพต้นไม้ พื้นผิว และคลื่นน้ำ |
| `node tools/stage/fight_fps.cjs http://localhost:3000/ Courtyard,Ocean 20 1920 1080 1` | วัดความลื่นตอนสู้จริง |

- `tools/bl`, `east`, `west`, `weap` และ `mk*.sh` เป็นของรุ่นเก่าที่ใช้ Blender สร้างตัวละครชุดเก่า อย่ารัน จะเขียนทับโมเดลคน
- โฟลเดอร์ `tools/` เป็นสคริปต์ใช้งานภายใน ก๊อปจากเครื่องเดิมแล้วแทนที่ path ให้ ยังไม่ได้ลองบนเครื่องอื่น
- ที่มาและสัญญาอนุญาตของโมเดลและภาพอยู่ใน `public/assets/CREDITS.md`
