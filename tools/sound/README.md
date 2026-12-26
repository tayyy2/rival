# Fighter sounds

The game no longer has voices (the player asked for that). `build.html` still lists the voice packs, `m1`-`m5`, `f1`-`f3` and `beast`; leave those groups out of `CLIPS`, and out of the wav if it is built again.

- `node srv.cjs build.html` cuts and levels the source clips: `out/sounds.wav`, `out/map.json`.
- Copy `out/sounds.wav` to `public/assets/audio/fight.wav`, and put the numbers of `out/map.json` into `CLIPS` in `src/game/audio/soundBank.ts` (group: [start, length, peak] in seconds).
- `aud.ts` measures every fighter's sounds. Bundle it with esbuild to `aud.js`, then `node srv.cjs aud.html`. A swing should peak near 0.17 s and `max` should stay under 1.
- The source packs are not in git. Links are in `public/assets/CREDITS.md`; unpack them under `snd/raw/` beside this folder, using the folder names at the top of `build.html`.
