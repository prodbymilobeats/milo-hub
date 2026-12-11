// Simple JSON storage for the beat library and settings.
// Everything lives in the Library folder next to the app, so it's easy to back up.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = process.env.MILO_DATA_DIR || path.resolve(__dirname, '..', '..', 'Library');
const BEATS_DIR = path.join(DATA_DIR, 'Beats');
const VIDEOS_DIR = path.join(DATA_DIR, 'Videos');
const COVERS_DIR = path.join(DATA_DIR, 'Covers');
const POOL_DIR = path.join(DATA_DIR, 'Cover Pool');
const DB_FILE = path.join(DATA_DIR, 'library.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');

for (const d of [DATA_DIR, BEATS_DIR, VIDEOS_DIR, COVERS_DIR, POOL_DIR]) fs.mkdirSync(d, { recursive: true });

const DEFAULT_SETTINGS = {
  producerName: 'Milo',
  producerCredit: 'prod. by Milo',
  beatstarsUrl: '',
  contactEmail: '',
  titleTemplate: '[FREE] {artist} Type Beat - "{name}"',
  descriptionTemplate:
`💰 Purchase / Lease: {beatstars}

{artist} Type Beat - "{name}"
BPM: {bpm} | Key: {key}
{credit}

📧 Contact: {email}

🚨 FREE for non-profit use only. You MUST credit ({credit}) in your title.
For profit use, purchase a lease at the link above.

#{artistTag}TypeBeat #TypeBeat #{genreTag}`,
  tagsTemplate: '{artist} type beat, {artist} type beat free, free {artist} type beat, {genre} type beat, {mood} {genre} beat, type beat {year}, {artist} instrumental',
  schedule: { mode: 'interval', every: 1, days: [1, 3, 5], time: '18:00' },
  publishMode: 'scheduled', // 'scheduled' (private until publishAt) or 'private'
  categoryId: '10', // Music
  defaultCover: '', // relative to data dir; empty = built-in cover
  watchFolders: [],
  ytMode: 'studio', // 'studio' = prepare files for YouTube Studio, 'api' = upload automatically (needs Google audit)
  studioFolder: '',
  pinterestBoards: [],
  genres: ['R&B', 'Soul', 'Neo-Soul', 'Trap', 'Afrobeats', 'Drill', 'Pop'],
};

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function writeJSON(file, data) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

const COLLECTIONS = ['beats', 'contacts', 'sessions', 'tasks', 'templates', 'notes', 'emails', 'pool', 'placements', 'projects', 'learning', 'practice'];
let db = readJSON(DB_FILE, {});
for (const c of COLLECTIONS) if (!Array.isArray(db[c])) db[c] = [];
if (!db.templates.length) db.templates.push({
  id: 'tpl-default', name: 'Send beats to an artist', subject: 'New beats for you 🎹',
  body: `Hey {firstName},\n\nMade a few beats I think would fit your sound. Have a listen:\n\n{beats}\n\nIf anything catches your ear, reply and we can talk about it.\n\n{producer}\n{beatstars}`,
  createdAt: new Date().toISOString(),
});
let settings = { ...DEFAULT_SETTINGS, ...readJSON(SETTINGS_FILE, {}) };

const id = () => crypto.randomBytes(6).toString('hex');

module.exports = {
  DATA_DIR, BEATS_DIR, VIDEOS_DIR, COVERS_DIR, POOL_DIR,
  id,
  saveDb() { writeJSON(DB_FILE, db); },
  beats() { return db.beats; },
  beat(bid) { return db.beats.find(b => b.id === bid); },
  addBeat(b) { db.beats.unshift(b); writeJSON(DB_FILE, db); return b; },
  removeBeat(bid) { db.beats = db.beats.filter(b => b.id !== bid); writeJSON(DB_FILE, db); },
  updateBeat(bid, patch) {
    const b = db.beats.find(x => x.id === bid);
    if (!b) return null;
    Object.assign(b, patch, { updatedAt: new Date().toISOString() });
    writeJSON(DB_FILE, db);
    return b;
  },
  COLLECTIONS,
  list(c) { return db[c]; },
  get(c, iid) { return db[c].find(x => x.id === iid); },
  create(c, obj) { const o = { id: id(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), ...obj }; db[c].unshift(o); writeJSON(DB_FILE, db); return o; },
  update(c, iid, patch) { const o = db[c].find(x => x.id === iid); if (!o) return null; Object.assign(o, patch, { updatedAt: new Date().toISOString() }); writeJSON(DB_FILE, db); return o; },
  remove(c, iid) { db[c] = db[c].filter(x => x.id !== iid); writeJSON(DB_FILE, db); },
  all() { return db; },
  settings() { return settings; },
  updateSettings(patch) { settings = { ...settings, ...patch }; writeJSON(SETTINGS_FILE, settings); return settings; },
  abs(rel) { return path.isAbsolute(rel) ? rel : path.join(DATA_DIR, rel); },
  rel(abs) { return path.relative(DATA_DIR, abs); },
  isInternal(p) { return !path.isAbsolute(p) || p.startsWith(DATA_DIR + path.sep); },
};
