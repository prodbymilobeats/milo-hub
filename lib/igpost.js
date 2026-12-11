// Instagram auto-posting: a queue of videos that go out as Reels on a schedule.
// Videos dropped into the app are kept in Library/Instagram Queue only until they're posted, then deleted.
// Videos added from a folder stay where they are (nothing copied, nothing deleted).
// Upload goes straight from this Mac to Meta (resumable upload), so nothing needs to be hosted online.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const store = require('./store');
const yt = require('./youtube');

const VER = 'v26.0';
const API = `https://graph.instagram.com/${VER}`;
const FB = `https://graph.facebook.com/${VER}`;
const RUPLOAD = `https://rupload.facebook.com/ig-api-upload/${VER}`;
const DIR = () => path.join(store.DATA_DIR, 'Instagram Queue');
const THUMBS = () => path.join(DIR(), 'thumbs');
const FILE = () => path.join(store.DATA_DIR, 'ig-queue.json');
const TOKENS = () => path.join(store.DATA_DIR, 'instagram.json');
const VIDEO_EXT = ['.mp4', '.mov', '.m4v'];
const DAILY_LIMIT = 50; // Meta's cap on API posts per rolling 24h
const CATCHUP_GAP = 90 * 60 * 1000; // if the Mac was asleep and several posts are overdue, space them out
const DEFAULT_CAPTION = '{name}\n\n#typebeat #beats #producer #musicproducer #prodbymilo';

const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
function load() { const d = readJ(FILE(), {}); if (!Array.isArray(d.items)) d.items = []; return d; }
function save(d) { fs.mkdirSync(store.DATA_DIR, { recursive: true }); const t = FILE() + '.tmp'; fs.writeFileSync(t, JSON.stringify(d, null, 2)); fs.renameSync(t, FILE()); }
function patch(id, p) { const d = load(); const it = d.items.find(x => x.id === id); if (!it) return null; Object.assign(it, p); save(d); return it; }
const nameFrom = f => path.basename(f, path.extname(f)).replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();

function account() {
  const accs = Object.values(readJ(TOKENS(), { accounts: {} }).accounts || {});
  const s = store.settings();
  return accs.find(a => a.id === s.igPostAccount) || accs[0] || null;
}
const base = a => a.fb ? FB : API;

// ---------- ffmpeg helpers ----------
function run(args, timeoutMs = 30 * 60 * 1000) {
  return new Promise((resolve, reject) => {
    const p = spawn(yt.ffmpegPath(), args);
    let err = '';
    const t = setTimeout(() => p.kill('SIGKILL'), timeoutMs);
    p.stderr.on('data', d => { err += d; if (err.length > 40000) err = err.slice(-20000); });
    p.on('error', e => { clearTimeout(t); reject(e); });
    p.on('close', code => { clearTimeout(t); resolve({ code, err }); });
  });
}
async function probe(file) {
  const { err } = await run(['-hide_banner', '-i', file], 30000);
  const dur = err.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const v = err.match(/Stream #[^\n]*Video: ([^\n]+)/);
  const a = err.match(/Stream #[^\n]*Audio: (\w+)/);
  const br = err.match(/bitrate: (\d+) kb\/s/);
  const vline = v ? v[1] : '';
  const size = vline.match(/(\d{2,5})x(\d{2,5})/);
  return {
    duration: dur ? (+dur[1]) * 3600 + (+dur[2]) * 60 + parseFloat(dur[3]) : 0,
    vcodec: (vline.match(/^(\w+)/) || [])[1] || '',
    acodec: a ? a[1] : '',
    kbps: br ? +br[1] : 0,
    width: size ? +size[1] : 0, height: size ? +size[2] : 0,
    hdr: /bt2020|smpte2084|arib-std-b67|hlg/i.test(vline),
    hasVideo: !!v,
  };
}
// Instagram rejects HDR, very high bitrates and odd codecs, so those get a clean copy made just before upload
function needsConvert(p, file) {
  const why = [];
  if (!VIDEO_EXT.includes(path.extname(file).toLowerCase())) why.push('format');
  if (!['h264', 'hevc'].includes(p.vcodec)) why.push('codec');
  if (p.acodec && p.acodec !== 'aac') why.push('audio');
  if (p.hdr) why.push('HDR');
  if (p.kbps > 24000) why.push('bitrate');
  if (Math.max(p.width, p.height) > 1920) why.push('size');
  return why;
}
async function convert(src, out, hdr) {
  const common = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-maxrate', '15M', '-bufsize', '30M', '-pix_fmt', 'yuv420p',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart'];
  const scale = "scale='if(gt(iw,ih),min(1920,iw),-2)':'if(gt(iw,ih),-2,min(1920,ih))'";
  const tries = hdr ? [`${scale},colorspace=all=bt709:iall=bt2020:itrc=bt2020-10:fast=1,format=yuv420p`, `${scale},format=yuv420p`] : [`${scale},format=yuv420p`];
  let last = '';
  for (const vf of tries) {
    const r = await run(['-hide_banner', '-y', '-i', src, '-vf', vf, ...common, out]);
    if (r.code === 0 && fs.existsSync(out)) return;
    last = r.err.slice(-400);
  }
  throw new Error('Couldn\'t convert the video for Instagram: ' + last);
}
async function makeThumb(it) {
  fs.mkdirSync(THUMBS(), { recursive: true });
  const out = path.join(THUMBS(), it.id + '.jpg');
  const at = String(Math.min(1, Math.max(0, (it.duration || 2) / 2)));
  await run(['-hide_banner', '-y', '-ss', at, '-i', it.src, '-frames:v', '1', '-vf', 'scale=270:-2', '-q:v', '5', out], 60000);
  return fs.existsSync(out) ? out : null;
}

// ---------- adding videos ----------
async function addFile(src, own) {
  const d = load();
  if (!own && d.items.some(x => x.src === src && x.status !== 'published')) return null; // already queued
  const it = { id: store.id(), name: nameFrom(src), src, own: !!own, caption: '', status: 'draft', at: null, createdAt: new Date().toISOString() };
  try { const p = await probe(src); it.duration = Math.round(p.duration * 10) / 10; it.width = p.width; it.height = p.height; it.hdr = p.hdr;
    if (!p.hasVideo) it.warn = 'This file has no video in it.';
    else if (p.duration && p.duration < 3) it.warn = 'Shorter than 3 seconds: Instagram won\'t take it.';
    else if (p.duration > 15 * 60) it.warn = 'Longer than 15 minutes: too long for a Reel.';
    else if (p.width && p.height && p.width >= p.height) it.warn = 'Not vertical: it will show with bars on Reels.';
  } catch {}
  try { fs.statSync(src).size && (it.size = fs.statSync(src).size); } catch {}
  const d2 = load(); d2.items.push(it); save(d2);
  makeThumb(it).catch(() => {});
  return it;
}
async function addDropped(files) {
  fs.mkdirSync(DIR(), { recursive: true });
  const added = [];
  for (const f of files) {
    const ext = path.extname(f.originalname || '').toLowerCase();
    if (!VIDEO_EXT.includes(ext)) { try { fs.unlinkSync(f.path); } catch {} continue; }
    // keep the original file name (it becomes the default title), made unique
    let dest = path.join(DIR(), path.basename(f.originalname));
    for (let i = 2; fs.existsSync(dest); i++) dest = path.join(DIR(), `${path.basename(f.originalname, ext)} (${i})${ext}`);
    fs.renameSync(f.path, dest);
    const it = await addFile(dest, true); if (it) added.push(it.id);
  }
  return added;
}
async function addFolder(dir) {
  if (!dir || !fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new Error('That folder doesn\'t exist.');
  const files = fs.readdirSync(dir).filter(f => !f.startsWith('.') && VIDEO_EXT.includes(path.extname(f).toLowerCase()))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  if (!files.length) throw new Error('No .mp4 or .mov videos in that folder.');
  const added = [];
  for (const f of files) { const it = await addFile(path.join(dir, f), false); if (it) added.push(it.id); }
  return { added, skipped: files.length - added.length };
}

// ---------- scheduling ----------
const ACTIVE = ['queued', 'converting', 'uploading', 'processing'];
const taken = () => load().items.filter(x => ACTIVE.includes(x.status) && x.at).map(x => x.at);
const slots = (n, plan) => yt.nextSlots(n, taken(), plan);
function schedule(ids, mode, plan, at) {
  const d = load();
  const items = ids.map(id => d.items.find(x => x.id === id)).filter(x => x && ['draft', 'error'].includes(x.status));
  if (!items.length) throw new Error('Select videos first.');
  // keep the list's order (top first)
  items.sort((a, b) => d.items.indexOf(a) - d.items.indexOf(b));
  const when = mode === 'auto' ? yt.nextSlots(items.length, d.items.filter(x => ACTIVE.includes(x.status) && x.at).map(x => x.at), plan)
    : items.map(() => mode === 'custom' ? new Date(at).toISOString() : null);
  if (mode === 'custom' && !(new Date(at) > new Date(Date.now() - 60e3))) throw new Error('Pick a time in the future.');
  items.forEach((it, i) => Object.assign(it, { status: 'queued', at: when[i] || new Date().toISOString(), now: mode === 'now', error: null, waitUntil: null }));
  save(d);
  return items.length;
}
function unschedule(id) { const it = load().items.find(x => x.id === id); if (!it || it.status !== 'queued') throw new Error('Only waiting posts can be taken off the schedule.'); return patch(id, { status: 'draft', at: null, now: false }); }
function retry(id) { const it = load().items.find(x => x.id === id); if (!it || it.status !== 'error') throw new Error('Nothing to retry.'); return patch(id, { status: 'queued', error: null, at: it.at && new Date(it.at) > new Date() ? it.at : new Date().toISOString() }); }
function update(id, p) {
  const ok = {};
  if (typeof p.caption === 'string') ok.caption = p.caption.slice(0, 2200);
  if (typeof p.name === 'string') ok.name = p.name.slice(0, 200);
  if (p.order != null) { /* handled by move() */ }
  return patch(id, ok);
}
function move(id, dir) { const d = load(); const i = d.items.findIndex(x => x.id === id); const j = i + (dir < 0 ? -1 : 1); if (i < 0 || j < 0 || j >= d.items.length) return; [d.items[i], d.items[j]] = [d.items[j], d.items[i]]; save(d); }
function remove(id) {
  const d = load(); const it = d.items.find(x => x.id === id); if (!it) return;
  if (['converting', 'uploading', 'processing'].includes(it.status)) throw new Error('It\'s posting right now. Wait a minute.');
  if (it.own) { try { fs.unlinkSync(it.src); } catch {} }
  try { fs.unlinkSync(path.join(THUMBS(), it.id + '.jpg')); } catch {}
  d.items = d.items.filter(x => x.id !== id); save(d);
}
function clearPosted() { const d = load(); for (const it of d.items.filter(x => x.status === 'published')) { try { fs.unlinkSync(path.join(THUMBS(), it.id + '.jpg')); } catch {} } d.items = d.items.filter(x => x.status !== 'published'); save(d); }

function captionFor(it) {
  const tpl = store.settings().igCaption ?? DEFAULT_CAPTION;
  const text = it.caption && it.caption.trim() ? it.caption : tpl;
  return text.replace(/\{name\}/g, it.name || '').replace(/\{credit\}/g, store.settings().producerCredit || '').replace(/\{beatstars\}/g, store.settings().beatstarsUrl || '').trim();
}
const postedLast24h = () => load().items.filter(x => x.postedAt && Date.now() - new Date(x.postedAt) < 864e5).length;

// ---------- Meta API ----------
async function call(method, url, token, params = {}) {
  const u = new URL(url);
  const body = new URLSearchParams({ ...params, access_token: token });
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 60000);
  try {
    const r = method === 'GET' ? await fetch(u + (u.search ? '&' : '?') + body, { signal: ctrl.signal }) : await fetch(u, { method, body, signal: ctrl.signal });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) { const e = new Error(explain(j.error) || `Instagram answered ${r.status}`); e.code = j.error?.code; e.sub = j.error?.error_subcode; throw e; }
    return j;
  } finally { clearTimeout(t); }
}
function explain(err) {
  if (!err) return '';
  const m = err.error_user_msg || err.message || '';
  if (err.code === 10 || err.code === 200 || /permission/i.test(m)) return 'Your Instagram key can\'t post yet. In your Meta app, generate a new token with the instagram_content_publish permission ticked (keep instagram_basic and instagram_manage_insights), then paste it in Settings → Instagram.';
  if (err.code === 190 || /expired|session/i.test(m)) return 'Your Instagram key expired. Generate a new one in your Meta app and paste it in Settings → Instagram.';
  return m;
}
async function uploadBytes(cid, token, file) {
  const size = fs.statSync(file).size;
  const r = await fetch(`${RUPLOAD}/${cid}`, {
    method: 'POST', duplex: 'half', body: fs.createReadStream(file),
    headers: { Authorization: `OAuth ${token}`, offset: '0', file_size: String(size), 'Content-Length': String(size) },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.success === false || j.error || j.debug_info) throw new Error('Upload to Instagram failed: ' + (j.debug_info?.message || explain(j.error) || j.message || r.status));
}

let busy = false, lastPost = 0;
async function post(it) {
  const a = account();
  if (!a) throw new Error('Connect your Instagram account in Settings → Instagram first.');
  if (!fs.existsSync(it.src)) throw new Error('The video file isn\'t there anymore (moved or deleted).');
  const B = base(a);
  let file = it.src, tmp = null;
  try {
    // 1. make sure Instagram will accept the file
    const p = await probe(it.src);
    const why = needsConvert(p, it.src);
    if (why.length) {
      patch(it.id, { status: 'converting', note: `Converting for Instagram (${why.join(', ')})` });
      fs.mkdirSync(DIR(), { recursive: true });
      tmp = path.join(DIR(), `.convert-${it.id}.mp4`);
      await convert(it.src, tmp, p.hdr);
      file = tmp;
    }
    // 2. container → 3. upload the bytes → 4. wait for Instagram to process → 5. publish
    patch(it.id, { status: 'uploading', note: null });
    const c = await call('POST', `${B}/${a.id}/media`, a.token, { media_type: 'REELS', upload_type: 'resumable', caption: captionFor(it), share_to_feed: 'true' });
    await uploadBytes(c.id, a.token, file);
    patch(it.id, { status: 'processing', containerId: c.id });
    const t0 = Date.now();
    for (;;) {
      await new Promise(r => setTimeout(r, 8000));
      const s = await call('GET', `${B}/${c.id}`, a.token, { fields: 'status_code,status' });
      if (s.status_code === 'FINISHED') break;
      if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error('Instagram couldn\'t process the video: ' + (s.status || s.status_code));
      if (Date.now() - t0 > 15 * 60 * 1000) throw new Error('Instagram took too long to process the video. Retry it.');
    }
    const pub = await call('POST', `${B}/${a.id}/media_publish`, a.token, { creation_id: c.id });
    let link = '';
    try { link = (await call('GET', `${B}/${pub.id}`, a.token, { fields: 'permalink' })).permalink || ''; } catch {}
    patch(it.id, { status: 'published', mediaId: pub.id, permalink: link, postedAt: new Date().toISOString(), account: a.username, note: null, error: null });
    lastPost = Date.now();
    if (it.own) { try { fs.unlinkSync(it.src); } catch {} }
  } finally { if (tmp) { try { fs.unlinkSync(tmp); } catch {} } }
}

async function tick() {
  if (busy) return;
  const d = load();
  const due = d.items.filter(x => x.status === 'queued' && new Date(x.at) <= new Date() && !(x.waitUntil && new Date(x.waitUntil) > new Date()))
    .sort((a, b) => new Date(a.at) - new Date(b.at));
  if (!due.length) return;
  const it = due[0];
  // catching up after the Mac slept: don't fire a pile of overdue posts at once (except "post now")
  if (!it.now && Date.now() - new Date(it.at) > 15 * 60 * 1000 && Date.now() - lastPost < CATCHUP_GAP) return;
  if (postedLast24h() >= DAILY_LIMIT) { patch(it.id, { waitUntil: new Date(Date.now() + 3600e3).toISOString(), note: 'Waiting: Instagram\'s 50 posts a day limit' }); return; }
  busy = true;
  try { await post(it); }
  catch (e) {
    const limit = e.code === 9 || e.code === 4 || /limit/i.test(e.message);
    if (limit) patch(it.id, { status: 'queued', waitUntil: new Date(Date.now() + 3600e3).toISOString(), note: 'Instagram limit reached, trying again in an hour' });
    else patch(it.id, { status: 'error', error: e.message, note: null });
    console.error('instagram post failed:', e.message);
  } finally { busy = false; }
}

function state() {
  const a = account();
  const s = store.settings();
  return { items: load().items, caption: s.igCaption ?? DEFAULT_CAPTION, account: a ? { id: a.id, username: a.username, pic: a.pic || '' } : null, last24h: postedLast24h(), limit: DAILY_LIMIT };
}
function thumb(id) { const f = path.join(THUMBS(), id + '.jpg'); return fs.existsSync(f) ? f : null; }
async function ensureThumb(id) { const it = load().items.find(x => x.id === id); if (it && !thumb(id) && fs.existsSync(it.src)) await makeThumb(it).catch(() => {}); return thumb(id); }

function start() {
  // anything cut off mid-way (app quit, Mac restarted) goes back to waiting
  const d = load(); let ch = false;
  for (const it of d.items) if (['converting', 'uploading', 'processing'].includes(it.status)) { it.status = 'queued'; it.note = null; ch = true; }
  if (ch) save(d);
  setInterval(() => tick().catch(() => {}), 20000);
  setTimeout(() => tick().catch(() => {}), 8000);
}

module.exports = { state, addDropped, addFolder, schedule, unschedule, retry, update, move, remove, clearPosted, slots, thumb, ensureThumb, start, captionFor, DEFAULT_CAPTION };
