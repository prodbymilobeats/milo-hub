// ---------- Projects ----------
// Big projects in one place. Two kinds so far:
//  content: a weekly posting board with a checkbox per platform, a backlog, and the files on your hard drive
//  album:   a tracklist that moves through stages, tasks, and links (Untitled, Drive…)
const PLATFORMS = [['youtube', 'YouTube'], ['instagram', 'Instagram'], ['tiktok', 'TikTok']];
const POST_TYPES = [['video', 'Video'], ['short', 'Short / Reel'], ['photo', 'Photo'], ['carousel', 'Carousel'], ['story', 'Story'], ['live', 'Live'], ['other', 'Other']];
const STAGES = [['idea', 'Idea'], ['beat', 'Beat'], ['writing', 'Writing'], ['recording', 'Recording'], ['mixing', 'Mixing'], ['mastering', 'Mastering'], ['done', 'Done']];
const PKINDS = [['content', 'Content plan (posting)'], ['album', 'Album / EP'], ['general', 'General project']];
const uid = () => Math.random().toString(36).slice(2, 10);
const project = id => (S.projects || []).find(p => p.id === id);
const monday = d => { const x = new Date(d + 'T12:00'); const k = (x.getDay() + 6) % 7; x.setDate(x.getDate() - k); return ymd(x); };
const addDays = (d, n) => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return ymd(x); };
async function savePr(p, patch) { Object.assign(p, patch); await cUpdate('projects', p.id, patch); }

function renderProjects() {
  S.projects = S.projects || [];
  const id = (location.hash.split('?')[1] || '').replace('p=', '');
  if (id && project(id)) return renderProject(project(id));
  const L = [...S.projects].sort((a, b) => (a.status === 'done') - (b.status === 'done') || new Date(b.updatedAt) - new Date(a.updatedAt));
  const summary = p => {
    if (p.kind === 'content') {
      const wk = monday(today()), posts = (p.posts || []).filter(x => x.date >= wk && x.date <= addDays(wk, 6));
      const slots = posts.reduce((n, x) => n + (x.platforms || []).length, 0), done = posts.reduce((n, x) => n + (x.platforms || []).filter(k => x.done?.[k]).length, 0);
      return `This week: ${done}/${slots} posted · ${(p.posts || []).filter(x => !x.date).length} in the backlog`;
    }
    if (p.kind === 'album') { const t = p.tracks || []; return `${t.filter(x => x.stage === 'done').length}/${t.length} tracks done${p.releaseDate ? ' · out ' + fmtDay(p.releaseDate) : ''}`; }
    const t = p.tasks || []; return `${t.filter(x => x.done).length}/${t.length} tasks done`;
  };
  $('#main').innerHTML = `<div class="wrap">
    <div class="head"><h1>Projects</h1><div class="grow"></div><button class="btn primary" id="newPr">${ic('plus')}Project</button></div>
    <p class="sub">Your big projects, each with its own plan. Open one to work in it.</p>
    ${L.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px">${L.map(p => `<a class="card" href="#projects?p=${p.id}" style="text-decoration:none;color:inherit;display:block;${p.status === 'done' ? 'opacity:.55' : ''}">
      <div class="faint small" style="text-transform:uppercase;letter-spacing:.06em">${esc((PKINDS.find(k => k[0] === p.kind) || [, ''])[1])}</div>
      <h2 style="margin:6px 0 4px;font-size:18px">${esc(p.name)}</h2>
      <div class="muted small">${summary(p)}</div>
      ${(p.contactIds || []).length ? `<div style="display:flex;gap:4px;margin-top:10px">${p.contactIds.map(contact).filter(Boolean).map(c => avatarOf(c, 24, 9)).join('')}</div>` : ''}</a>`).join('')}</div>`
    : '<div class="empty"><b>No projects yet</b>Make one for your primary channel\'s content and one for the album.</div>'}</div>`;
  $('#newPr').onclick = () => projectModal(null);
}

function projectModal(p) {
  const isNew = !p;
  formModal({
    title: isNew ? 'New project' : 'Project settings',
    values: p ? { ...p } : { kind: 'content', status: 'active' },
    fields: [
      { k: 'name', label: 'Name', half: true, placeholder: 'e.g. Main channel content, Album with my brother' },
      { k: 'kind', label: 'Type', type: 'select', half: true, options: PKINDS.map(([v, l]) => ({ v, l })) },
      { k: 'contactIds', label: 'People on it', type: 'multi', options: [...S.contacts].sort((a, b) => a.name.localeCompare(b.name)).map(c => ({ v: c.id, l: c.name })), emptyText: 'Add people in Contacts first (your manager, your brother…)' },
      { k: 'releaseDate', label: 'Target date', type: 'date', half: true }, { k: 'status', label: 'Status', type: 'select', half: true, options: [{ v: 'active', l: 'Active' }, { v: 'paused', l: 'Paused' }, { v: 'done', l: 'Done' }] },
      { k: 'description', label: 'What it is', type: 'textarea', rows: 2 },
    ],
    onSave: async o => {
      if (!o.name) throw new Error('Give the project a name');
      if (isNew) { o.posts = []; o.tracks = []; o.tasks = []; o.links = []; o.plan = { youtube: 0, instagram: 0, tiktok: 0 }; const r = await cCreate('projects', o); location.hash = `#projects?p=${r.id}`; }
      else { await savePr(p, o); render(); }
    },
    onDelete: p ? async () => { if (!confirm(`Delete the project "${p.name}"? Files on your drive are not touched.`)) return; await cDelete('projects', p.id); location.hash = '#projects'; } : null,
  });
}

function renderProject(p) {
  const tabs = p.kind === 'content' ? [['week', 'This week'], ['backlog', 'Backlog'], ['files', 'Files'], ['tasks', 'Tasks'], ['links', 'Links']]
    : p.kind === 'album' ? [['tracks', 'Tracklist'], ['tasks', 'Tasks'], ['links', 'Links & Untitled'], ['files', 'Files']]
    : [['tasks', 'Tasks'], ['links', 'Links'], ['files', 'Files']];
  S.ptab = S.ptab && tabs.some(t => t[0] === S.ptab) && S.ptabFor === p.id ? S.ptab : tabs[0][0];
  S.ptabFor = p.id;
  $('#main').innerHTML = `<div class="wrap">
    <div class="head"><a href="#projects" class="btn small ghost">← Projects</a><h1 style="margin-left:6px">${esc(p.name)}</h1><div class="grow"></div>
      ${(p.contactIds || []).map(contact).filter(Boolean).map(c => avatarOf(c, 28, 10)).join('')}
      <button class="btn small" id="prEdit">Settings</button></div>
    ${p.description ? `<p class="sub">${esc(p.description)}</p>` : ''}
    <div class="chips" style="margin-bottom:16px">${tabs.map(([v, l]) => `<button class="chip ${S.ptab === v ? 'on' : ''}" data-ptab="${v}">${l}</button>`).join('')}</div>
    <div id="pbody"></div></div>`;
  $('#prEdit').onclick = () => projectModal(p);
  $$('[data-ptab]').forEach(b => b.onclick = () => { S.ptab = b.dataset.ptab; renderProject(p); });
  ({ week: renderWeek, backlog: renderBacklog, files: renderPFiles, tasks: renderPTasks, links: renderPLinks, tracks: renderTracks })[S.ptab](p);
}

// --- content: the week, a column per day, a checkbox per platform on every post ---
function postCard(p, x) {
  const t = (POST_TYPES.find(k => k[0] === x.type) || [, ''])[1];
  const all = (x.platforms || []).length && (x.platforms || []).every(k => x.done?.[k]);
  return `<div class="pcard ${all ? 'done' : ''}" data-post="${x.id}">
    <div style="display:flex;gap:6px;align-items:flex-start"><b style="flex:1;font-weight:500;font-size:13px;line-height:1.3">${esc(x.title || 'Untitled post')}</b>${x.file ? `<button class="iconbtn" data-pfile="${esc(x.file)}" title="${esc(x.file.split('/').pop())}" style="width:22px;height:22px">${ic('folder')}</button>` : ''}</div>
    ${t ? `<div class="faint small">${t}</div>` : ''}
    <div style="display:flex;flex-direction:column;gap:3px;margin-top:6px">${(x.platforms || []).map(k => `<label class="small" style="display:flex;gap:6px;align-items:center;cursor:pointer"><input type="checkbox" data-pdone="${x.id}:${k}" ${x.done?.[k] ? 'checked' : ''}>${(PLATFORMS.find(z => z[0] === k) || [, k])[1]}</label>`).join('') || '<span class="faint small">No platform picked</span>'}</div></div>`;
}
function renderWeek(p) {
  S.pweek = S.pweek || monday(today());
  const wk = S.pweek, days = [...Array(7)].map((_, i) => addDays(wk, i));
  const posts = (p.posts || []).filter(x => x.date >= wk && x.date <= days[6]);
  const plan = p.plan || {};
  const count = k => ({ planned: posts.filter(x => (x.platforms || []).includes(k)).length, done: posts.filter(x => x.done?.[k]).length });
  $('#pbody').innerHTML = `
    <div style="display:flex;gap:10px;align-items:center;margin-bottom:14px">
      <button class="btn small" id="wkPrev">←</button><b>${fmtDay(wk)} – ${fmtDay(days[6])}</b><button class="btn small" id="wkNext">→</button>
      ${wk !== monday(today()) ? '<button class="btn small ghost" id="wkNow">This week</button>' : ''}<div class="grow"></div>
      ${PLATFORMS.map(([k, l]) => { const c = count(k), target = +plan[k] || 0; return `<span class="small" title="Posted / planned this week${target ? ' · goal ' + target : ''}" style="padding:5px 10px;border:1px solid var(--line);border-radius:99px;${target && c.done >= target ? 'border-color:#2f6b45' : ''}">${l} <b>${c.done}</b>/${target || c.planned}</span>`; }).join('')}
      <button class="btn small" id="wkPlan">Posting goals</button></div>
    <div class="week">${days.map(d => `<div class="wday ${d === today() ? 'today' : ''}" data-day="${d}">
      <div class="whead"><span>${new Date(d + 'T12:00').toLocaleDateString(undefined, { weekday: 'short' })}</span><b>${new Date(d + 'T12:00').getDate()}</b></div>
      ${posts.filter(x => x.date === d).map(x => postCard(p, x)).join('')}
      <button class="wadd" data-addpost="${d}">+ Post</button></div>`).join('')}</div>
    <p class="faint small">Tick each platform once it's posted. Drag a post onto another day to move it. Set how often you post on each platform with Posting goals.</p>`;
  $('#wkPrev').onclick = () => { S.pweek = addDays(wk, -7); renderWeek(p); };
  $('#wkNext').onclick = () => { S.pweek = addDays(wk, 7); renderWeek(p); };
  $('#wkNow') && ($('#wkNow').onclick = () => { S.pweek = monday(today()); renderWeek(p); });
  $('#wkPlan').onclick = () => formModal({ title: 'Posting goals per week', values: { ...plan }, saveLabel: 'Save',
    fields: PLATFORMS.map(([k, l]) => ({ k, label: `${l} posts per week`, type: 'number', half: true, placeholder: '0' })),
    onSave: async o => { const pl = {}; PLATFORMS.forEach(([k]) => pl[k] = Math.max(0, +o[k] || 0)); await savePr(p, { plan: pl }); renderWeek(p); } });
  bindPosts(p, () => renderWeek(p));
  $$('[data-addpost]').forEach(b => b.onclick = () => postModal(p, null, { date: b.dataset.addpost }, () => renderWeek(p)));
  // drag a post to another day
  $$('.pcard').forEach(c => { c.draggable = true; c.ondragstart = e => e.dataTransfer.setData('text/post', c.dataset.post); });
  $$('.wday').forEach(d => {
    d.ondragover = e => { e.preventDefault(); d.classList.add('over'); };
    d.ondragleave = () => d.classList.remove('over');
    d.ondrop = guard(async e => { e.preventDefault(); d.classList.remove('over'); const id = e.dataTransfer.getData('text/post'); const x = (p.posts || []).find(y => y.id === id); if (!x) return; x.date = d.dataset.day; await savePr(p, { posts: p.posts }); renderWeek(p); });
  });
}
function bindPosts(p, rerender) {
  $$('[data-pdone]').forEach(cb => cb.onclick = e => e.stopPropagation());
  $$('[data-pdone]').forEach(cb => cb.onchange = guard(async () => {
    const [id, k] = cb.dataset.pdone.split(':'); const x = p.posts.find(y => y.id === id);
    x.done = { ...(x.done || {}), [k]: cb.checked }; if (cb.checked) x.postedAt = new Date().toISOString();
    await savePr(p, { posts: p.posts }); rerender();
  }));
  $$('[data-pfile]').forEach(b => b.onclick = guard(async e => { e.stopPropagation(); await api(`/api/projects/${p.id}/reveal`, { method: 'POST', body: { path: b.dataset.pfile } }); }));
  $$('[data-post]').forEach(c => c.onclick = e => { if (e.target.closest('input,button,label')) return; postModal(p, p.posts.find(y => y.id === c.dataset.post), {}, rerender); });
}
function postModal(p, x, preset, rerender) {
  const isNew = !x;
  formModal({
    title: isNew ? 'New post' : 'Edit post',
    values: x ? { ...x } : { type: 'short', platforms: ['youtube', 'instagram', 'tiktok'], ...preset },
    fields: [
      { k: 'title', label: 'What it is', placeholder: 'e.g. Studio vlog #3, cookup clip' },
      { k: 'type', label: 'Format', type: 'select', half: true, options: POST_TYPES.map(([v, l]) => ({ v, l })) }, { k: 'date', label: 'Day (empty = backlog)', type: 'date', half: true },
      { k: 'platforms', label: 'Post on', type: 'multi', options: PLATFORMS.map(([v, l]) => ({ v, l })) },
      { k: 'file', label: 'File on your drive', placeholder: 'Pick it in the Files tab, or paste the path' },
      { k: 'caption', label: 'Caption / notes', type: 'textarea', rows: 3 },
    ],
    onSave: async o => {
      p.posts = p.posts || [];
      if (isNew) p.posts.push({ id: uid(), done: {}, createdAt: new Date().toISOString(), ...o }); else Object.assign(x, o);
      await savePr(p, { posts: p.posts }); rerender();
    },
    onDelete: x ? async () => { p.posts = p.posts.filter(y => y.id !== x.id); await savePr(p, { posts: p.posts }); rerender(); } : null,
  });
}
function renderBacklog(p) {
  const L = (p.posts || []).filter(x => !x.date);
  const done = (p.posts || []).filter(x => x.date && (x.platforms || []).length && x.platforms.every(k => x.done?.[k])).length;
  $('#pbody').innerHTML = `
    <div style="display:flex;gap:8px;margin-bottom:12px"><b style="align-self:center">${L.length} waiting</b><span class="faint small" style="align-self:center">· ${done} posted so far</span><div class="grow"></div>
      <button class="btn small" id="blPaste">Paste a list</button><button class="btn small primary" id="blAdd">${ic('plus')}Post</button></div>
    ${L.length ? `<div class="list">${L.map(x => `<div class="li" data-post="${x.id}"><div class="nm" style="flex:1"><b>${esc(x.title || 'Untitled')}</b><small>${esc((POST_TYPES.find(k => k[0] === x.type) || [, ''])[1])}${(x.platforms || []).length ? ' · ' + x.platforms.map(k => (PLATFORMS.find(z => z[0] === k) || [, k])[1]).join(', ') : ''}${x.file ? ' · ' + esc(x.file.split('/').pop()) : ''}</small></div>
      <input type="date" class="input" data-blday="${x.id}" style="width:150px" title="Put it on a day"></div>`).join('')}</div>`
    : '<div class="empty" style="padding:30px"><b>Backlog empty</b>Paste your manager\'s list of what needs to be made or posted, or turn files from the Files tab into posts.</div>'}`;
  $('#blAdd').onclick = () => postModal(p, null, {}, () => renderBacklog(p));
  $('#blPaste').onclick = () => formModal({ title: 'Paste a list', saveLabel: 'Add to backlog', values: { list: '' },
    fields: [{ k: 'list', label: 'One post per line (from your manager\'s plan, notes, a message…)', type: 'textarea', rows: 10 }],
    onSave: async o => { const lines = o.list.split(/\r?\n/).map(l => l.replace(/^\s*([-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean); p.posts = p.posts || [];
      lines.forEach(t => p.posts.push({ id: uid(), title: t, type: /reel|short|tiktok/i.test(t) ? 'short' : /carousel/i.test(t) ? 'carousel' : /photo|pic/i.test(t) ? 'photo' : /vlog|video|youtube/i.test(t) ? 'video' : 'short', platforms: ['youtube', 'instagram', 'tiktok'], done: {}, createdAt: new Date().toISOString() }));
      await savePr(p, { posts: p.posts }); toast(`Added ${lines.length}`); renderBacklog(p); } });
  $$('[data-blday]').forEach(i => { i.onclick = e => e.stopPropagation(); i.onchange = guard(async () => { const x = p.posts.find(y => y.id === i.dataset.blday); x.date = i.value; await savePr(p, { posts: p.posts }); toast(`Moved to ${fmtDay(i.value)}`); renderBacklog(p); }); });
  bindPosts(p, () => renderBacklog(p));
}

// --- files from the hard drive (linked, never copied) ---
async function renderPFiles(p) {
  $('#pbody').innerHTML = `<div class="card" style="display:flex;gap:12px;align-items:center;margin-bottom:14px">
    <div style="flex:1"><b style="font-weight:500">${p.folder ? esc(p.folder) : 'No folder linked yet'}</b><div class="faint small">Milo Hub lists the videos, photos and audio in this folder and its subfolders. Nothing is copied or moved.</div></div>
    <button class="btn small" id="pfPick">${ic('folder')}${p.folder ? 'Change folder' : 'Link a folder'}</button>${p.folder ? '<button class="btn small" id="pfOpen">Open in Finder</button>' : ''}</div><div id="pfList" class="faint">${p.folder ? 'Loading…' : ''}</div>`;
  $('#pfPick').onclick = guard(async () => { const r = await api('/api/pick-folder', { method: 'POST', body: { prompt: `Folder for ${p.name}` } }); if (r.path) { await savePr(p, { folder: r.path }); renderPFiles(p); } });
  $('#pfOpen') && ($('#pfOpen').onclick = guard(() => api(`/api/projects/${p.id}/reveal`, { method: 'POST', body: { path: p.folder, open: true } })));
  if (!p.folder) return;
  const r = await api(`/api/projects/${p.id}/files`);
  if (r.missing) { $('#pfList').innerHTML = '<p class="err">That folder can\'t be found. Is the hard drive plugged in?</p>'; return; }
  const used = new Set((p.posts || []).map(x => x.file).filter(Boolean));
  const q = (S.pfq || '').toLowerCase();
  const files = r.files.filter(f => !q || f.rel.toLowerCase().includes(q));
  $('#pfList').outerHTML = `<div><div style="display:flex;gap:8px;margin-bottom:10px"><input class="input search" id="pfq" placeholder="Filter ${r.files.length} files…" value="${esc(S.pfq || '')}"><div class="grow"></div><span class="faint small" style="align-self:center">${r.files.filter(f => used.has(f.path)).length} already used in posts</span></div>
    <div class="list">${files.slice(0, 400).map(f => `<div class="li" style="cursor:default"><span class="faint small" style="width:48px">${f.rel.split('.').pop().toUpperCase()}</span>
      <div class="nm" style="flex:1;min-width:0"><b class="ell" style="display:block">${esc(f.rel.split('/').pop())}</b><small class="ell" style="display:block">${esc(f.rel.split('/').slice(0, -1).join(' / ') || 'top folder')} · ${fmtSize(f.size)}</small></div>
      ${used.has(f.path) ? '<span class="st posted">in a post</span>' : `<button class="btn small" data-mkpost="${esc(f.path)}">Make a post</button>`}
      <button class="iconbtn" data-pfile="${esc(f.path)}" title="Show in Finder">${ic('folder')}</button></div>`).join('')}</div></div>`;
  $('#pfq').oninput = e => { S.pfq = e.target.value; const pos = e.target.selectionStart; renderPFiles(p).then(() => { $('#pfq').focus(); $('#pfq').setSelectionRange(pos, pos); }); };
  $$('[data-pfile]').forEach(b => b.onclick = guard(() => api(`/api/projects/${p.id}/reveal`, { method: 'POST', body: { path: b.dataset.pfile } })));
  $$('[data-mkpost]').forEach(b => b.onclick = () => { const f = b.dataset.mkpost, name = f.split('/').pop().replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
    postModal(p, null, { title: name, file: f, type: /\.(jpe?g|png|heic|webp)$/i.test(f) ? 'photo' : 'short' }, () => renderPFiles(p)); });
}

// --- tasks (any project) ---
function renderPTasks(p) {
  const T = p.tasks || [];
  const who = [{ v: '', l: 'Anyone' }, { v: 'me', l: 'Me' }, ...(p.contactIds || []).map(contact).filter(Boolean).map(c => ({ v: c.id, l: c.name }))];
  const open = T.filter(t => !t.done).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999')), done = T.filter(t => t.done);
  const row = t => `<div class="li" data-ptask="${t.id}"><input type="checkbox" data-ptdone="${t.id}" ${t.done ? 'checked' : ''}>
    <div class="nm" style="flex:1"><b style="${t.done ? 'text-decoration:line-through;opacity:.5' : ''}">${esc(t.title)}</b><small>${[t.who ? (t.who === 'me' ? 'Me' : contact(t.who)?.name || '') : '', t.track ? '♪ ' + ((p.tracks || []).find(x => x.id === t.track)?.title || '') : ''].filter(Boolean).map(esc).join(' · ')}</small></div>
    ${t.due ? `<span class="when" style="${!t.done && t.due < today() ? 'color:var(--err, #ff6b6b)' : ''}">${fmtDay(t.due)}</span>` : ''}</div>`;
  $('#pbody').innerHTML = `<div style="display:flex;gap:8px;margin-bottom:12px"><input class="input" id="ptNew" placeholder="Add a task and press Enter"><button class="btn primary" id="ptAdd">${ic('plus')}Task</button></div>
    ${open.length ? `<div class="list">${open.map(row).join('')}</div>` : '<p class="faint">Nothing to do here.</p>'}
    ${done.length ? `<h2 style="margin-top:20px">Done · ${done.length}</h2><div class="list">${done.slice(0, 30).map(row).join('')}</div>` : ''}`;
  const add = guard(async () => { const v = $('#ptNew').value.trim(); if (!v) return; p.tasks = [...T, { id: uid(), title: v, done: false, createdAt: new Date().toISOString() }]; await savePr(p, { tasks: p.tasks }); renderPTasks(p); $('#ptNew').focus(); });
  $('#ptAdd').onclick = add; $('#ptNew').onkeydown = e => { if (e.key === 'Enter') add(); };
  $$('[data-ptdone]').forEach(cb => { cb.onclick = e => e.stopPropagation(); cb.onchange = guard(async () => { const t = T.find(x => x.id === cb.dataset.ptdone); t.done = cb.checked; t.doneAt = cb.checked ? new Date().toISOString() : null; await savePr(p, { tasks: T }); renderPTasks(p); }); });
  $$('[data-ptask]').forEach(r => r.onclick = e => { if (e.target.closest('input')) return; const t = T.find(x => x.id === r.dataset.ptask);
    formModal({ title: 'Task', values: { ...t }, fields: [{ k: 'title', label: 'Task' }, { k: 'due', label: 'Due', type: 'date', half: true }, { k: 'who', label: 'Who', type: 'select', half: true, options: who },
      ...(p.kind === 'album' ? [{ k: 'track', label: 'Track', type: 'select', options: [{ v: '', l: '—' }, ...(p.tracks || []).map(x => ({ v: x.id, l: x.title }))] }] : []), { k: 'notes', label: 'Notes', type: 'textarea', rows: 3 }],
      onSave: async o => { Object.assign(t, o); await savePr(p, { tasks: T }); renderPTasks(p); },
      onDelete: async () => { p.tasks = T.filter(x => x.id !== t.id); await savePr(p, { tasks: p.tasks }); renderPTasks(p); } }); });
}

// --- links: Untitled, Drive, Notion, the manager's plan… ---
function renderPLinks(p) {
  const L = p.links || [];
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  $('#pbody').innerHTML = `<p class="muted small" style="margin-top:0">${p.kind === 'album' ? 'Untitled has no way for other apps to connect to it, so keep your Untitled project and track links here, one click away.' : 'Everything for this project that lives elsewhere: your manager\'s plan, Drive folders, Canva…'}</p>
    <div style="display:flex;gap:8px;margin-bottom:12px"><input class="input" id="plName" placeholder="Name (e.g. Album on Untitled)" style="max-width:260px"><input class="input" id="plUrl" placeholder="https://…"><button class="btn primary" id="plAdd">Add</button></div>
    ${L.length ? `<div class="list">${L.map(l => `<div class="li" style="cursor:default"><div class="nm" style="flex:1"><b>${esc(l.name || host(l.url))}</b><small>${esc(host(l.url))}</small></div><a class="btn small" href="${esc(l.url)}" target="_blank">Open ${ic('ext')}</a><button class="iconbtn" data-pldel="${l.id}">${ic('x')}</button></div>`).join('')}</div>` : '<p class="faint">No links yet.</p>'}`;
  $('#plAdd').onclick = guard(async () => { const url = $('#plUrl').value.trim(); if (!/^https?:\/\//.test(url)) throw new Error('Paste a full link (https://…)'); p.links = [...L, { id: uid(), name: $('#plName').value.trim(), url }]; await savePr(p, { links: p.links }); renderPLinks(p); });
  $$('[data-pldel]').forEach(b => b.onclick = guard(async () => { p.links = L.filter(x => x.id !== b.dataset.pldel); await savePr(p, { links: p.links }); renderPLinks(p); }));
}

// --- album: tracklist moving through stages ---
function renderTracks(p) {
  const T = p.tracks || [];
  const counts = STAGES.map(([k, l]) => [k, l, T.filter(t => (t.stage || 'idea') === k).length]);
  const cols = '34px 1.5fr 1fr 150px 120px 1fr 70px';
  $('#pbody').innerHTML = `
    ${T.length ? `<div style="display:flex;height:10px;border-radius:5px;overflow:hidden;margin-bottom:6px;background:var(--s3)">${counts.filter(c => c[2]).map((c, i) => `<div title="${c[1]}: ${c[2]}" style="width:${(c[2] / T.length) * 100}%;background:var(--text);opacity:${0.2 + (STAGES.findIndex(s => s[0] === c[0]) / 6) * 0.8}"></div>`).join('')}</div>
    <div class="faint small" style="margin-bottom:14px">${counts.filter(c => c[2]).map(c => `${c[1]} ${c[2]}`).join(' · ')}${p.releaseDate ? ` · target ${fmtDay(p.releaseDate)}` : ''}</div>` : ''}
    <div style="display:flex;gap:8px;margin-bottom:12px"><div class="grow"></div><button class="btn small primary" id="trAdd">${ic('plus')}Track</button></div>
    ${T.length ? `<div class="table"><div class="tr th" style="grid-template-columns:${cols}"><span>#</span><span>Track</span><span>Beat</span><span>Stage</span><span>Who's on it</span><span>Untitled / link</span><span></span></div>
      ${T.map((t, i) => { const b = beat(t.beatId); return `<div class="tr" style="grid-template-columns:${cols}" data-trk="${t.id}">
        <span class="faint">${i + 1}</span><div class="nm" style="min-width:0"><b class="ell" style="display:block">${esc(t.title || 'Untitled')}</b><small class="ell" style="display:block">${b ? [b.bpm ? b.bpm + ' BPM' : '', b.key].filter(Boolean).join(' · ') : esc(t.notes || '')}</small></div>
        <span class="ell muted">${b ? esc(b.name) : '—'}</span>
        <select data-trstage="${t.id}" style="padding:5px 8px">${STAGES.map(([v, l]) => `<option value="${v}" ${(t.stage || 'idea') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <span class="ell muted small">${t.who ? (t.who === 'me' ? 'Me' : esc(contact(t.who)?.name || '')) : '—'}</span>
        <span class="ell">${t.link ? `<a href="${esc(t.link)}" target="_blank" class="small">${esc((() => { try { return new URL(t.link).hostname.replace(/^www\./, ''); } catch { return 'link'; } })())} ${ic('ext')}</a>` : '<span class="faint small">—</span>'}</span>
        <span style="display:flex;gap:2px">${b && b.files.length ? `<button class="iconbtn" data-play="${b.id}" title="Play">${PLAY}</button>` : ''}<button class="iconbtn" data-trup="${i}" title="Move up" ${i ? '' : 'disabled'}>↑</button></span></div>`; }).join('')}</div>`
    : '<div class="empty" style="padding:30px"><b>No tracks yet</b>Add the songs on the album. Link each one to its beat in your library and to its Untitled page.</div>'}`;
  $('#trAdd').onclick = () => trackModal(p, null);
  $$('[data-trk]').forEach(r => r.onclick = e => { if (e.target.closest('select,button,a')) return; trackModal(p, T.find(t => t.id === r.dataset.trk)); });
  $$('[data-trstage]').forEach(s => { s.onclick = e => e.stopPropagation(); s.onchange = guard(async () => { T.find(t => t.id === s.dataset.trstage).stage = s.value; await savePr(p, { tracks: T }); renderTracks(p); }); });
  $$('[data-play]').forEach(b => b.onclick = e => { e.stopPropagation(); togglePlay(b.dataset.play); });
  $$('[data-trup]').forEach(b => b.onclick = guard(async e => { e.stopPropagation(); const i = +b.dataset.trup; [T[i - 1], T[i]] = [T[i], T[i - 1]]; await savePr(p, { tracks: T }); renderTracks(p); }));
}
function trackModal(p, t) {
  const isNew = !t;
  formModal({
    title: isNew ? 'New track' : 'Edit track',
    values: t ? { ...t } : { stage: 'idea' },
    fields: [
      { k: 'title', label: 'Track title', half: true }, { k: 'stage', label: 'Stage', type: 'select', half: true, options: STAGES.map(([v, l]) => ({ v, l })) },
      { k: 'beatId', label: 'Beat from your library', type: 'select', half: true, options: [{ v: '', l: '—' }, ...[...S.beats].sort((a, b) => a.name.localeCompare(b.name)).map(b => ({ v: b.id, l: b.name }))] },
      { k: 'who', label: 'Who\'s on it now', type: 'select', half: true, options: [{ v: '', l: '—' }, { v: 'me', l: 'Me' }, ...(p.contactIds || []).map(contact).filter(Boolean).map(c => ({ v: c.id, l: c.name }))] },
      { k: 'link', label: 'Untitled link (or any link)', type: 'url', placeholder: 'https://untitled.stream/…' },
      { k: 'notes', label: 'Notes (features, mix notes, lyrics status…)', type: 'textarea', rows: 3 },
    ],
    onSave: async o => { p.tracks = p.tracks || []; if (isNew) p.tracks.push({ id: uid(), ...o }); else Object.assign(t, o); await savePr(p, { tracks: p.tracks }); renderTracks(p); },
    onDelete: t ? async () => { p.tracks = p.tracks.filter(x => x.id !== t.id); await savePr(p, { tracks: p.tracks }); renderTracks(p); } : null,
  });
}
