// Pinterest → cover pool. Uses each public board's RSS feed (no login or API key needed).
// Pinterest's feed lists a board's most recent pins, so new pins you save show up on the next sync.
const fs = require('fs');
const path = require('path');
const store = require('./store');
const pool = require('./pool');

function feedUrl(boardUrl) {
  let u = String(boardUrl || '').trim();
  if (!u) throw new Error('Paste a Pinterest board link');
  if (!/^https?:\/\//.test(u)) u = 'https://' + u;
  const url = new URL(u);
  if (!/pinterest\./.test(url.hostname)) throw new Error('That isn\'t a Pinterest link');
  if (url.hostname === 'pin.it') throw new Error('Short pin.it links aren\'t supported. Open the board in your browser and copy its full link (pinterest.com/you/board-name).');
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length < 2) throw new Error('Use a board link like pinterest.com/yourname/board-name');
  return `https://www.pinterest.com/${parts[0]}/${parts[1].replace(/\.rss$/, '')}.rss`;
}

function parseFeed(xml) {
  const items = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const it = m[1];
    const link = (it.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '';
    const guid = (it.match(/<guid[^>]*>([\s\S]*?)<\/guid>/) || [])[1] || link;
    const raw = it.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    const img = (raw.match(/<img[^>]+src="([^"]+)"/) || [])[1];
    if (img) items.push({ id: guid.trim(), link: link.trim(), img });
  }
  return items;
}

const sizes = u => {
  const m = u.match(/^(https:\/\/i\.pinimg\.com\/)[^/]+(\/.*)$/);
  return m ? [`${m[1]}originals${m[2]}`, `${m[1]}1200x${m[2]}`, `${m[1]}736x${m[2]}`, u] : [u];
};

async function download(url, dest) {
  for (const u of sizes(url)) {
    try {
      const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh) MiloHub' } });
      if (!r.ok) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 5000) continue;
      fs.writeFileSync(dest, buf);
      return true;
    } catch {}
  }
  return false;
}

async function syncBoard(board) {
  const r = await fetch(feedUrl(board.url), { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh) MiloHub' } });
  if (!r.ok) throw new Error(`Pinterest returned ${r.status}. Is the board public?`);
  const items = parseFeed(await r.text());
  const known = new Set(store.list('pool').flatMap(p => [p.source, p.pinId]).filter(Boolean));
  let added = 0;
  for (const it of items) {
    const src = it.id || it.img;
    const alt = 'pinimg:' + it.img.replace(/^https:\/\/i\.pinimg\.com\/[^/]+\//, '');
    if (known.has(src) || known.has(alt)) continue;
    const ext = (path.extname(new URL(it.img).pathname) || '.jpg').toLowerCase();
    const tmp = path.join(store.POOL_DIR, `.dl-${Date.now()}${ext}`);
    if (!(await download(it.img, tmp))) continue;
    const p = pool.addImage(tmp, `pinterest${ext}`, board.artist || '');
    store.update('pool', p.id, { source: alt, pinId: src, from: 'pinterest', board: board.url });
    known.add(src); known.add(alt); added++;
  }
  return { found: items.length, added };
}

async function syncAll() {
  const boards = store.settings().pinterestBoards || [];
  const results = [];
  for (const b of boards) {
    try { const r = await syncBoard(b); results.push({ url: b.url, ...r }); b.lastSync = new Date().toISOString(); b.error = null; }
    catch (e) { results.push({ url: b.url, error: e.message }); b.error = e.message; }
  }
  store.updateSettings({ pinterestBoards: boards });
  return results;
}

// import a list of pin image URLs (e.g. a whole board collected in the browser)
async function importUrls(urls, { artist = '', board = '' } = {}) {
  const known = new Set(store.list('pool').map(p => p.source).filter(Boolean));
  let added = 0, skipped = 0, failed = 0;
  const queue = [...new Set(urls)].filter(u => /^https:\/\/i\.pinimg\.com\//.test(u));
  const key = u => u.replace(/^https:\/\/i\.pinimg\.com\/[^/]+\//, ''); // same pin at any size counts once
  async function one(u) {
    const src = 'pinimg:' + key(u);
    if (known.has(src)) { skipped++; return; }
    known.add(src);
    const ext = (path.extname(new URL(u).pathname) || '.jpg').toLowerCase();
    const tmp = path.join(store.POOL_DIR, `.dl-${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
    if (!(await download(u, tmp))) { failed++; known.delete(src); return; }
    const p = pool.addImage(tmp, `pinterest${ext}`, artist);
    store.update('pool', p.id, { source: src, from: 'pinterest', board });
    added++;
  }
  for (let i = 0; i < queue.length; i += 4) await Promise.all(queue.slice(i, i + 4).map(one));
  return { added, skipped, failed };
}

module.exports = { feedUrl, parseFeed, syncAll, syncBoard, importUrls };
