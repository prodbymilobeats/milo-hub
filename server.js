// Milo Hub — local producer hub. Runs on this Mac at http://127.0.0.1:4317 (your phone can open it too once paired in Settings → Phone)
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, spawnSync } = require('child_process');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const store = require('./lib/store');
const importer = require('./lib/importer');
const yt = require('./lib/youtube');
const bs = require('./lib/beatstars');
const avatars = require('./lib/avatars');
const analytics = require('./lib/analytics');
const ig = require('./lib/instagram');
const igpost = require('./lib/igpost');
const inspire = require('./lib/inspire');
const outreach = require('./lib/outreach');
const pool = require('./lib/pool');
const gmail = require('./lib/gmail');
const pinterest = require('./lib/pinterest');
const VERSION = require('./package.json').version;

const PORT = Number(process.env.MILO_PORT || 4317);
const app = express();
app.use(express.json({ limit: '2mb' }));

// ---------- phone access ----------
// This Mac always gets in. Other devices (your iPhone) need phone access turned on in Settings → Phone
// and a one-time pairing link (the QR code), which leaves a long-lived cookie on the phone.
const isLocal = req => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
const cookieOf = (req, name) => { const m = String(req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)')); return m ? decodeURIComponent(m[1]) : ''; };
const sameToken = (a, b) => { a = Buffer.from(String(a || '')); b = Buffer.from(String(b || '')); return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b); };
const phonePage = (title, msg) => `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Milo Hub</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#000;color:#f5f5f5;font:15px/1.5 -apple-system,system-ui,sans-serif;padding:24px;box-sizing:border-box;text-align:center}b{display:block;font-size:19px;margin-bottom:8px}p{color:#a1a1a1;max-width:340px}</style></head>
<body><div><b>${title}</b><p>${msg}</p></div></body></html>`;
app.use((req, res, next) => {
  if (isLocal(req)) { req.remote = false; return next(); }
  req.remote = true;
  const s = store.settings();
  if (!s.phoneAccess || !s.phoneToken) return res.status(403).send(phonePage('Phone access is off', 'On your Mac, open Milo Hub → Settings → Phone and turn it on, then scan the QR code.'));
  if (req.path === '/pair') {
    if (!sameToken(req.query.t, s.phoneToken)) return res.status(401).send(phonePage('This link has expired', 'Scan the new QR code in Milo Hub → Settings → Phone on your Mac.'));
    res.setHeader('Set-Cookie', `mh_phone=${encodeURIComponent(s.phoneToken)}; Max-Age=${60 * 60 * 24 * 400}; Path=/; HttpOnly; SameSite=Lax`);
    return res.redirect('/');
  }
  if (!sameToken(cookieOf(req, 'mh_phone'), s.phoneToken)) return res.status(401).send(phonePage('Not paired yet', 'Scan the QR code in Milo Hub → Settings → Phone on your Mac.'));
  // things that only make sense on the Mac itself
  if (req.path === '/api/quit' || req.path.startsWith('/auth/') || req.path === '/oauth2callback' || req.path.startsWith('/api/phone/')) return res.status(403).json({ error: 'Do this on your Mac.' });
  next();
});
// home-screen app: the start link re-pairs on every launch, so the icon keeps working even if iOS drops the cookie
app.get('/manifest.webmanifest', (req, res) => {
  const s = store.settings();
  res.type('application/manifest+json').send(JSON.stringify({
    name: 'Milo Hub', short_name: 'Milo Hub', display: 'standalone', background_color: '#000000', theme_color: '#000000',
    start_url: req.remote && s.phoneToken ? `/pair?t=${s.phoneToken}` : '/', scope: '/',
    icons: [{ src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
  }));
});
const phoneAddresses = () => {
  const lan = [], tailscale = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) for (const a of list || []) {
    if (a.internal || a.family !== 'IPv4' || a.address.startsWith('169.254.')) continue;
    const [x, y] = a.address.split('.').map(Number);
    if (x === 100 && y >= 64 && y <= 127) tailscale.push(a.address); else lan.push({ name, address: a.address });
  }
  lan.sort((a, b) => (a.name === 'en0' ? -1 : 0) - (b.name === 'en0' ? -1 : 0));
  let bonjour = '';
  try { if (process.platform === 'darwin') bonjour = spawnSync('scutil', ['--get', 'LocalHostName'], { encoding: 'utf8', timeout: 2000 }).stdout.trim(); } catch {}
  return { lan: lan.map(a => a.address), tailscale, bonjour: bonjour ? `${bonjour}.local` : '', port: PORT };
};
app.get('/api/phone/info', (req, res) => { const s = store.settings(); res.json({ on: !!s.phoneAccess, token: s.phoneAccess ? s.phoneToken : '', ...phoneAddresses() }); });
app.post('/api/phone/on', (req, res) => { const s = store.settings(); store.updateSettings({ phoneAccess: true, phoneToken: s.phoneToken || crypto.randomBytes(24).toString('hex') }); res.json({ ok: true }); });
app.post('/api/phone/off', (req, res) => { store.updateSettings({ phoneAccess: false }); res.json({ ok: true }); });
app.post('/api/phone/reset', (req, res) => { store.updateSettings({ phoneToken: crypto.randomBytes(24).toString('hex') }); res.json({ ok: true }); });

app.use(express.static(path.join(__dirname, 'public')));

const INCOMING = store.abs('.incoming');
fs.mkdirSync(INCOMING, { recursive: true });
const upload = multer({ dest: INCOMING, limits: { fileSize: 4 * 1024 * 1024 * 1024 } });

const wrap = fn => (req, res) => Promise.resolve(fn(req, res)).catch(e => { console.error(e); res.status(400).json({ error: e.message || String(e) }); });
const must = id => { const b = store.beat(id); if (!b) throw new Error('Beat not found'); return b; };
const expand = p => String(p || '').trim().replace(/^~(?=$|\/)/, os.homedir()).replace(/^['"]|['"]$/g, '');

// ---------- library ----------
app.get('/api/state', wrap(async (req, res) => {
  const db = store.all();
  for (const b of db.beats) for (const f of b.files) f.missing = !fs.existsSync(store.abs(f.path));
  res.json({ projects: db.projects || [], placements: db.placements || [], learning: db.learning || [], practice: db.practice || [], beats: db.beats, contacts: db.contacts, sessions: db.sessions, tasks: db.tasks, templates: db.templates, notes: db.notes,
    emails: db.emails.slice(0, 300), pool: db.pool, poolStats: pool.stats(), settings: (({ phoneToken, ...rest }) => rest)(store.settings()), remote: !!req.remote, home: os.homedir(), platform: process.platform, version: VERSION });
}));

const EDITABLE = ['name', 'artists', 'bpm', 'key', 'genre', 'mood', 'tags', 'status', 'notes', 'favorite', 'prices'];
app.patch('/api/beats/:id', wrap(async (req, res) => {
  const before = { ...(must(req.params.id).beatstars || {}) };
  const patch = {};
  for (const k of EDITABLE) if (k in req.body) patch[k] = req.body[k];
  if ('bpm' in patch) { patch.bpm = patch.bpm ? Number(patch.bpm) : null; patch.bpmAuto = false; }
  if ('key' in patch) patch.keyAuto = false;
  if (req.body.beatstars) patch.beatstars = { ...store.beat(req.params.id).beatstars, ...req.body.beatstars };
  if (patch.beatstars) { if (patch.beatstars.url) { patch.beatstars.status = 'linked'; patch.beatstars.listed = true; } else if (patch.beatstars.status === 'linked') patch.beatstars.status = 'store'; patch.beatstars.listed = patch.beatstars.status === 'linked'; }
  if (req.body.youtubeOverrides) {
    const b0 = store.beat(req.params.id), tpl = yt.buildMetadata(b0, { ignoreOverrides: true }), o = req.body.youtubeOverrides, keep = {};
    const norm = v => String(v || '').replace(/\s+/g, ' ').trim();
    if (o.title && norm(o.title) !== norm(tpl.title)) keep.title = o.title;
    if (o.description && norm(o.description) !== norm(tpl.description)) keep.description = o.description;
    if (o.tags && norm(o.tags) !== norm(tpl.tags.join(', '))) keep.tags = o.tags;
    patch.youtube = { ...b0.youtube, overrides: keep };
  }
  const out = store.updateBeat(req.params.id, patch);
  if (patch.beatstars && out.beatstars.status !== 'todo' && ['scheduled', 'published', 'uploaded-private'].includes(out.youtube?.status)) yt.cleanupDropped(out);
  // just got its BeatStars link: tidy the "For BeatStars" folder and point the YouTube description at it
  let ytUpdated = null, ytError = null;
  if (patch.beatstars && out.beatstars.url && out.beatstars.url !== before?.url) {
    bs.clear(out);
    if (out.beatstars.export) store.updateBeat(out.id, { beatstars: { ...store.beat(out.id).beatstars, export: null } });
    if (out.youtube?.videoId && ['scheduled', 'published', 'uploaded-private'].includes(out.youtube.status) && !out.youtube.viaStudio) {
      try { await yt.updateDescription(store.beat(out.id)); ytUpdated = true; } catch (e) { ytError = e.message; }
    }
  }
  res.json({ ...store.beat(req.params.id), ytUpdated, ytError });
}));

app.delete('/api/beats/:id', wrap(async (req, res) => {
  const b = must(req.params.id);
  // move files to Library/Removed instead of deleting them
  const removed = store.abs('Removed');
  fs.mkdirSync(removed, { recursive: true });
  // only files Milo Hub stored itself are moved; files in your own folders are never touched
  const dirs = new Set(b.files.filter(f => store.isInternal(f.path)).map(f => path.dirname(store.abs(f.path))));
  for (const d of dirs) { if (d === store.BEATS_DIR) continue; try { fs.renameSync(d, path.join(removed, path.basename(d))); } catch {} }
  if (req.query.ignore === '1') store.updateSettings({ ignoredPaths: [...(store.settings().ignoredPaths || []), ...b.files.filter(f => f.linked).map(f => f.path)] });
  pool.release(b);
  store.removeBeat(b.id);
  res.json({ ok: true });
}));

app.post('/api/beats/new', wrap(async (req, res) => {
  const b = store.addBeat({
    id: store.id(), name: req.body.name || 'Untitled', artists: [], bpm: null, key: '', genre: '', mood: '', tags: [],
    status: 'idea', notes: '', favorite: false, files: [], cover: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    youtube: { status: 'none' }, beatstars: { listed: false, url: '' },
  });
  res.json(b);
}));

app.post('/api/upload', upload.array('files', 200), wrap(async (req, res) => {
  const results = [];
  for (const f of req.files || []) {
    try {
      results.push(await importer.importFile(f.path, { move: true, isUpload: true, originalName: f.originalname, beatId: req.body.beatId || undefined }));
    } catch (e) { results.push({ skipped: f.originalname, reason: e.message }); }
    try { fs.unlinkSync(f.path); } catch {}
  }
  res.json({ results });
}));

app.post('/api/scan', wrap(async (req, res) => {
  const folder = expand(req.body.folder);
  if (!folder || !fs.existsSync(folder)) throw new Error(`Folder not found: ${folder}`);
  res.json({ folder, files: importer.scan(folder) });
}));

app.post('/api/import', wrap(async (req, res) => {
  const results = [];
  for (const p of req.body.paths || []) {
    try { results.push(await importer.importFile(p, { link: true })); } catch (e) { results.push({ skipped: p, reason: e.message }); }
  }
  res.json({ results });
}));

app.patch('/api/beats/:id/files/:fid', wrap(async (req, res) => {
  const b = must(req.params.id);
  const f = b.files.find(x => x.id === req.params.fid);
  if (!f) throw new Error('File not found');
  if (req.body.role) f.role = req.body.role;
  store.saveDb();
  res.json(b);
}));

app.delete('/api/beats/:id/files/:fid', wrap(async (req, res) => {
  const b = must(req.params.id);
  const f = b.files.find(x => x.id === req.params.fid);
  if (!f) throw new Error('File not found');
  const removed = store.abs('Removed');
  fs.mkdirSync(removed, { recursive: true });
  if (store.isInternal(f.path)) { try { fs.renameSync(store.abs(f.path), path.join(removed, `${Date.now()}-${f.filename}`)); } catch {} }
  else store.updateSettings({ ignoredPaths: [...(store.settings().ignoredPaths || []), f.path] });
  b.files = b.files.filter(x => x.id !== f.id);
  store.saveDb();
  res.json(b);
}));

app.get('/api/audio/:id/:fid', (req, res) => {
  const b = store.beat(req.params.id);
  const f = b && b.files.find(x => x.id === req.params.fid);
  if (!f) return res.status(404).end();
  res.sendFile(store.abs(f.path));
});

app.get('/api/download/:id/:fid', (req, res) => {
  const b = store.beat(req.params.id);
  const f = b && b.files.find(x => x.id === req.params.fid);
  if (!f) return res.status(404).end();
  res.download(store.abs(f.path), f.filename);
});

// covers
app.get('/api/cover/:id', (req, res) => {
  const b = store.beat(req.params.id);
  const s = store.settings();
  let p = b?.cover && store.abs(b.cover);
  if (!p || !fs.existsSync(p)) p = s.defaultCover && store.abs(s.defaultCover);
  if (!p || !fs.existsSync(p)) p = path.join(__dirname, 'assets', 'default-cover.jpg');
  res.set('Cache-Control', 'no-cache').sendFile(p);
});
app.get('/api/default-cover', (req, res) => {
  const s = store.settings();
  let p = s.defaultCover && store.abs(s.defaultCover);
  if (!p || !fs.existsSync(p)) p = path.join(__dirname, 'assets', 'default-cover.jpg');
  res.set('Cache-Control', 'no-cache').sendFile(p);
});
function saveImage(file, name) {
  const ext = (path.extname(file.originalname) || '.jpg').toLowerCase();
  if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) throw new Error('Use a JPG, PNG or WEBP image.');
  const dest = path.join(store.COVERS_DIR, `${name}-${Date.now()}${ext}`);
  fs.renameSync(file.path, dest);
  return store.rel(dest);
}
app.post('/api/beats/:id/cover', upload.single('cover'), wrap(async (req, res) => {
  must(req.params.id);
  pool.release(must(req.params.id));
  res.json(store.updateBeat(req.params.id, { cover: saveImage(req.file, req.params.id), coverFromPool: null }));
}));
app.delete('/api/beats/:id/cover', wrap(async (req, res) => { pool.release(must(req.params.id)); res.json(store.updateBeat(req.params.id, { cover: '', coverFromPool: null })); }));
// download the finished cover (template filters applied): square for BeatStars / Instagram, or the 16:9 YouTube thumbnail
app.get('/api/beats/:id/cover/download', wrap(async (req, res) => {
  const b = must(req.params.id);
  if (!b.cover) pool.assign(b); // same picture it will be posted with
  const beat = store.beat(b.id), tpl = require('./lib/template');
  const yt16 = req.query.shape === 'youtube';
  const out = path.join(os.tmpdir(), `milo-cover-${b.id}-${Date.now()}.jpg`);
  const src = yt.pickCover(beat);
  if (yt16) await tpl.render(src, { artist: beat.artists?.length ? beat.artists.join(' x ') : '', name: beat.name }, out);
  else await tpl.renderSquare(src, out, Number(req.query.size) || 3000);
  const name = `${beat.name}${beat.artists?.length ? ` - ${beat.artists.join(' x ')} Type Beat` : ''}${yt16 ? ' (YouTube)' : ''}`.replace(/[\/\\:*?"<>|]/g, '').trim() + '.jpg';
  res.download(out, name, () => { try { fs.unlinkSync(out); } catch {} });
}));
app.post('/api/beats/:id/cover/pool', wrap(async (req, res) => {
  const r = pool.assign(must(req.params.id), true);
  if (r.empty) throw new Error('No unused images left in your cover pool. Add more in Covers.');
  res.json(store.beat(req.params.id));
}));
app.post('/api/settings/cover', upload.single('cover'), wrap(async (req, res) => {
  res.json(store.updateSettings({ defaultCover: saveImage(req.file, 'default') }));
}));

app.post('/api/reveal', wrap(async (req, res) => {
  const b = must(req.body.beatId);
  const f = req.body.fileId ? b.files.find(x => x.id === req.body.fileId) : b.files[0];
  if (!f) throw new Error('No files on this beat yet');
  if (process.platform === 'darwin') spawn('open', ['-R', store.abs(f.path)], { detached: true, stdio: 'ignore' }).unref();
  res.json({ ok: true, path: store.abs(f.path) });
}));

// ---------- settings ----------
app.post('/api/library/sync', wrap(async (req, res) => res.json({ added: await importer.syncWatched() })));
app.post('/api/library/watch', wrap(async (req, res) => {
  const folder = expand(req.body.folder);
  if (!folder || !fs.existsSync(folder)) throw new Error(`Folder not found: ${folder}`);
  const list = [...new Set([...(store.settings().watchFolders || []), folder])];
  store.updateSettings({ watchFolders: list });
  res.json({ watchFolders: list, added: await importer.syncWatched() });
}));
app.post('/api/library/unwatch', wrap(async (req, res) => {
  const list = (store.settings().watchFolders || []).filter(f => f !== req.body.folder);
  res.json(store.updateSettings({ watchFolders: list }));
}));
app.put('/api/settings', wrap(async (req, res) => {
  const allowed = ['producerName', 'producerCredit', 'beatstarsUrl', 'contactEmail', 'titleTemplate', 'descriptionTemplate', 'tagsTemplate', 'schedule', 'publishMode', 'genres', 'defaultPrices', 'watchFolders', 'pinterestBoards', 'ytMode', 'coverTemplate', 'inspireArtists', 'inspireAccounts', 'inspireTopics', 'inspireChannels'];
  const patch = {};
  for (const k of allowed) if (k in req.body) patch[k] = req.body[k];
  res.json(store.updateSettings(patch));
}));

// ---------- youtube ----------
app.get('/api/youtube/status', wrap(async (req, res) => res.json(await yt.status())));
app.post('/api/youtube/client', wrap(async (req, res) => { yt.saveClient(req.body.json); res.json(await yt.status()); }));
app.post('/api/youtube/client-file', upload.single('file'), wrap(async (req, res) => {
  const txt = fs.readFileSync(req.file.path, 'utf8');
  fs.unlinkSync(req.file.path);
  yt.saveClient(txt);
  res.json(await yt.status());
}));
app.post('/api/youtube/disconnect', wrap(async (req, res) => { yt.disconnect(req.body?.id); res.json(await yt.status()); }));
app.post('/api/youtube/active', wrap(async (req, res) => { yt.setActive(req.body.id); res.json(await yt.status()); }));
app.post('/api/youtube/email-account', wrap(async (req, res) => { yt.setEmail(req.body.id); res.json(await yt.status()); }));
app.get('/auth/google', (req, res) => {
  const url = yt.authUrl();
  if (!url) return res.redirect('/#settings');
  res.redirect(url);
});
app.get('/oauth2callback', wrap(async (req, res) => {
  if (req.query.error) return res.redirect('/#settings?g=denied');
  try { const ch = await yt.handleCallback(req.query.code); res.redirect('/#settings?g=connected&ch=' + encodeURIComponent(ch.title)); }
  catch (e) { res.redirect('/#settings?g=err&m=' + encodeURIComponent(e.message.slice(0, 200))); }
}));
app.get('/api/youtube/preview/:id', wrap(async (req, res) => { const b = must(req.params.id); res.json({ ...yt.buildMetadata(b), template: yt.buildMetadata(b, { ignoreOverrides: true }) }); }));
app.get('/api/youtube/slots', wrap(async (req, res) => res.json(yt.nextSlots(Number(req.query.n || 5), yt.takenSlots()))));
app.post('/api/youtube/plan-preview', wrap(async (req, res) => res.json(yt.nextSlots(Number(req.body.count || 1), yt.takenSlots(), req.body.plan))));
// drop audio files on the YouTube page: they're kept only until uploaded
app.post('/api/youtube/drop', upload.array('files', 300), wrap(async (req, res) => {
  const ids = new Set();
  for (const f of req.files || []) {
    try {
      const r = await importer.importFile(f.path, { move: true, isUpload: true, originalName: f.originalname, source: 'drop' });
      if (r.beat) ids.add(r.beat);
    } catch {}
    try { fs.unlinkSync(f.path); } catch {}
  }
  const reposted = [];
  for (const id of ids) {
    const b = store.beat(id);
    const st = b.youtube?.status;
    if (!b.youtube || ['none', undefined].includes(st)) store.updateBeat(id, { youtube: { status: 'ready' }, beatstars: { status: b.beatstars?.status || 'store', url: b.beatstars?.url || '' } });
    else if (!['ready', 'queued', 'rendering', 'uploading'].includes(st)) {
      // dropped again after it was posted (or deleted on YouTube): it's a re-post
      const { history = [], ...prev } = b.youtube;
      store.updateBeat(id, { status: 'finished', filesCleared: false, youtube: { status: 'ready', history: [...history, prev] } });
      reposted.push(b.name);
    }
  }
  res.json({ ids: [...ids], reposted });
}));
app.post('/api/youtube/stage', wrap(async (req, res) => {
  for (const id of req.body.beatIds || []) {
    const b = must(id);
    if (req.body.staged) { if (!b.youtube || b.youtube.status === 'none') store.updateBeat(id, { youtube: { ...(b.youtube || {}), status: 'ready' } }); }
    else if (b.youtube?.status === 'ready') {
      if (b.source === 'drop') { yt.cleanupDropped({ ...b, beatstars: { status: 'store' } }); pool.release(b); store.removeBeat(id); }
      else store.updateBeat(id, { youtube: { ...b.youtube, status: 'none' } });
    }
  }
  res.json({ ok: true });
}));
// Studio mode: you uploaded it yourself in YouTube Studio
app.post('/api/youtube/studio-done/:id', wrap(async (req, res) => {
  const b = must(req.params.id);
  const url = String(req.body.url || '').trim();
  const vid = (url.match(/(?:youtu\.be\/|v=|\/shorts\/|\/video\/)([\w-]{11})/) || [])[1] || null;
  yt.clearExport(b);
  const future = b.youtube.publishAt && new Date(b.youtube.publishAt) > new Date();
  store.updateBeat(b.id, { status: future ? 'scheduled' : 'posted', youtube: { ...b.youtube, status: future ? 'scheduled' : 'published', exportVideo: null, exportThumb: null, exportText: null,
    uploadedAt: new Date().toISOString(), viaStudio: true, ...(vid ? { videoId: vid, url: `https://youtu.be/${vid}` } : {}) } });
  yt.cleanupDropped(store.beat(b.id));
  res.json(store.beat(b.id));
}));
app.post('/api/youtube/reveal/:id', wrap(async (req, res) => {
  const b = must(req.params.id);
  const f = b.youtube?.exportVideo && fs.existsSync(b.youtube.exportVideo) ? b.youtube.exportVideo : yt.studioDir();
  if (process.platform === 'darwin') spawn('open', ['-R', f], { detached: true, stdio: 'ignore' }).unref();
  res.json({ ok: true });
}));
app.post('/api/youtube/open-folder', wrap(async (req, res) => { if (process.platform === 'darwin') spawn('open', [yt.studioDir()], { detached: true, stdio: 'ignore' }).unref(); res.json({ ok: true }); }));
app.post('/api/youtube/update-desc/:id', wrap(async (req, res) => { await yt.updateDescription(must(req.params.id), !!req.body?.full); res.json({ ok: true }); }));

app.post('/api/beats/:id/analyze', wrap(async (req, res) => {
  must(req.params.id);
  res.json(await require('./lib/analyze').analyzeBeat(req.params.id, req.body?.force !== false));
}));
app.post('/api/youtube/schedule', wrap(async (req, res) => {
  const ids = req.body.beatIds || [];
  const mode = req.body.mode || 'auto'; // auto | now | custom
  if (mode === 'auto' && req.body.plan) store.updateSettings({ schedule: { ...store.settings().schedule, ...req.body.plan, start: undefined } });
  const slots = mode === 'auto' ? yt.nextSlots(ids.length, yt.takenSlots(), req.body.plan) : [];
  const accs = yt.readAccounts();
  const chId = store.settings().ytMode === 'api' ? (req.body.channelId && accs.accounts[req.body.channelId] ? req.body.channelId : accs.active) : null;
  const chTitle = chId ? accs.accounts[chId]?.title || '' : '';
  let noCover = 0;
  for (const bid of ids) { const b = must(bid); if (!b.cover && pool.assign(b).empty) noCover++; }
  ids.forEach((bid, i) => {
    const b = must(bid);
    if (!b.files.some(f => ['tagged', 'mp3', 'wav'].includes(f.role))) throw new Error(`"${b.name}" has no audio file to post.`);
    const publishAt = mode === 'auto' ? slots[i] : mode === 'custom' ? new Date(req.body.publishAt).toISOString() : null;
    if (mode === 'custom' && (!req.body.publishAt || new Date(req.body.publishAt) < new Date(Date.now() + 15 * 60 * 1000))) throw new Error('Pick a date and time at least 15 minutes from now.');
    store.updateBeat(bid, { youtube: { ...b.youtube, status: 'queued', publishAt, publishNow: mode === 'now', error: null, progress: 0, channelId: chId, channelTitle: chTitle } });
  });
  res.json({ ok: true, beats: store.beats(), noCover });
}));
app.post('/api/beatstars/export/:id', wrap(async (req, res) => { must(req.params.id); res.json(await bs.exportBeat(req.params.id)); }));
app.post('/api/beatstars/export-all', wrap(async (req, res) => res.json({ exported: await bs.exportAll() })));
app.post('/api/beatstars/open-folder', wrap(async (req, res) => { if (process.platform === 'darwin') spawn('open', [bs.dir()], { detached: true, stdio: 'ignore' }).unref(); res.json({ ok: true, dir: bs.dir() }); }));
app.post('/api/youtube/check-deleted', wrap(async (req, res) => res.json(await yt.checkDeleted(!!req.body?.force))));
app.post('/api/youtube/repost/:id', wrap(async (req, res) => {
  const b = must(req.params.id);
  if (!b.files.some(f => ['tagged', 'mp3', 'wav'].includes(f.role) && !f.missing)) throw new Error('The audio file was cleaned up after posting. Drop the file on the YouTube page again.');
  const { history = [], ...prev } = b.youtube;
  res.json(store.updateBeat(b.id, { status: 'finished', youtube: { status: 'ready', history: [...history, prev] } }));
}));
app.post('/api/youtube/forget/:id', wrap(async (req, res) => {
  const b = must(req.params.id);
  if (b.source === 'drop' && !b.files.length) { pool.release(b); store.removeBeat(b.id); return res.json({ ok: true }); }
  const { history = [], ...prev } = b.youtube;
  store.updateBeat(b.id, { status: 'finished', youtube: { status: 'none', history: [...history, prev] } });
  res.json({ ok: true });
}));
app.post('/api/youtube/unqueue/:id', wrap(async (req, res) => {
  const b = must(req.params.id);
  if (!['queued', 'error', 'prepared'].includes(b.youtube.status)) throw new Error('Only waiting, prepared or failed items can be taken out of the queue.');
  yt.clearExport(b);
  res.json(store.updateBeat(b.id, { youtube: { ...b.youtube, status: 'ready', publishAt: null, error: null, waitUntil: null, note: null, exportVideo: null, exportThumb: null, exportText: null } }));
}));
app.post('/api/youtube/retry/:id', wrap(async (req, res) => {
  const b = must(req.params.id);
  let publishAt = b.youtube.publishAt;
  if (publishAt && new Date(publishAt) < new Date(Date.now() + 60 * 60 * 1000)) publishAt = yt.nextSlots(1, yt.takenSlots())[0];
  res.json(store.updateBeat(b.id, { youtube: { ...b.youtube, status: 'queued', publishAt, error: null } }));
}));

// ---------- app ----------
// ---------- cover pool ----------
app.post('/api/pool', upload.array('images', 300), wrap(async (req, res) => {
  const added = [];
  for (const f of req.files || []) { try { added.push(pool.addImage(f.path, f.originalname, req.body.artist || '')); } catch (e) { try { fs.unlinkSync(f.path); } catch {} } }
  res.json({ added: added.length, stats: pool.stats() });
}));
app.patch('/api/pool/:id', wrap(async (req, res) => res.json(store.update('pool', req.params.id, { artist: String(req.body.artist || '').trim() }))));
app.post('/api/pinterest/boards', wrap(async (req, res) => {
  pinterest.feedUrl(req.body.url); // validates
  const boards = (store.settings().pinterestBoards || []).filter(b => b.url !== req.body.url);
  boards.push({ url: req.body.url.trim(), artist: String(req.body.artist || '').trim() });
  store.updateSettings({ pinterestBoards: boards });
  res.json({ results: await pinterest.syncAll(), stats: pool.stats() });
}));
app.post('/api/pinterest/remove', wrap(async (req, res) => res.json(store.updateSettings({ pinterestBoards: (store.settings().pinterestBoards || []).filter(b => b.url !== req.body.url) }))));
app.post('/api/pool/import-urls', wrap(async (req, res) => {
  const r = await pinterest.importUrls(req.body.urls || [], { artist: req.body.artist || '', board: req.body.board || '' });
  res.json({ ...r, stats: pool.stats() });
}));
app.post('/api/pinterest/sync', wrap(async (req, res) => res.json({ results: await pinterest.syncAll(), stats: pool.stats() })));
// live preview of the cover template on a pool picture (or the fallback cover)
app.get('/api/template/preview', wrap(async (req, res) => {
  const tpl = require('./lib/template');
  const p = req.query.poolId && store.get('pool', req.query.poolId);
  let src = p ? store.abs(p.path) : (store.settings().defaultCover ? store.abs(store.settings().defaultCover) : path.join(__dirname, 'assets', 'default-cover.jpg'));
  const out = path.join(os.tmpdir(), `milo-preview-${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`);
  let override = null; try { override = req.query.t ? JSON.parse(req.query.t) : null; } catch {}
  await tpl.render(src, { artist: req.query.artist || 'Brent Faiyaz', name: req.query.name || 'Lowkey' }, out, override);
  res.set('Cache-Control', 'no-store').sendFile(out, () => fs.unlink(out, () => {}));
}));
app.post('/api/pool/:id/free', wrap(async (req, res) => {
  const p = store.get('pool', req.params.id);
  if (p?.usedBy) { const b = store.beat(p.usedBy); if (b && b.cover === p.path) store.updateBeat(b.id, { cover: '', coverFromPool: null }); }
  res.json(store.update('pool', req.params.id, { usedBy: null, usedAt: null }));
}));
app.delete('/api/pool/:id', wrap(async (req, res) => {
  const p = store.get('pool', req.params.id);
  if (!p) throw new Error('Image not found');
  if (p.usedBy && store.beat(p.usedBy)) throw new Error('This image is the cover of a beat. Free it first, or change that beat\'s cover.');
  const removed = store.abs('Removed'); fs.mkdirSync(removed, { recursive: true });
  try { fs.renameSync(store.abs(p.path), path.join(removed, path.basename(p.path))); } catch {}
  store.remove('pool', p.id);
  res.json({ ok: true });
}));
app.get('/api/pool/img/:id', (req, res) => {
  const p = store.get('pool', req.params.id);
  if (!p) return res.status(404).end();
  res.set('Cache-Control', 'max-age=86400').sendFile(store.abs(p.path));
});

// ---------- generic collections: contacts, sessions, tasks, templates, notes ----------
const CRUD = ['contacts', 'sessions', 'tasks', 'templates', 'notes', 'placements', 'projects', 'learning', 'practice'];
const okColl = c => { if (!CRUD.includes(c)) throw new Error('Unknown collection'); return c; };
app.post('/api/c/:coll', wrap(async (req, res) => {
  const o = store.create(okColl(req.params.coll), req.body || {});
  if (req.params.coll === 'contacts' && avatars.handleOf(o)) avatars.fetchFor(o.id).catch(() => {});
  res.json(o);
}));
app.patch('/api/c/:coll/:id', wrap(async (req, res) => {
  const prevHandle = req.params.coll === 'contacts' ? avatars.handleOf(store.get('contacts', req.params.id)) : '';
  const o = store.update(okColl(req.params.coll), req.params.id, req.body || {});
  if (!o) throw new Error('Not found');
  // new or changed Instagram handle: look up their picture in the background
  if (req.params.coll === 'contacts' && avatars.handleOf(o) && avatars.handleOf(o) !== prevHandle && o.avatarFrom !== 'manual') avatars.fetchFor(o.id, true).catch(() => {});
  res.json(o);
}));
// contact pictures
// SwissTransfer: gather the chosen files in one folder (hard links: no extra space), show it in Finder and open SwissTransfer
const SEND_DIR = () => path.resolve(store.DATA_DIR, '..', 'To send');
app.post('/api/swisstransfer/prepare', wrap(async (req, res) => {
  const roles = (req.body.roles || ['wav', 'stems']).filter(r => ['tagged', 'mp3', 'wav', 'stems'].includes(r));
  const beats = (req.body.beatIds || []).map(id => store.beat(id)).filter(Boolean);
  if (!beats.length) throw new Error('Add the beats you want to send first.');
  // tidy up folders from earlier sends (older than a week)
  try { for (const d of fs.readdirSync(SEND_DIR())) { const p = path.join(SEND_DIR(), d); if (Date.now() - fs.statSync(p).mtimeMs > 7 * 864e5) fs.rmSync(p, { recursive: true, force: true }); } } catch {}
  const n = new Date(), z = x => String(x).padStart(2, '0'), stamp = `${n.getFullYear()}-${z(n.getMonth() + 1)}-${z(n.getDate())} ${z(n.getHours())}h${z(n.getMinutes())}`;
  const safe = x => String(x).replace(/[\/\\:*?"<>|]/g, '').trim().slice(0, 60);
  const dir = path.join(SEND_DIR(), safe(`${stamp} - ${beats.map(b => b.name).join(', ')}`));
  fs.mkdirSync(dir, { recursive: true });
  let count = 0, bytes = 0; const missing = [];
  for (const b of beats) {
    const files = b.files.filter(f => roles.includes(f.role) && fs.existsSync(store.abs(f.path)));
    if (!files.length) { missing.push(b.name); continue; }
    const sub = beats.length > 1 ? path.join(dir, safe(b.name)) : dir;
    fs.mkdirSync(sub, { recursive: true });
    for (const f of files) {
      const src = store.abs(f.path), dest = path.join(sub, f.filename);
      if (fs.existsSync(dest)) continue;
      try { fs.linkSync(src, dest); } catch { fs.copyFileSync(src, dest); }
      count++; bytes += fs.statSync(src).size;
    }
  }
  if (!count) { fs.rmSync(dir, { recursive: true, force: true }); throw new Error(`None of these beats have ${roles.join(' / ')} files in the library yet. Add them in the beat editor.`); }
  if (process.platform === 'darwin') {
    spawn('open', [dir], { detached: true, stdio: 'ignore' }).unref();
    spawn('open', ['https://www.swisstransfer.com/'], { detached: true, stdio: 'ignore' }).unref();
  }
  res.json({ dir, count, bytes, missing });
}));
app.post('/api/swisstransfer/reveal', wrap(async (req, res) => { const d = String(req.body.dir || ''); if (d.startsWith(SEND_DIR()) && fs.existsSync(d) && process.platform === 'darwin') spawn('open', [d], { detached: true, stdio: 'ignore' }).unref(); res.json({ ok: true }); }));
// native macOS folder picker (for project folders)
app.post('/api/pick-folder', wrap(async (req, res) => {
  if (process.platform !== 'darwin') throw new Error('Folder picking works on a Mac only. Type the path instead.');
  const prompt = String(req.body?.prompt || 'Choose a folder').replace(/"/g, '');
  const p = spawn('osascript', ['-e', `POSIX path of (choose folder with prompt "${prompt}")`]);
  let out = ''; p.stdout.on('data', d => { out += d; });
  await new Promise(r => p.on('close', r));
  res.json({ path: out.trim().replace(/\/$/, '') || null });
}));
// media files in a project's folder (your hard drive content), nothing copied
const MEDIA = ['.mp4', '.mov', '.m4v', '.jpg', '.jpeg', '.png', '.heic', '.gif', '.webp', '.mp3', '.wav', '.aif', '.aiff'];
app.get('/api/projects/:id/files', wrap(async (req, res) => {
  const pr = store.get('projects', req.params.id);
  if (!pr) throw new Error('Project not found');
  if (!pr.folder || !fs.existsSync(pr.folder)) return res.json({ files: [], missing: !!pr.folder });
  const out = [];
  const walk = (d, depth) => {
    let ents = []; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (e.name.startsWith('.')) continue;
      const f = path.join(d, e.name);
      if (e.isDirectory()) { if (depth < 4) walk(f, depth + 1); }
      else if (MEDIA.includes(path.extname(e.name).toLowerCase())) { try { const st = fs.statSync(f); out.push({ path: f, rel: path.relative(pr.folder, f), size: st.size, mtime: st.mtimeMs }); } catch {} }
      if (out.length >= 3000) return;
    }
  };
  walk(pr.folder, 0);
  out.sort((a, b) => b.mtime - a.mtime);
  res.json({ files: out });
}));
app.post('/api/projects/:id/reveal', wrap(async (req, res) => {
  const pr = store.get('projects', req.params.id), f = String(req.body.path || '');
  if (!pr?.folder || !(f === pr.folder || f.startsWith(pr.folder + path.sep))) throw new Error('That file is outside this project\'s folder.');
  if (process.platform === 'darwin') spawn('open', req.body.open ? [f] : ['-R', f], { detached: true, stdio: 'ignore' }).unref();
  res.json({ ok: true });
}));
app.get('/api/instagram', wrap(async (req, res) => res.json({ accounts: ig.status(), data: ig.data() })));
app.post('/api/instagram/token', wrap(async (req, res) => res.json(await ig.addToken(req.body.token, req.body.igId))));
app.delete('/api/instagram/:id', wrap(async (req, res) => { ig.remove(req.params.id); res.json({ ok: true }); }));
app.post('/api/instagram/refresh', wrap(async (req, res) => res.json(await ig.refresh())));
// Instagram auto-posting queue
app.get('/api/igpost', wrap(async (req, res) => res.json(igpost.state())));
app.post('/api/igpost/drop', upload.array('files', 300), wrap(async (req, res) => res.json({ added: await igpost.addDropped(req.files || []) })));
app.post('/api/igpost/folder', wrap(async (req, res) => res.json(await igpost.addFolder(expand(req.body.path)))));
app.post('/api/igpost/schedule', wrap(async (req, res) => res.json({ n: igpost.schedule(req.body.ids || [], req.body.mode, req.body.plan, req.body.at) })));
app.post('/api/igpost/plan-preview', wrap(async (req, res) => res.json(igpost.slots(Number(req.body.count || 1), req.body.plan))));
app.post('/api/igpost/defaults', wrap(async (req, res) => { igpost.setDefaults(req.body || {}); res.json(igpost.state()); }));
app.post('/api/igpost/combine', wrap(async (req, res) => res.json(igpost.combine(req.body.ids || []))));
app.post('/api/igpost/bulk', wrap(async (req, res) => res.json({ n: igpost.bulk(req.body.ids || [], req.body.patch || {}) })));
app.post('/api/igpost/clear-posted', wrap(async (req, res) => { igpost.clearPosted(); res.json(igpost.state()); }));
app.get('/api/igpost/thumb/:id', wrap(async (req, res) => { const f = await igpost.ensureThumb(req.params.id); if (!f) return res.status(404).end(); res.set('Cache-Control', 'max-age=3600'); res.sendFile(f); }));
app.post('/api/igpost/:id/split', wrap(async (req, res) => { igpost.split(req.params.id); res.json({ ok: true }); }));
app.post('/api/igpost/:id/unschedule', wrap(async (req, res) => res.json(igpost.unschedule(req.params.id))));
app.post('/api/igpost/:id/reschedule', wrap(async (req, res) => res.json(igpost.reschedule(req.params.id, req.body.at))));
app.post('/api/igpost/:id/retry', wrap(async (req, res) => res.json(igpost.retry(req.params.id))));
app.post('/api/igpost/:id/move', wrap(async (req, res) => { igpost.move(req.params.id, Number(req.body.dir)); res.json({ ok: true }); }));
app.patch('/api/igpost/:id', wrap(async (req, res) => res.json(igpost.update(req.params.id, req.body || {}))));
app.delete('/api/igpost/:id', wrap(async (req, res) => { igpost.remove(req.params.id); res.json({ ok: true }); }));
app.get('/api/outreach', wrap(async (req, res) => res.json({ ...outreach.read(), genres: outreach.GENRES, countries: outreach.DEFAULT_COUNTRIES })));
app.post('/api/outreach/find', wrap(async (req, res) => { const b = req.body || {}; await outreach.find(b.kind === 'producers' ? 'producers' : 'artists', (b.genres || ['rnb']).filter(g => outreach.GENRES[g]), { min: +b.min || 300, max: +b.max || 50000, countries: Array.isArray(b.countries) ? b.countries : undefined }); res.json({ ...outreach.read(), genres: outreach.GENRES }); }));
app.post('/api/outreach/skip', wrap(async (req, res) => { outreach.skip(String(req.body.id || '')); res.json({ ok: true }); }));
app.get('/api/inspire', wrap(async (req, res) => res.json({ ...inspire.get(), settings: inspire.settings(), STOP: inspire.STOP })));
app.post('/api/inspire/refresh', wrap(async (req, res) => {
  const part = req.body?.part, force = !!req.body?.force;
  if (part === 'yt' || part === 'beats') await inspire.ytTrends(force);
  if (part === 'ig' || part === 'brand') await inspire.igAccounts(force);
  if (part === 'brand' || part === 'brandyt') await inspire.brandTrends(force);
  res.json({ ...inspire.get(), settings: inspire.settings(), STOP: inspire.STOP });
}));
app.get('/api/analytics', wrap(async (req, res) => res.json(analytics.read())));
app.post('/api/analytics/refresh', wrap(async (req, res) => res.json(await analytics.refresh())));
app.get('/api/contacts/:id/avatar', (req, res) => { const f = avatars.file(req.params.id); if (!f) return res.status(404).end(); res.set('Cache-Control', 'max-age=86400'); res.sendFile(f); });
app.post('/api/contacts/:id/avatar/fetch', wrap(async (req, res) => res.json(await avatars.fetchFor(req.params.id, true))));
app.post('/api/contacts/:id/avatar', upload.single('file'), wrap(async (req, res) => { try { res.json(await avatars.setManual(req.params.id, req.file.path)); } finally { try { fs.unlinkSync(req.file.path); } catch {} } }));
app.delete('/api/contacts/:id/avatar', wrap(async (req, res) => res.json(avatars.remove(req.params.id))));
app.post('/api/contacts/avatars/fill', wrap(async (req, res) => { avatars.fillMissing().catch(() => {}); res.json({ ok: true }); }));
app.delete('/api/c/:coll/:id', wrap(async (req, res) => { store.remove(okColl(req.params.coll), req.params.id); res.json({ ok: true }); }));

// ---------- email ----------
async function sendEmailRecord(rec) {
  const o = yt.emailClient();
  if (!o) throw new Error('Google is not connected. Go to Settings and connect it.');
  if (!gmail.hasScope(o)) throw new Error('Email isn\'t enabled yet. In Settings, click "Reconnect Google" and allow sending email. Also enable the Gmail API in your Google Cloud project.');
  store.update('emails', rec.id, { status: 'sending' });
  const results = await gmail.sendCampaign(o, rec);
  const failed = results.filter(r => !r.ok);
  return store.update('emails', rec.id, { status: failed.length === results.length ? 'failed' : 'sent', results, sentAt: new Date().toISOString(), error: failed.length ? `${failed.length} of ${results.length} failed: ${failed[0].error}` : null });
}
app.post('/api/email/send', wrap(async (req, res) => {
  const { recipients = [], subject = '', body = '', beatIds = [], attach = false, sendAt = null, transferLink = '' } = req.body;
  const clean = recipients.map(r => ({ ...r, email: String(r.email || '').trim() })).filter(r => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email));
  if (!clean.length) throw new Error('Add at least one valid email address.');
  if (!subject.trim()) throw new Error('Add a subject.');
  gmail.beatBits(beatIds, attach); // validates attachment size early
  const scheduled = sendAt && new Date(sendAt) > new Date(Date.now() + 60 * 1000);
  const rec = store.create('emails', { recipients: clean, subject, body, beatIds, attach, transferLink, sendAt: scheduled ? new Date(sendAt).toISOString() : null, status: scheduled ? 'scheduled' : 'queued' });
  if (scheduled) return res.json(rec);
  try { res.json(await sendEmailRecord(rec)); }
  catch (e) { store.update('emails', rec.id, { status: 'failed', error: e.message }); throw e; }
}));
app.post('/api/email/:id/cancel', wrap(async (req, res) => {
  const e = store.get('emails', req.params.id);
  if (!e || e.status !== 'scheduled') throw new Error('Only scheduled emails can be cancelled.');
  res.json(store.update('emails', e.id, { status: 'cancelled' }));
}));
app.delete('/api/email/:id', wrap(async (req, res) => { store.remove('emails', req.params.id); res.json({ ok: true }); }));
let emailBusy = false;
setInterval(async () => {
  if (emailBusy) return;
  const due = store.list('emails').find(e => e.status === 'scheduled' && new Date(e.sendAt) <= new Date());
  if (!due) return;
  emailBusy = true;
  try { await sendEmailRecord(due); } catch (e) { store.update('emails', due.id, { status: 'failed', error: e.message }); }
  emailBusy = false;
}, 20000);

app.get('/api/health', (req, res) => res.json({ ok: true, app: 'milo-hub', version: VERSION }));
app.post('/api/quit', (req, res) => { res.json({ ok: true }); setTimeout(() => process.exit(0), 300); });

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Milo Hub running at http://127.0.0.1:${PORT} (phone access ${store.settings().phoneAccess ? 'on' : 'off'})`);
  // one-time changes dropped in by an update (template refresh etc.)
  try {
    const pf = store.abs('pending-update.json');
    if (fs.existsSync(pf)) {
      const u = JSON.parse(fs.readFileSync(pf, 'utf8'));
      if (u.settings) store.updateSettings(u.settings);
      // contacts imported for you (skips anyone already there; can fill in details on an existing contact)
      const norm = x => String(x || '').toLowerCase().replace(/^@/, '').trim();
      for (const c of u.contacts || []) {
        const ex = store.list('contacts').find(x => (c.mergeInto && norm(x.name) === norm(c.mergeInto)) || (c.instagram && norm(x.instagram) === norm(c.instagram)) || norm(x.name) === norm(c.name));
        const { mergeInto, ...data } = c;
        if (ex) {
          const patch = {};
          for (const [k, v] of Object.entries(data)) if (k !== 'name' && k !== 'instagram' && v && (!ex[k] || (Array.isArray(ex[k]) && !ex[k].length))) patch[k] = v;
          if (mergeInto && data.role) patch.role = data.role;
          if (data.tags?.length) patch.tags = [...new Set([...(ex.tags || []), ...data.tags])];
          if (data.notes && ex.notes && !ex.notes.includes(data.notes)) patch.notes = `${ex.notes}\n${data.notes}`;
          if (Object.keys(patch).length) store.update('contacts', ex.id, patch);
        } else store.create('contacts', data);
      }
      for (const id of u.clearOverrides || []) { const b = store.beat(id); if (b) store.updateBeat(id, { youtube: { ...b.youtube, overrides: {} } }); }
      fs.unlinkSync(pf);
      console.log('applied pending update');
    }
  } catch (e) { console.error('pending update failed:', e.message); }
  yt.startWorker();
  analytics.start();
  ig.start();
  igpost.start();
  setTimeout(() => avatars.fillMissing().catch(() => {}), 15000);
  const sync = () => importer.syncWatched().catch(() => {});
  setTimeout(sync, 2000); setInterval(sync, 2 * 60 * 1000);
  const pin = () => pinterest.syncAll().catch(() => {});
  setTimeout(pin, 10000); setInterval(pin, 6 * 60 * 60 * 1000);
});
