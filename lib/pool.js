// Cover pool: a stash of images so every beat/video gets its own picture.
// Images can be tagged with an artist ("Brent Faiyaz") to be used for that artist's type beats first.
const fs = require('fs');
const path = require('path');
const store = require('./store');

const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

function available() { return store.list('pool').filter(p => !p.usedBy && fs.existsSync(store.abs(p.path))); }

function stats() {
  const all = store.list('pool');
  const free = available();
  const byArtist = {};
  for (const p of free) if (p.artist) byArtist[p.artist] = (byArtist[p.artist] || 0) + 1;
  return { total: all.length, free: free.length, untaggedFree: free.filter(p => !p.artist).length, byArtist };
}

// pick the best unused image for a beat: same artist first, then untagged images
function pick(beat) {
  const free = available();
  const artists = (beat.artists || []).map(norm);
  const match = free.filter(p => p.artist && artists.includes(norm(p.artist)));
  const generic = free.filter(p => !p.artist);
  const choices = match.length ? match : generic;
  if (!choices.length) return null;
  return choices[Math.floor(Math.random() * choices.length)];
}

function release(beat) {
  for (const p of store.list('pool')) if (p.usedBy === beat.id) store.update('pool', p.id, { usedBy: null, usedAt: null });
}

// give a beat a fresh image from the pool. force = replace even if it already has one
function assign(beat, force = false) {
  if (beat.cover && !force) return { cover: beat.cover, changed: false };
  const img = pick(beat);
  if (!img) return { cover: beat.cover, changed: false, empty: true };
  release(beat);
  store.update('pool', img.id, { usedBy: beat.id, usedAt: new Date().toISOString() });
  store.updateBeat(beat.id, { cover: img.path, coverFromPool: img.id });
  return { cover: img.path, changed: true };
}

function addImage(tmpPath, originalName, artist = '') {
  const ext = (path.extname(originalName) || '.jpg').toLowerCase();
  if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) throw new Error(`${originalName}: use JPG, PNG or WEBP`);
  const id = store.id();
  const dest = path.join(store.POOL_DIR, `${id}${ext}`);
  fs.renameSync(tmpPath, dest);
  return store.create('pool', { id, path: store.rel(dest), name: originalName, artist: artist.trim(), usedBy: null });
}

module.exports = { stats, pick, assign, release, addImage, available };
