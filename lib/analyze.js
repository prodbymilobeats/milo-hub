// Automatic BPM + key detection.
// Audio is decoded with ffmpeg to mono 22.05 kHz, then:
//  - BPM: spectral-flux onset envelope → autocorrelation → best tempo (60–180 BPM)
//  - Key: chromagram → correlation with Krumhansl major/minor key profiles
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const store = require('./store');

const SR = 22050;
const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function ffmpegPath() {
  if (process.env.MILO_FFMPEG) return process.env.MILO_FFMPEG;
  const local = path.resolve(__dirname, '..', 'bin', 'ffmpeg');
  return fs.existsSync(local) ? local : 'ffmpeg';
}

function decode(file, start, seconds) {
  return new Promise((resolve, reject) => {
    const p = spawn(ffmpegPath(), ['-v', 'error', '-ss', String(start), '-t', String(seconds), '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', 'pipe:1']);
    const chunks = [];
    let err = '';
    p.stdout.on('data', d => chunks.push(d));
    p.stderr.on('data', d => { err += d; });
    p.on('error', reject);
    p.on('close', code => {
      const buf = Buffer.concat(chunks);
      if (code !== 0 && !buf.length) return reject(new Error('Could not read audio: ' + err.slice(-200)));
      resolve(new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.length / 4)));
    });
  });
}

// in-place iterative radix-2 FFT
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
      }
    }
  }
}

function hann(n) { const w = new Float64Array(n); for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)); return w; }

function spectra(x, size, hop, each) {
  const w = hann(size), re = new Float64Array(size), im = new Float64Array(size);
  for (let s = 0; s + size <= x.length; s += hop) {
    for (let i = 0; i < size; i++) { re[i] = x[s + i] * w[i]; im[i] = 0; }
    fft(re, im);
    const mag = new Float64Array(size / 2);
    for (let k = 0; k < size / 2; k++) mag[k] = Math.hypot(re[k], im[k]);
    each(mag);
  }
}

function detectBpm(x, hint) {
  const size = 1024, hop = 512, fps = SR / hop;
  // kicks and snares carry the beat; hi-hats repeat on every subdivision and confuse the tempo,
  // so low frequencies get their own, heavier weighted onset curve
  const lowBins = Math.round(250 / (SR / size));
  const lowEnv = [], highEnv = [];
  let prev = null;
  spectra(x, size, hop, mag => {
    const lm = mag.map(m => Math.log1p(100 * m));
    let lo = 0, hi = 0;
    if (prev) for (let k = 1; k < lm.length; k++) { const d = lm[k] - prev[k]; if (d > 0) { if (k < lowBins) lo += d; else hi += d; } }
    lowEnv.push(lo); highEnv.push(hi); prev = lm;
  });
  const mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1) || 1;
  const ml = mean(lowEnv), mh = mean(highEnv);
  const env = lowEnv.map((v, i) => 2 * v / ml + highEnv[i] / mh);
  if (env.length < fps * 8) return null;
  // remove slow trend, half-wave rectify
  const n = env.length, win = Math.round(fps * 0.5), o = new Float64Array(n);
  let acc = 0;
  for (let i = 0; i < n; i++) { acc += env[i]; if (i >= win) acc -= env[i - win]; const mean = acc / Math.min(i + 1, win); o[i] = Math.max(0, env[i] - mean); }
  const lagFor = bpm => 60 * fps / bpm;
  const ac = lag => { let s = 0; const L = Math.floor(lag), f = lag - L; for (let i = 0; i + L + 1 < n; i++) s += o[i] * (o[i + L] * (1 - f) + o[i + L + 1] * f); return s / (n - lag); };
  // strongest repetition between 60 and 180 bpm
  const score = bpm => { const l = lagFor(bpm); return ac(l) + 0.5 * ac(2 * l); };
  let best = null;
  for (let bpm = 60; bpm <= 180; bpm += 0.5) {
    const sc = score(bpm);
    if (!best || sc > best.sc) best = { bpm, sc };
  }
  // half-time vs double-time (70 vs 140): both are "right", so use the genre when we know it:
  // trap/drill are usually labelled fast (130–170), R&B/soul slow (60–110)
  let pick = best.bpm;
  const fast = /trap|drill|rage|plugg|jersey|hyperpop/i.test(hint || '');
  const slow = /r&b|rnb|soul|neo|jazz|lofi|lo-fi/i.test(hint || '');
  const half = best.bpm / 2, dbl = best.bpm * 2;
  const near = v => v >= 50 && v <= 200 && score(v) / best.sc > 0.5;
  if (fast && best.bpm < 110 && near(dbl)) pick = dbl;
  else if (slow && best.bpm > 120 && near(half)) pick = half;
  let fine = { bpm: pick, sc: -1 };
  for (let bpm = pick - 1.5; bpm <= pick + 1.5; bpm += 0.05) { const l = lagFor(bpm); const sc = ac(l) + ac(2 * l) + ac(4 * l) + ac(8 * l); if (sc > fine.sc) fine = { bpm, sc }; }
  return Math.round(fine.bpm);
}

function detectKey(x) {
  const size = 4096, hop = 2048;
  const chroma = new Float64Array(12), bass = new Float64Array(12);
  const binHz = SR / size;
  const pcOf = [];
  for (let k = 0; k < size / 2; k++) {
    const f = k * binHz;
    pcOf[k] = f < 60 || f > 4200 ? -1 : ((Math.round(12 * Math.log2(f / 440)) + 9) % 12 + 12) % 12;
  }
  spectra(x, size, hop, mag => {
    const frame = new Float64Array(12);
    for (let k = 1; k < mag.length; k++) { const pc = pcOf[k]; if (pc >= 0) frame[pc] += mag[k] * mag[k]; }
    const tot = frame.reduce((a, b) => a + b, 0) || 1;
    for (let i = 0; i < 12; i++) chroma[i] += Math.sqrt(frame[i] / tot); // normalise per frame so loud drums don't dominate
    // bass notes (the root of the chords usually sits here), used to tell relative major/minor apart
    const fb = new Float64Array(12);
    for (let k = 1; k < mag.length; k++) { const f = k * binHz; if (f >= 40 && f <= 220 && pcOf[k] >= 0) fb[pcOf[k]] += mag[k] * mag[k]; }
    const tb = fb.reduce((a, b) => a + b, 0) || 1;
    for (let i = 0; i < 12; i++) bass[i] += fb[i] / tb;
  });
  const bmax = Math.max(...bass) || 1;
  const corr = (a, b) => {
    const ma = a.reduce((s, v) => s + v, 0) / 12, mb = b.reduce((s, v) => s + v, 0) / 12;
    let num = 0, da = 0, db = 0;
    for (let i = 0; i < 12; i++) { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
    return num / Math.sqrt(da * db || 1);
  };
  let best = null;
  for (let t = 0; t < 12; t++) {
    const rot = p => Array.from({ length: 12 }, (_, i) => p[(i - t + 12) % 12]);
    for (const [mode, prof] of [['Major', MAJOR], ['Minor', MINOR]]) {
      const r = corr(Array.from(chroma), rot(prof)) + 0.5 * corr(Array.from(bass), rot(prof));
      if (!best || r > best.r) best = { key: `${NAMES[t]} ${mode}`, r };
    }
  }
  return best && best.r > 0.5 ? best.key : null;
}

// ---------- keys already written into the file (Mixed In Key, Rekordbox, Serato, Ableton…) ----------
const CAMELOT = { '1A': 'G# Minor', '2A': 'D# Minor', '3A': 'A# Minor', '4A': 'F Minor', '5A': 'C Minor', '6A': 'G Minor', '7A': 'D Minor', '8A': 'A Minor', '9A': 'E Minor', '10A': 'B Minor', '11A': 'F# Minor', '12A': 'C# Minor',
  '1B': 'B Major', '2B': 'F# Major', '3B': 'C# Major', '4B': 'G# Major', '5B': 'D# Major', '6B': 'A# Major', '7B': 'F Major', '8B': 'C Major', '9B': 'G Major', '10B': 'D Major', '11B': 'A Major', '12B': 'E Major' };
const OPENKEY = { m: 'A', d: 'B' }; // Open Key "1m" = Camelot 8A
function keyFromText(v) {
  v = String(v || '').trim();
  if (!v) return '';
  let m = v.match(/\b(1[0-2]|[1-9])\s?([AB])\b/i);
  if (m) return CAMELOT[m[1] + m[2].toUpperCase()] || '';
  m = v.match(/^(1[0-2]|[1-9])\s?([md])$/i);
  if (m) { const n = ((Number(m[1]) + 6) % 12) + 1; return CAMELOT[n + OPENKEY[m[2].toLowerCase()]] || ''; }
  m = v.match(/^([A-G])([#b♯♭]?)\s*(maj(?:or)?|min(?:or)?|m)?$/i);
  if (m) return `${m[1].toUpperCase()}${m[2].replace('♯', '#').replace('♭', 'b')} ${m[3] && !/^maj/i.test(m[3]) ? 'Minor' : 'Major'}`;
  return '';
}
function readTags(file) {
  return new Promise(resolve => {
    const p = spawn(ffmpegPath(), ['-v', 'error', '-i', file, '-f', 'ffmetadata', '-']);
    let out = '';
    p.stdout.on('data', d => { out += d; });
    p.on('error', () => resolve({}));
    p.on('close', () => {
      const tags = {};
      for (const line of out.split('\n')) { const i = line.indexOf('='); if (i > 0) tags[line.slice(0, i).toLowerCase()] = line.slice(i + 1); }
      const keyRaw = tags.tkey || tags.initialkey || tags.key || tags['initial key'] || '';
      let key = keyFromText(keyRaw);
      // Mixed In Key can also write "8A - Energy 6" into the comment
      if (!key && tags.comment) { const m = tags.comment.match(/^\s*(1[0-2]|[1-9])[AB]\b/i); if (m) key = keyFromText(tags.comment); }
      const bpm = Math.round(Number(tags.tbpm || tags.bpm || tags['beats per minute'] || 0)) || null;
      resolve({ key, bpm: bpm && bpm >= 50 && bpm <= 220 ? bpm : null });
    });
  });
}

// ---------- key detection with Essentia (much better than the simple chroma match) ----------
let ess = null;
function essentia() {
  if (ess !== null) return ess;
  try { const { EssentiaWASM, Essentia } = require('essentia.js'); ess = new Essentia(EssentiaWASM); } catch (e) { console.error('essentia unavailable:', e.message); ess = false; }
  return ess;
}
const FLAT = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#' };
function essentiaKey(e, v) {
  // several key profiles vote; tested on real beats, these five agree best
  const votes = {};
  for (const [prof, w] of [['edmm', 1.2], ['shaath', 1.2], ['edma', 1], ['krumhansl', 1], ['bgate', 0.8]]) {
    try {
      const k = e.KeyExtractor(v, true, 4096, 4096, 12, 3500, 60, 25, 0.2, prof, 44100, 0.0001, 440, 'cosine', 'hann');
      const name = `${FLAT[k.key] || k.key} ${k.scale === 'minor' ? 'Minor' : 'Major'}`;
      votes[name] = (votes[name] || 0) + w * (0.5 + k.strength);
    } catch {}
  }
  const best = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
  return best ? best[0] : '';
}
function essentiaBpm(e, v, hint) {
  let bpm = 0;
  try { bpm = e.RhythmExtractor2013(v, 208, 'multifeature', 40).bpm; } catch {}
  if (!bpm) return null;
  // half / double time: trap & drill are usually labelled fast, R&B / soul slow
  const fast = /trap|drill|rage|plugg|jersey|hyperpop/i.test(hint || ''), slow = /r&b|rnb|soul|neo|jazz|lofi|lo-fi/i.test(hint || '');
  if (fast && bpm < 100) bpm *= 2; else if (slow && bpm > 150) bpm /= 2;
  return Math.round(bpm);
}
async function essentiaAnalyze(file, hint) {
  const e = essentia();
  if (!e) return {};
  const x = await decodeAt(file, 0, 240, 44100);
  if (x.length < 44100 * 4) return {};
  const v = e.arrayToVector(x);
  const vb = x.length > 120 * 44100 ? e.arrayToVector(x.subarray(0, 120 * 44100)) : v; // tempo: the first 2 minutes are the most reliable
  try { return { key: essentiaKey(e, v), bpm: essentiaBpm(e, vb, hint) }; }
  finally { try { v.delete && v.delete(); if (vb !== v) vb.delete && vb.delete(); } catch {} }
}
function decodeAt(file, start, seconds, rate) {
  return new Promise((resolve, reject) => {
    const p = spawn(ffmpegPath(), ['-v', 'error', '-ss', String(start), '-t', String(seconds), '-i', file, '-ac', '1', '-ar', String(rate), '-f', 'f32le', 'pipe:1']);
    const chunks = [];
    p.stdout.on('data', d => chunks.push(d));
    p.on('error', reject);
    p.on('close', () => { const buf = Buffer.concat(chunks); resolve(new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.length / 4))); });
  });
}

async function analyzeFile(file, duration = 0, hint = '') {
  const tags = await readTags(file);
  let key = tags.key, keySource = key ? 'tags' : '', bpm = tags.bpm, bpmSource = bpm ? 'tags' : '';
  if (key && bpm) return { bpm, key, keySource, bpmSource };
  let r = {};
  try { r = await essentiaAnalyze(file, hint); } catch (e) { console.error('essentia:', e.message); }
  if (!bpm && r.bpm) { bpm = r.bpm; bpmSource = 'detected'; }
  if (!key && r.key) { key = r.key; keySource = 'detected'; }
  if (!key || !bpm) {
    // fallback: the simple built-in detector
    const start = duration > 60 ? Math.min(30, duration * 0.2) : 0;
    const x = await decode(file, start, 90);
    if (x.length < SR * 4) { if (key || bpm) return { key, bpm, keySource, bpmSource }; throw new Error('Audio too short to analyse'); }
    if (!bpm) { bpm = detectBpm(x, hint); bpmSource = 'detected'; }
    if (!key) { key = detectKey(x); keySource = 'detected'; }
  }
  return { bpm, key, keySource, bpmSource };
}

function bestFile(beat) {
  const f = beat.files.find(x => x.role === 'mp3') || beat.files.find(x => x.role === 'wav') || beat.files.find(x => x.role === 'tagged') || beat.files.find(x => x.duration);
  return f && fs.existsSync(store.abs(f.path)) ? f : null;
}

// fill in BPM/key that are missing (force = re-detect and overwrite)
async function analyzeBeat(id, force = false) {
  const b = store.beat(id);
  if (!b) return null;
  if (!force && b.bpm && b.key) return b;
  const f = bestFile(b);
  if (!f) return b;
  const r = await analyzeFile(store.abs(f.path), f.duration, `${b.genre || ''} ${(b.tags || []).join(' ')}`);
  const patch = { analyzedAt: new Date().toISOString() };
  // values from file tags (e.g. Mixed In Key) count as trusted, not "auto"
  if ((force || !b.bpm) && r.bpm) { patch.bpm = r.bpm; patch.bpmAuto = r.bpmSource !== 'tags'; patch.bpmSource = r.bpmSource; }
  if ((force || !b.key) && r.key) { patch.key = r.key; patch.keyAuto = r.keySource !== 'tags'; patch.keySource = r.keySource; }
  return store.updateBeat(id, patch);
}

// background queue so imports stay fast
const pending = new Set();
let running = false;
function queue(id) {
  pending.add(id);
  if (running) return;
  running = true;
  (async () => {
    while (pending.size) {
      const next = pending.values().next().value;
      pending.delete(next);
      try { await analyzeBeat(next); } catch (e) { console.error('analyze failed:', e.message); }
    }
    running = false;
  })();
}

module.exports = { readTags, keyFromText, analyzeFile, analyzeBeat, queue, detectBpm, detectKey };
