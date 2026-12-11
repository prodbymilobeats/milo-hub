// Contact profile pictures: looked up from the Instagram handle (through unavatar.io,
// since Instagram has no public API for this), or a photo you drop in yourself.
const fs = require('fs');
const path = require('path');
const store = require('./store');

const DIR = () => { const d = path.join(store.DATA_DIR, 'Avatars'); fs.mkdirSync(d, { recursive: true }); return d; };
const handleOf = c => String(c?.instagram || '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[/?#].*$/, '');

async function save(id, buf) {
  const sharp = require('sharp');
  const out = path.join(DIR(), `${id}.jpg`);
  await sharp(buf).rotate().resize(240, 240, { fit: 'cover', position: sharp.strategy.attention }).jpeg({ quality: 88 }).toFile(out);
  return store.update('contacts', id, { avatar: path.relative(store.DATA_DIR, out), avatarAt: new Date().toISOString(), avatarFrom: 'instagram' });
}

async function fetchFor(id, force = false) {
  const c = store.get ? store.get('contacts', id) : store.list('contacts').find(x => x.id === id);
  if (!c) throw new Error('Contact not found');
  const h = handleOf(c);
  if (!h) throw new Error('Add their Instagram handle first.');
  if (!force && c.avatar && c.avatarHandle === h) return c;
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 15000);
  try {
    const r = await fetch(`https://unavatar.io/instagram/${encodeURIComponent(h)}?fallback=false`, { signal: ctrl.signal, headers: { 'User-Agent': 'MiloHub/1.0' } });
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !type.startsWith('image/')) { store.update('contacts', id, { avatarMissAt: new Date().toISOString(), avatarHandle: h }); throw new Error(`Couldn't find a picture for @${h}. You can drop one in yourself.`); }
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 800) throw new Error(`Couldn't find a picture for @${h}.`);
    await save(id, buf);
    return store.update('contacts', id, { avatarHandle: h, avatarMissAt: null });
  } finally { clearTimeout(t); }
}

async function setManual(id, file) {
  const buf = fs.readFileSync(file);
  await save(id, buf);
  return store.update('contacts', id, { avatarFrom: 'manual', avatarHandle: handleOf(store.list('contacts').find(x => x.id === id)) });
}
function remove(id) {
  try { fs.unlinkSync(path.join(DIR(), `${id}.jpg`)); } catch {}
  return store.update('contacts', id, { avatar: '', avatarFrom: '', avatarHandle: '' });
}
function file(id) { const f = path.join(DIR(), `${id}.jpg`); return fs.existsSync(f) ? f : null; }

// background: fill in pictures for contacts that have a handle but no picture yet (gently, one at a time)
let running = false;
async function fillMissing() {
  if (running) return; running = true;
  try {
    for (const c of store.list('contacts')) {
      const h = handleOf(c);
      if (!h || c.avatarFrom === 'manual') continue;
      if (c.avatar && c.avatarHandle === h) continue;
      if (c.avatarMissAt && c.avatarHandle === h && Date.now() - new Date(c.avatarMissAt) < 7 * 864e5) continue;
      try { await fetchFor(c.id, true); } catch {}
      await new Promise(r => setTimeout(r, 1500));
    }
  } finally { running = false; }
}
module.exports = { fetchFor, setManual, remove, file, fillMissing, handleOf };
