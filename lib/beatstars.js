// "For BeatStars" folder: square artwork (+ the audio) for beats that aren't on BeatStars yet,
// named after the beat, so uploading a big batch by hand is quick. Cleared once you add the link.
const fs = require('fs');
const path = require('path');
const store = require('./store');

function dir() {
  const d = store.settings().beatstarsFolder || path.resolve(store.DATA_DIR, '..', 'For BeatStars');
  fs.mkdirSync(d, { recursive: true });
  return d;
}
const safe = s => String(s).replace(/[\/\\:*?"<>|]/g, '').replace(/\s+/g, ' ').trim().slice(0, 90);
function baseName(b) { return safe(`${b.name}${b.artists?.length ? ` - ${b.artists.join(' x ')} Type Beat` : ''}`); }
const needs = b => b.beatstars?.status === 'todo';

async function exportBeat(id) {
  const b = store.beat(id);
  if (!b) throw new Error('Beat not found');
  if (!b.cover) { try { require('./pool').assign(b); } catch {} }
  const yt = require('./youtube');
  const base = path.join(dir(), baseName(store.beat(id)));
  const art = base + '.jpg';
  await require('./template').renderSquare(yt.pickCover(store.beat(id)), art);
  const out = { art, audio: [] };
  // the audio files too, as hard links: they show up in the folder but take no extra space
  for (const role of ['tagged', 'mp3', 'wav']) {
    const f = b.files.find(x => x.role === role && !x.missing);
    if (!f) continue;
    const src = store.abs(f.path);
    const dest = `${base}${role === 'tagged' ? ' (tagged)' : ''}${path.extname(f.filename).toLowerCase()}`;
    if (fs.existsSync(dest) || !fs.existsSync(src)) { if (fs.existsSync(dest)) out.audio.push(dest); continue; }
    try { fs.linkSync(src, dest); out.audio.push(dest); } catch {}
  }
  store.updateBeat(id, { beatstars: { ...store.beat(id).beatstars, export: out, exportedAt: new Date().toISOString() } });
  return out;
}
function clear(b) {
  const ex = b?.beatstars?.export;
  if (!ex) return;
  for (const f of [ex.art, ...(ex.audio || [])]) { try { if (f && f.startsWith(dir())) fs.unlinkSync(f); } catch {} }
}
async function exportAll() {
  let n = 0;
  for (const b of store.beats().filter(needs)) {
    if (b.beatstars?.export?.art && fs.existsSync(b.beatstars.export.art)) continue;
    try { await exportBeat(b.id); n++; } catch (e) { console.error('beatstars export:', b.name, e.message); }
  }
  return n;
}
module.exports = { dir, exportBeat, exportAll, clear, needs };
