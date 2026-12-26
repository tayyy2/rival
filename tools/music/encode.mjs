/*
 * node tools/music/encode.mjs <folder with the original mp3s> <path of lamejs.iife.js> [track ...]
 * Levels the background tracks to the same loudness, trims silence at both ends and writes public/assets/audio/music/*.mp3.
 * Chrome does the decoding; set CHROME if it is not in the usual place.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const [src, lame, ...only] = process.argv.slice(2);
const OUT = path.resolve(import.meta.dirname, '../../public/assets/audio/music');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
/** Track: [file, longest play in seconds; a cut one fades out]. */
const TRACKS = {
  menu: ['Ishikari_Lore.mp3'],
  courtyard: ['Mountain_Emperor.mp3'],
  dusk: ['Big_Mojo.mp3'],
  dawn: ['Darkling.mp3'],
  sky: ['Five_Armies.mp3'],
  ocean: ['Firebrand.mp3', 200],
};

/** Runs in the page. */
async function work(name, most) {
  const RATE = 44100;
  const LOUD = 10 ** (-18 / 20);
  const ctx = new OfflineAudioContext(2, 1, RATE);
  const buf = await ctx.decodeAudioData(await (await fetch(`/raw/${name}`)).arrayBuffer());
  const ch = [buf.getChannelData(0), buf.getChannelData(Math.min(1, buf.numberOfChannels - 1))];
  let a = 0;
  let b = buf.length;
  const quiet = (i) => Math.abs(ch[0][i]) < 0.002 && Math.abs(ch[1][i]) < 0.002;
  while (a < b && quiet(a)) a++;
  while (b > a && quiet(b - 1)) b--;
  const cut = b - a > most * RATE;
  if (cut) b = a + most * RATE;
  // Loudness of the parts that are playing, in blocks of 0.4 s
  const block = 0.4 * RATE;
  const powers = [];
  for (let i = a; i + block < b; i += block) {
    let sum = 0;
    for (let k = i; k < i + block; k++) sum += ch[0][k] ** 2 + ch[1][k] ** 2;
    powers.push(sum / block / 2);
  }
  const mean = powers.reduce((s, p) => s + p, 0) / powers.length;
  const heard = powers.filter((p) => p > mean * 0.1);
  const rms = Math.sqrt(heard.reduce((s, p) => s + p, 0) / heard.length);
  const gain = LOUD / rms;
  const soft = (x) => (Math.abs(x) < 0.7 ? x : Math.sign(x) * (0.7 + 0.28 * Math.tanh((Math.abs(x) - 0.7) / 0.28)));
  const enc = new lamejs.Mp3Encoder(2, RATE, 128);
  const parts = [];
  for (let i = a; i < b; i += 1152) {
    const n = Math.min(1152, b - i);
    const pcm = [new Int16Array(n), new Int16Array(n)];
    for (let c = 0; c < 2; c++) {
      for (let k = 0; k < n; k++) {
        const left = (b - i - k) / RATE;
        const fade = Math.min(1, (i + k - a) / (0.02 * RATE), left / (cut ? 5 : 0.05));
        pcm[c][k] = soft(ch[c][i + k] * gain) * fade * 32767;
      }
    }
    const out = enc.encodeBuffer(pcm[0], pcm[1]);
    if (out.length) parts.push(out);
  }
  parts.push(enc.flush());
  await fetch('/done', { method: 'POST', headers: { 'x-info': `${((b - a) / RATE).toFixed(1)} s, gain ${gain.toFixed(2)}` }, body: new Blob(parts) });
}

async function encode(track) {
  const [file, most = 1e6] = TRACKS[track];
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'music-'));
  let finish;
  const done = new Promise((r) => (finish = r));
  const server = http.createServer((req, res) => {
    if (req.url === '/done') {
      const body = [];
      req.on('data', (d) => body.push(d)).on('end', () => {
        const mp3 = Buffer.concat(body);
        fs.mkdirSync(OUT, { recursive: true });
        fs.writeFileSync(path.join(OUT, `${track}.mp3`), mp3);
        console.log(track, req.headers['x-info'], (mp3.length / 1e6).toFixed(2), 'MB');
        res.end();
        finish();
      });
    } else if (req.url === '/lame.js') res.end(fs.readFileSync(lame));
    else if (req.url === `/raw/${file}`) res.end(fs.readFileSync(path.join(src, file)));
    else res.setHeader('content-type', 'text/html').end(`<script src="/lame.js"></script><script>(${work})('${file}', ${most})</script>`);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', `--user-data-dir=${profile}`, '--no-first-run', `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' });
  await done;
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(chrome.pid), '/T', '/F']);
  else chrome.kill();
  server.closeAllConnections();
  server.close();
  await new Promise((r) => setTimeout(r, 1500));
  try {
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 300 });
  } catch {
    console.warn('Could not remove', profile);
  }
}

await Promise.all((only.length ? only : Object.keys(TRACKS)).map(encode));
