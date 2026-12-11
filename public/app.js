// Milo Hub front end — core: helpers, routing, library, player, YouTube, BeatStars, covers, settings.
// Productivity views (home, calendar, to-do, sessions, contacts, email, notes) live in views.js.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtTime = s => { s = Math.max(0, Math.round(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const fmtSize = b => b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.round(b / 1e3) + ' KB';
const fmtDate = iso => iso ? new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
const fmtDay = d => d ? new Date(d + (d.length === 10 ? 'T12:00' : '')).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) : '';
const ymd = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const today = () => ymd(new Date());
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const STATUSES = ['idea', 'finished', 'scheduled', 'posted', 'sold'];
const ROLES = { tagged: 'Tagged MP3', mp3: 'Untagged MP3', wav: 'WAV', stems: 'Stems', other: 'Other' };
const KEYS = ['', ...['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'].flatMap(k => [k + ' Minor', k + ' Major'])];

const P = {
  outreach: 'M22 2 11 13M22 2l-7 20-4-9-9-4z',
  projects: 'M3 7h18v13H3zM3 7l2-4h6l2 4M8 12h8M8 16h5',
  placements: 'M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM15 9l3 3 4-5',
  analytics: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  learn: 'M2 9l10-5 10 5-10 5zM6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5M22 9v6',
  download: 'M12 3v12M7 10l5 5 5-5M5 21h14',
  home: 'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z',
  library: 'M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  calendar: 'M3 5h18v16H3zM3 9h18M8 3v4M16 3v4',
  todo: 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
  sessions: 'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3',
  notes: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5',
  contacts: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  email: 'M3 5h18v14H3zM3 6l9 7 9-7',
  youtube: 'M2.5 7.5a3 3 0 0 1 2-2C6.3 5 12 5 12 5s5.7 0 7.5.5a3 3 0 0 1 2 2c.5 1.8.5 4.5.5 4.5s0 2.7-.5 4.5a3 3 0 0 1-2 2C17.7 19 12 19 12 19s-5.7 0-7.5-.5a3 3 0 0 1-2-2C2 14.7 2 12 2 12s0-2.7.5-4.5zM10 9.5v5l4.5-2.5z',
  beatstars: 'M3 9l1.5-5h15L21 9M3 9h18v11H3zM3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0',
  covers: 'M3 3h18v18H3zM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 15l-5-5L5 21',
  settings: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
  plus: 'M12 5v14M5 12h14', x: 'M18 6 6 18M6 6l12 12', folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  trash: 'M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14', shuffle: 'M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5',
  left: 'm15 18-6-6 6-6', right: 'm9 18 6-6-6-6', ext: 'M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
  upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12', send: 'M22 2 11 13M22 2l-7 20-4-9-9-4z',
};
// cover download menu: square (BeatStars / Instagram) or the YouTube 16:9 thumbnail, with your template applied
const coverDl = b => `<details class="dl"><summary class="iconbtn" title="Download cover">${ic('download')}</summary><div class="dlmenu"><a href="/api/beats/${b.id}/cover/download?shape=square" download>Square · 3000×3000<small>BeatStars, Instagram</small></a><a href="/api/beats/${b.id}/cover/download?shape=youtube" download>YouTube thumbnail<small>1920×1080 with bars</small></a></div></details>`;
const ic = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24"><path d="${P[n]}"/></svg>`;
const PLAY = '<svg class="i" viewBox="0 0 24 24" style="fill:currentColor;stroke:none"><path d="M7 4l13 8-13 8z"/></svg>';
const PAUSE = '<svg class="i" viewBox="0 0 24 24" style="fill:currentColor;stroke:none"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';

const S = { beats: [], contacts: [], sessions: [], tasks: [], templates: [], notes: [], emails: [], pool: [], poolStats: {}, settings: {},
  view: 'home', filter: 'all', q: '', open: null, yt: null, ytSel: new Set(), bsSel: null, playing: null, playlist: [] };

async function api(url, opts = {}) {
  const o = { ...opts };
  if (o.body && !(o.body instanceof FormData)) { o.headers = { 'Content-Type': 'application/json' }; o.body = JSON.stringify(o.body); }
  const r = await fetch(url, o);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
}
function toast(msg, bad) {
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : '');
  t.textContent = msg;
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), bad ? 6500 : 2600);
}
const guard = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message, true); } };
async function copy(text) { await navigator.clipboard.writeText(text); toast('Copied'); }

async function load() {
  const st = await api('/api/state');
  Object.assign(S, { projects: st.projects || [], placements: st.placements || [], learning: st.learning || [], practice: st.practice || [], beats: st.beats, contacts: st.contacts, sessions: st.sessions, tasks: st.tasks, templates: st.templates, notes: st.notes,
    emails: st.emails, pool: st.pool, poolStats: st.poolStats, settings: st.settings, home: st.home, version: st.version, remote: !!st.remote });
  document.body.classList.toggle('remote', S.remote);
  renderNav();
}
const beat = id => S.beats.find(b => b.id === id);
const contact = id => S.contacts.find(c => c.id === id);
const cover = b => `/api/cover/${b.id}?v=${encodeURIComponent(b.cover || '')}`;
const audioFile = b => b.files.find(f => f.role === 'tagged') || b.files.find(f => f.role === 'mp3') || b.files.find(f => f.role === 'wav') || b.files.find(f => f.duration);
const artistsLabel = b => b.artists?.length ? b.artists.join(' x ') + ' type beat' : 'No type beat artist yet';
const initials = n => String(n || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();

// generic collection helpers
async function cCreate(coll, obj) { const o = await api(`/api/c/${coll}`, { method: 'POST', body: obj }); S[coll].unshift(o); return o; }
async function cUpdate(coll, id, patch) { const o = await api(`/api/c/${coll}/${id}`, { method: 'PATCH', body: patch }); const i = S[coll].findIndex(x => x.id === id); if (i >= 0) S[coll][i] = o; return o; }
async function cDelete(coll, id) { await api(`/api/c/${coll}/${id}`, { method: 'DELETE' }); S[coll] = S[coll].filter(x => x.id !== id); }

// ---------- nav / routing ----------
const VIEWS = {
  home: 'Home', projects: 'Projects', library: 'Library', calendar: 'Calendar', todo: 'To-do', sessions: 'Sessions', notes: 'Notes',
  contacts: 'Contacts', outreach: 'Reach out', email: 'Email', placements: 'Placements', analytics: 'Analytics', learn: 'Learn', youtube: 'YouTube', instagram: 'Instagram', beatstars: 'BeatStars', covers: 'Covers', settings: 'Settings',
};
const GROUPS = [['', ['home', 'projects', 'library', 'calendar', 'todo', 'sessions', 'notes']], ['People', ['contacts', 'outreach', 'email']], ['Publish', ['youtube', 'instagram', 'beatstars', 'covers']], ['Business', ['placements', 'analytics']], ['Grow', ['learn']], ['', ['settings']]];
function renderNav() {
  const open = S.tasks.filter(t => !t.done).length;
  const counts = { projects: (S.projects || []).filter(p => p.status !== 'done').length || '', placements: (S.placements || []).filter(p => p.status === 'released' && (!p.sacem || p.sacem === 'todo')).length || '', beatstars: S.beats.filter(b => b.beatstars?.status === 'todo').length || '', library: S.beats.length || '', todo: open || '', contacts: S.contacts.length || '', covers: S.poolStats?.free ?? '' };
  $('#nav').innerHTML = GROUPS.map(([g, items]) => (g ? `<div class="navgroup">${g}</div>` : '<div style="height:8px"></div>') +
    items.map(v => `<a href="#${v}" class="${S.view === v ? 'on' : ''}">${ic(v)}${VIEWS[v]}<span class="count">${counts[v] ?? ''}</span></a>`).join('')).join('');
  $('#sideFoot').textContent = S.version ? `v${S.version} · ${S.remote ? 'connected to your Mac' : 'runs on this Mac'}` : '';
  $('#mTitle').textContent = VIEWS[S.view] || 'Milo Hub';
}
function route() {
  const h = (location.hash || '#home').slice(1).split('?')[0];
  S.view = VIEWS[h] ? h : 'home';
  if (location.hash.includes('g=connected')) { const ch = new URLSearchParams(location.hash.split('?')[1]).get('ch'); toast(ch ? `Connected: ${ch}` : 'Google connected'); S.yt = null; history.replaceState(null, '', '#settings'); }
  if (location.hash.includes('g=err')) { toast(new URLSearchParams(location.hash.split('?')[1]).get('m') || 'Google sign-in failed', true); history.replaceState(null, '', '#settings'); }
  if (location.hash.includes('g=denied')) { toast('Google sign-in was cancelled', true); history.replaceState(null, '', '#settings'); }
  closeDrawer();
  document.body.classList.remove('menu-open');
  if (S.view !== 'learn' && typeof Metro !== 'undefined') Metro.stop();
  render();
}
function render() {
  const fn = { home: renderHome, library: renderLibrary, calendar: renderCalendar, todo: renderTodo, sessions: renderSessions, notes: renderNotes,
    projects: renderProjects, outreach: renderOutreach, placements: renderPlacements, analytics: renderAnalytics, learn: renderLearn, contacts: renderContacts, email: renderEmail, youtube: renderYouTube, instagram: renderInstagram, beatstars: renderBeatStars, covers: renderCovers, settings: renderSettings }[S.view];
  fn();
  renderNav();
}

// phone menu
$('#mMenu').onclick = () => document.body.classList.add('menu-open');
$('#sideBack').onclick = () => document.body.classList.remove('menu-open');
$('#nav').addEventListener('click', e => { if (e.target.closest('a')) document.body.classList.remove('menu-open'); });

// ---------- modal helpers ----------
function openModal(html, wide) { $('#modal').className = 'modal' + (wide ? ' wide' : ''); $('#modal').innerHTML = html; $('#modalBack').classList.add('open'); }
function closeModal() { $('#modalBack').classList.remove('open'); }
$('#modalBack').addEventListener('mousedown', e => { if (e.target.id === 'modalBack') closeModal(); });

// generic form modal. fields: {k, label, type, options:[{v,l}], placeholder, full}
function formModal({ title, fields, values = {}, onSave, onDelete, saveLabel = 'Save' }) {
  const fieldHtml = f => {
    const v = values[f.k] ?? '';
    let input;
    if (f.type === 'textarea') input = `<textarea data-f="${f.k}" rows="${f.rows || 4}" placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea>`;
    else if (f.type === 'select') input = `<select data-f="${f.k}">${f.options.map(o => `<option value="${esc(o.v)}" ${String(o.v) === String(v) ? 'selected' : ''}${o.disabled ? ' disabled' : ''}>${esc(o.l)}</option>`).join('')}</select>`;
    else if (f.type === 'multi') {
      const sel = new Set(v || []);
      input = `<div class="multi" data-multi="${f.k}">${f.options.length ? f.options.map(o => `<label><input type="checkbox" value="${esc(o.v)}" ${sel.has(o.v) ? 'checked' : ''}><span class="ell">${esc(o.l)}</span></label>`).join('') : `<div class="faint small" style="padding:10px">${esc(f.emptyText || 'Nothing yet')}</div>`}</div>`;
    }
    else if (f.type === 'check') input = `<label style="display:flex;gap:8px;align-items:center;cursor:pointer"><input type="checkbox" data-f="${f.k}" ${v ? 'checked' : ''}> ${esc(f.text || '')}</label>`;
    else input = `<input class="input" data-f="${f.k}" type="${f.type || 'text'}" value="${esc(v)}" placeholder="${esc(f.placeholder || '')}">`;
    return `<div class="field" style="${f.half ? '' : 'grid-column:1/-1'}"><label>${esc(f.label)}</label>${input}</div>`;
  };
  openModal(`<button class="iconbtn close" data-close>${ic('x')}</button><h1 style="margin-bottom:18px">${esc(title)}</h1>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 12px">${fields.map(fieldHtml).join('')}</div>
    <div class="actions">${onDelete ? `<button class="btn danger" data-del>${ic('trash')}Delete</button>` : ''}<div class="grow"></div>
    <button class="btn" data-close>Cancel</button><button class="btn primary" data-save>${esc(saveLabel)}</button></div>`);
  $$('[data-close]', $('#modal')).forEach(b => b.onclick = closeModal);
  $('[data-save]', $('#modal')).onclick = guard(async () => {
    const out = {};
    for (const f of fields) {
      if (f.type === 'multi') out[f.k] = $$(`[data-multi="${f.k}"] input:checked`, $('#modal')).map(c => c.value);
      else if (f.type === 'check') out[f.k] = $(`[data-f="${f.k}"]`, $('#modal')).checked;
      else out[f.k] = $(`[data-f="${f.k}"]`, $('#modal')).value.trim();
    }
    await onSave(out);
    closeModal();
  });
  if (onDelete) $('[data-del]', $('#modal')).onclick = guard(async () => { if (!confirm('Delete this?')) return; await onDelete(); closeModal(); });
  setTimeout(() => $('#modal input.input, #modal textarea')?.focus(), 30);
}

// ---------- library ----------
function filtered() {
  const q = S.q.toLowerCase();
  return S.beats.filter(b => {
    if (b.source === 'drop') return false;
    if (S.filter === 'fav' && !b.favorite) return false;
    if (STATUSES.includes(S.filter) && b.status !== S.filter) return false;
    if (q && !`${b.name} ${b.artists.join(' ')} ${b.genre} ${b.mood} ${b.key} ${b.bpm} ${b.tags.join(' ')}`.toLowerCase().includes(q)) return false;
    return true;
  });
}
function ytMark(b) {
  const s = b.youtube?.status || 'none';
  if (s === 'none') return '<span class="mk">YT</span>';
  if (s === 'error') return '<span class="mk bad" title="Upload failed">YT</span>';
  if (['queued', 'rendering', 'uploading', 'scheduled'].includes(s)) return `<span class="mk wait" title="${esc(s)}">YT</span>`;
  return '<span class="mk on">YT</span>';
}
function renderLibrary() {
  const list = filtered();
  S.playlist = list.map(b => b.id);
  const chip = (k, l) => `<button class="chip ${S.filter === k ? 'on' : ''}" data-f="${k}">${l}</button>`;
  $('#main').innerHTML = `<div class="wrap">
    <div class="head"><h1>Library</h1><div class="grow"></div>
      <input class="input search" id="q" placeholder="Search name, artist, key, BPM…" value="${esc(S.q)}">
      <button class="btn" id="newBeat">${ic('plus')}Idea</button>
      <button class="btn" id="syncBtn" title="Check your folders for new beats">${ic('shuffle')}Refresh</button>
      <button class="btn primary" id="importBtn">${ic('folder')}Add beats</button></div>
    <div class="chips" style="margin-bottom:16px">${chip('all', 'All')}${chip('fav', 'Favorites')}${STATUSES.map(s => chip(s, s[0].toUpperCase() + s.slice(1))).join('')}</div>
    ${S.beats.length === 0 ? `<div class="empty"><b>Your library is empty</b>Point Milo Hub at the folders where you export beats. Nothing gets copied, and it just reads them where they are.<br><br><button class="btn primary" id="importBtn2">Add beat folders</button></div>` :
    list.length === 0 ? `<div class="empty">No beats match this filter.</div>` : `
    <div class="table">
      <div class="tr th lib"><span></span><span>Beat</span><span class="hide-s">Genre · mood</span><span>BPM</span><span class="hide-s">Key</span><span>Status</span><span class="hide-s">Live on</span><span></span></div>
      ${list.map(b => `
      <div class="tr lib ${S.playing === b.id ? 'on' : ''}" data-id="${b.id}">
        <div class="cov" style="background-image:url('${cover(b)}')"><button data-play="${b.id}">${S.playing === b.id && !audio.paused ? PAUSE : PLAY}</button></div>
        <div class="nm"><b>${esc(b.name)}</b><small>${esc(artistsLabel(b))}</small></div>
        <div class="ell muted hide-s">${esc([b.genre, b.mood].filter(Boolean).join(' · ') || '—')}</div>
        <div class="muted">${b.bpm || '—'}</div>
        <div class="ell muted hide-s">${esc(b.key || '—')}</div>
        <div><span class="st ${b.status}">${b.status}</span></div>
        <div class="marks hide-s">${ytMark(b)}<span class="mk ${b.beatstars?.listed ? 'on' : ''}">BS</span></div>
        <button class="star ${b.favorite ? 'on' : ''}" data-star="${b.id}">★</button>
      </div>`).join('')}
    </div>`}</div>`;
  $('#q')?.addEventListener('input', e => { S.q = e.target.value; const pos = e.target.selectionStart; renderLibrary(); const q = $('#q'); q.focus(); q.setSelectionRange(pos, pos); });
  $$('[data-f]').forEach(c => c.onclick = () => { S.filter = c.dataset.f; renderLibrary(); });
  [$('#importBtn'), $('#importBtn2')].forEach(b => b && (b.onclick = openImport));
  $('#syncBtn') && ($('#syncBtn').onclick = guard(async () => { const r = await api('/api/library/sync', { method: 'POST' }); toast(r.added ? `${r.added} new file${r.added === 1 ? '' : 's'} found` : 'Up to date'); await load(); renderLibrary(); }));
  $('#newBeat').onclick = guard(async () => { const b = await api('/api/beats/new', { method: 'POST', body: { name: 'Untitled idea' } }); await load(); renderLibrary(); openBeat(b.id); });
  $$('.tr[data-id]').forEach(r => r.onclick = e => {
    if (e.target.closest('[data-play]')) { e.stopPropagation(); togglePlay(e.target.closest('[data-play]').dataset.play); return; }
    if (e.target.closest('[data-star]')) { e.stopPropagation(); const b = beat(r.dataset.id); saveBeat(b.id, { favorite: !b.favorite }).then(renderLibrary); return; }
    openBeat(r.dataset.id);
  });
}
async function saveBeat(id, patch) {
  const b = await api(`/api/beats/${id}`, { method: 'PATCH', body: patch });
  S.beats[S.beats.findIndex(x => x.id === id)] = b;
  return b;
}

// ---------- beat drawer ----------
function openBeat(id) {
  S.open = id;
  const b = beat(id);
  if (!b) return closeDrawer();
  const genres = [...new Set([...(S.settings.genres || []), b.genre].filter(Boolean))];
  const revs = S.tasks.filter(t => t.beatId === id).sort((a, b2) => (a.done - b2.done) || String(a.due || '9').localeCompare(String(b2.due || '9')));
  const d = $('#drawer');
  d.innerHTML = `
    <button class="iconbtn close" id="drClose">${ic('x')}</button>
    <div class="dr-top">
      <div><div class="dr-cover" style="background-image:url('${cover(b)}')"></div>
        <div class="covbtns"><label class="iconbtn" title="Upload cover">${ic('upload')}<input type="file" accept="image/*" id="coverIn" hidden></label>
        <button class="iconbtn" id="coverPool" title="New picture from cover pool">${ic('shuffle')}</button></div></div>
      <div style="flex:1;min-width:0">
        <div class="field"><label>Name</label><input class="input" data-k="name" value="${esc(b.name)}"></div>
        <div class="field"><label>Type beat artists</label><input class="input" data-k="artists" value="${esc(b.artists.join(', '))}" placeholder="Brent Faiyaz, SZA"></div>
      </div>
    </div>
    <div class="f3">
      <div class="field"><label>BPM</label><input class="input" data-k="bpm" type="number" value="${b.bpm || ''}"></div>
      <div class="field"><label>Key</label><select data-k="key">${[...new Set([...KEYS, b.key])].map(k => `<option ${k === b.key ? 'selected' : ''} value="${esc(k)}">${k || '—'}</option>`).join('')}</select></div>
      <div class="field"><label>Status</label><select data-k="status">${STATUSES.map(s => `<option ${s === b.status ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
    </div>
    <div class="f2">
      <div class="field"><label>Genre</label><input class="input" data-k="genre" list="genreList" value="${esc(b.genre)}"><datalist id="genreList">${genres.map(g => `<option value="${esc(g)}">`).join('')}</datalist></div>
      <div class="field"><label>Mood</label><input class="input" data-k="mood" value="${esc(b.mood)}" placeholder="dark, smooth…"></div>
    </div>
    <div class="field"><label>Extra tags</label><input class="input" data-k="tags" value="${esc(b.tags.join(', '))}" placeholder="guitar, late night"></div>
    <div class="field"><label>Notes</label><textarea data-k="notes" rows="3" placeholder="Ideas, who it's for, samples used…">${esc(b.notes)}</textarea></div>
    <div class="sect"><h2>Revisions <span class="grow"></span><button class="btn small" id="addRev">${ic('plus')}Add</button></h2>
      ${revs.length ? `<div class="list">${revs.map(t => `<div class="task ${t.done ? 'done' : ''}"><input type="checkbox" data-tdone="${t.id}" ${t.done ? 'checked' : ''}>
        <div class="t" data-tedit="${t.id}"><b>${esc(t.title)}</b><div class="meta">${t.contactId && contact(t.contactId) ? `<span class="tag">${esc(contact(t.contactId).name)}</span>` : ''}${t.due ? dueLabel(t) : ''}</div></div></div>`).join('')}</div>` : '<p class="faint small" style="margin:0">No revisions. Add changes an artist asks for, like "lower the 808" or "make an intro".</p>'}</div>
    <div class="sect"><h2>Files</h2>
    <div class="files">${b.files.length ? b.files.map(f => `
      <div class="file">
        <button class="iconbtn" data-fplay="${f.id}" ${f.duration ? '' : 'disabled'}>${f.duration ? PLAY : ic('folder')}</button>
        <div class="fn" title="${esc(f.path)}">${esc(f.filename)}<br><span class="faint">${f.missing ? '<span class="err">File moved or deleted</span>' : fmtSize(f.size) + (f.duration ? ' · ' + fmtTime(f.duration) : '')}${f.linked ? ' · in your folder' : ''}</span></div>
        <select data-role="${f.id}">${Object.entries(ROLES).map(([k, l]) => `<option value="${k}" ${k === f.role ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <div style="display:flex"><button class="iconbtn" title="Show in Finder" data-reveal="${f.id}">${ic('folder')}</button><button class="iconbtn" title="Remove file" data-frm="${f.id}">${ic('x')}</button></div>
      </div>`).join('') : '<div class="faint small">No files yet.</div>'}</div>
    <div class="faint small">Versions with the same beat name in your folders (tagged MP3, WAV, stems) are grouped here automatically.</div></div>
    <div class="actions">
      <button class="btn primary" id="toYt">${ic('youtube')}Post to YouTube</button>
      <button class="btn" id="toBs">${ic('beatstars')}BeatStars</button>
      <button class="btn" id="toMail">${ic('email')}Send</button>
      <div class="grow"></div>
      <button class="iconbtn" id="delBeat" title="Remove beat">${ic('trash')}</button>
    </div>
    ${b.youtube?.url ? `<p class="muted small" style="margin-top:14px">YouTube: <a href="${esc(b.youtube.url)}" target="_blank">${esc(b.youtube.url)}</a> ${b.youtube.publishAt ? '· goes live ' + fmtDate(b.youtube.publishAt) : ''}</p>` : ''}
    ${b.beatstars?.url ? `<p class="muted small">BeatStars: <a href="${esc(b.beatstars.url)}" target="_blank">${esc(b.beatstars.url)}</a></p>` : ''}`;
  d.classList.add('open');
  $('#drClose').onclick = closeDrawer;
  $$('[data-k]', d).forEach(inp => inp.onchange = guard(async () => {
    let v = inp.value;
    if (inp.dataset.k === 'artists' || inp.dataset.k === 'tags') v = v.split(',').map(s => s.trim()).filter(Boolean);
    await saveBeat(id, { [inp.dataset.k]: v });
    if (S.view === 'library') renderLibrary();
  }));
  $('#coverIn').onchange = guard(async e => {
    const fd = new FormData(); fd.append('cover', e.target.files[0]);
    await api(`/api/beats/${id}/cover`, { method: 'POST', body: fd });
    await load(); render(); openBeat(id);
  });
  $('#coverPool').onclick = guard(async () => { await api(`/api/beats/${id}/cover/pool`, { method: 'POST' }); await load(); render(); openBeat(id); toast('New picture from your cover pool'); });
  $('#addRev').onclick = () => taskModal({ beatId: id, kind: 'revision' }, () => openBeat(id));
  $$('[data-tdone]', d).forEach(c => c.onchange = guard(async () => { await cUpdate('tasks', c.dataset.tdone, { done: c.checked, doneAt: c.checked ? new Date().toISOString() : null }); openBeat(id); renderNav(); }));
  $$('[data-tedit]', d).forEach(t => t.onclick = () => taskModal(S.tasks.find(x => x.id === t.dataset.tedit), () => openBeat(id)));
  $$('[data-role]', d).forEach(s => s.onchange = guard(async () => { await api(`/api/beats/${id}/files/${s.dataset.role}`, { method: 'PATCH', body: { role: s.value } }); await load(); }));
  $$('[data-reveal]', d).forEach(x => x.onclick = guard(() => api('/api/reveal', { method: 'POST', body: { beatId: id, fileId: x.dataset.reveal } })));
  $$('[data-frm]', d).forEach(x => x.onclick = guard(async () => {
    if (!confirm('Remove this file from the beat? Files in your own folders aren\'t touched. Milo Hub just stops listing them.')) return;
    await api(`/api/beats/${id}/files/${x.dataset.frm}`, { method: 'DELETE' }); await load(); openBeat(id); render();
  }));
  $$('[data-fplay]', d).forEach(x => x.onclick = () => playFile(id, x.dataset.fplay));
  $('#toYt').onclick = guard(async () => { await api('/api/youtube/stage', { method: 'POST', body: { beatIds: [id], staged: true } }); await load(); S.ytSel = new Set([id]); location.hash = '#youtube'; });
  $('#toBs').onclick = () => { S.bsSel = id; location.hash = '#beatstars'; };
  $('#toMail').onclick = () => { S.compose = { ...(S.compose || {}), beatIds: [id] }; S.mailTab = 'compose'; location.hash = '#email'; };
  $('#delBeat').onclick = guard(async () => {
    if (!confirm(`Remove "${b.name}" from Milo Hub? Your audio files stay exactly where they are.`)) return;
    await api(`/api/beats/${id}?ignore=1`, { method: 'DELETE' }); closeDrawer(); await load(); render();
  });
}
function closeDrawer() { S.open = null; $('#drawer').classList.remove('open'); }

function dnd(el, cb) {
  el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('over'); });
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', e => { e.preventDefault(); el.classList.remove('over'); cb(e.dataTransfer.files); });
}
async function uploadFiles(files, beatId) {
  if (!files?.length) return;
  const fd = new FormData();
  for (const f of files) fd.append('files', f);
  if (beatId) fd.append('beatId', beatId);
  toast(`Importing ${files.length} file${files.length > 1 ? 's' : ''}…`);
  try {
    const r = await api('/api/upload', { method: 'POST', body: fd });
    const ok = r.results.filter(x => x.file).length;
    const skipped = r.results.filter(x => x.skipped);
    toast(`Imported ${ok} file${ok === 1 ? '' : 's'}${skipped.length ? ` · skipped ${skipped.length}` : ''}`);
    await load(); render(); if (beatId) openBeat(beatId);
    closeModal();
  } catch (e) { toast(e.message, true); }
}

function openImport() {
  const h = S.home || '~';
  const wf = S.settings.watchFolders || [];
  openModal(`
    <button class="iconbtn close" data-close>${ic('x')}</button>
    <h1 style="margin-bottom:6px">Add your beats</h1>
    <p class="muted" style="margin-top:0">Milo Hub <b style="color:var(--text)">doesn't copy anything</b>. It reads your beats where they already are. Add the folders where you export beats, and new exports show up on their own.</p>
    <h2 style="margin-top:18px">Your beat folders</h2>
    ${wf.length ? `<div class="list" style="margin-bottom:10px">${wf.map(f => `<div class="li" style="cursor:default">${ic('folder')}<span class="ell" style="flex:1">${esc(f.replace(h, '~'))}</span><button class="iconbtn" data-unwatch="${esc(f)}" title="Stop watching">${ic('x')}</button></div>`).join('')}</div>` : ''}
    <div class="quick">${['Desktop', 'Downloads', 'Music', 'Documents'].map(f => `<button class="btn small" data-scan="${h}/${f}">${f}</button>`).join('')}</div>
    <div style="display:flex;gap:8px"><input class="input" id="scanPath" placeholder="${h}/Music/Beats exports"><button class="btn" id="scanGo">Look inside</button><button class="btn primary" id="watchGo">Add whole folder</button></div>
    <p class="faint small">Tip: in Finder, drag a folder onto the box above to paste its path. "Look inside" lets you pick single files, and "Add whole folder" keeps it in sync.</p>
    <div id="scanOut"></div>`, true);
  $('[data-close]', $('#modal')).onclick = closeModal;
  const sp = $('#scanPath');
  sp.addEventListener('drop', e => { e.preventDefault(); const t = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain'); if (t) sp.value = decodeURIComponent(t.replace(/^file:\/\//, '').trim()); });
  $$('[data-unwatch]').forEach(b => b.onclick = guard(async () => { S.settings = await api('/api/library/unwatch', { method: 'POST', body: { folder: b.dataset.unwatch } }); openImport(); }));
  $('#watchGo').onclick = guard(async () => {
    if (!sp.value.trim()) return toast('Type or pick a folder first', true);
    $('#watchGo').disabled = true; $('#watchGo').textContent = 'Reading…';
    const r = await api('/api/library/watch', { method: 'POST', body: { folder: sp.value } });
    toast(`Folder added. ${r.added} new file${r.added === 1 ? '' : 's'} found`); await load(); render(); openImport();
  });
  const scan = guard(async folder => {
    $('#scanOut').innerHTML = '<p class="muted">Searching…</p>';
    const r = await api('/api/scan', { method: 'POST', body: { folder } });
    if (!r.files.length) { $('#scanOut').innerHTML = '<p class="muted">No audio files found there.</p>'; return; }
    const fresh = r.files.filter(f => !f.have).length;
    $('#scanOut').innerHTML = `
      <div class="head" style="margin:14px 0 0"><span class="muted">${r.files.length} files found, ${fresh} new</span><div class="grow"></div>
      <button class="btn small" id="selAll">Select all new</button><button class="btn small" id="selNone">Clear</button>
      <button class="btn primary small" id="impGo">Add selected</button></div>
      <div class="scanlist">${r.files.map((f, i) => `<label class="${f.have ? 'have' : ''}"><input type="checkbox" data-i="${i}" ${f.have ? 'disabled' : ''}>
        <span class="ell" title="${esc(f.path)}">${esc(f.name)}<br><span class="faint">${esc(f.path.replace(r.folder, '…'))}</span></span>
        <span class="faint">${f.have ? 'in library' : fmtSize(f.size)}</span></label>`).join('')}</div>`;
    $('#selAll').onclick = () => $$('.scanlist input:not(:disabled)').forEach(c => c.checked = true);
    $('#selNone').onclick = () => $$('.scanlist input').forEach(c => c.checked = false);
    $('#impGo').onclick = guard(async () => {
      const paths = $$('.scanlist input:checked').map(c => r.files[+c.dataset.i].path);
      if (!paths.length) return toast('Select some files first', true);
      $('#impGo').disabled = true; $('#impGo').textContent = `Adding ${paths.length}…`;
      const res = await api('/api/import', { method: 'POST', body: { paths } });
      toast(`Added ${res.results.filter(x => x.file).length} files, nothing copied`);
      await load(); render(); closeModal();
    });
  });
  $$('[data-scan]').forEach(b => b.onclick = () => { sp.value = b.dataset.scan; scan(b.dataset.scan); });
  $('#scanGo').onclick = () => scan(sp.value);
  sp.onkeydown = e => { if (e.key === 'Enter') scan(e.target.value); };
}

// ---------- player ----------
const audio = $('#audio');
audio.volume = 0.85;
$('#pPlay').innerHTML = PLAY;
function playFile(beatId, fileId) {
  const b = beat(beatId);
  const f = b.files.find(x => x.id === fileId);
  if (!f) return;
  S.playing = beatId;
  audio.src = `/api/audio/${beatId}/${fileId}`;
  audio.play();
  $('#pCover').src = cover(b);
  $('#pName').textContent = b.name;
  $('#pSub').textContent = `${artistsLabel(b)} · ${ROLES[f.role] || f.role}`;
  if (S.view === 'library') renderLibrary();
}
function togglePlay(beatId) {
  if (S.playing === beatId && audio.src) { audio.paused ? audio.play() : audio.pause(); return; }
  const b = beat(beatId);
  const f = b && audioFile(b);
  if (!f) return toast('This beat has no audio file yet', true);
  playFile(beatId, f.id);
}
function step(dir) {
  const list = S.playlist.length ? S.playlist : S.beats.map(b => b.id);
  const playable = list.filter(id => beat(id) && audioFile(beat(id)));
  if (!playable.length) return;
  const i = playable.indexOf(S.playing);
  togglePlay(playable[(i + dir + playable.length) % playable.length]);
}
$('#pPlay').onclick = () => S.playing ? togglePlay(S.playing) : step(1);
$('#pNext').onclick = () => step(1);
$('#pPrev').onclick = () => (audio.currentTime > 3 ? (audio.currentTime = 0) : step(-1));
$('#pVol').oninput = e => audio.volume = e.target.value / 100;
$('#pSeek').oninput = e => { if (audio.duration) audio.currentTime = e.target.value / 1000 * audio.duration; };
audio.ontimeupdate = () => { $('#pCur').textContent = fmtTime(audio.currentTime); $('#pDur').textContent = fmtTime(audio.duration); if (audio.duration) $('#pSeek').value = audio.currentTime / audio.duration * 1000; };
audio.onplay = audio.onpause = () => { $('#pPlay').innerHTML = audio.paused ? PLAY : PAUSE; $$('[data-play]').forEach(b => b.innerHTML = (b.dataset.play === S.playing && !audio.paused) ? PAUSE : PLAY); };
audio.onended = () => step(1);
document.addEventListener('keydown', e => {
  if (e.target.matches('input, textarea, select')) return;
  if (e.code === 'Space') { e.preventDefault(); $('#pPlay').click(); }
  if (e.key === 'Escape') { closeDrawer(); closeModal(); }
});

// ---------- youtube ----------
const inFlight = b => ['queued', 'rendering', 'uploading'].includes(b.youtube?.status);
const PRESETS = [['1', 'Every day'], ['2', 'Every 2 days'], ['3', 'Every 3 days'], ['tw', 'Twice a week'], ['7', 'Once a week'], ['custom', 'Pick days']];
function planFromUI() {
  const pl = S.plan;
  if (pl.preset === 'tw') return { mode: 'weekdays', days: [1, 4], time: pl.time, start: pl.start };
  if (pl.preset === 'custom') return { mode: 'weekdays', days: pl.days, time: pl.time, start: pl.start };
  return { mode: 'interval', every: Number(pl.preset), time: pl.time, start: pl.start };
}
// BPM / key cell: filled from the file name or detected from the audio, always editable
function bpmKey(b) {
  const busy = !b.analyzedAt && (!b.bpm || !b.key);
  const auto = (on, what) => on ? ` title="Detected from the audio. Check it and fix it if needed (${what})" style="width:100%;border-color:#2c3b52"` : ' style="width:100%"';
  return `<div style="display:grid;grid-template-columns:50px 26px 94px 26px;gap:3px;align-items:center">
    <input class="input" data-ybpm="${b.id}" value="${b.bpm || ''}" placeholder="${busy ? '…' : 'BPM'}" inputmode="numeric"${auto(b.bpmAuto, 'double-time / half-time is easy to mix up: use ×2 or ½')}>
    <button class="iconbtn" data-bpmx="${b.id}" title="${b.bpm ? `Switch to ${b.bpm >= 110 ? Math.round(b.bpm / 2) : Math.round(b.bpm * 2)} (half / double time)` : 'Half / double time'}" style="font-size:11px;width:26px">${b.bpm >= 110 ? '½' : '×2'}</button>
    <input class="input" data-ykey="${b.id}" value="${esc(b.key || '')}" placeholder="${busy ? 'detecting' : 'Key'}"${auto(b.keyAuto, 'minor keys can read as their relative major')}>
    <button class="iconbtn" data-detect="${b.id}" title="Detect BPM and key again from the audio">${ic('shuffle')}</button></div>`;
}

async function renderYouTube() {
  if (!S.yt) S.yt = await api('/api/youtube/status').catch(() => ({}));
  const yt = S.yt;
  if (yt.connected && !S.ytChecked) { S.ytChecked = true; api('/api/youtube/check-deleted', { method: 'POST', body: { force: true } }).then(async r => { if (r.deleted?.length) { toast(`Deleted on YouTube: ${r.deleted.join(', ')}`); await load(); if (S.view === 'youtube') renderYouTube(); } }).catch(() => {}); }
  const sch = S.settings.schedule || {};
  if (!S.plan) S.plan = { preset: sch.mode === 'weekdays' ? (String(sch.days) === '1,4' ? 'tw' : 'custom') : String(sch.every || 1), time: sch.time || '18:00', start: today(), days: sch.days || [1, 3, 5] };
  if (!S.ytWhen) S.ytWhen = 'auto';
  if (!S.ytAt) { const d = new Date(Date.now() + 2 * 3600e3); d.setMinutes(0, 0, 0); S.ytAt = new Date(d - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 16); }
  const staged = S.beats.filter(b => b.youtube?.status === 'ready');
  const queue = S.beats.filter(b => b.youtube && !['none', 'ready'].includes(b.youtube.status)).sort((a, b) => new Date(a.youtube.publishAt || a.youtube.uploadedAt || 0) - new Date(b.youtube.publishAt || b.youtube.uploadedAt || 0));
  const active = queue.filter(b => inFlight(b) || ['error', 'scheduled', 'prepared'].includes(b.youtube.status));
  const done = queue.filter(b => !active.includes(b)).reverse();
  [...S.ytSel].forEach(id => { if (!staged.find(b => b.id === id)) S.ytSel.delete(id); });
  const sel = staged.filter(b => S.ytSel.has(b.id));
  const ps = S.poolStats || {};
  const needCovers = sel.filter(b => !b.cover).length;
  const boards = S.settings.pinterestBoards || [];
  const bsSel = b => {
    const st = b.beatstars?.status || (b.beatstars?.url ? 'linked' : 'store');
    return `<select data-bss="${b.id}" style="width:150px">${[['store', 'Store link'], ['linked', 'Has its own link'], ['todo', 'Not on BeatStars yet']].map(([v, l]) => `<option value="${v}" ${st === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      ${st === 'linked' ? `<input class="input" data-bsu="${b.id}" value="${esc(b.beatstars?.url || '')}" placeholder="Paste beat link" style="width:190px">` : ''}`;
  };
  const studio = S.settings.ytMode !== 'api';
  const prepared = queue.filter(b => b.youtube.status === 'prepared').length;
  $('#main').innerHTML = `<div class="wrap">
    <div class="head"><h1>YouTube</h1><div class="grow"></div>
      <div class="seg" title="How videos get onto YouTube"><button data-ymode="studio" class="${studio ? 'on' : ''}">Prepare for Studio</button><button data-ymode="api" class="${studio ? '' : 'on'}">Upload automatically</button></div>
      ${studio ? '' : `<div class="conn"><span class="dot ${yt.connected ? 'on' : ''}"></span>
      ${yt.connected ? ((yt.channels || []).length > 1 ? `<select id="ytChan" style="width:auto" title="Channel these videos go to">${yt.channels.map(c => `<option value="${esc(c.id)}" ${c.active ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}</select>` : `<span class="muted">${esc(yt.channel?.title || 'Connected')}</span>`) : yt.error ? `<span class="err">${esc(yt.error)}</span> <a href="#settings">Fix</a>` : `<span class="muted">Not connected</span> <a class="btn small" href="#settings">Connect</a>`}</div>`}</div>
    ${studio ? `<div class="card" style="margin-bottom:16px;display:flex;gap:14px;align-items:center"><span class="dotc" style="background:var(--warn)"></span>
      <div style="flex:1"><b style="font-weight:500">Prepare for Studio mode</b><div class="muted small">Until Google approves your API audit, Milo Hub makes each video, thumbnail, title, description and tags, and you upload in YouTube Studio with its Schedule option. Once you're approved, switch to "Upload automatically".</div></div>
      <button class="btn small" id="openReady">${ic('folder')}Ready for YouTube${prepared ? ` · ${prepared}` : ''}</button></div>` : ''}

    <div class="drop" id="ytDrop" style="padding:34px;margin-bottom:10px">${ic('upload')}<div style="margin-top:6px;color:var(--text);font-weight:500">Drop beats here to schedule</div>
      <div class="small">Tagged MP3s or WAVs. They're kept only until they're on YouTube, then deleted, so nothing takes up space twice.</div><input type="file" multiple hidden id="ytIn" accept=".mp3,.wav,.m4a,.aif,.aiff,.flac"></div>
    <div style="display:flex;gap:8px;margin-bottom:24px"><button class="btn small" id="fromLib">${ic('library')}Add from library</button><div class="grow"></div>
      <span class="muted small" style="align-self:center">Covers: <b style="color:var(--text)">${ps.free ?? 0}</b> unused${boards.length ? ` · ${boards.length} Pinterest board${boards.length > 1 ? 's' : ''}` : ''}</span>
      ${boards.length ? `<button class="btn small" id="pinSync">${ic('shuffle')}Sync Pinterest</button>` : ''}<a class="btn small" href="#covers">${ic('covers')}${boards.length ? 'Covers' : 'Connect Pinterest'}</a></div>

    ${staged.length ? `
    <div class="head" style="margin-bottom:10px"><h2 style="margin:0">To schedule · ${staged.length}</h2><div class="grow"></div>
      <button class="btn small ghost" id="ytAll">${S.ytSel.size === staged.length ? 'Select none' : 'Select all'}</button>
      <button class="btn small ghost" id="bsAllStore">All: store link</button><button class="btn small ghost" id="bsAllTodo">All: not on BeatStars</button></div>
    <div class="table" style="margin-bottom:16px">
      <div class="tr th" style="grid-template-columns:22px 40px 1.2fr 1fr 214px 320px 84px;cursor:default"><span></span><span></span><span>Beat name</span><span>Type beat artist</span><span>BPM · Key</span><span>BeatStars link in description</span><span></span></div>
      ${staged.map(b => `<div class="tr" style="grid-template-columns:22px 40px 1.2fr 1fr 214px 320px 84px;cursor:default">
        <input type="checkbox" data-ysel="${b.id}" ${S.ytSel.has(b.id) ? 'checked' : ''}>
        <div class="cov" style="background-image:url('${cover(b)}')" title="${b.cover ? 'Own picture' : 'Gets a picture from the pool when scheduled'}"><button data-play="${b.id}">${PLAY}</button></div>
        <input class="input" data-yname="${b.id}" value="${esc(b.name)}">
        <input class="input" data-yart="${b.id}" value="${esc(b.artists.join(', '))}" placeholder="e.g. Brent Faiyaz" style="${b.artists.length ? '' : 'border-color:#4a3812'}">
        ${bpmKey(b)}
        <div style="display:flex;gap:6px">${bsSel(b)}</div>
        <div style="display:flex">${coverDl(b)}<button class="iconbtn" data-ypre="${b.id}" title="${Object.keys(b.youtube?.overrides || {}).length ? 'Has its own text (not following your template). Click to see or reset' : 'Preview title, description and tags'}" style="${Object.keys(b.youtube?.overrides || {}).length ? 'color:var(--warn)' : ''}">${ic('notes')}</button><button class="iconbtn" data-unstage="${b.id}" title="Remove">${ic('x')}</button></div></div>`).join('')}
    </div>
    <div class="card" style="margin-bottom:8px">
      <div style="display:flex;gap:14px;align-items:flex-end;flex-wrap:wrap">
        <div class="field" style="margin:0"><label>When</label><div class="seg" id="ytWhen">${[['now', studio ? 'Prepare now' : 'Post now'], ['auto', 'Spread out'], ['custom', 'Pick a date']].map(([v, l]) => `<button data-when="${v}" class="${S.ytWhen === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        ${S.ytWhen === 'auto' ? `<div class="field" style="margin:0"><label>How often</label><select id="plPreset" style="width:160px">${PRESETS.map(([v, l]) => `<option value="${v}" ${S.plan.preset === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        ${S.plan.preset === 'custom' ? `<div class="field" style="margin:0"><label>Days</label><div class="daypick">${DAYS.map((d, i) => `<button data-pday="${i}" class="${S.plan.days.includes(i) ? 'on' : ''}">${d}</button>`).join('')}</div></div>` : ''}
        <div class="field" style="margin:0"><label>At</label><input type="time" class="input" id="plTime" value="${esc(S.plan.time)}" style="width:120px"></div>
        <div class="field" style="margin:0"><label>Starting</label><input type="date" class="input" id="plStart" value="${esc(S.plan.start)}" style="width:150px"></div>` : ''}
        ${S.ytWhen === 'custom' ? `<div class="field" style="margin:0"><label>Goes public on</label><input type="datetime-local" class="input" id="plAt" value="${esc(S.ytAt)}" style="width:210px"></div>` : ''}
        <div class="grow"></div>
        <button class="btn primary" id="ytGo" ${sel.length ? '' : 'disabled'}>${S.ytWhen === 'now' ? (studio ? `Prepare ${sel.length || ''} now` : `Post ${sel.length === 1 ? 'it' : sel.length || ''} now`) : `${studio ? 'Prepare' : 'Schedule'} ${sel.length} video${sel.length === 1 ? '' : 's'}`}</button>
      </div>
      <div id="plPrev" class="muted small" style="margin-top:12px">${!sel.length ? 'Select beats to see their dates.' : S.ytWhen === 'now' ? (studio ? 'The video and its text are made right away, with no date. Upload it in Studio whenever you want.' : `Uploads straight away and goes public as soon as YouTube finishes processing it.${sel.length > 1 ? ' Every selected beat goes up now.' : ''}`) : S.ytWhen === 'custom' ? (studio ? 'The files are saved with this date, so you set "Schedule" to it in Studio.' : 'Uploads now as private and YouTube makes it public at this exact time.') + (sel.length > 1 ? ' All selected beats get this time.' : '') : 'Working out dates…'}</div>
      ${needCovers > (ps.free || 0) ? `<p class="err" style="margin-bottom:0">${needCovers} beats need a picture, but only ${ps.free || 0} unused covers are left. Add more in <a href="#covers">Covers</a>, or the extras will use your fallback cover.</p>` : ''}
    </div>
    <p class="faint small">${studio ? 'Each video gets its own date. Milo Hub saves the files named in posting order, so you upload them in Studio and set each one to "Schedule" on its date.' : 'If YouTube\'s daily upload limit is reached, the rest upload automatically over the next days, well before their publish dates.'}</p>
    ` : ''}

    <h2 style="margin-top:28px">${studio ? 'Prepared & scheduled' : 'Queue & scheduled'} · ${active.length}</h2>
    ${active.length ? `<div class="list">${active.map(qRow).join('')}</div>` : '<p class="faint">Nothing in the queue.</p>'}
    ${done.length ? `<h2 style="margin-top:26px">Posted</h2><div class="list">${done.slice(0, 50).map(qRow).join('')}</div>` : ''}</div>`;

  const drop = $('#ytDrop');
  drop.onclick = () => $('#ytIn').click();
  const dropFiles = guard(async files => {
    if (!files?.length) return;
    const fd = new FormData(); for (const f of files) fd.append('files', f);
    toast(`Adding ${files.length} file${files.length > 1 ? 's' : ''}…`);
    const r = await api('/api/youtube/drop', { method: 'POST', body: fd });
    r.ids.forEach(id => S.ytSel.add(id));
    if (r.reposted?.length) toast(`${r.reposted.join(', ')} was already posted before, so it's back in "To schedule" to post again`);
    await load(); renderYouTube();
  });
  $('#ytIn').onchange = e => dropFiles(e.target.files);
  dnd(drop, dropFiles);
  $('#fromLib').onclick = () => formModal({ title: 'Add beats from your library', saveLabel: 'Add', values: { ids: [] },
    fields: [{ k: 'ids', label: 'Beats not posted yet', type: 'multi', options: S.beats.filter(b => (!b.youtube || b.youtube.status === 'none') && b.files.some(f => ['tagged', 'mp3', 'wav'].includes(f.role) && !f.missing)).map(b => ({ v: b.id, l: `${b.name}${b.artists.length ? ' · ' + b.artists.join(' x ') : ''}` })), emptyText: 'Every library beat is already posted or queued.' }],
    onSave: async o => { await api('/api/youtube/stage', { method: 'POST', body: { beatIds: o.ids, staged: true } }); o.ids.forEach(id => S.ytSel.add(id)); await load(); renderYouTube(); } });
  $('#pinSync') && ($('#pinSync').onclick = guard(async () => { toast('Syncing Pinterest…'); const r = await api('/api/pinterest/sync', { method: 'POST' }); const added = r.results.reduce((n, x) => n + (x.added || 0), 0); const err = r.results.find(x => x.error); toast(err ? err.error : `Added ${added} new picture${added === 1 ? '' : 's'}`, !!err); await load(); renderYouTube(); }));
  $('#ytChan') && ($('#ytChan').onchange = guard(async e => { S.yt = await api('/api/youtube/active', { method: 'POST', body: { id: e.target.value } }); toast(`Posting to ${S.yt.channel?.title}`); renderYouTube(); }));
  if (!staged.length) { bindQueue(); return; }
  $$('[data-ysel]').forEach(c => c.onchange = () => { c.checked ? S.ytSel.add(c.dataset.ysel) : S.ytSel.delete(c.dataset.ysel); renderYouTube(); });
  $$('[data-play]').forEach(b => b.onclick = () => togglePlay(b.dataset.play));
  $('#ytAll').onclick = () => { S.ytSel = S.ytSel.size === staged.length ? new Set() : new Set(staged.map(b => b.id)); renderYouTube(); };
  $$('[data-yname]').forEach(i => i.onchange = guard(async () => { await saveBeat(i.dataset.yname, { name: i.value }); }));
  $$('[data-ybpm]').forEach(i => i.onchange = guard(async () => { await saveBeat(i.dataset.ybpm, { bpm: i.value.replace(/[^\d.]/g, '') }); renderYouTube(); }));
  $$('[data-ykey]').forEach(i => i.onchange = guard(async () => { await saveBeat(i.dataset.ykey, { key: i.value.trim() }); renderYouTube(); }));
  $$('[data-bpmx]').forEach(x => x.onclick = guard(async () => { const b = beat(x.dataset.bpmx); if (!b.bpm) return; await saveBeat(b.id, { bpm: b.bpm >= 110 ? Math.round(b.bpm / 2) : Math.round(b.bpm * 2) }); renderYouTube(); }));
  $$('[data-detect]').forEach(x => x.onclick = guard(async () => { x.disabled = true; toast('Listening to the beat…'); const r = await api(`/api/beats/${x.dataset.detect}/analyze`, { method: 'POST', body: { force: true } }); toast(r.bpm || r.key ? `Detected ${r.bpm || '?'} BPM · ${r.key || '?'}` : 'Couldn\'t detect it. Type it in.'); await load(); renderYouTube(); }));
  $$('[data-yart]').forEach(i => i.onchange = guard(async () => { await saveBeat(i.dataset.yart, { artists: i.value.split(',').map(x => x.trim()).filter(Boolean) }); renderYouTube(); }));
  $$('[data-bss]').forEach(sl => sl.onchange = guard(async () => { await saveBeat(sl.dataset.bss, { beatstars: { status: sl.value, url: sl.value === 'linked' ? (beat(sl.dataset.bss).beatstars?.url || '') : '' } }); renderYouTube(); if (sl.value === 'linked') $(`[data-bsu="${sl.dataset.bss}"]`)?.focus(); }));
  $$('[data-bsu]').forEach(i => i.onchange = guard(async () => { await saveBeat(i.dataset.bsu, { beatstars: { status: 'linked', url: i.value.trim() } }); toast('Link saved'); }));
  const allBs = st => guard(async () => { for (const b of sel.length ? sel : staged) await saveBeat(b.id, { beatstars: { status: st, url: '' } }); renderYouTube(); });
  $('#bsAllStore').onclick = allBs('store'); $('#bsAllTodo').onclick = allBs('todo');
  $$('[data-ypre]').forEach(b => b.onclick = guard(async () => {
    const id = b.dataset.ypre, m = await api(`/api/youtube/preview/${id}`);
    const custom = m.custom || [];
    formModal({ title: 'What gets posted', saveLabel: 'Save changes for this beat', values: { title: m.title, description: m.description, tags: m.tags.join(', ') },
      fields: [{ k: 'title', label: `Title (${m.title.length}/100)${custom.includes('title') ? ' · edited for this beat' : ''}` }, { k: 'description', label: `Description${custom.includes('description') ? ' · edited for this beat' : ''}`, type: 'textarea', rows: 12 }, { k: 'tags', label: `Tags${custom.includes('tags') ? ' · edited for this beat' : ''}`, type: 'textarea', rows: 3 }],
      onSave: async o => { const r = await saveBeat(id, { youtubeOverrides: o }); const n = Object.keys(r?.youtube?.overrides || {}).length; toast(n ? 'Saved. Only what you changed is kept for this beat; the rest follows your template.' : 'Nothing changed. It follows your template.'); renderYouTube(); },
      onDelete: async () => { await saveBeat(id, { youtubeOverrides: {} }); toast('Back to your template'); renderYouTube(); } });
    const mo = $('#modal');
    $('[data-del]', mo).innerHTML = 'Reset to template';
    if (custom.length) { const p = document.createElement('p'); p.className = 'small'; p.style.cssText = 'color:var(--warn);margin:0 0 12px'; p.innerHTML = `This beat has its own ${custom.join(' and ')}, so edits to your template don't change ${custom.length > 1 ? 'them' : 'it'}. Click <b>Reset to template</b> to use your template again.`; const f = $('.field', mo); f.parentNode.insertBefore(p, f); }
  }));

  $$('[data-unstage]').forEach(b => b.onclick = guard(async () => { await api('/api/youtube/stage', { method: 'POST', body: { beatIds: [b.dataset.unstage], staged: false } }); await load(); renderYouTube(); }));
  $$('[data-when]').forEach(b => b.onclick = () => { S.ytWhen = b.dataset.when; renderYouTube(); });
  $('#plAt') && ($('#plAt').onchange = e => { S.ytAt = e.target.value; });
  $('#plPreset') && ($('#plPreset').onchange = e => { S.plan.preset = e.target.value; renderYouTube(); });
  $$('[data-pday]').forEach(b => b.onclick = () => { const d = +b.dataset.pday; S.plan.days = S.plan.days.includes(d) ? S.plan.days.filter(x => x !== d) : [...S.plan.days, d].sort(); renderYouTube(); });
  $('#plTime') && ($('#plTime').onchange = e => { S.plan.time = e.target.value; previewPlan(sel.length); });
  $('#plStart') && ($('#plStart').onchange = e => { S.plan.start = e.target.value; previewPlan(sel.length); });
  if (S.ytWhen === 'auto') previewPlan(sel.length);
  const go = mode => guard(async () => {
    if (!studio && !S.yt.connected && !confirm('YouTube isn\'t connected yet. Queue anyway? Uploads will fail until you connect it in Settings.')) return;
    const noArtist = sel.filter(b => !b.artists.length).length;
    if (noArtist && !confirm(`${noArtist} beat(s) have no type beat artist, so their titles will say "Type Beat". Continue?`)) return;
    if (!studio && mode === 'now' && !confirm(`Post ${sel.length} beat${sel.length > 1 ? 's' : ''} publicly right now on ${S.yt.channel?.title || 'YouTube'}?`)) return;
    if (mode === 'custom' && !S.ytAt) throw new Error('Pick a date and time first.');
    const r = await api('/api/youtube/schedule', { method: 'POST', body: { beatIds: sel.map(b => b.id), mode, plan: planFromUI(), publishAt: mode === 'custom' ? new Date(S.ytAt).toISOString() : undefined } });
    toast(studio ? `Preparing ${sel.length} video${sel.length > 1 ? 's' : ''}. They'll appear below when ready` : mode === 'now' ? 'Uploading now. Watch it in the queue below.' : `Scheduled ${sel.length}. Uploads start in the background.`);
    if (r.noCover) toast(`${r.noCover} beat(s) got your fallback cover because the pool ran out`, true);
    S.ytSel.clear(); await load(); renderYouTube();
  });
  $('#ytGo').onclick = () => go(S.ytWhen)();
  bindQueue();
}
async function studioModal(id) {
  const b = beat(id), y = b.youtube;
  const m = await api(`/api/youtube/preview/${id}`).catch(() => ({ title: y.title || b.name, description: '', tags: [] }));
  const when = y.publishAt ? new Date(y.publishAt) : null;
  const row = (k, v, mono) => `<div class="copyrow"><span class="k">${k}</span><span class="v" style="${mono ? 'max-height:140px;overflow:auto;font-size:12.5px' : ''}">${esc(v)}</span><button class="btn small" data-c="${esc(v)}">Copy</button></div>`;
  openModal(`<button class="iconbtn close" data-close>${ic('x')}</button>
    <div style="display:flex;gap:14px;align-items:center;margin-bottom:16px"><img src="${cover(b)}" style="width:150px;aspect-ratio:16/9;object-fit:cover;border-radius:8px">
      <div><h1 style="font-size:19px">${esc(b.name)}</h1><div class="muted">${when ? 'Schedule for <b style="color:var(--text)">' + when.toLocaleString(undefined, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) + '</b>' : 'Post right away (Public)'}</div></div></div>
    <ol class="steps" style="margin-bottom:16px">
      <li>Open <a href="https://studio.youtube.com" target="_blank">YouTube Studio</a> → <b>Create</b> → <b>Upload videos</b>, then drag in the video (use <a href="#" id="smFind">Show in Finder</a>).</li>
      <li>Paste the title, description and tags below. Tags are under <b>Show more</b>. Add the thumbnail image from the same folder.</li>
      <li>Under <b>Visibility</b>, pick ${when ? '<b>Schedule</b> and set the date and time above' : '<b>Public</b>'}, then click ${when ? 'Schedule' : 'Publish'}.</li>
    </ol>
    ${row('Title', m.title)}${row('Description', m.description, true)}${row('Tags', (m.tags || []).join(', '), true)}
    <div class="field" style="margin-top:14px"><label>Video link (optional, lets Milo Hub update the description later)</label><input class="input" id="smUrl" placeholder="https://youtu.be/…"></div>
    <div class="actions"><span class="faint small">Marking it uploaded deletes the prepared video file to save space.</span><div class="grow"></div><button class="btn" data-close>Later</button><button class="btn primary" id="smDone">Mark as uploaded</button></div>`, true);
  $$('[data-close]', $('#modal')).forEach(x => x.onclick = closeModal);
  $$('[data-c]', $('#modal')).forEach(x => x.onclick = () => copy(x.dataset.c));
  $('#smFind').onclick = guard(async e => { e.preventDefault(); await api(`/api/youtube/reveal/${id}`, { method: 'POST' }); });
  $('#smDone').onclick = guard(async () => { await api(`/api/youtube/studio-done/${id}`, { method: 'POST', body: { url: $('#smUrl').value } }); closeModal(); toast(when ? 'Marked as scheduled' : 'Marked as posted'); await load(); renderYouTube(); });
}
async function previewPlan(n) {
  const el = $('#plPrev'); if (!el || !n) return;
  const dates = await api('/api/youtube/plan-preview', { method: 'POST', body: { count: n, plan: planFromUI() } }).catch(() => []);
  if (!dates.length) { el.textContent = 'Pick at least one day.'; return; }
  const f = d => new Date(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  el.innerHTML = `${n} video${n > 1 ? 's' : ''} from <b style="color:var(--text)">${f(dates[0])}</b> to <b style="color:var(--text)">${f(dates[dates.length - 1])}</b> at ${esc(S.plan.time)}
    <div class="chips" style="margin-top:8px">${dates.slice(0, 8).map(d => `<span class="tag">${f(d)}</span>`).join('')}${dates.length > 8 ? `<span class="tag">+${dates.length - 8} more</span>` : ''}</div>`;
}
function bindQueue() {
  $$('[data-ymode]').forEach(b => b.onclick = guard(async () => {
    const m = b.dataset.ymode; if ((S.settings.ytMode || 'studio') === m || (m === 'studio' && S.settings.ytMode !== 'api')) return;
    if (m === 'api' && !confirm('Only switch once Google has approved your API audit. Otherwise every upload gets locked as private for good. Has Google approved it?')) return;
    S.settings = await api('/api/settings', { method: 'PUT', body: { ytMode: m } }); renderYouTube();
  }));
  $('#openReady') && ($('#openReady').onclick = guard(() => api('/api/youtube/open-folder', { method: 'POST' })));
  $$('[data-studio]').forEach(b => b.onclick = () => studioModal(b.dataset.studio));
  $$('[data-yfind]').forEach(b => b.onclick = guard(() => api(`/api/youtube/reveal/${b.dataset.yfind}`, { method: 'POST' })));
  $$('[data-retry]').forEach(b => b.onclick = guard(async () => { await api(`/api/youtube/retry/${b.dataset.retry}`, { method: 'POST' }); await load(); renderYouTube(); }));
  const saveLink = guard(async id => {
    const url = $(`[data-bslink="${id}"]`).value.trim();
    if (!/^https?:\/\//.test(url)) throw new Error('Paste the full BeatStars link (https://…)');
    const r = await saveBeat(id, { beatstars: { status: 'linked', url } });
    toast(r.ytUpdated ? 'Linked. The YouTube description now points to it.' : r.ytError ? `Linked, but YouTube didn't update: ${r.ytError}` : 'Linked. The video will use this link.', !!r.ytError);
    await load(); renderYouTube();
  });
  $$('[data-bslsave]').forEach(b => b.onclick = () => saveLink(b.dataset.bslsave));
  $$('[data-bslink]').forEach(i => i.onkeydown = e => { if (e.key === 'Enter') saveLink(i.dataset.bslink); });
  $$('[data-ytext]').forEach(b => b.onclick = guard(async () => {
    const id = b.dataset.ytext, m = await api(`/api/youtube/preview/${id}`);
    if (!confirm(`Replace this video's title, description and tags on YouTube with:\n\n${m.title}\n\n${m.description.slice(0, 300)}…`)) return;
    b.disabled = true; await api(`/api/youtube/update-desc/${id}`, { method: 'POST', body: { full: true } }); toast('Updated on YouTube'); await load(); renderYouTube();
  }));
  $$('[data-repost]').forEach(b => b.onclick = guard(async () => { await api(`/api/youtube/repost/${b.dataset.repost}`, { method: 'POST' }); S.ytSel.add(b.dataset.repost); await load(); renderYouTube(); }));
  $$('[data-forget]').forEach(b => b.onclick = guard(async () => { await api(`/api/youtube/forget/${b.dataset.forget}`, { method: 'POST' }); await load(); renderYouTube(); }));
  $$('[data-unq]').forEach(b => b.onclick = guard(async () => { await api(`/api/youtube/unqueue/${b.dataset.unq}`, { method: 'POST' }); await load(); renderYouTube(); }));
}
function qRow(b) {
  const y = b.youtube;
  const label = { prepared: 'Ready for Studio', queued: y.waitUntil && new Date(y.waitUntil) > new Date() ? 'Waiting for YouTube limit' : 'Waiting', rendering: `Making video ${y.progress || 0}%`, uploading: `Uploading ${y.progress || 0}%`, scheduled: 'Scheduled', published: 'Live', deleted: 'Deleted on YouTube', 'uploaded-private': 'Uploaded (private)', error: 'Failed' }[y.status] || y.status;
  const cls = y.status === 'published' ? 'posted' : y.status === 'scheduled' ? 'scheduled' : y.status === 'error' ? 'err' : y.status === 'prepared' ? 'finished' : '';
  return `<div class="li" style="cursor:default"><div class="cov" style="background-image:url('${cover(b)}')"></div>
    <div class="nm" style="flex:1"><b>${esc(y.title || b.name)}</b><small>${esc(artistsLabel(b))}${y.channelTitle && (S.yt?.channels || []).length > 1 ? ` · ${esc(y.channelTitle)}` : ''}</small>${y.error ? `<div class="err">${esc(y.error)}</div>` : ''}${b.beatstars?.status === 'todo' && ['scheduled', 'published', 'uploaded-private', 'prepared', 'queued', 'rendering', 'uploading'].includes(y.status) ? `<div style="display:flex;gap:6px;align-items:center;margin-top:6px"><span class="small" style="color:var(--warn);white-space:nowrap">● Not on BeatStars</span><input class="input" data-bslink="${b.id}" placeholder="Paste the BeatStars link once it's up" style="height:28px;font-size:12px;max-width:320px"><button class="btn small" data-bslsave="${b.id}">Save</button></div>` : ''}${y.status === 'deleted' && !b.files.length ? '<div class="faint small">To post it again, drop the file above.</div>' : y.note ? `<div class="faint small">${esc(y.note)}</div>` : ''}
    ${['rendering', 'uploading'].includes(y.status) ? `<div class="bar"><i style="width:${y.progress || 0}%"></i></div>` : ''}</div>
    <span class="st ${cls}" style="width:140px">${esc(label)}</span>
    <span class="when" style="width:150px">${y.publishAt ? fmtDate(y.publishAt) : y.publishNow ? 'Right away' : y.uploadedAt ? fmtDate(y.uploadedAt) : ''}</span>
    <div style="display:flex;gap:6px;width:${y.status === 'prepared' ? 260 : 170}px;justify-content:flex-end">${b.cover ? coverDl(b) : ''}${y.status === 'prepared' ? `<button class="btn small" data-yfind="${b.id}">${ic('folder')}</button><button class="btn small primary" data-studio="${b.id}">Upload</button>` : ''}${y.url ? `<a class="btn small" href="${esc(y.url)}" target="_blank">Open</a>` : ''}
      ${y.status === 'error' ? `<button class="btn small" data-retry="${b.id}">Retry</button>` : ''}
      ${['scheduled', 'published', 'uploaded-private'].includes(y.status) && y.videoId ? `<button class="btn small" data-ytext="${b.id}" title="Send the current title, description and tags (from your template) to this YouTube video">Update text</button>` : ''}
      ${y.status === 'deleted' && b.files.length ? `<button class="btn small" data-repost="${b.id}">Post again</button>` : ''}
      ${['published', 'deleted', 'uploaded-private'].includes(y.status) ? `<button class="btn small" data-forget="${b.id}" title="${y.status === 'deleted' ? 'Remove from this list' : 'Remove from this list (the video stays on YouTube)'}">${ic('x')}</button>` : ''}
      ${['queued', 'error', 'prepared'].includes(y.status) ? `<button class="btn small" data-unq="${b.id}" title="Take out of the queue">${ic('x')}</button>` : ''}</div></div>`;
}
async function renderPreview(id) {
  const b = beat(id);
  const m = await api(`/api/youtube/preview/${id}`).catch(e => ({ error: e.message }));
  const el = $('#ytPreview');
  if (!el || [...S.ytSel][0] !== id) return;
  el.innerHTML = `<div class="card"><h2>Preview · ${esc(b.name)}</h2>
    <div style="display:flex;gap:14px;align-items:flex-start;margin-bottom:14px"><img src="${cover(b)}" style="width:168px;aspect-ratio:16/9;object-fit:cover;border-radius:8px;background:#111">
    <div><b style="font-weight:600">${esc(m.title)}</b><div class="faint small" style="margin-top:4px">${m.title?.length || 0}/100 characters</div>
    ${b.cover ? '' : '<div class="faint small" style="margin-top:6px">The picture will come from your cover pool when it\'s scheduled.</div>'}</div></div>
    <div class="field"><label>Title (this beat only)</label><input class="input" id="ovT" value="${esc(m.title)}"></div>
    <div class="field"><label>Description</label><textarea id="ovD" rows="9" class="mono">${esc(m.description)}</textarea></div>
    <div class="field"><label>Tags</label><textarea id="ovG" rows="3" class="mono">${esc((m.tags || []).join(', '))}</textarea></div>
    <div style="display:flex;gap:8px"><button class="btn small" id="ovSave">Save for this beat</button><button class="btn small ghost" id="ovReset">Reset to template</button></div>
    ${S.settings.beatstarsUrl ? '' : '<p class="err" style="margin-top:10px">Add your BeatStars link in Settings so it shows up in descriptions.</p>'}</div>`;
  $('#ovSave').onclick = guard(async () => { await saveBeat(id, { youtubeOverrides: { title: $('#ovT').value, description: $('#ovD').value, tags: $('#ovG').value } }); toast('Saved for this beat'); });
  $('#ovReset').onclick = guard(async () => { await saveBeat(id, { youtubeOverrides: {} }); renderPreview(id); });
}

// ---------- beatstars ----------
function renderBeatStars() {
  const todo = S.beats.filter(b => b.beatstars?.status === 'todo' || (!b.beatstars?.listed && !b.beatstars?.status && b.source !== 'drop' && b.status !== 'idea' && b.files.length));
  const listed = S.beats.filter(b => b.beatstars?.listed);
  const noArt = S.beats.filter(b => b.beatstars?.status === 'todo' && !b.beatstars?.export?.art).length;
  if (!S.bsSel || !beat(S.bsSel)) S.bsSel = todo[0]?.id || listed[0]?.id || null;
  const b = S.bsSel && beat(S.bsSel);
  const li = (x, right) => `<div class="li ${x.id === S.bsSel ? 'sel' : ''}" data-bs="${x.id}"><div class="cov" style="background-image:url('${cover(x)}')"></div><div class="nm" style="flex:1"><b>${esc(x.name)}</b><small>${esc(artistsLabel(x))}</small></div>${right}</div>`;
  $('#main').innerHTML = `<div class="wrap">
    <div class="head"><h1>BeatStars</h1><div class="grow"></div>
      ${noArt ? `<button class="btn" id="bsExpAll">Save artwork for ${noArt} beat${noArt > 1 ? 's' : ''}</button>` : ''}
      <button class="btn" id="bsFolder">${ic('folder')}For BeatStars folder</button>
      <a class="btn" href="https://www.beatstars.com/studio" target="_blank">Open BeatStars Studio ${ic('ext')}</a></div>
    <p class="sub">Beats marked "Not on BeatStars yet" land here. When their video is made, a square artwork named after the beat (plus the audio, without using extra space) is saved in <b>For BeatStars</b>. Upload them, paste each link, and Milo Hub updates the YouTube description and clears them from the folder.</p>
    <div style="display:grid;grid-template-columns:320px 1fr;gap:20px">
      <div>
        <h2>To upload · ${todo.length}</h2>
        ${todo.length ? `<div class="list">${todo.map(x => li(x, checkScore(x))).join('')}</div>` : '<div class="empty" style="padding:30px">All caught up</div>'}
        ${listed.length ? `<h2 style="margin-top:24px">Listed · ${listed.length}</h2><div class="list">${listed.map(x => li(x, '<span class="mk on">✓</span>')).join('')}</div>` : ''}
      </div>
      <div>${b ? bsPanel(b) : '<div class="card muted">Pick a beat on the left.</div>'}</div>
    </div></div>`;
  $$('[data-bs]').forEach(el => el.onclick = () => { S.bsSel = el.dataset.bs; renderBeatStars(); });
  $('#bsFolder').onclick = guard(() => api('/api/beatstars/open-folder', { method: 'POST' }));
  $('#bsExpAll') && ($('#bsExpAll').onclick = guard(async () => { $('#bsExpAll').disabled = true; toast(`Saving ${noArt} artwork${noArt > 1 ? 's' : ''}…`); const r = await api('/api/beatstars/export-all', { method: 'POST' }); toast(`Saved ${r.exported} to For BeatStars`); await load(); renderBeatStars(); }));
  if (!b) return;
  $('#bsArt') && ($('#bsArt').onclick = guard(async () => { await api(`/api/beatstars/export/${b.id}`, { method: 'POST' }); toast('Saved to For BeatStars'); await load(); renderBeatStars(); }));
  $$('[data-copy]').forEach(el => el.onclick = () => copy(el.dataset.copy));
  $$('[data-reveal]').forEach(el => el.onclick = guard(() => api('/api/reveal', { method: 'POST', body: { beatId: b.id, fileId: el.dataset.reveal } })));
  $('#bsEdit').onclick = () => openBeat(b.id);
  $('#bsSave').onclick = guard(async () => {
    const url = $('#bsUrl').value.trim();
    await saveBeat(b.id, { beatstars: { url, status: url ? 'linked' : 'store', listedAt: b.beatstars?.listedAt || new Date().toISOString() } });
    const r = S.beats.find(x => x.id === b.id) || {};
    toast(r.ytUpdated ? 'On BeatStars. The YouTube description now links to it.' : r.ytError ? `Saved, but YouTube didn't update: ${r.ytError}` : (b.beatstars?.listed ? 'Saved' : 'Marked as on BeatStars'), !!r.ytError);
    await load(); renderBeatStars();
  });
  if (b.beatstars?.listed) $('#bsUnlist').onclick = guard(async () => { await saveBeat(b.id, { beatstars: { status: 'todo', url: '' } }); await load(); renderBeatStars(); });
}
function checkScore(b) {
  const have = ['tagged', 'mp3', 'wav', 'stems'].filter(r => b.files.some(f => f.role === r)).length;
  return `<span class="mk ${have === 4 ? 'on' : 'wait'}" title="Files ready">${have}/4</span>`;
}
function bsPanel(b) {
  const s = S.settings;
  const tags = [...new Set([...(b.artists || []).flatMap(a => a.split(/\s+(?:x|&|and|ft\.?|feat\.?)\s+|,|\//i)).map(a => a.trim()).filter(Boolean).map(a => `${a} type beat`), 'rnb type beat', b.genre, b.mood, ...(b.tags || [])].filter(Boolean))].slice(0, 12);
  const desc = [[b.artists?.length ? b.artists.join(' x ') + ' type beat' : '', [b.genre, b.mood].filter(Boolean).join(', '), b.bpm ? `${b.bpm} BPM` : '', b.key].filter(Boolean).join(' · '), s.producerCredit || ''].filter(Boolean).join('\n');
  const fileRow = (role, label, hint) => {
    const f = b.files.find(x => x.role === role);
    return `<div class="check"><span class="${f ? 'ok' : 'no'}">${f ? '●' : '○'}</span><span style="width:130px">${label}</span>
      ${f ? `<span class="ell muted" style="flex:1">${esc(f.filename)}</span><button class="btn small" data-reveal="${f.id}">${ic('folder')}Finder</button>` : `<span class="faint" style="flex:1">${hint}</span>`}</div>`;
  };
  const row = (k, v) => `<div class="copyrow"><span class="k">${k}</span><span class="v">${esc(v || '—')}</span>${v ? `<button class="btn small" data-copy="${esc(v)}">Copy</button>` : '<span></span>'}</div>`;
  return `<div class="card">
    <div style="display:flex;gap:16px;align-items:center;margin-bottom:16px"><img src="${cover(b)}" style="width:72px;height:72px;object-fit:cover;border-radius:9px">
      <div style="flex:1"><h1 style="font-size:19px">${esc(b.name)}</h1><div class="muted">${esc(artistsLabel(b))}</div></div>
      <button class="btn small" id="bsEdit">Edit beat</button></div>
    <h2>1 · Files</h2>
    ${fileRow('tagged', 'Tagged MP3', 'The preview buyers hear. Add it in the beat editor')}
    ${fileRow('mp3', 'Untagged MP3', 'For MP3 leases')}
    ${fileRow('wav', 'WAV', 'For WAV leases')}
    ${fileRow('stems', 'Stems', 'Zip of track-outs for premium leases')}
    <div class="check"><span class="${b.beatstars?.export?.art ? 'ok' : 'no'}">${b.beatstars?.export?.art ? '●' : '○'}</span><span style="width:130px">Artwork</span><span class="ell muted" style="flex:1">${b.beatstars?.export?.art ? esc(b.beatstars.export.art.split('/').pop()) + ' · 1500×1500' : 'Square, same look as the YouTube picture'}</span><button class="btn small" id="bsArt">${b.beatstars?.export?.art ? 'Make again' : 'Save to For BeatStars'}</button></div>
    <h2 style="margin-top:20px">2 · Details</h2>
    ${row('Title', b.name)}${row('BPM', b.bpm ? String(b.bpm) : '')}${row('Key', b.key)}${row('Genre', b.genre)}${row('Mood', b.mood)}${row('Tags', tags.join(', '))}${row('Description', desc)}
    <p class="faint small">BeatStars limits how many tags you can add. Use the first few, with artist tags first.</p>
    <h2 style="margin-top:20px">3 · After it's live</h2>
    <div style="display:flex;gap:8px"><input class="input" id="bsUrl" placeholder="Paste the BeatStars track link" value="${esc(b.beatstars?.url || '')}">
      <button class="btn primary" id="bsSave">${b.beatstars?.listed ? 'Save' : 'Mark as on BeatStars'}</button>
      ${b.beatstars?.listed ? '<button class="btn" id="bsUnlist">Unlist</button>' : ''}</div>
  </div>`;
}

// ---------- covers ----------
function renderCovers() {
  const ps = S.poolStats || {};
  const pf = S.covFilter || 'all';
  const items = S.pool.filter(p => pf === 'all' || (pf === 'free' ? !p.usedBy : !!p.usedBy));
  const artists = Object.entries(ps.byArtist || {});
  $('#main').innerHTML = `<div class="wrap">
    <div class="head"><h1>Covers</h1><div class="grow"></div></div>
    <p class="sub">Your cover pool. Each beat you post gets its own picture from here, and a picture is never used twice. Tag pictures with an artist and they'll go to that artist's type beats first.</p>
    <div class="stats" style="grid-template-columns:repeat(3,1fr)"><div class="stat"><b>${ps.free || 0}</b><span>unused pictures</span></div><div class="stat"><b>${(ps.total || 0) - (ps.free || 0)}</b><span>used</span></div><div class="stat"><b>${ps.untaggedFree || 0}</b><span>unused, for any artist</span></div></div>
    ${artists.length ? `<div class="chips" style="margin-bottom:16px">${artists.map(([a, n]) => `<span class="tag">${esc(a)} · ${n} left</span>`).join('')}</div>` : ''}
    <div class="card" style="margin-bottom:16px" id="tplCard"></div>
    <div class="card" style="margin-bottom:16px">
      <h2>Pinterest boards</h2>
      <p class="muted small" style="margin-top:-4px">Link a public board and its pictures are pulled into your pool automatically. Milo Hub checks for new pins every few hours. Pinterest's feed only includes a board's most recent pins, so save new ones to the board regularly.</p>
      ${(S.settings.pinterestBoards || []).map(b => `<div class="li" style="cursor:default;border:1px solid var(--line);border-radius:8px;margin-bottom:6px">${ic('covers')}<div class="nm" style="flex:1"><b>${esc(b.url.replace(/^https?:\/\/(www\.)?/, ''))}</b><small>${b.artist ? 'For ' + esc(b.artist) + ' type beats' : 'Any artist'}${b.lastSync ? ' · synced ' + fmtDate(b.lastSync) : ''}</small>${b.error ? `<div class="err">${esc(b.error)}</div>` : ''}</div><button class="iconbtn" data-unpin="${esc(b.url)}">${ic('x')}</button></div>`).join('')}
      <div style="display:flex;gap:8px;margin-top:8px"><input class="input" id="pinUrl" placeholder="https://www.pinterest.com/yourname/type-beat-covers/"><input class="input" id="pinArtist" placeholder="For artist (optional)" style="max-width:200px"><button class="btn primary" id="pinAdd">Link board</button>
      ${(S.settings.pinterestBoards || []).length ? `<button class="btn" id="pinSync2">Sync now</button>` : ''}</div>
      <p class="faint small" style="margin-bottom:0">Pins are usually other people's photos. For monetized videos, boards of images you have rights to (your own shots, AI art, Unsplash) are the safest choice.</p>
    </div>
    <div class="card" style="margin-bottom:20px">
      <div style="display:flex;gap:10px;align-items:center;margin-bottom:12px"><span class="muted">Tag new pictures for an artist (optional)</span><input class="input" id="poolArtist" placeholder="e.g. Brent Faiyaz. Leave empty for any artist" style="max-width:320px"></div>
      <div class="drop" id="poolDrop" style="padding:30px">${ic('upload')}<br>Drop pictures here, or click to choose (you can add lots at once)<input type="file" multiple accept="image/*" hidden id="poolIn"></div>
    </div>
    <div class="head" style="margin-bottom:12px"><div class="seg">${['all', 'free', 'used'].map(k => `<button data-pf="${k}" class="${pf === k ? 'on' : ''}">${{ all: 'All', free: 'Unused', used: 'Used' }[k]}</button>`).join('')}</div></div>
    ${items.length ? `<div class="pool">${items.map(p => { const ub = p.usedBy && beat(p.usedBy); return `
      <div class="pimg"><div class="ph" style="background-image:url('/api/pool/img/${p.id}')">${ub ? `<span class="tag used" style="background:#000">${esc(ub.name)}</span>` : ''}</div>
      <div class="pb"><input class="input" data-part="${p.id}" value="${esc(p.artist || '')}" placeholder="Any artist">
      ${p.usedBy ? `<button class="iconbtn" title="Free this picture (removes it from the beat)" data-pfree="${p.id}">${ic('shuffle')}</button>` : `<button class="iconbtn" title="Delete" data-pdel="${p.id}">${ic('trash')}</button>`}</div></div>`; }).join('')}</div>` :
      '<div class="empty"><b>No pictures yet</b>Add a batch of images, like Pinterest finds, your own photos or AI art, so every video gets a unique cover.</div>'}</div>`;
  const up = guard(async files => {
    if (!files?.length) return;
    const fd = new FormData(); for (const f of files) fd.append('images', f);
    fd.append('artist', $('#poolArtist').value);
    const r = await api('/api/pool', { method: 'POST', body: fd });
    toast(`Added ${r.added} picture${r.added === 1 ? '' : 's'}`); await load(); renderCovers();
  });
  renderTemplateCard();
  $('#pinAdd').onclick = guard(async () => {
    const url = $('#pinUrl').value.trim(); if (!url) return toast('Paste a board link', true);
    $('#pinAdd').disabled = true; $('#pinAdd').textContent = 'Syncing…';
    try { const r = await api('/api/pinterest/boards', { method: 'POST', body: { url, artist: $('#pinArtist').value } }); const x = r.results.find(z => z.url === url) || {}; toast(x.error ? x.error : `Board linked. ${x.added || 0} pictures added`, !!x.error); }
    finally { await load(); renderCovers(); }
  });
  $('#pinSync2') && ($('#pinSync2').onclick = guard(async () => { toast('Syncing…'); const r = await api('/api/pinterest/sync', { method: 'POST' }); const err = r.results.find(x => x.error); toast(err ? err.error : `Added ${r.results.reduce((n, x) => n + (x.added || 0), 0)} new pictures`, !!err); await load(); renderCovers(); }));
  $$('[data-unpin]').forEach(b => b.onclick = guard(async () => { S.settings = await api('/api/pinterest/remove', { method: 'POST', body: { url: b.dataset.unpin } }); renderCovers(); }));
  $('#poolDrop').onclick = () => $('#poolIn').click();
  $('#poolIn').onchange = e => up(e.target.files);
  dnd($('#poolDrop'), up);
  $$('[data-pf]').forEach(b => b.onclick = () => { S.covFilter = b.dataset.pf; renderCovers(); });
  $$('[data-part]').forEach(i => i.onchange = guard(async () => { await api(`/api/pool/${i.dataset.part}`, { method: 'PATCH', body: { artist: i.value } }); await load(); toast('Saved'); }));
  $$('[data-pdel]').forEach(b => b.onclick = guard(async () => { if (!confirm('Delete this picture?')) return; await api(`/api/pool/${b.dataset.pdel}`, { method: 'DELETE' }); await load(); renderCovers(); }));
  $$('[data-pfree]').forEach(b => b.onclick = guard(async () => { if (!confirm('Free this picture? The beat goes back to having no cover, and this picture can be used again.')) return; await api(`/api/pool/${b.dataset.pfree}/free`, { method: 'POST' }); await load(); renderCovers(); }));
}

// ---------- cover template ----------
const TPL_DEF = { enabled: true, layout: 'bars', shape: 'square', grade: 'none', grain: true, grainAmount: 'medium', radius: 36, vignette: false, showArtist: false, showName: false, showCredit: false, textPosition: 'left', creditText: '' };
function renderTemplateCard() {
  const el = $('#tplCard'); if (!el) return;
  const saved = S.settings.coverTemplate || {};
  const t = { ...TPL_DEF, ...('radius' in saved ? saved : {}) };
  const samples = [['Brent Faiyaz', 'Lowkey'], ['SZA', 'Velvet Night'], ['Daniel Caesar', 'Sunday']];
  const pics = S.pool.filter(p => !p.usedBy).slice(0, 3);
  const opt = (k, list, label) => `<div class="field" style="margin:0"><label>${label}</label><select data-tk="${k}" style="width:auto">${list.map(([v, l]) => `<option value="${v}" ${String(t[k]) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
  const chk = (k, l) => `<label style="display:flex;gap:7px;align-items:center;cursor:pointer;white-space:nowrap"><input type="checkbox" data-tc="${k}" ${t[k] ? 'checked' : ''}>${l}</label>`;
  const textOn = t.showArtist || t.showName || t.showCredit;
  el.innerHTML = `<div class="head" style="margin-bottom:10px"><h2 style="margin:0">Thumbnail style</h2><div class="grow"></div>${chk('enabled', 'Apply to every video')}</div>
    <p class="muted small" style="margin-top:0">Applied automatically to every picture when a video is made. Your look: a square crop between black bars, rounded corners and film grain.</p>
    <div style="display:flex;gap:14px;flex-wrap:wrap;align-items:flex-end;margin-bottom:14px;${t.enabled ? '' : 'opacity:.45;pointer-events:none'}">
      ${opt('layout', [['bars', 'Black bars'], ['frame', 'Blurred background'], ['crop', 'Fill (crop)'], ['auto', 'Auto']], 'Format')}
      ${t.layout === 'bars' ? opt('shape', [['square', 'Square'], ['original', 'Original shape']], 'Picture') : ''}
      <div class="field" style="margin:0"><label>Corners · <span id="radV">${t.radius}px</span></label><input type="range" min="0" max="90" step="2" value="${t.radius}" data-tr="radius" style="width:150px"></div>
      ${opt('grainAmount', [['off', 'Off'], ['light', 'Light'], ['medium', 'Medium'], ['heavy', 'Heavy']].map(([v, l]) => [v, l]), 'Film grain').replace(`value="off" `, `value="off" ${t.grain ? '' : 'selected'} `).replace(`value="${t.grainAmount}" selected`, t.grain ? `value="${t.grainAmount}" selected` : `value="${t.grainAmount}"`)}
      ${opt('grade', [['none', 'Original'], ['warm', 'Warm film'], ['cool', 'Cool night'], ['mono', 'Black & white']], 'Colour')}
      <details style="margin-left:auto"><summary class="muted small" style="cursor:pointer">Text on cover ${textOn ? '(on)' : '(off)'}</summary>
        <div style="display:flex;gap:12px;margin-top:8px;flex-wrap:wrap">${chk('showArtist', 'Artist')}${chk('showName', 'Beat name')}${chk('showCredit', 'Credit')}</div></details>
    </div>
    <div class="pool" id="tplPrev" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">${(pics.length ? pics : [null]).map((p, i) => `<div class="pimg"><div class="ph" style="background-image:url('/api/template/preview?${new URLSearchParams({ poolId: p?.id || '', artist: samples[i][0], name: samples[i][1], v: Date.now() })}')"></div></div>`).join('')}</div>
    ${pics.length ? '' : '<p class="faint small">Add pictures below to preview the style on your own covers.</p>'}`;
  const save = guard(async patch => { S.settings = await api('/api/settings', { method: 'PUT', body: { coverTemplate: { ...t, ...patch } } }); renderTemplateCard(); });
  $$('[data-tk]', el).forEach(x => x.onchange = () => x.dataset.tk === 'grainAmount' ? save(x.value === 'off' ? { grain: false } : { grain: true, grainAmount: x.value }) : save({ [x.dataset.tk]: x.value }));
  $$('[data-tc]', el).forEach(x => x.onchange = () => save({ [x.dataset.tc]: x.checked }));
  $$('[data-tr]', el).forEach(x => { x.oninput = () => { $('#radV').textContent = x.value + 'px'; }; x.onchange = () => save({ radius: Number(x.value) }); });
}

// ---------- settings ----------
async function renderIgCard() {
  const el = $('#igCard'); if (!el) return;
  const r = await api('/api/instagram').catch(() => ({ accounts: [] }));
  el.innerHTML = `<h2>Instagram</h2>
    ${r.accounts.length ? `<div class="list" style="margin-bottom:12px">${r.accounts.map(a => `<div class="li" style="cursor:default">${a.pic ? `<img src="${esc(a.pic)}" class="avatar" style="width:30px;height:30px;object-fit:cover;padding:0">` : '<span class="avatar">IG</span>'}
      <div class="nm" style="flex:1"><b>@${esc(a.username)}</b><small>${a.error ? `<span class="err">${esc(a.error)}</span>` : (a.expiresAt ? `Connected · renews itself (key good until ${fmtDay(ymd(a.expiresAt))})` : 'Connected')}</small></div>
      <a class="btn small" href="#analytics">Analytics</a><button class="iconbtn" data-igdel="${a.id}" title="Disconnect">${ic('x')}</button></div>`).join('')}</div>` : ''}
    <details ${r.accounts.length ? '' : 'open'}><summary class="muted" style="cursor:pointer;margin-bottom:10px">${r.accounts.length ? 'Add another account' : 'How to connect (about 10 minutes, once)'}</summary>
    <ol class="steps">
      <li>In the Instagram app: Settings → <b>Account type and tools</b> → switch to a <b>Creator</b> (or Business) account. It's free and you can switch back.</li>
      <li>Go to <a href="https://developers.facebook.com/apps" target="_blank">developers.facebook.com/apps</a>, log in with Facebook, and click <b>Create app</b>. Choose the use case that manages messaging & content on Instagram, app type <b>Business</b>. Name it "Milo Hub".</li>
      <li>In the app: <b>Instagram → API setup with Instagram business login</b>. Under "Generate access tokens", click <b>Add account</b> and log in to the Instagram account.</li>
      <li>Click <b>Generate token</b> next to the account. Tick every permission, including <b>instagram_content_publish</b> (posting), <b>instagram_manage_comments</b> (first comment), and for photo posts <b>pages_manage_posts</b> + <b>pages_read_engagement</b>. Copy the long token.</li>
      <li>Paste it here.</li>
    </ol>
    <div style="display:flex;gap:8px"><input class="input" id="igTok" placeholder="Paste the access token" autocomplete="off"><input class="input" id="igId" placeholder="Account ID (e.g. 17841…)" style="max-width:230px" autocomplete="off"><button class="btn primary" id="igAdd">Connect</button></div>
    <p class="faint small" style="margin:6px 0 0">Account ID: the number shown under your account name in the Meta app, next to "Generate token". Needed for tokens that start with EAA.</p>
    <p class="faint small" style="margin-bottom:0">The key stays on this Mac. Milo Hub reads your profile, posts and insights, and only posts the videos you schedule on the Instagram page.</p></details>`;
  $('#igAdd').onclick = guard(async () => { $('#igAdd').disabled = true; try { const a = await api('/api/instagram/token', { method: 'POST', body: { token: $('#igTok').value, igId: $('#igId').value } }); toast(`Connected @${a.username}. Loading your posts…`); S.igData = null; renderIgCard(); } finally { if ($('#igAdd')) $('#igAdd').disabled = false; } });
  $$('[data-igdel]').forEach(b => b.onclick = guard(async () => { if (!confirm('Disconnect this Instagram account from Milo Hub?')) return; await api(`/api/instagram/${b.dataset.igdel}`, { method: 'DELETE' }); S.igData = null; renderIgCard(); }));
}
async function renderSettings() {
  S.yt = await api('/api/youtube/status').catch(() => ({}));
  const s = S.settings, yt = S.yt;
  const sch = s.schedule || { days: [], time: '18:00' };
  $('#main').innerHTML = `<div class="wrap">
    <div class="head"><h1>Settings</h1><div class="grow"></div>${S.remote ? '' : '<button class="btn danger" id="quitApp">Quit Milo Hub</button>'}</div>
    ${S.remote ? '' : '<div class="card" style="margin-bottom:16px" id="phoneCard"><h2>Phone</h2><p class="faint">Loading…</p></div>'}
    <div class="grid2">
      <div class="card">
        <h2>Google (YouTube + Gmail)</h2>
        <div class="conn" style="margin-bottom:6px"><span class="dot ${yt.connected ? 'on' : ''}"></span>
          ${yt.connected ? `<span>YouTube: <b>${esc(yt.channel?.title || 'connected')}</b></span>` : yt.error ? `<span class="err">${esc(yt.error)}</span>` : '<span class="muted">Not connected</span>'}</div>
        <div class="conn" style="margin-bottom:14px"><span class="dot ${yt.gmail ? 'on' : ''}"></span><span class="${yt.gmail ? '' : 'muted'}">Email sending ${yt.gmail ? 'enabled' : 'not enabled'}</span></div>
        ${!yt.hasClient ? `
          <ol class="steps">
            <li>At <a href="https://console.cloud.google.com" target="_blank">console.cloud.google.com</a>, create a project and enable <b>YouTube Data API v3</b> and <b>Gmail API</b>.</li>
            <li>Set up the OAuth consent screen (External) and add yourself as a test user. Then click <b>Publish app</b> so your sign-in doesn't expire after 7 days.</li>
            <li>In Credentials, create an <b>OAuth client ID</b>, choose <b>Desktop app</b>, and download the JSON.</li>
            <li>Drop that JSON file below.</li>
          </ol>
          <div class="drop" id="clientDrop">Drop your Google client JSON here, or click to choose<input type="file" accept=".json" hidden id="clientIn"></div>` : `
          ${(yt.channels || []).length ? `<div class="list" style="margin-bottom:12px">${yt.channels.map(c => `<div class="row" style="display:flex;gap:10px;align-items:center;padding:8px 0">
            ${c.thumb ? `<img src="${esc(c.thumb)}" style="width:30px;height:30px;border-radius:50%">` : '<span style="width:30px;height:30px;border-radius:50%;background:var(--line)"></span>'}
            <div style="flex:1;min-width:0"><b style="font-weight:500">${esc(c.title)}</b><div class="faint small">${c.active ? 'Type beats post here' : 'Connected'}${c.email ? ' · sends your emails' : ''}</div></div>
            ${c.active ? '<span class="pill">Type beats</span>' : `<button class="btn small" data-chact="${esc(c.id)}">Post type beats here</button>`}
            ${!c.email && c.gmail ? `<button class="btn small ghost" data-chmail="${esc(c.id)}">Send emails from this</button>` : ''}
            <button class="iconbtn" data-chdel="${esc(c.id)}" title="Remove this channel from Milo Hub">${ic('x')}</button></div>`).join('')}</div>` : ''}
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <a class="btn primary" href="/auth/google">${yt.hasToken ? 'Add another channel' : 'Connect Google'}</a>
            <label class="btn">Replace client file<input type="file" accept=".json" hidden id="clientIn"></label></div>
          ${yt.hasToken ? '<p class="faint small">When Google asks "Choose an account", pick the exact channel. If your type beat channel is a brand account, it shows up under your Google account on that screen. To refresh a channel\'s sign-in, add it again.</p>' : ''}
          ${yt.hasToken && !yt.gmail ? '<p class="small" style="color:var(--warn);margin-bottom:0">To send emails, enable the <b>Gmail API</b> in your Google Cloud project, then click Reconnect Google and allow sending email.</p>' : ''}
          <p class="faint small" style="margin-bottom:0">Google warns that the app is unverified. That's normal for your own tool: click <b>Advanced → Go to your app</b>. </p>`}
      </div>
      <div class="card">
        <h2>You</h2>
        <div class="f2"><div class="field"><label>Producer name</label><input class="input" data-s="producerName" value="${esc(s.producerName)}"></div>
        <div class="field"><label>Credit line</label><input class="input" data-s="producerCredit" value="${esc(s.producerCredit)}"></div></div>
        <div class="field"><label>BeatStars store link</label><input class="input" data-s="beatstarsUrl" value="${esc(s.beatstarsUrl)}" placeholder="https://www.beatstars.com/prodbymilo"></div>
        <div class="field"><label>Contact email</label><input class="input" data-s="contactEmail" value="${esc(s.contactEmail)}"></div>
        <div class="field"><label>Genres</label><input class="input" data-s="genres" value="${esc((s.genres || []).join(', '))}"></div>
        <div class="field"><label>Fallback video cover (when the pool is empty)</label>
        <div style="display:flex;gap:12px;align-items:center"><img src="/api/default-cover?v=${encodeURIComponent(s.defaultCover || '')}" style="width:140px;aspect-ratio:16/9;object-fit:cover;border-radius:7px">
          <label class="btn small">Upload<input type="file" accept="image/*" hidden id="defCover"></label></div></div>
      </div>
    </div>
    <div class="card" style="margin-top:16px" id="igCard"><h2>Instagram</h2><p class="faint">Loading…</p></div>
    <div class="card" style="margin-top:16px">
      <h2>Posting</h2>
      <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap"><span class="muted">Choose how often you post when you schedule on the YouTube page.</span><div class="grow"></div>
        <select id="pubMode" style="width:auto"><option value="scheduled" ${s.publishMode !== 'private' ? 'selected' : ''}>Go public at the scheduled time</option><option value="private" ${s.publishMode === 'private' ? 'selected' : ''}>Upload as private (I'll publish myself)</option></select></div>
      <p class="faint small" style="margin-bottom:0">Times use this Mac's time zone (${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}).</p>
    </div>
    <div class="card" style="margin-top:16px">
      <h2>Beat folders</h2>
      <p class="muted small" style="margin-top:-4px">Milo Hub reads beats from these folders without copying them, and checks for new files every 2 minutes.</p>
      ${(s.watchFolders || []).length ? `<div class="list" style="margin-bottom:10px">${s.watchFolders.map(f => `<div class="li" style="cursor:default">${ic('folder')}<span class="ell" style="flex:1">${esc(f)}</span><button class="iconbtn" data-unwatch="${esc(f)}">${ic('x')}</button></div>`).join('')}</div>` : '<p class="faint small">No folders yet.</p>'}
      <button class="btn small" id="addFolder">${ic('plus')}Add folder</button>
    </div>
    <div class="card" style="margin-top:16px">
      <h2>YouTube templates</h2>
      <p class="muted small" style="margin-top:-4px">Placeholders: ${['artist', 'name', 'bpm', 'key', 'genre', 'mood', 'beatstars', 'email', 'producer', 'credit', 'year', 'artistTags', 'artistFreeTags', 'artistHashtags', 'genreTag'].map(v => `<code>{${v}}</code>`).join(' ')}<br>For "kwn x khamari": <code>{artistTags}</code> → kwn type beat, khamari type beat · <code>{artistHashtags}</code> → #kwntypebeat #khamaritypebeat. Changes apply to every beat not posted yet. Beats you edited by hand keep their own text until you reset them.</p>
      <div class="field"><label>Title</label><input class="input" data-s="titleTemplate" value="${esc(s.titleTemplate)}"></div>
      <div class="field"><label>Description</label><textarea data-s="descriptionTemplate" rows="12" class="mono">${esc(s.descriptionTemplate)}</textarea></div>
      <div class="field"><label>Tags</label><textarea data-s="tagsTemplate" rows="3" class="mono">${esc(s.tagsTemplate)}</textarea></div>
    </div>
    <div class="card" style="margin-top:16px">
      <h2>Storage</h2>
      <p class="muted" style="margin:0">Your beats stay in your own folders and are never copied. Milo Hub's own data (covers, contacts, notes, settings, and beats you drop on the YouTube page until they're uploaded) lives in <code>Music/Milo Hub/Library</code>. Nothing is uploaded anywhere except what you post to YouTube or send by email. Back up that folder along with your beats.</p>
    </div></div>`;
  const saveS = guard(async patch => { S.settings = await api('/api/settings', { method: 'PUT', body: patch }); toast('Saved'); });
  $$('[data-s]').forEach(el => el.onchange = () => saveS({ [el.dataset.s]: el.dataset.s === 'genres' ? el.value.split(',').map(x => x.trim()).filter(Boolean) : el.value }));
  $$('[data-unwatch]').forEach(b => b.onclick = guard(async () => { S.settings = await api('/api/library/unwatch', { method: 'POST', body: { folder: b.dataset.unwatch } }); renderSettings(); }));
  $('#addFolder').onclick = openImport;
  $('#pubMode').onchange = e => saveS({ publishMode: e.target.value });
  $('#defCover').onchange = guard(async e => { const fd = new FormData(); fd.append('cover', e.target.files[0]); S.settings = await api('/api/settings/cover', { method: 'POST', body: fd }); renderSettings(); });
  const sendClient = guard(async file => { const fd = new FormData(); fd.append('file', file); S.yt = await api('/api/youtube/client-file', { method: 'POST', body: fd }); toast('Google client saved. Now click Connect Google.'); renderSettings(); });
  $('#clientIn') && ($('#clientIn').onchange = e => sendClient(e.target.files[0]));
  const cd = $('#clientDrop');
  if (cd) { cd.onclick = () => $('#clientIn').click(); dnd(cd, files => sendClient(files[0])); }
  renderIgCard();
  $$('[data-chact]').forEach(b => b.onclick = guard(async () => { S.yt = await api('/api/youtube/active', { method: 'POST', body: { id: b.dataset.chact } }); toast(`Type beats now post to ${S.yt.channel?.title}`); renderSettings(); }));
  $$('[data-chmail]').forEach(b => b.onclick = guard(async () => { S.yt = await api('/api/youtube/email-account', { method: 'POST', body: { id: b.dataset.chmail } }); renderSettings(); }));
  $$('[data-chdel]').forEach(b => b.onclick = guard(async () => { const c = S.yt.channels.find(x => x.id === b.dataset.chdel); if (!confirm(`Remove ${c?.title || 'this channel'} from Milo Hub? Nothing on YouTube changes.`)) return; S.yt = await api('/api/youtube/disconnect', { method: 'POST', body: { id: b.dataset.chdel } }); renderSettings(); }));
  if (!S.remote) renderPhoneCard();
  $('#quitApp') && ($('#quitApp').onclick = guard(async () => { if (!confirm('Quit Milo Hub? Queued uploads and scheduled emails pause until you open it again.')) return; await api('/api/quit', { method: 'POST' }); document.body.innerHTML = '<div class="empty" style="margin:20vh auto;max-width:420px"><b>Milo Hub is closed</b>Open it again from Music → Milo Hub.</div>'; }));
}

// ---------- live refresh while uploads / sends run ----------
setInterval(async () => {
  if (document.hidden) return;
  const busy = S.beats.some(inFlight) || S.emails.some(e => ['queued', 'sending', 'scheduled'].includes(e.status));
  if (!busy && S.view !== 'youtube') return;
  if (document.activeElement?.matches('input, textarea, select')) return;
  const sig = () => JSON.stringify([S.beats.map(b => [b.id, b.youtube]), S.emails.map(e => [e.id, e.status])]);
  const before = sig();
  await load().catch(() => {});
  if (sig() !== before && ['youtube', 'email', 'home'].includes(S.view)) render();
}, 3000);

window.addEventListener('hashchange', route);
window.addEventListener('DOMContentLoaded', () => load().then(route).catch(e => { $('#main').innerHTML = `<div class="empty"><b>Can't reach Milo Hub</b>${esc(e.message)}</div>`; }));
// close the cover download menu after picking an option or clicking elsewhere
document.addEventListener('click', e => { document.querySelectorAll('details.dl[open]').forEach(d => { if (!d.contains(e.target) || e.target.closest('.dlmenu a')) setTimeout(() => d.removeAttribute('open'), 0); }); });
// the menu floats above everything so table edges don't clip it
document.addEventListener('toggle', e => {
  const d = e.target;
  if (!(d instanceof HTMLDetailsElement) || !d.classList.contains('dl') || !d.open) return;
  const r = d.querySelector('summary').getBoundingClientRect(), m = d.querySelector('.dlmenu');
  m.style.position = 'fixed'; m.style.right = 'auto';
  m.style.left = `${Math.max(8, r.right - 210)}px`;
  m.style.top = `${r.bottom + 120 > innerHeight ? r.top - 118 : r.bottom + 6}px`;
}, true);

// ---------- Settings → Phone ----------
async function renderPhoneCard() {
  const el = $('#phoneCard'); if (!el) return;
  const p = await api('/api/phone/info').catch(e => ({ error: e.message }));
  if (p.error) { el.innerHTML = `<h2>Phone</h2><p class="err">${esc(p.error)}</p>`; return; }
  const link = host => `http://${host}:${p.port}/pair?t=${p.token}`;
  const qrSvg = text => { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); };
  const home = p.bonjour || p.lan[0];
  const alt = p.bonjour && p.lan[0] ? p.lan[0] : '';
  if (!p.on) {
    el.innerHTML = `<h2>Phone</h2>
      <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap"><span class="muted" style="flex:1;min-width:240px">Open Milo Hub on your iPhone like an app. It connects to this Mac, so everything stays in sync and beats play straight from your folders. Nothing goes to the cloud.</span>
      <button class="btn primary" id="phoneOn">Turn on phone access</button></div>`;
    $('#phoneOn').onclick = guard(async () => { await api('/api/phone/on', { method: 'POST' }); renderPhoneCard(); });
    return;
  }
  el.innerHTML = `<h2>Phone</h2>
    ${home ? `<div style="display:flex;gap:20px;flex-wrap:wrap;align-items:flex-start">
      <div class="qr" id="qrMain">${qrSvg(link(home))}</div>
      <div style="flex:1;min-width:260px">
        <ol class="steps" style="margin-top:0">
          <li>Connect your iPhone to the <b>same Wi-Fi</b> as this Mac.</li>
          <li>Point the iPhone <b>Camera</b> at the code and tap the link. It opens in Safari.</li>
          <li>Tap <b>Share</b> → <b>Add to Home Screen</b> → Add. Open Milo Hub from that icon from now on.</li>
        </ol>
        <p class="faint small">If your Mac asks whether to allow incoming connections for "node", click <b>Allow</b>. This Mac has to be awake with Milo Hub open for the phone to connect.</p>
        ${alt ? `<p class="small" style="margin-bottom:6px"><a href="#" id="qrAlt">Page doesn't load on the phone? Use this code instead</a></p>` : ''}
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
          <button class="btn small" id="phoneCopy">Copy link</button>
          <button class="btn small ghost" id="phoneReset" title="Phones already added will need to scan again">Sign out all phones</button>
          <button class="btn small ghost danger" id="phoneOff">Turn off</button></div>
      </div></div>` : '<p class="err">This Mac isn\'t on a network right now. Connect to Wi-Fi and reopen Settings.</p>'}
    <div style="margin-top:16px;border-top:1px solid var(--line);padding-top:14px">
      <h3>Away from home</h3>
      ${p.tailscale.length ? `<p class="muted small">Tailscale is running on this Mac. With Tailscale on your iPhone too, scan this code to add a second icon that works anywhere.</p>
        <div class="qr" style="width:150px;height:150px">${qrSvg(link(p.tailscale[0]))}</div>`
      : `<p class="muted small" style="margin:0">To use Milo Hub on mobile data, install the free <a href="https://tailscale.com/download" target="_blank">Tailscale</a> app on this Mac and your iPhone and sign in with the same account. Then reopen Settings: a second code for "anywhere" shows up here.</p>`}
    </div>`;
  $('#phoneCopy') && ($('#phoneCopy').onclick = () => copy(link(home)));
  $('#qrAlt') && ($('#qrAlt').onclick = e => { e.preventDefault(); $('#qrMain').innerHTML = qrSvg(link(alt)); e.target.textContent = `Showing the code for ${alt}`; });
  $('#phoneOff') && ($('#phoneOff').onclick = guard(async () => { await api('/api/phone/off', { method: 'POST' }); renderPhoneCard(); }));
  $('#phoneReset') && ($('#phoneReset').onclick = guard(async () => { if (!confirm('Sign out every phone? You\'ll need to scan the new code and add the icon again.')) return; await api('/api/phone/reset', { method: 'POST' }); renderPhoneCard(); toast('New code ready'); }));
}
