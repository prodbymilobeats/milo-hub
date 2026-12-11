// Imports audio files into the library: copies them into Library/Beats/<beat>/,
// groups versions of the same beat (tagged mp3, wav, stems...) and reads BPM/key from names.
const fs = require('fs');
const path = require('path');
const store = require('./store');

const AUDIO = ['.mp3', '.wav', '.aif', '.aiff', '.flac', '.m4a'];
const STEMS = ['.zip', '.rar', '.7z'];
const ALL = [...AUDIO, ...STEMS];
const SKIP_DIRS = new Set(['node_modules', '.git', 'Library', 'Milo Hub', 'Backup', 'Samples', 'Splice']);

let mm = null;
async function duration(file) {
  try {
    mm = mm || require('music-metadata');
    const meta = await mm.parseFile(file, { duration: true, skipCovers: true });
    return Math.round(meta.format.duration || 0);
  } catch { return 0; }
}

function guessRole(filename) {
  const ext = path.extname(filename).toLowerCase();
  const n = filename.toLowerCase();
  if (STEMS.includes(ext) || /stem|track ?out|trackout/.test(n)) return 'stems';
  if (/untag|no ?tag|clean/.test(n)) return ext === '.wav' ? 'wav' : 'mp3';
  if (/tag/.test(n)) return 'tagged';
  if (ext === '.mp3' || ext === '.m4a') return 'mp3';
  return 'wav';
}

// "Brent Faiyaz Type Beat - Velvet - 92bpm - Cmin (tagged).mp3" -> parts
function parseName(filename) {
  let base = path.basename(filename, path.extname(filename));
  const out = { name: '', artists: [], bpm: null, key: '' };
  const bpm = base.match(/(\d{2,3})\s*bpm/i) || base.match(/\bbpm\s*(\d{2,3})/i);
  if (bpm) out.bpm = Number(bpm[1]);
  const key = base.match(/(?:^|[\s_\-@(,])([A-G](?:#|b|♯|♭)?)\s?([Mm][Aa][Jj](?:[Oo][Rr])?|[Mm][Ii][Nn](?:[Oo][Rr])?|m)(?=$|[\s_\-),.@])/);
  if (key) out.key = key[1].replace('♯', '#').replace('♭', 'b') + (/^maj/i.test(key[2]) ? ' Major' : ' Minor');
  const tb = base.match(/^(.*?)\s*type\s*beat/i);
  if (tb && tb[1].trim()) out.artists = tb[1].replace(/\[.*?\]|\(.*?\)/g, '').split(/\s*(?:x|&|,|\/)\s*/i).map(s => s.trim()).filter(Boolean);
  // beat name: quoted title, or the segment after "type beat"
  const quoted = base.match(/["“”']([^"“”']{2,})["“”']/);
  let name = quoted ? quoted[1] : '';
  if (!name) {
    const segs = base.split(/\s+[-–|]\s+|_-_/).map(s => s.trim()).filter(Boolean);
    name = segs.find(s => !/type\s*beat/i.test(s) && !/^\d{2,3}\s*bpm$/i.test(s) && !/^[A-G](#|b)?\s?(maj|min|m)\w*$/i.test(s) && !/^\d{6,8}$/.test(s) && !/^@/.test(s)) || segs[0] || base;
  }
  if (key) name = name.replace(key[0].trim(), ' ');
  name = name.replace(/\b(\d{2,3})\s*bpm\b/ig, '').replace(/\s@[\w.!]+.*$/, '').replace(/\((un)?tagged\)|\[(un)?tagged\]|\b(un)?tagged\b|\bstems?\b|\btrack ?outs?\b|\bmaster(ed)?\b|\bfinal\b|\bno tag\b/ig, '')
    .replace(/\s{2,}/g, ' ').replace(/^[\s\-_]+|[\s\-_]+$/g, '').trim();
  out.name = name || base;
  return out;
}

const groupKey = name => name.toLowerCase().replace(/[^a-z0-9]/g, '');

function safeName(s) { return s.replace(/[\/\\:*?"<>|]/g, '').trim().slice(0, 80) || 'beat'; }

function findBeatByKey(key) {
  return store.beats().find(b => groupKey(b.name) === key);
}

function alreadyHave(srcFile, size) {
  if ((store.settings().ignoredPaths || []).includes(srcFile)) return true;
  const fname = path.basename(srcFile);
  return store.beats().some(b => b.files.some(f => f.original === srcFile || (f.filename === fname && f.size === size)));
}

async function importFile(srcFile, opts = {}) {
  const displayName = opts.originalName || path.basename(srcFile);
  const ext = path.extname(displayName).toLowerCase();
  if (!ALL.includes(ext)) return { skipped: srcFile, reason: 'not audio' };
  const stat = fs.statSync(srcFile);
  if (!opts.isUpload && alreadyHave(srcFile, stat.size)) return { skipped: srcFile, reason: 'already in library' };

  const parsed = parseName(displayName);
  const key = groupKey(parsed.name);
  let beat = opts.beatId ? store.beat(opts.beatId) : findBeatByKey(key);
  const created = !beat;
  if (!beat) {
    beat = {
      id: store.id(), name: parsed.name, artists: parsed.artists, bpm: parsed.bpm, key: parsed.key,
      genre: '', mood: '', tags: [], status: 'finished', notes: '', favorite: false,
      files: [], cover: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      youtube: { status: 'none' }, beatstars: { listed: false, url: '' },
    };
  } else {
    if (!beat.bpm && parsed.bpm) beat.bpm = parsed.bpm;
    if (!beat.key && parsed.key) beat.key = parsed.key;
    if (!beat.artists.length && parsed.artists.length) beat.artists = parsed.artists;
  }
  let dest;
  if (opts.link) {
    dest = srcFile; // keep the file where it is: the library just points to it
  } else {
    const dir = path.join(store.BEATS_DIR, `${safeName(beat.name)}-${beat.id}`);
    fs.mkdirSync(dir, { recursive: true });
    dest = path.join(dir, displayName);
    let i = 2;
    while (fs.existsSync(dest)) dest = path.join(dir, `${path.basename(displayName, ext)} (${i++})${ext}`);
    if (opts.move) fs.renameSync(srcFile, dest); else fs.copyFileSync(srcFile, dest);
  }
  if (opts.source && created) beat.source = opts.source;
  beat.files.push({
    id: store.id(), role: guessRole(displayName), filename: path.basename(dest), path: opts.link ? dest : store.rel(dest), linked: !!opts.link,
    size: stat.size, duration: AUDIO.includes(ext) ? await duration(dest) : 0,
    original: opts.isUpload ? '' : srcFile, addedAt: new Date().toISOString(),
  });
  if (created) store.addBeat(beat); else store.saveDb();
  if (AUDIO.includes(ext) && (!beat.bpm || !beat.key)) { try { require('./analyze').queue(beat.id); } catch {} }
  return { beat: beat.id, created, file: path.basename(dest) };
}

// link every new audio file found in the watched folders (no copies)
async function syncWatched() {
  const folders = store.settings().watchFolders || [];
  let added = 0;
  for (const f of folders) {
    if (!fs.existsSync(f)) continue;
    for (const p of scanPaths(f)) {
      let size = 0; try { size = fs.statSync(p).size; } catch { continue; }
      if (alreadyHave(p, size)) continue;
      try { const r = await importFile(p, { link: true }); if (r.file) added++; } catch {}
    }
  }
  return added;
}

function walk(dir, depth, out) {
  if (depth > 6 || out.length > 3000) return;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name) || e.name.endsWith('.app') || /samples|drum ?kit|loops? ?kit|presets?/i.test(e.name)) continue;
      walk(p, depth + 1, out);
    } else if (ALL.includes(path.extname(e.name).toLowerCase())) {
      out.push(p);
    }
  }
}

function scanPaths(folder) { const out = []; walk(folder, 0, out); return out; }

function scan(folder) {
  return scanPaths(folder).map(p => {
    let size = 0; try { size = fs.statSync(p).size; } catch {}
    return { path: p, name: path.basename(p), size, have: alreadyHave(p, size), guess: parseName(path.basename(p)) };
  });
}

module.exports = { importFile, scan, syncWatched, parseName, guessRole, AUDIO };
