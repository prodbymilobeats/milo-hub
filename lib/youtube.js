// YouTube: fills title/description/tags from templates, renders the video with ffmpeg,
// and uploads it with a scheduled publish time. Runs a small background queue.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const store = require('./store');

const CLIENT_FILE = () => store.abs('google-client.json');
const TOKEN_FILE = () => store.abs('youtube-token.json');
const PORT = Number(process.env.MILO_PORT || 4317);
const REDIRECT = `http://127.0.0.1:${PORT}/oauth2callback`;
const SCOPES = ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly', 'https://www.googleapis.com/auth/gmail.send'];

function ffmpegPath() {
  if (process.env.MILO_FFMPEG) return process.env.MILO_FFMPEG;
  const local = path.resolve(__dirname, '..', 'bin', 'ffmpeg');
  return fs.existsSync(local) ? local : 'ffmpeg';
}

// ---------- templates ----------
const tagify = s => String(s || '').replace(/[^\p{L}\p{N}]/gu, '');
// "kwn x khamari x isaiah falls" -> ['kwn', 'khamari', 'isaiah falls']
const artistList = beat => [...new Set((beat.artists || []).flatMap(a => String(a).split(/\s+(?:x|&|and|ft\.?|feat\.?)\s+|,|\//i)).map(a => a.trim()).filter(Boolean))];
function fill(tpl, beat, s) {
  const artist = (beat.artists && beat.artists.length) ? beat.artists.join(' x ') : 'Type Beat';
  const list = artistList(beat);
  const vars = {
    artist, name: beat.name, bpm: beat.bpm || '', key: beat.key || '', genre: beat.genre || '', mood: beat.mood || '',
    beatstars: (beat.beatstars?.url) || s.beatstarsUrl || '', store: s.beatstarsUrl || '', email: s.contactEmail || '', producer: s.producerName || '', credit: s.producerCredit || '',
    year: new Date().getFullYear(), artistTag: tagify(beat.artists?.[0] || ''),
    // one entry per artist: what people actually search
    artistTags: list.map(a => `${a} type beat`).join(', '), artistHashtags: list.map(a => `#${tagify(a).toLowerCase()}typebeat`).join(' '),
    artistFreeTags: list.map(a => `free ${a} type beat`).join(', '), genreTag: tagify(beat.genre || 'Instrumental'),
  };
  return tpl.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
}

function buildMetadata(beat, { ignoreOverrides = false } = {}) {
  const s = store.settings();
  const o = ignoreOverrides ? {} : (beat.youtube?.overrides || {});
  let title = (o.title || fill(s.titleTemplate, beat, s)).replace(/[<>]/g, '').slice(0, 100);
  let description = (o.description || fill(s.descriptionTemplate, beat, s)).replace(/[<>]/g, '').slice(0, 4900);
  // tidy up template lines whose value is empty (e.g. "Key: " when no key is set)
  description = description.split('\n').map(l => l.replace(/\s*\|\s*[^|:\n]{1,20}:[ \t]*$/, '').replace(/^([^|:\n]{1,20}):[ \t]*\|\s*/, ''))
    .filter(l => !/^[^:\n]{1,40}:[ \t]*$/.test(l.trim())).join('\n').replace(/\n{3,}/g, '\n\n').replace(/(^|\s)#(?=\s|$)/gm, '$1').trim();
  // drop template tags whose placeholders are empty for this beat (e.g. no genre set)
  const empty = k => ({ artist: !beat.artists?.length, artistTags: !beat.artists?.length, artistFreeTags: !beat.artists?.length, artistHashtags: !beat.artists?.length, genre: !beat.genre, mood: !beat.mood, bpm: !beat.bpm, key: !beat.key })[k];
  let tagsRaw = o.tags || s.tagsTemplate.split(',').filter(t => !(t.match(/\{(\w+)\}/g) || []).some(m => empty(m.slice(1, -1)))).map(t => fill(t, beat, s)).join(',');
  const extra = (beat.tags || []).join(',');
  const seen = new Set();
  const tags = [];
  let total = 0;
  for (let t of `${tagsRaw},${extra}`.split(',')) {
    t = t.replace(/[<>"]/g, '').replace(/\s+/g, ' ').trim();
    if (!t || t.length < 2 || /^type beat$/i.test(t) && seen.has('type beat')) continue;
    const k = t.toLowerCase();
    if (seen.has(k)) continue;
    const cost = t.length + (t.includes(' ') ? 2 : 0) + 1;
    if (total + cost > 480) break;
    seen.add(k); tags.push(t); total += cost;
  }
  return { title, description, tags, custom: Object.keys(o).filter(k => o[k]) };
}

// ---------- scheduling ----------
// plan: { mode: 'interval', every: N (days) } or { mode: 'weekdays', days: [0-6] }, plus time 'HH:MM' and optional start 'YYYY-MM-DD'
function nextSlots(count, taken = [], plan = null) {
  const p = { ...(store.settings().schedule || {}), ...(plan || {}) };
  const [hh, mm] = String(p.time || '18:00').split(':').map(Number);
  const takenSet = new Set(taken.map(t => new Date(t).getTime()));
  const earliest = Date.now() + 60 * 60 * 1000; // at least 1h from now
  const base = p.start ? new Date(`${p.start}T00:00:00`) : new Date();
  const out = [];
  if (p.mode === 'weekdays') {
    const days = (p.days?.length ? p.days : [1, 3, 5]).map(Number);
    for (let i = 0; i < 800 && out.length < count; i++) {
      const c = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i, hh, mm, 0, 0);
      if (!days.includes(c.getDay()) || c.getTime() < earliest || takenSet.has(c.getTime())) continue;
      out.push(c.toISOString());
    }
  } else {
    const every = Math.max(1, Number(p.every) || 1);
    let c = new Date(base.getFullYear(), base.getMonth(), base.getDate(), hh, mm, 0, 0);
    while (c.getTime() < earliest) c = new Date(c.getFullYear(), c.getMonth(), c.getDate() + 1, hh, mm);
    for (let i = 0; i < 2000 && out.length < count; i++) {
      if (!takenSet.has(c.getTime())) out.push(c.toISOString());
      // if this slot is taken, try the next day; otherwise jump by the interval
      c = new Date(c.getFullYear(), c.getMonth(), c.getDate() + (takenSet.has(c.getTime()) ? 1 : every), hh, mm);
    }
  }
  return out;
}

function takenSlots() {
  return store.beats().filter(b => ['queued', 'rendering', 'uploading', 'scheduled', 'prepared'].includes(b.youtube?.status) && b.youtube.publishAt)
    .map(b => b.youtube.publishAt);
}

// ---------- rendering ----------
function pickAudio(beat) {
  const order = ['tagged', 'mp3', 'wav'];
  for (const r of order) {
    const f = beat.files.find(x => x.role === r);
    if (f) return store.abs(f.path);
  }
  return null;
}
function pickCover(beat) {
  const s = store.settings();
  if (beat.cover && fs.existsSync(store.abs(beat.cover))) return store.abs(beat.cover);
  if (s.defaultCover && fs.existsSync(store.abs(s.defaultCover))) return store.abs(s.defaultCover);
  return path.resolve(__dirname, '..', 'assets', 'default-cover.jpg');
}

function run(bin, args, onLine) {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args);
    let err = '';
    p.stderr.on('data', d => { err += d; if (err.length > 20000) err = err.slice(-10000); onLine && onLine(String(d)); });
    p.on('error', reject);
    p.on('close', code => code === 0 ? resolve() : reject(new Error(`ffmpeg failed (${code}): ${err.slice(-600)}`)));
  });
}

async function render(beat, onProgress) {
  const audio = pickAudio(beat);
  if (!audio) throw new Error('This beat has no MP3 or WAV file to use for the video.');
  let cover = pickCover(beat);
  // apply the cover template (format, colour grade, text) so every thumbnail matches
  const tpl = require('./template');
  if (tpl.settings().enabled && tpl.available()) {
    const styled = path.join(store.VIDEOS_DIR, `${beat.id}-cover.jpg`);
    try { await tpl.render(cover, { artist: beat.artists?.[0] ? beat.artists.join(' x ') : '', name: beat.name }, styled); cover = styled; }
    catch (e) { console.error('cover template failed:', e.message); }
  }
  const out = path.join(store.VIDEOS_DIR, `${beat.id}.mp4`);
  const dur = Math.max(1, ...beat.files.map(f => f.duration || 0));
  await run(ffmpegPath(), [
    '-y', '-loop', '1', '-framerate', '1', '-i', cover, '-i', audio,
    '-vf', 'scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=black,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'stillimage', '-r', '1',
    '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-shortest', '-movflags', '+faststart', out,
  ], line => {
    const m = line.match(/time=(\d+):(\d+):(\d+)/);
    if (m && onProgress) onProgress(Math.min(99, Math.round(((+m[1]) * 3600 + (+m[2]) * 60 + (+m[3])) / dur * 100)));
  });
  const thumb = path.join(store.VIDEOS_DIR, `${beat.id}-thumb.jpg`);
  try {
    await run(ffmpegPath(), ['-y', '-i', cover, '-vf', 'scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=black', '-q:v', '3', thumb]);
  } catch { /* thumbnail is optional */ }
  return { video: out, thumb: fs.existsSync(thumb) ? thumb : null };
}

// ---------- auth ----------
function clientConfig() {
  try {
    const j = JSON.parse(fs.readFileSync(CLIENT_FILE(), 'utf8'));
    const c = j.installed || j.web || j;
    if (!c.client_id || !c.client_secret) return null;
    return c;
  } catch { return null; }
}
// several channels: each one has its own Google sign-in (brand-account channels too)
const ACCOUNTS_FILE = () => store.abs('youtube-accounts.json');
function readAccounts() {
  let d = null;
  try { d = JSON.parse(fs.readFileSync(ACCOUNTS_FILE(), 'utf8')); } catch {}
  if (!d) {
    d = { active: null, email: null, accounts: {} };
    // bring over the single sign-in from older versions
    try { const t = JSON.parse(fs.readFileSync(TOKEN_FILE(), 'utf8')); d.accounts.legacy = { id: 'legacy', title: '', tokens: t }; d.active = 'legacy'; } catch {}
    writeAccounts(d);
  }
  return d;
}
function writeAccounts(d) { fs.writeFileSync(ACCOUNTS_FILE(), JSON.stringify(d, null, 2)); }
function baseClient() {
  const c = clientConfig();
  if (!c) return null;
  const { auth } = require('@googleapis/youtube');
  return new auth.OAuth2(c.client_id, c.client_secret, REDIRECT);
}
// oauth(id): that channel's sign-in; no id = the channel type beats go to
function oauth(id) {
  const o = baseClient();
  if (!o) return null;
  const d = readAccounts();
  const acc = d.accounts[id || d.active];
  if (acc) {
    o.setCredentials(acc.tokens);
    o.on('tokens', t => { const cur = readAccounts(); if (cur.accounts[acc.id]) { cur.accounts[acc.id].tokens = { ...cur.accounts[acc.id].tokens, ...t }; writeAccounts(cur); } });
  }
  o.accountId = acc?.id || null;
  return o;
}
// the account emails go out from: the one you picked, else one that allowed Gmail
function emailId(d) {
  if (d.email && d.accounts[d.email]) return d.email;
  const ok = id => String(d.accounts[id]?.tokens?.scope || '').includes('gmail.send');
  return ok(d.active) ? d.active : (Object.keys(d.accounts).find(ok) || d.active);
}
function emailClient() { return oauth(emailId(readAccounts())); }
function authUrl() {
  const o = baseClient();
  if (!o) return null;
  // select_account makes Google ask which account / brand channel to use every time
  return o.generateAuthUrl({ access_type: 'offline', prompt: 'select_account consent', scope: SCOPES });
}
async function channelOf(o) {
  const { youtube } = require('@googleapis/youtube');
  const r = await youtube({ version: 'v3', auth: o }).channels.list({ part: ['snippet'], mine: true });
  const ch = r.data.items?.[0];
  return ch ? { id: ch.id, title: ch.snippet.title, thumb: ch.snippet.thumbnails?.default?.url || '' } : null;
}
async function handleCallback(code) {
  const o = baseClient();
  const { tokens } = await o.getToken({ code, redirect_uri: REDIRECT });
  o.setCredentials(tokens);
  const ch = await channelOf(o);
  if (!ch) throw new Error('That Google account has no YouTube channel. Sign in again and pick the channel (brand account) you want.');
  const d = readAccounts();
  const old = d.accounts[ch.id];
  if (old && !tokens.refresh_token) tokens.refresh_token = old.tokens.refresh_token;
  d.accounts[ch.id] = { ...ch, tokens, addedAt: old?.addedAt || new Date().toISOString() };
  if (d.accounts.legacy && d.accounts.legacy.tokens?.refresh_token === tokens.refresh_token) delete d.accounts.legacy;
  if (!d.active || !d.accounts[d.active]) d.active = ch.id;
  writeAccounts(d);
  channelCache = null;
  return ch;
}
function saveClient(json) {
  const j = typeof json === 'string' ? JSON.parse(json) : json;
  const c = j.installed || j.web || j;
  if (!c.client_id || !c.client_secret) throw new Error('That file does not look like a Google OAuth client file (no client_id/client_secret).');
  fs.writeFileSync(CLIENT_FILE(), JSON.stringify(j, null, 2));
}
function disconnect(id) {
  const d = readAccounts();
  delete d.accounts[id || d.active];
  if (!d.accounts[d.active]) d.active = Object.keys(d.accounts)[0] || null;
  if (d.email && !d.accounts[d.email]) d.email = null;
  writeAccounts(d);
  if (!id || !Object.keys(d.accounts).length) { try { fs.unlinkSync(TOKEN_FILE()); } catch {} }
  channelCache = null;
}
function setActive(id) { const d = readAccounts(); if (!d.accounts[id]) throw new Error('Unknown channel'); d.active = id; writeAccounts(d); channelCache = null; }
function setEmail(id) { const d = readAccounts(); if (!d.accounts[id]) throw new Error('Unknown channel'); d.email = id; writeAccounts(d); }

let channelCache = null;
async function status() {
  const hasClient = !!clientConfig();
  let d = readAccounts();
  const hasToken = !!Object.keys(d.accounts).length;
  let error = null;
  if (hasClient && hasToken && !(channelCache && Date.now() - channelCache.at < 10 * 60 * 1000)) {
    // fill in names for old sign-ins and check the active one still works
    if (d.accounts.legacy) {
      try {
        const o = oauth('legacy'); const ch = await channelOf(o);
        d = readAccounts();
        if (ch) { d.accounts[ch.id] = { ...ch, tokens: d.accounts.legacy.tokens, addedAt: new Date().toISOString() }; if (d.active === 'legacy') d.active = ch.id; if (d.email === 'legacy') d.email = ch.id; delete d.accounts.legacy; writeAccounts(d); }
      } catch (e) { error = friendlyError(e); }
    } else if (d.active) {
      try { await channelOf(oauth(d.active)); } catch (e) { error = friendlyError(e); }
    }
    if (!error) channelCache = { at: Date.now() };
  }
  d = readAccounts();
  const channels = Object.values(d.accounts).map(a => ({ id: a.id, title: a.title || 'Google account', thumb: a.thumb || '', active: a.id === d.active,
    email: a.id === emailId(d), gmail: String(a.tokens?.scope || '').includes('gmail.send') }));
  const act = channels.find(c => c.active) || null;
  const em = channels.find(c => c.email);
  return { hasClient, hasToken, connected: hasClient && !!act && !error, channel: act, channels, error, gmail: !!em?.gmail, redirect: REDIRECT };
}

function friendlyError(e) {
  const reason = e?.errors?.[0]?.reason || e?.response?.data?.error?.errors?.[0]?.reason || e?.response?.data?.error;
  const msg = e?.message || String(e);
  if (reason === 'quotaExceeded') return 'YouTube daily upload limit reached. It resets at midnight Pacific time; hit Retry tomorrow.';
  if (reason === 'uploadLimitExceeded') return 'Your channel hit its upload limit for now. Try again in a few hours.';
  if (reason === 'invalid_grant' || /invalid_grant/.test(msg)) return 'Your YouTube sign-in expired. Go to Settings and connect YouTube again (and make sure the Google app is "In production", not "Testing").';
  if (/invalidPublishAt/.test(msg + reason)) return 'YouTube rejected the publish time. Try rescheduling.';
  return msg.slice(0, 400);
}

// ---------- upload ----------
async function upload(beat, files) {
  const { youtube } = require('@googleapis/youtube');
  const o = oauth(beat.youtube.channelId);
  if (!o || !o.accountId) throw new Error(beat.youtube.channelId ? 'The channel this beat was scheduled for is no longer connected. Take it out of the queue and schedule it again.' : 'YouTube is not connected yet. Open Settings → Connect YouTube.');
  const yt = youtube({ version: 'v3', auth: o });
  const meta = buildMetadata(beat);
  const s = store.settings();
  let publishAt = beat.youtube.publishAt;
  const status = { selfDeclaredMadeForKids: false, embeddable: true };
  if (beat.youtube.publishNow) status.privacyStatus = 'public';
  else if (s.publishMode === 'private' || !publishAt) status.privacyStatus = 'private';
  else if (new Date(publishAt).getTime() < Date.now() + 10 * 60 * 1000) { status.privacyStatus = 'public'; publishAt = null; }
  else { status.privacyStatus = 'private'; status.publishAt = publishAt; }

  const size = fs.statSync(files.video).size;
  const res = await yt.videos.insert({
    part: ['snippet', 'status'],
    notifySubscribers: true,
    requestBody: { snippet: { title: meta.title, description: meta.description, tags: meta.tags, categoryId: s.categoryId || '10' }, status },
    media: { body: fs.createReadStream(files.video) },
  }, {
    onUploadProgress: ev => {
      const pct = Math.round(ev.bytesRead / size * 100);
      store.updateBeat(beat.id, { youtube: { ...beat.youtube, status: 'uploading', progress: pct } });
    },
  });
  const videoId = res.data.id;
  let thumbNote = '';
  if (files.thumb) {
    try { await yt.thumbnails.set({ videoId, media: { mimeType: 'image/jpeg', body: fs.createReadStream(files.thumb) } }); }
    catch (e) { thumbNote = 'Custom thumbnail skipped (verify your channel by phone at youtube.com/verify to enable).'; }
  }
  return { videoId, url: `https://youtu.be/${videoId}`, privacy: status.privacyStatus, publishAt: status.publishAt || null, title: meta.title, note: thumbNote, uploadStatus: res.data.status?.uploadStatus };
}

// ---------- queue worker ----------
let busy = false;
async function tick() {
  if (busy) return;
  const next = store.beats().filter(b => b.youtube?.status === 'queued' && !(b.youtube.waitUntil && new Date(b.youtube.waitUntil) > new Date()))
    .sort((a, b) => new Date(a.youtube.publishAt || 0) - new Date(b.youtube.publishAt || 0))[0];
  if (!next) return;
  busy = true;
  const yt = { ...next.youtube };
  try {
    store.updateBeat(next.id, { youtube: { ...yt, status: 'rendering', progress: 0, error: null } });
    if (!next.cover) require('./pool').assign(next);
    // fill in BPM / key for the description if they're still missing
    try { await require('./analyze').analyzeBeat(next.id); } catch (e) { console.error('analyze:', e.message); }
    const files = await render(store.beat(next.id), pct => store.updateBeat(next.id, { youtube: { ...yt, status: 'rendering', progress: pct } }));
    if (store.beat(next.id).beatstars?.status === 'todo') { try { await require('./beatstars').exportBeat(next.id); } catch (e) { console.error('beatstars export:', e.message); } }
    if (store.settings().ytMode !== 'api') {
      // Studio mode: save everything to the "Ready for YouTube" folder instead of uploading
      const ex = exportForStudio(store.beat(next.id), files);
      store.updateBeat(next.id, { youtube: { ...yt, status: 'prepared', progress: 100, ...ex, preparedAt: new Date().toISOString() } });
      return;
    }
    store.updateBeat(next.id, { youtube: { ...yt, status: 'uploading', progress: 0 } });
    const r = await upload(store.beat(next.id), files);
    store.updateBeat(next.id, {
      status: r.publishAt ? 'scheduled' : 'posted',
      youtube: { ...yt, status: r.publishAt ? 'scheduled' : (r.privacy === 'public' ? 'published' : 'uploaded-private'), progress: 100,
        videoId: r.videoId, url: r.url, publishAt: r.publishAt, privacy: r.privacy, title: r.title, note: r.note, uploadedAt: new Date().toISOString() },
    });
    try { fs.unlinkSync(files.video); } catch {}
    cleanupDropped(store.beat(next.id));
  } catch (e) {
    const reason = e?.errors?.[0]?.reason || e?.response?.data?.error?.errors?.[0]?.reason;
    if (reason === 'quotaExceeded' || reason === 'uploadLimitExceeded' || reason === 'rateLimitExceeded') {
      // YouTube's daily limit: wait an hour and try again automatically
      store.updateBeat(next.id, { youtube: { ...yt, status: 'queued', waitUntil: new Date(Date.now() + 60 * 60 * 1000).toISOString(), note: 'Waiting for YouTube\'s daily upload limit to reset. It retries automatically.' } });
    } else store.updateBeat(next.id, { youtube: { ...yt, status: 'error', error: friendlyError(e) } });
  } finally { busy = false; }
}
// ---------- Studio mode ----------
function studioDir() {
  const d = store.settings().studioFolder || path.resolve(store.DATA_DIR, '..', 'Ready for YouTube');
  fs.mkdirSync(d, { recursive: true });
  return d;
}
const fileSafe = s => String(s).replace(/[\/\\:*?"<>|]/g, '').replace(/\s+/g, ' ').trim().slice(0, 90);
function exportForStudio(beat, files) {
  const meta = buildMetadata(beat);
  const when = beat.youtube.publishAt ? new Date(beat.youtube.publishAt) : null;
  const stamp = when ? `${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, '0')}-${String(when.getDate()).padStart(2, '0')} ${String(when.getHours()).padStart(2, '0')}.${String(when.getMinutes()).padStart(2, '0')}` : 'Post now';
  const base = path.join(studioDir(), fileSafe(`${stamp} - ${beat.name}${beat.artists?.length ? ` (${beat.artists[0]} type beat)` : ''}`));
  const video = base + '.mp4', thumb = base + ' - thumbnail.jpg', text = base + '.txt';
  fs.renameSync(files.video, video);
  if (files.thumb) fs.renameSync(files.thumb, thumb);
  const whenTxt = when ? when.toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Right away (Public)';
  fs.writeFileSync(text, `SCHEDULE FOR: ${whenTxt}\n\nTITLE:\n${meta.title}\n\nDESCRIPTION:\n${meta.description}\n\nTAGS:\n${meta.tags.join(', ')}\n`);
  return { exportVideo: video, exportThumb: files.thumb ? thumb : null, exportText: text, title: meta.title };
}
function clearExport(beat) {
  for (const k of ['exportVideo', 'exportThumb', 'exportText']) { const f = beat.youtube?.[k]; if (f) { try { fs.unlinkSync(f); } catch {} } }
}

// beats dropped onto the YouTube page are temporary: once uploaded (and not waiting for BeatStars), their audio is deleted
function cleanupDropped(beat) {
  if (!beat || beat.source !== 'drop') return;
  if (beat.beatstars?.status === 'todo') return; // keep the file until it's on BeatStars
  const dirs = new Set(beat.files.filter(f => store.isInternal(f.path)).map(f => path.dirname(store.abs(f.path))));
  for (const d of dirs) { if (d.startsWith(store.BEATS_DIR + path.sep)) { try { fs.rmSync(d, { recursive: true, force: true }); } catch {} } }
  store.updateBeat(beat.id, { files: [], filesCleared: true });
}

async function updateDescription(beat) {
  if (!beat.youtube?.videoId) throw new Error('This beat has no YouTube video yet.');
  const { youtube } = require('@googleapis/youtube');
  const yt = youtube({ version: 'v3', auth: oauth(beat.youtube.channelId) });
  const meta = buildMetadata(beat);
  const cur = await yt.videos.list({ part: ['snippet'], id: [beat.youtube.videoId] });
  const sn = cur.data.items?.[0]?.snippet;
  if (!sn) throw new Error('Could not find that video on your channel.');
  const full = !!arguments[1];
  await yt.videos.update({ part: ['snippet'], requestBody: { id: beat.youtube.videoId, snippet: { title: full ? meta.title : sn.title, categoryId: sn.categoryId, tags: full ? meta.tags : sn.tags, description: meta.description, defaultLanguage: sn.defaultLanguage } } });
  if (full) store.updateBeat(beat.id, { youtube: { ...store.beat(beat.id).youtube, title: meta.title, textUpdatedAt: new Date().toISOString() } });
  return true;
}

// mark scheduled videos as published once their time has passed
function refreshPublished() {
  for (const b of store.beats()) {
    if (b.youtube?.status === 'scheduled' && b.youtube.publishAt && new Date(b.youtube.publishAt) < new Date()) {
      store.updateBeat(b.id, { status: 'posted', youtube: { ...b.youtube, status: 'published' } });
    }
  }
}
// notice videos you deleted on YouTube so they don't stay listed as "Live"
let lastCheck = 0;
async function checkDeleted(force = false) {
  if (!force && Date.now() - lastCheck < 10 * 60 * 1000) return { checked: 0, deleted: [] };
  lastCheck = Date.now();
  const { youtube } = require('@googleapis/youtube');
  const live = store.beats().filter(b => ['published', 'scheduled', 'uploaded-private'].includes(b.youtube?.status) && b.youtube.videoId);
  if (!live.length) return { checked: 0, deleted: [] };
  const accs = Object.keys(readAccounts().accounts);
  if (!accs.length) return { checked: 0, deleted: [] };
  const seen = new Set(), okAccounts = new Set();
  const ids = live.map(b => b.youtube.videoId);
  for (const acc of accs) {
    try {
      const yt = youtube({ version: 'v3', auth: oauth(acc) });
      for (let i = 0; i < ids.length; i += 50) {
        const r = await yt.videos.list({ part: ['id'], id: ids.slice(i, i + 50), maxResults: 50 });
        (r.data.items || []).forEach(v => seen.add(v.id));
      }
      okAccounts.add(acc);
    } catch {}
  }
  const deleted = [];
  for (const b of live) {
    if (seen.has(b.youtube.videoId)) continue;
    // only trust "gone" when the channel it was posted to could be checked
    if (b.youtube.channelId && !okAccounts.has(b.youtube.channelId)) continue;
    if (!b.youtube.channelId && okAccounts.size < accs.length) continue;
    store.updateBeat(b.id, { status: 'finished', youtube: { ...b.youtube, status: 'deleted', deletedAt: new Date().toISOString() } });
    deleted.push(b.name);
  }
  return { checked: live.length, deleted };
}
function startWorker() {
  setInterval(() => { checkDeleted().catch(() => {}); }, 30 * 60 * 1000);
  // anything interrupted mid-way goes back to the queue
  for (const b of store.beats()) if (['rendering', 'uploading'].includes(b.youtube?.status)) store.updateBeat(b.id, { youtube: { ...b.youtube, status: 'queued' } });
  setInterval(() => { refreshPublished(); tick(); }, 5000);
}

module.exports = { pickCover, checkDeleted, oauth, emailClient, setActive, setEmail, readAccounts, clearExport, studioDir, cleanupDropped, updateDescription, buildMetadata, nextSlots, takenSlots, render, authUrl, handleCallback, saveClient, disconnect, status, startWorker, ffmpegPath, REDIRECT };
