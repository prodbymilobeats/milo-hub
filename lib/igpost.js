// Instagram auto-posting: a queue of posts that go out on a schedule.
// Post types: Reel, Trial reel (shown to non-followers first), Story, Photo post, Carousel (up to 10 photos/videos).
// Instagram has no separate "long video" anymore: any video up to 15 minutes posts as a Reel.
// Files dropped into the app live in Library/Instagram Queue only until they're posted, then they're deleted.
// Files added from a folder stay where they are (nothing copied, nothing deleted).
// Videos upload straight from this Mac to Meta. Photos have to sit at a public link for a moment, so Milo Hub
// parks them as hidden (unpublished) photos on your Facebook Page, then removes them once the post is live.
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
const IMAGE_EXT = ['.jpg', '.jpeg', '.png', '.heic', '.heif', '.webp'];
const TYPES = ['reel', 'trial', 'story', 'photo', 'carousel'];
const DAILY_LIMIT = 50; // Meta's cap on API posts per rolling 24h (a carousel counts as one)
const CATCHUP_GAP = 90 * 60 * 1000; // if the Mac was asleep and several posts are overdue, space them out
const DEFAULTS = {
  caption: '{name}\n\n#typebeat #beats #producer #musicproducer #prodbymilo',
  firstComment: '', collaborators: '', videoType: 'reel', shareToFeed: true, trialStrategy: 'SS_PERFORMANCE',
};
const LIMITS = { reel: { maxDur: 900, minDur: 3, maxBytes: 290e6 }, trial: { maxDur: 900, minDur: 3, maxBytes: 290e6 }, story: { maxDur: 60, minDur: 3, maxBytes: 95e6 }, carousel: { maxDur: 900, minDur: 3, maxBytes: 290e6 } };

const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
function load() { const d = readJ(FILE(), {}); if (!Array.isArray(d.items)) d.items = []; for (const it of d.items) if (!it.type) it.type = 'reel'; return d; }
function save(d) { fs.mkdirSync(store.DATA_DIR, { recursive: true }); const t = FILE() + '.tmp'; fs.writeFileSync(t, JSON.stringify(d, null, 2)); fs.renameSync(t, FILE()); }
function patch(id, p) { const d = load(); const it = d.items.find(x => x.id === id); if (!it) return null; Object.assign(it, p); save(d); return it; }
const nameFrom = f => path.basename(f, path.extname(f)).replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
const kindOf = f => IMAGE_EXT.includes(path.extname(f).toLowerCase()) ? 'image' : VIDEO_EXT.includes(path.extname(f).toLowerCase()) ? 'video' : null;
const defaults = () => ({ ...DEFAULTS, ...(store.settings().igDefaults || {}), caption: store.settings().igCaption ?? (store.settings().igDefaults || {}).caption ?? DEFAULTS.caption });
// a post's media files: one for most types, several for a carousel
const filesOf = it => it.type === 'carousel' ? (it.children || []) : [{ src: it.src, own: it.own, kind: it.kind || 'video', duration: it.duration }];

function account() {
  const accs = Object.values(readJ(TOKENS(), { accounts: {} }).accounts || {});
  const s = store.settings();
  return accs.find(a => a.id === s.igPostAccount) || accs[0] || null;
}
const base = a => a.fb ? FB : API;

// ---------- ffmpeg / image helpers ----------
function runBin(bin, args, timeoutMs = 30 * 60 * 1000) {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args);
    let err = '';
    const t = setTimeout(() => p.kill('SIGKILL'), timeoutMs);
    p.stderr.on('data', d => { err += d; if (err.length > 40000) err = err.slice(-20000); });
    p.on('error', e => { clearTimeout(t); reject(e); });
    p.on('close', code => { clearTimeout(t); resolve({ code, err }); });
  });
}
const run = (args, t) => runBin(yt.ffmpegPath(), args, t);
async function probe(file) {
  const { err } = await run(['-hide_banner', '-i', file], 30000);
  const dur = err.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const v = err.match(/Stream #[^\n]*Video: ([^\n]+)/);
  const a = err.match(/Stream #[^\n]*Audio: (\w+)/);
  const br = err.match(/bitrate: (\d+) kb\/s/);
  const vline = v ? v[1] : '';
  const size = vline.match(/(\d{2,5})x(\d{2,5})/);
  const fps = vline.match(/([\d.]+) fps/);
  return {
    duration: dur ? (+dur[1]) * 3600 + (+dur[2]) * 60 + parseFloat(dur[3]) : 0,
    vcodec: (vline.match(/^(\w+)/) || [])[1] || '', acodec: a ? a[1] : '', kbps: br ? +br[1] : 0,
    width: size ? +size[1] : 0, height: size ? +size[2] : 0, fps: fps ? +fps[1] : 0,
    hdr: /bt2020|smpte2084|arib-std-b67|hlg/i.test(vline), hasVideo: !!v,
  };
}
// Instagram rejects HDR, very high bitrates, big files, odd frame rates and odd codecs, so those get a clean copy made just before upload
function needsConvert(p, file, lim) {
  const why = [];
  if (!VIDEO_EXT.includes(path.extname(file).toLowerCase())) why.push('format');
  if (!['h264', 'hevc'].includes(p.vcodec)) why.push('codec');
  if (p.acodec && p.acodec !== 'aac') why.push('audio');
  if (p.hdr) why.push('HDR');
  if (p.kbps > 24000) why.push('bitrate');
  if (Math.max(p.width, p.height) > 1920) why.push('size');
  if (p.fps && (p.fps > 60 || p.fps < 23)) why.push('frame rate');
  try { if (fs.statSync(file).size > lim.maxBytes) why.push('file too big'); } catch {}
  return why;
}
async function convert(src, out, p, lim) {
  // bitrate that fits the size limit with room to spare, capped at 15 Mbps
  const kbps = Math.max(1500, Math.min(15000, Math.floor(lim.maxBytes * 8 * 0.85 / Math.max(1, p.duration) / 1000) - 200));
  const fps = p.fps && (p.fps > 60 || p.fps < 23) ? ['-r', p.fps > 60 ? '30' : '24'] : [];
  const common = ['-c:v', 'libx264', '-preset', 'veryfast', '-b:v', `${kbps}k`, '-maxrate', `${Math.round(kbps * 1.3)}k`, '-bufsize', `${kbps * 2}k`, ...fps, '-pix_fmt', 'yuv420p',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart'];
  const scale = "scale='if(gt(iw,ih),min(1920,iw),-2)':'if(gt(iw,ih),-2,min(1920,ih))'";
  const tries = p.hdr ? [`${scale},colorspace=all=bt709:iall=bt2020:itrc=bt2020-10:fast=1,format=yuv420p`, `${scale},format=yuv420p`] : [`${scale},format=yuv420p`];
  let last = '';
  for (const vf of tries) {
    const r = await run(['-hide_banner', '-y', '-i', src, '-vf', vf, ...common, out]);
    if (r.code === 0 && fs.existsSync(out)) return;
    last = r.err.slice(-400);
  }
  throw new Error('Couldn\'t convert the video for Instagram: ' + last);
}
// photos: JPEG, at most 8 MB, at most 1440 px wide (Instagram's own size)
async function toJpeg(src, out) {
  if (process.platform === 'darwin') {
    const r = await runBin('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '90', '-Z', '2160', src, '--out', out], 60000).catch(() => ({ code: 1 }));
    if (r.code === 0 && fs.existsSync(out) && fs.statSync(out).size < 8e6) return out;
  }
  const r = await run(['-hide_banner', '-y', '-i', src, '-vf', "scale='min(1440,iw)':-2", '-q:v', '3', out], 60000);
  if (r.code !== 0 || !fs.existsSync(out)) throw new Error('Couldn\'t read this photo. Export it as a JPEG and add it again.');
  return out;
}
async function makeThumb(id, f) {
  fs.mkdirSync(THUMBS(), { recursive: true });
  const out = path.join(THUMBS(), id + '.jpg');
  if (!f?.src || !fs.existsSync(f.src)) return null;
  if (f.kind === 'image') {
    if (process.platform === 'darwin') await runBin('sips', ['-s', 'format', 'jpeg', '-Z', '400', f.src, '--out', out], 30000).catch(() => {});
    if (!fs.existsSync(out)) await run(['-hide_banner', '-y', '-i', f.src, '-vf', 'scale=270:-2', '-q:v', '5', out], 30000);
  } else {
    const at = String(Math.min(1, Math.max(0, (f.duration || 2) / 2)));
    await run(['-hide_banner', '-y', '-ss', at, '-i', f.src, '-frames:v', '1', '-vf', 'scale=270:-2', '-q:v', '5', out], 60000);
  }
  return fs.existsSync(out) ? out : null;
}

// ---------- adding files ----------
async function inspect(src) {
  const kind = kindOf(src);
  const o = { src, kind };
  try { o.size = fs.statSync(src).size; } catch {}
  if (kind === 'video') {
    try { const p = await probe(src); o.duration = Math.round(p.duration * 10) / 10; o.width = p.width; o.height = p.height; o.hdr = p.hdr; o.hasVideo = p.hasVideo; } catch {}
  }
  return o;
}
function warnings(it) {
  const w = [];
  for (const f of filesOf(it)) {
    if (f.kind === 'video') {
      const lim = LIMITS[it.type] || LIMITS.reel;
      if (f.hasVideo === false) w.push('No video in this file.');
      else if (f.duration && f.duration < lim.minDur) w.push('Shorter than 3 seconds: Instagram won\'t take it.');
      else if (f.duration > lim.maxDur) w.push(it.type === 'story' ? `Stories are 60 seconds max (this is ${Math.round(f.duration)}s).` : 'Longer than 15 minutes: too long for Instagram.');
      if (['reel', 'trial', 'story'].includes(it.type) && f.width && f.height && f.width >= f.height) w.push('Not vertical: it will show with bars.');
    }
    if (it.type === 'trial' && f.kind !== 'video') w.push('Trial reels need a video.');
    if (['reel', 'trial'].includes(it.type) && f.kind === 'image') w.push('Reels need a video. Pick "Post" or "Story" for a photo.');
    if (it.type === 'photo' && f.kind === 'video') w.push('This is a video: pick "Reel".');
  }
  if (it.type === 'carousel' && (it.children || []).length < 2) w.push('A carousel needs 2 to 10 photos or videos.');
  return [...new Set(w)];
}
async function addFile(src, own) {
  const d = load();
  if (!own && d.items.some(x => (x.src === src || (x.children || []).some(c => c.src === src)) && x.status !== 'published')) return null; // already in the list
  const f = await inspect(src);
  if (!f.kind) return null;
  const df = defaults();
  const it = { id: store.id(), name: nameFrom(src), src, own: !!own, kind: f.kind, duration: f.duration, width: f.width, height: f.height, hasVideo: f.hasVideo, size: f.size,
    type: f.kind === 'image' ? 'photo' : (TYPES.includes(df.videoType) ? df.videoType : 'reel'),
    caption: '', status: 'draft', at: null, createdAt: new Date().toISOString() };
  const d2 = load(); d2.items.push(it); save(d2);
  makeThumb(it.id, f).catch(() => {});
  return it;
}
const MEDIA_EXT = [...VIDEO_EXT, ...IMAGE_EXT];
async function addDropped(files) {
  fs.mkdirSync(DIR(), { recursive: true });
  const added = [];
  for (const f of files) {
    const ext = path.extname(f.originalname || '').toLowerCase();
    if (!MEDIA_EXT.includes(ext)) { try { fs.unlinkSync(f.path); } catch {} continue; }
    let dest = path.join(DIR(), path.basename(f.originalname));
    for (let i = 2; fs.existsSync(dest); i++) dest = path.join(DIR(), `${path.basename(f.originalname, ext)} (${i})${ext}`);
    fs.renameSync(f.path, dest);
    const it = await addFile(dest, true); if (it) added.push(it.id);
  }
  return added;
}
async function addFolder(dir) {
  if (!dir || !fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new Error('That folder doesn\'t exist.');
  const files = fs.readdirSync(dir).filter(f => !f.startsWith('.') && MEDIA_EXT.includes(path.extname(f).toLowerCase()))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  if (!files.length) throw new Error('No videos or photos in that folder.');
  const added = [];
  for (const f of files) { const it = await addFile(path.join(dir, f), false); if (it) added.push(it.id); }
  return { added, skipped: files.length - added.length };
}

// carousels: combine 2-10 drafts into one post, or split one back
function combine(ids) {
  const d = load();
  const items = d.items.filter(x => ids.includes(x.id) && x.status === 'draft' && x.type !== 'carousel');
  if (items.length < 2) throw new Error('Select 2 to 10 photos or videos to make a carousel.');
  if (items.length > 10) throw new Error('A carousel holds 10 at most. Select fewer.');
  const first = items[0];
  const car = { id: store.id(), name: first.name, type: 'carousel', status: 'draft', at: null, caption: first.caption || '', createdAt: new Date().toISOString(),
    children: items.map(x => ({ src: x.src, own: x.own, kind: x.kind || 'video', duration: x.duration, width: x.width, height: x.height, hasVideo: x.hasVideo, thumb: x.id })) };
  const at = d.items.indexOf(first);
  d.items = d.items.filter(x => !items.includes(x));
  d.items.splice(Math.min(at, d.items.length), 0, car);
  save(d);
  try { fs.copyFileSync(path.join(THUMBS(), first.id + '.jpg'), path.join(THUMBS(), car.id + '.jpg')); } catch {}
  return car;
}
function split(id) {
  const d = load(); const car = d.items.find(x => x.id === id && x.type === 'carousel');
  if (!car || car.status !== 'draft') throw new Error('Only carousels that aren\'t scheduled can be split.');
  const at = d.items.indexOf(car);
  const items = car.children.map(c => ({ id: c.thumb || store.id(), name: nameFrom(c.src), src: c.src, own: c.own, kind: c.kind, duration: c.duration, width: c.width, height: c.height, hasVideo: c.hasVideo,
    type: c.kind === 'image' ? 'photo' : 'reel', caption: '', status: 'draft', at: null, createdAt: new Date().toISOString() }));
  d.items.splice(at, 1, ...items); save(d);
  for (const it of items) if (!fs.existsSync(path.join(THUMBS(), it.id + '.jpg'))) makeThumb(it.id, it).catch(() => {});
  try { fs.unlinkSync(path.join(THUMBS(), car.id + '.jpg')); } catch {}
}

// ---------- scheduling ----------
const ACTIVE = ['queued', 'converting', 'uploading', 'processing'];
// plan: { mode: 'interval' (every N days) | 'weekdays' (picked days), every, days: [0-6], times: ['12:00','19:00'], start: 'YYYY-MM-DD' }
function nextSlots(count, taken = [], plan = {}) {
  const times = [...new Set((plan.times?.length ? plan.times : [plan.time || '18:00']).filter(t => /^\d{1,2}:\d{2}$/.test(t)))].sort();
  if (!times.length) return [];
  const takenSet = new Set(taken.map(t => new Date(t).getTime()));
  const earliest = Date.now() + 5 * 60 * 1000;
  const b = plan.start ? new Date(`${plan.start}T00:00:00`) : new Date();
  const start = new Date(b.getFullYear(), b.getMonth(), b.getDate());
  const days = (plan.days?.length ? plan.days : [1, 3, 5]).map(Number);
  const every = Math.max(1, Number(plan.every) || 1);
  const out = [];
  for (let i = 0; i < 3000 && out.length < count; i++) {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    if (plan.mode === 'weekdays' ? !days.includes(day.getDay()) : i % every !== 0) continue;
    for (const t of times) {
      const [hh, mm] = t.split(':').map(Number);
      const c = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hh, mm, 0, 0);
      if (c.getTime() < earliest || takenSet.has(c.getTime())) continue;
      out.push(c.toISOString()); if (out.length >= count) break;
    }
  }
  return out;
}
const taken = () => load().items.filter(x => ACTIVE.includes(x.status) && x.at).map(x => x.at);
const slots = (n, plan) => nextSlots(n, taken(), plan);
function schedule(ids, mode, plan, at) {
  const d = load();
  const items = d.items.filter(x => ids.includes(x.id) && ['draft', 'error'].includes(x.status)); // list order = posting order
  if (!items.length) throw new Error('Select posts first.');
  const bad = items.map(it => [it, warnings(it).filter(w => !/vertical/.test(w))]).filter(([, w]) => w.length);
  if (bad.length) throw new Error(`"${bad[0][0].name}": ${bad[0][1][0]}`);
  if (mode === 'custom' && !(new Date(at) > new Date(Date.now() - 60e3))) throw new Error('Pick a time in the future.');
  const when = mode === 'auto' ? nextSlots(items.length, d.items.filter(x => ACTIVE.includes(x.status) && x.at).map(x => x.at), plan)
    : items.map(() => mode === 'custom' ? new Date(at).toISOString() : null);
  if (mode === 'auto' && when.length < items.length) throw new Error('Pick at least one day and one time.');
  items.forEach((it, i) => Object.assign(it, { status: 'queued', at: when[i] || new Date().toISOString(), now: mode === 'now', error: null, waitUntil: null }));
  save(d);
  return items.length;
}
function reschedule(id, at) {
  const it = load().items.find(x => x.id === id);
  if (!it || !['queued', 'error'].includes(it.status)) throw new Error('Only waiting posts can be moved.');
  const t = new Date(at); if (!(t > new Date(Date.now() - 60e3))) throw new Error('Pick a time in the future.');
  return patch(id, { status: 'queued', at: t.toISOString(), now: false, error: null, waitUntil: null });
}
function unschedule(id) { const it = load().items.find(x => x.id === id); if (!it || !['queued', 'error'].includes(it.status)) throw new Error('Only waiting posts can be taken off the schedule.'); return patch(id, { status: 'draft', at: null, now: false, error: null }); }
function retry(id) { const it = load().items.find(x => x.id === id); if (!it || it.status !== 'error') throw new Error('Nothing to retry.'); return patch(id, { status: 'queued', error: null, at: it.at && new Date(it.at) > new Date() ? it.at : new Date().toISOString() }); }
const OPTS = ['caption', 'name', 'firstComment', 'collaborators', 'shareToFeed', 'trialStrategy', 'coverSec', 'audioName', 'altText', 'type'];
function update(id, p) {
  const it = load().items.find(x => x.id === id); if (!it) throw new Error('Not found');
  if (['converting', 'uploading', 'processing', 'published'].includes(it.status)) throw new Error('This one is already posting or posted.');
  const ok = {};
  for (const k of OPTS) if (k in p) ok[k] = p[k];
  if ('type' in ok) {
    if (!TYPES.includes(ok.type) || ok.type === 'carousel') delete ok.type;
    else if (it.type === 'carousel') throw new Error('Split the carousel first.');
  }
  for (const k of ['caption', 'firstComment']) if (typeof ok[k] === 'string') ok[k] = ok[k].slice(0, 2200);
  if (typeof ok.altText === 'string') ok.altText = ok.altText.slice(0, 1000);
  if (typeof ok.collaborators === 'string') ok.collaborators = ok.collaborators.split(/[\s,]+/).map(x => x.replace(/^@/, '').trim()).filter(Boolean).slice(0, 3).join(', ');
  if ('coverSec' in ok) ok.coverSec = ok.coverSec === '' || ok.coverSec == null ? null : Math.max(0, Number(ok.coverSec) || 0);
  if ('trialStrategy' in ok && !['MANUAL', 'SS_PERFORMANCE'].includes(ok.trialStrategy)) delete ok.trialStrategy;
  if ('shareToFeed' in ok) ok.shareToFeed = !!ok.shareToFeed;
  return patch(id, ok);
}
function bulk(ids, p) { let n = 0; for (const id of ids) { try { update(id, p); n++; } catch {} } return n; }
function move(id, dir) { const d = load(); const i = d.items.findIndex(x => x.id === id); const j = i + (dir < 0 ? -1 : 1); if (i < 0 || j < 0 || j >= d.items.length) return; [d.items[i], d.items[j]] = [d.items[j], d.items[i]]; save(d); }
function removeFiles(it) { for (const f of filesOf(it)) if (f.own) { try { fs.unlinkSync(f.src); } catch {} } }
function remove(id) {
  const d = load(); const it = d.items.find(x => x.id === id); if (!it) return;
  if (['converting', 'uploading', 'processing'].includes(it.status)) throw new Error('It\'s posting right now. Wait a minute.');
  if (it.status !== 'published') removeFiles(it);
  try { fs.unlinkSync(path.join(THUMBS(), it.id + '.jpg')); } catch {}
  d.items = d.items.filter(x => x.id !== id); save(d);
}
function clearPosted() { const d = load(); for (const it of d.items.filter(x => x.status === 'published')) { try { fs.unlinkSync(path.join(THUMBS(), it.id + '.jpg')); } catch {} } d.items = d.items.filter(x => x.status !== 'published'); save(d); }
function setDefaults(p) {
  const cur = defaults(); const ok = {};
  for (const k of Object.keys(DEFAULTS)) if (k in p) ok[k] = p[k];
  if (typeof ok.collaborators === 'string') ok.collaborators = ok.collaborators.split(/[\s,]+/).map(x => x.replace(/^@/, '')).filter(Boolean).slice(0, 3).join(', ');
  if ('videoType' in ok && !['reel', 'trial', 'story'].includes(ok.videoType)) delete ok.videoType;
  const next = { ...cur, ...ok };
  store.updateSettings({ igDefaults: next, igCaption: next.caption });
  return next;
}

const fill = (text, it) => String(text || '').replace(/\{name\}/g, it.name || '').replace(/\{credit\}/g, store.settings().producerCredit || '').replace(/\{beatstars\}/g, store.settings().beatstarsUrl || '').trim();
function captionFor(it) { const df = defaults(); return fill(it.caption && it.caption.trim() ? it.caption : df.caption, it); }
function firstCommentFor(it) { const df = defaults(); return fill(it.firstComment != null && it.firstComment !== '' ? it.firstComment : df.firstComment, it); }
function collabsFor(it) { const v = it.collaborators != null && it.collaborators !== '' ? it.collaborators : defaults().collaborators; return String(v || '').split(/[\s,]+/).map(x => x.replace(/^@/, '')).filter(Boolean).slice(0, 3); }
const postedLast24h = () => load().items.filter(x => x.postedAt && Date.now() - new Date(x.postedAt) < 864e5).length;

// ---------- Meta API ----------
async function call(method, url, token, params = {}) {
  const u = new URL(url);
  const body = new URLSearchParams({ ...params, access_token: token });
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 120000);
  try {
    const r = method === 'GET' ? await fetch(u + (u.search ? '&' : '?') + body, { signal: ctrl.signal }) : await fetch(u, { method, body, signal: ctrl.signal });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) { const e = new Error(explain(j.error) || `Instagram answered ${r.status}`); e.code = j.error?.code; e.sub = j.error?.error_subcode; throw e; }
    return j;
  } finally { clearTimeout(t); }
}
function explain(err, what = 'post') {
  if (!err) return '';
  const m = err.error_user_msg || err.message || '';
  if (err.code === 190 || /expired|session/i.test(m)) return 'Your Instagram key expired. Generate a new one in your Meta app and paste it in Settings → Instagram.';
  if (err.code === 10 || err.code === 200 || /permission/i.test(m)) {
    if (what === 'photo') return 'Photo posts need two more permissions on your token: pages_manage_posts and pages_read_engagement. Generate a new token in your Meta app with them ticked, then paste it in Settings → Instagram.';
    if (what === 'comment') return 'The post is live, but the first comment needs the instagram_manage_comments permission on your token.';
    return 'Your Instagram key can\'t post yet. In your Meta app, generate a new token with instagram_content_publish ticked (keep instagram_basic and instagram_manage_insights), then paste it in Settings → Instagram.';
  }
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
async function waitReady(B, token, cid) {
  const t0 = Date.now();
  for (;;) {
    const s = await call('GET', `${B}/${cid}`, token, { fields: 'status_code,status' });
    if (s.status_code === 'FINISHED') return;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error('Instagram couldn\'t process it: ' + (s.status || s.status_code));
    if (Date.now() - t0 > 20 * 60 * 1000) throw new Error('Instagram took too long to process it. Retry it.');
    await new Promise(r => setTimeout(r, 6000));
  }
}

// photos need a public link: park them as hidden photos on the Facebook Page linked to the Instagram account
let pageCache = null;
async function page(a) {
  if (!a.fb) throw new Error('Photo posts need the Facebook-login token (the one starting with EAA) because photos go through your Facebook Page. Videos work with any token.');
  if (pageCache && pageCache.acc === a.id) return pageCache;
  let r; try { r = await call('GET', `${FB}/me/accounts`, a.token, { fields: 'id,name,access_token,instagram_business_account', limit: '50' }); }
  catch (e) { throw new Error(explain({ code: e.code, message: e.message }, 'photo')); }
  const pages = r.data || [];
  const pg = pages.find(p => p.instagram_business_account?.id === a.id) || pages[0];
  if (!pg) throw new Error('Milo Hub couldn\'t see your Facebook Page with this token, so it can\'t post photos. When you make the token, give access to your Page (Milo Beats) too.');
  pageCache = { acc: a.id, id: pg.id, token: pg.access_token || a.token };
  return pageCache;
}
async function hostPhoto(a, jpg) {
  const pg = await page(a);
  const fd = new FormData();
  fd.set('published', 'false'); fd.set('access_token', pg.token);
  fd.set('source', new Blob([fs.readFileSync(jpg)], { type: 'image/jpeg' }), 'photo.jpg');
  const r = await fetch(`${FB}/${pg.id}/photos`, { method: 'POST', body: fd });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(explain(j.error, 'photo') || 'Couldn\'t prepare the photo');
  const ph = await call('GET', `${FB}/${j.id}`, pg.token, { fields: 'images' });
  const url = (ph.images || []).sort((x, y) => y.width - x.width)[0]?.source;
  if (!url) throw new Error('Couldn\'t get a link for the photo.');
  return { id: j.id, url, token: pg.token };
}

let busy = false, lastPost = 0;
async function post(it) {
  const a = account();
  if (!a) throw new Error('Connect your Instagram account in Settings → Instagram first.');
  const files = filesOf(it);
  for (const f of files) if (!f.src || !fs.existsSync(f.src)) throw new Error(`"${path.basename(f.src || '')}" isn't there anymore (moved or deleted).`);
  const B = base(a);
  const lim = LIMITS[it.type] || LIMITS.reel;
  const temps = [], hosted = [];
  const caption = captionFor(it), collabs = collabsFor(it);
  // make a file Instagram accepts (video) or a JPEG at a public link (photo)
  const prepVideo = async (f, i) => {
    const p = await probe(f.src);
    const why = needsConvert(p, f.src, lim);
    if (!why.length) return f.src;
    patch(it.id, { status: 'converting', note: `Converting${files.length > 1 ? ` ${i + 1}/${files.length}` : ''} for Instagram (${why.join(', ')})` });
    fs.mkdirSync(DIR(), { recursive: true });
    const tmp = path.join(DIR(), `.convert-${it.id}-${i}.mp4`); temps.push(tmp);
    await convert(f.src, tmp, p, lim);
    return tmp;
  };
  const prepPhoto = async (f, i) => {
    fs.mkdirSync(DIR(), { recursive: true });
    const tmp = path.join(DIR(), `.photo-${it.id}-${i}.jpg`); temps.push(tmp);
    await toJpeg(f.src, tmp);
    const h = await hostPhoto(a, tmp); hosted.push(h);
    return h.url;
  };
  const videoContainer = async (file, params) => {
    const c = await call('POST', `${B}/${a.id}/media`, a.token, { ...params, upload_type: 'resumable' });
    await uploadBytes(c.id, a.token, file);
    return c.id;
  };
  try {
    let cid;
    if (it.type === 'carousel') {
      const kids = [];
      for (const [i, f] of files.entries()) {
        if (f.kind === 'image') { const url = await prepPhoto(f, i); patch(it.id, { status: 'uploading', note: `Uploading ${i + 1}/${files.length}` }); kids.push((await call('POST', `${B}/${a.id}/media`, a.token, { image_url: url, is_carousel_item: 'true' })).id); }
        else { const file = await prepVideo(f, i); patch(it.id, { status: 'uploading', note: `Uploading ${i + 1}/${files.length}` }); kids.push(await videoContainer(file, { media_type: 'VIDEO', is_carousel_item: 'true' })); }
      }
      patch(it.id, { status: 'processing', note: null });
      for (const k of kids) await waitReady(B, a.token, k);
      const params = { media_type: 'CAROUSEL', children: kids.join(','), caption };
      if (collabs.length) params.collaborators = JSON.stringify(collabs);
      cid = (await call('POST', `${B}/${a.id}/media`, a.token, params)).id;
    } else {
      const f = files[0];
      if (f.kind === 'image') {
        const url = await prepPhoto(f, 0);
        patch(it.id, { status: 'uploading', note: null });
        const params = it.type === 'story' ? { media_type: 'STORIES', image_url: url } : { image_url: url, caption };
        if (it.type !== 'story' && it.altText) params.alt_text = it.altText;
        if (it.type !== 'story' && collabs.length) params.collaborators = JSON.stringify(collabs);
        cid = (await call('POST', `${B}/${a.id}/media`, a.token, params)).id;
      } else {
        const file = await prepVideo(f, 0);
        patch(it.id, { status: 'uploading', note: null });
        let params;
        if (it.type === 'story') params = { media_type: 'STORIES' };
        else {
          params = { media_type: 'REELS', caption };
          if (it.type !== 'trial') params.share_to_feed = String(it.shareToFeed ?? defaults().shareToFeed);
          if (it.coverSec != null) params.thumb_offset = String(Math.round(it.coverSec * 1000));
          if (it.audioName) params.audio_name = it.audioName;
          if (collabs.length && it.type !== 'trial') params.collaborators = JSON.stringify(collabs);
          if (it.type === 'trial') params.trial_params = JSON.stringify({ graduation_strategy: it.trialStrategy || defaults().trialStrategy || 'SS_PERFORMANCE' });
        }
        cid = await videoContainer(file, params);
      }
    }
    patch(it.id, { status: 'processing', containerId: cid, note: null });
    await waitReady(B, a.token, cid);
    const pub = await call('POST', `${B}/${a.id}/media_publish`, a.token, { creation_id: cid });
    let link = '';
    try { link = (await call('GET', `${B}/${pub.id}`, a.token, { fields: 'permalink' })).permalink || ''; } catch {}
    const done = { status: 'published', mediaId: pub.id, permalink: link, postedAt: new Date().toISOString(), account: a.username, note: null, error: null };
    // first comment (hashtags, links…)
    const fc = it.type !== 'story' ? firstCommentFor(it) : '';
    if (fc) { try { await call('POST', `${B}/${pub.id}/comments`, a.token, { message: fc }); } catch (e) { done.note = explain({ code: e.code, message: e.message }, 'comment'); } }
    patch(it.id, done);
    lastPost = Date.now();
    removeFiles(it);
  } finally {
    for (const t of temps) { try { fs.unlinkSync(t); } catch {} }
    for (const h of hosted) { try { await call('DELETE', `${FB}/${h.id}`, h.token); } catch {} }
  }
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
    const limit = e.code === 9 || e.code === 4 || /request limit|rate limit|too many/i.test(e.message);
    if (limit) patch(it.id, { status: 'queued', waitUntil: new Date(Date.now() + 3600e3).toISOString(), note: 'Instagram limit reached, trying again in an hour' });
    else patch(it.id, { status: 'error', error: e.message, note: null });
    console.error('instagram post failed:', e.message);
  } finally { busy = false; }
}

function state() {
  const a = account();
  const items = load().items.map(it => ({ ...it, warn: warnings(it) }));
  return { items, defaults: defaults(), caption: defaults().caption, account: a ? { id: a.id, username: a.username, pic: a.pic || '', fb: !!a.fb } : null, last24h: postedLast24h(), limit: DAILY_LIMIT };
}
function thumb(id) { const f = path.join(THUMBS(), id + '.jpg'); return fs.existsSync(f) ? f : null; }
async function ensureThumb(id) {
  const it = load().items.find(x => x.id === id);
  if (it && !thumb(id)) await makeThumb(id, filesOf(it)[0]).catch(() => {});
  return thumb(id);
}

function start() {
  // anything cut off mid-way (app quit, Mac restarted) goes back to waiting
  const d = load(); let ch = false;
  for (const it of d.items) if (['converting', 'uploading', 'processing'].includes(it.status)) { it.status = 'queued'; it.note = null; ch = true; }
  if (ch) save(d);
  setInterval(() => tick().catch(() => {}), 20000);
  setTimeout(() => tick().catch(() => {}), 8000);
}

module.exports = { state, addDropped, addFolder, combine, split, schedule, reschedule, unschedule, retry, update, bulk, move, remove, clearPosted, setDefaults, slots, nextSlots, thumb, ensureThumb, start, captionFor, firstCommentFor };
