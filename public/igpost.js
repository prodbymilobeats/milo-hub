// Instagram page: drop videos and photos (or pick a folder), choose the post type and options, and Milo Hub posts them on your schedule.
P.instagram = 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM17.5 6.5h.01';

const IG_TYPES = { reel: 'Reel', trial: 'Trial reel', story: 'Story', photo: 'Post (photo)', carousel: 'Carousel' };
const igTypesFor = it => it.type === 'carousel' ? ['carousel'] : (it.kind === 'image' ? ['photo', 'story'] : ['reel', 'trial', 'story']);
const igPlanOut = () => {
  const pl = S.igPlan;
  const base = { times: pl.times, start: pl.start };
  if (pl.preset === 'tw') return { ...base, mode: 'weekdays', days: [1, 4] };
  if (pl.preset === 'custom') return { ...base, mode: 'weekdays', days: pl.days };
  return { ...base, mode: 'interval', every: Number(pl.preset) };
};
const igThumb = it => `/api/igpost/thumb/${it.id}?v=${encodeURIComponent(it.createdAt || '')}`;
const igLen = s => s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '';
const igCap = (it, r) => (it.caption?.trim() ? it.caption : (r.defaults?.caption || '').replace(/\{name\}/g, it.name)).split('\n')[0];
const localInput = iso => { const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 16); };
function igChips(it, r) {
  const df = r.defaults || {};
  const c = [];
  if (it.type === 'carousel') c.push(`${(it.children || []).length} items`);
  if (it.type === 'trial') c.push((it.trialStrategy || df.trialStrategy) === 'MANUAL' ? 'You decide to share' : 'Auto-shares if it does well');
  if (it.type === 'reel' && (it.shareToFeed ?? df.shareToFeed) === false) c.push('Reels tab only');
  const col = it.collaborators || (it.type !== 'story' && it.type !== 'trial' ? df.collaborators : '');
  if (col) c.push('Collab ' + col.split(/[\s,]+/).filter(Boolean).map(x => '@' + x).join(' '));
  if (it.type !== 'story' && (it.firstComment || df.firstComment)) c.push('1st comment');
  if (it.coverSec != null && it.coverSec !== '') c.push(`Cover at ${it.coverSec}s`);
  if (it.audioName) c.push('♪ ' + it.audioName);
  if (it.altText) c.push('Alt text');
  return c.map(x => `<span class="tag">${esc(x)}</span>`).join(' ');
}

async function renderInstagram() {
  const r = S.igq = await api('/api/igpost').catch(e => ({ items: [], error: e.message }));
  if (!S.igSel) S.igSel = new Set();
  if (!S.igWhen) S.igWhen = 'auto';
  if (!S.igPlan) S.igPlan = { preset: '1', times: ['18:00'], start: today(), days: [1, 3, 5] };
  if (!S.igAt) { const d = new Date(Date.now() + 2 * 3600e3); d.setMinutes(0, 0, 0); S.igAt = localInput(d); }
  const drafts = r.items.filter(x => x.status === 'draft');
  const active = r.items.filter(x => ['queued', 'converting', 'uploading', 'processing', 'error'].includes(x.status)).sort((a, b) => new Date(a.at) - new Date(b.at));
  const posted = r.items.filter(x => x.status === 'published').sort((a, b) => new Date(b.postedAt) - new Date(a.postedAt));
  [...S.igSel].forEach(id => { if (!drafts.find(x => x.id === id)) S.igSel.delete(id); });
  const sel = drafts.filter(x => S.igSel.has(x.id));
  const canCombine = sel.length >= 2 && sel.length <= 10 && !sel.some(x => x.type === 'carousel');
  const perDay = S.igPlan.times.length;
  const cols = '22px 34px 1fr 130px 1.4fr 64px 150px';

  $('#main').innerHTML = `<div class="wrap">
    <div class="head"><h1>Instagram</h1><div class="grow"></div>
      <div class="conn"><span class="dot ${r.account ? 'on' : ''}"></span>${r.account ? `<span class="muted">@${esc(r.account.username)}</span>` : '<span class="muted">Not connected</span> <a class="btn small" href="#settings">Connect</a>'}</div></div>
    ${r.account ? '' : `<div class="card" style="margin-bottom:16px"><b style="font-weight:500">Connect Instagram first</b><div class="muted small">Go to <a href="#settings">Settings → Instagram</a>. When you make the token, tick <b>instagram_content_publish</b> so Milo Hub can post.</div></div>`}

    <div class="drop" id="igDrop" style="padding:30px;margin-bottom:10px">${ic('upload')}<div style="margin-top:6px;color:var(--text);font-weight:500">Drop videos and photos here</div>
      <div class="small">Videos become Reels (or Trial reels / Stories), photos become posts. Select a few to make a carousel. Dropped files are deleted once they're posted.</div>
      <input type="file" multiple hidden id="igIn" accept=".mp4,.mov,.m4v,.jpg,.jpeg,.png,.heic,.heif,.webp,video/*,image/*"></div>
    <div style="display:flex;gap:8px;margin-bottom:8px;flex-wrap:wrap"><button class="btn small" id="igFolder">${ic('folder')}Add a folder</button><button class="btn small" id="igDefs">${ic('settings')}Defaults</button><div class="grow"></div>
      <span class="muted small" style="align-self:center">Posted in the last 24h: <b style="color:var(--text)">${r.last24h || 0}</b> / ${r.limit || 50}</span></div>
    <details style="margin-bottom:22px"><summary class="faint small" style="cursor:pointer">What can and can't be posted from Milo Hub</summary>
      <div class="muted small" style="margin-top:8px;line-height:1.6"><b style="color:var(--text);font-weight:500">Can:</b> Reels (up to 15 min, which covers long videos too; Instagram no longer has a separate long-video format), Trial reels (shown to non-followers first), Stories (photo, or video up to 60 s), photo posts, carousels (2–10 photos and videos), captions, collaborators (up to 3), a first comment, the Reel's cover frame, the name of your original audio, alt text, Reels tab only or also in the grid.<br>
      <b style="color:var(--text);font-weight:500">Only in the Instagram app:</b> music from Instagram's library, filters and effects, Story stickers (links, polls, music), tagging people or locations, a custom cover image, and editing the post after it's live.${r.account && !r.account.fb ? '<br><span style="color:var(--warn)">Photos and carousels with photos need the Facebook-login token (starting with EAA). Videos work with yours.</span>' : ''}</div></details>

    ${drafts.length ? `
    <div class="head" style="margin-bottom:10px;flex-wrap:wrap;gap:8px"><h2 style="margin:0">To schedule · ${drafts.length}</h2><div class="grow"></div>
      ${sel.length ? `<span class="muted small">${sel.length} selected</span><select id="igBulkType" style="width:auto"><option value="">Set type…</option>${['reel', 'trial', 'story', 'photo'].map(t => `<option value="${t}">${IG_TYPES[t]}</option>`).join('')}</select>
      <button class="btn small" id="igBulkOpt">Options for selected</button>${canCombine ? `<button class="btn small" id="igCombine">Make a carousel</button>` : ''}` : ''}
      <button class="btn small ghost" id="igAll">${S.igSel.size === drafts.length ? 'Select none' : 'Select all'}</button></div>
    <div class="table" style="margin-bottom:16px">
      <div class="tr th" style="grid-template-columns:${cols};cursor:default"><span></span><span></span><span>Name</span><span>Type</span><span>Caption & options</span><span>Length</span><span></span></div>
      ${drafts.map((it, i) => `<div class="tr" style="grid-template-columns:${cols};cursor:default;align-items:center">
        <input type="checkbox" data-isel="${it.id}" ${S.igSel.has(it.id) ? 'checked' : ''}>
        <div style="width:30px;height:44px;border-radius:5px;background:var(--s3) url('${igThumb(it)}') center/cover;position:relative">${it.type === 'carousel' ? `<span style="position:absolute;right:-6px;top:-6px;font-size:10px;background:var(--s1);border:1px solid var(--line);border-radius:6px;padding:0 4px">${it.children.length}</span>` : ''}</div>
        <div style="min-width:0"><input class="input" data-iname="${it.id}" value="${esc(it.name)}">${(it.warn || []).map(w => `<div class="small" style="color:var(--warn);margin-top:3px">${esc(w)}</div>`).join('')}${it.type === 'carousel' || it.own ? '' : `<div class="faint small ell" title="${esc(it.src)}">Stays in its folder</div>`}</div>
        <select data-itype="${it.id}" ${it.type === 'carousel' ? 'disabled' : ''}>${igTypesFor(it).map(t => `<option value="${t}" ${it.type === t ? 'selected' : ''}>${IG_TYPES[t]}</option>`).join('')}</select>
        <button data-iopt="${it.id}" style="all:unset;cursor:pointer;min-width:0" title="Caption and options">
          <div class="ell" style="${it.caption?.trim() ? '' : 'color:var(--dim)'}">${it.type === 'story' ? '<span class="faint">Stories have no caption</span>' : esc(igCap(it, r)) || '<span class="faint">Add a caption</span>'}${it.type !== 'story' && !it.caption?.trim() ? ' <span class="faint small">(default)</span>' : ''}</div>
          <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:3px">${igChips(it, r)}</div></button>
        <span class="muted small">${it.type === 'carousel' ? '' : it.kind === 'image' ? 'Photo' : igLen(it.duration)}</span>
        <div style="display:flex;justify-content:flex-end"><button class="iconbtn" data-iup="${it.id}" title="Move up" ${i ? '' : 'disabled'} style="transform:rotate(90deg)">${ic('left')}</button><button class="iconbtn" data-idown="${it.id}" title="Move down" ${i < drafts.length - 1 ? '' : 'disabled'} style="transform:rotate(90deg)">${ic('right')}</button>
          ${it.type === 'carousel' ? `<button class="iconbtn" data-isplit="${it.id}" title="Split the carousel back into single posts">${ic('shuffle')}</button>` : ''}<button class="iconbtn" data-iopt="${it.id}" title="Caption and options">${ic('notes')}</button><button class="iconbtn" data-idel="${it.id}" title="Remove">${ic('x')}</button></div></div>`).join('')}
    </div>
    <div class="card" style="margin-bottom:8px">
      <div style="display:flex;gap:14px;align-items:flex-end;flex-wrap:wrap">
        <div class="field" style="margin:0"><label>When</label><div class="seg">${[['now', 'Post now'], ['auto', 'Spread out'], ['custom', 'Pick a date']].map(([v, l]) => `<button data-iwhen="${v}" class="${S.igWhen === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        ${S.igWhen === 'auto' ? `<div class="field" style="margin:0"><label>Which days</label><select id="igPreset" style="width:160px">${PRESETS.map(([v, l]) => `<option value="${v}" ${S.igPlan.preset === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        ${S.igPlan.preset === 'custom' ? `<div class="field" style="margin:0"><label>Days</label><div class="daypick">${DAYS.map((d, i) => `<button data-iday="${i}" class="${S.igPlan.days.includes(i) ? 'on' : ''}">${d}</button>`).join('')}</div></div>` : ''}
        <div class="field" style="margin:0"><label>At${perDay > 1 ? ` · ${perDay} posts a day` : ''}</label><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">${S.igPlan.times.map((t, i) => `<span style="display:inline-flex;align-items:center"><input type="time" class="input" data-itime="${i}" value="${esc(t)}" style="width:112px">${perDay > 1 ? `<button class="iconbtn" data-itimedel="${i}" title="Remove this time">${ic('x')}</button>` : ''}</span>`).join('')}
          <button class="btn small ghost" id="igTimeAdd" title="Post more than once a day">${ic('plus')}Time</button></div></div>
        <div class="field" style="margin:0"><label>Starting</label><input type="date" class="input" id="igStart" value="${esc(S.igPlan.start)}" style="width:150px"></div>` : ''}
        ${S.igWhen === 'custom' ? `<div class="field" style="margin:0"><label>Posts on</label><input type="datetime-local" class="input" id="igAtIn" value="${esc(S.igAt)}" style="width:210px"></div>` : ''}
        <div class="grow"></div>
        <button class="btn primary" id="igGo" ${sel.length ? '' : 'disabled'}>${S.igWhen === 'now' ? `Post ${sel.length === 1 ? 'it' : sel.length || ''} now` : `Schedule ${sel.length} post${sel.length === 1 ? '' : 's'}`}</button>
      </div>
      <div id="igPrev" class="muted small" style="margin-top:12px">${!sel.length ? 'Select posts to see their dates. They go out in the order of this list (top first).' : S.igWhen === 'now' ? 'Posts straight away, one after the other.' : S.igWhen === 'custom' ? 'All selected posts get this time.' : 'Working out dates…'}</div>
    </div>
    <p class="faint small">Milo Hub posts from this Mac, so it needs to be on with Milo Hub open at posting time. If the Mac was asleep, missed posts go out when it wakes, 90 minutes apart.</p>` : ''}

    <h2 style="margin-top:28px">Scheduled · ${active.length}</h2>
    ${active.length ? `<div class="list">${active.map(igRow).join('')}</div>` : '<p class="faint">Nothing scheduled.</p>'}
    ${posted.length ? `<div class="head" style="margin:26px 0 10px"><h2 style="margin:0">Posted · ${posted.length}</h2><div class="grow"></div><button class="btn small ghost" id="igClear">Clear list</button></div><div class="list">${posted.slice(0, 60).map(igRow).join('')}</div>` : ''}</div>`;

  const refresh = () => renderInstagram();
  const drop = $('#igDrop');
  drop.onclick = () => $('#igIn').click();
  const dropFiles = guard(async files => {
    files = [...(files || [])].filter(f => /\.(mp4|mov|m4v|jpe?g|png|heic|heif|webp)$/i.test(f.name));
    if (!files.length) throw new Error('Drop videos (.mp4, .mov) or photos (.jpg, .png, .heic).');
    const fd = new FormData(); for (const f of files) fd.append('files', f);
    toast(`Adding ${files.length} file${files.length > 1 ? 's' : ''}…`);
    const res = await api('/api/igpost/drop', { method: 'POST', body: fd });
    res.added.forEach(id => S.igSel.add(id)); refresh();
  });
  $('#igIn').onchange = e => dropFiles(e.target.files);
  dnd(drop, dropFiles);
  $('#igFolder').onclick = guard(async () => {
    let p = S.remote ? prompt('Folder path on your Mac') : (await api('/api/pick-folder', { method: 'POST', body: { prompt: 'Choose the folder with your Instagram videos or photos' } })).path;
    if (!p) return;
    toast('Reading the folder…');
    const res = await api('/api/igpost/folder', { method: 'POST', body: { path: p } });
    res.added.forEach(id => S.igSel.add(id));
    toast(`Added ${res.added.length} file${res.added.length === 1 ? '' : 's'}${res.skipped ? ` · ${res.skipped} already in the list` : ''}`); refresh();
  });
  $('#igDefs').onclick = () => {
    const df = r.defaults || {};
    formModal({ title: 'Defaults for new posts', saveLabel: 'Save', values: { ...df, collaborators: df.collaborators || '' },
      fields: [
        { k: 'caption', label: 'Caption for posts without their own. {name} = file name, {credit} = your producer credit, {beatstars} = your store link', type: 'textarea', rows: 6 },
        { k: 'firstComment', label: 'First comment, posted right after (leave empty for none). Same {name} tags work', type: 'textarea', rows: 3, placeholder: 'e.g. more hashtags, or "Full beat on BeatStars, link in bio"' },
        { k: 'collaborators', label: 'Collaborators (up to 3 usernames, comma separated)', placeholder: '@artist, @producer', half: true },
        { k: 'videoType', label: 'New videos become', type: 'select', half: true, options: [{ v: 'reel', l: 'Reel' }, { v: 'trial', l: 'Trial reel' }, { v: 'story', l: 'Story' }] },
        { k: 'trialStrategy', label: 'Trial reels', type: 'select', half: true, options: [{ v: 'SS_PERFORMANCE', l: 'Share to followers automatically if it does well' }, { v: 'MANUAL', l: 'I decide in the app whether to share it' }] },
        { k: 'shareToFeed', label: 'Reels', type: 'check', text: 'Also show Reels in the main grid (not only the Reels tab)', half: true },
      ],
      onSave: async o => { await api('/api/igpost/defaults', { method: 'POST', body: o }); toast('Saved'); refresh(); } });
  };
  const optFields = it => {
    const t = it.type, vid = it.kind === 'video' || t === 'carousel';
    const f = [{ k: 'name', label: 'Name (only for you, and {name} in captions)' }];
    if (t !== 'story') f.push({ k: 'caption', label: 'Caption (2,200 characters, 30 hashtags max). Empty = default caption', type: 'textarea', rows: 7 },
      { k: 'firstComment', label: 'First comment (empty = default)', type: 'textarea', rows: 2 });
    if (t !== 'story' && t !== 'trial') f.push({ k: 'collaborators', label: 'Collaborators (up to 3, empty = default)', placeholder: '@artist', half: true });
    if (t === 'trial') f.push({ k: 'trialStrategy', label: 'After the trial', type: 'select', half: true, options: [{ v: 'SS_PERFORMANCE', l: 'Share automatically if it does well' }, { v: 'MANUAL', l: 'I decide in the app' }] });
    if (t === 'reel') f.push({ k: 'shareToFeed', label: 'Where', type: 'check', text: 'Also show in the main grid', half: true });
    if ((t === 'reel' || t === 'trial') && vid) f.push({ k: 'coverSec', label: 'Cover frame: second of the video (empty = first frame)', placeholder: 'e.g. 4.5', half: true }, { k: 'audioName', label: 'Name of your original audio (can be set once)', placeholder: 'e.g. Milo - Night Drive', half: true });
    if (t === 'photo') f.push({ k: 'altText', label: 'Alt text (describes the photo for screen readers)', type: 'textarea', rows: 2 });
    return f;
  };
  const df = r.defaults || {};
  $$('[data-iopt]').forEach(b => b.onclick = () => {
    const it = r.items.find(x => x.id === b.dataset.iopt);
    formModal({ title: `${IG_TYPES[it.type]} · ${it.name}`, saveLabel: 'Save',
      values: { name: it.name, caption: it.caption || '', firstComment: it.firstComment || '', collaborators: it.collaborators || '', trialStrategy: it.trialStrategy || df.trialStrategy, shareToFeed: it.shareToFeed ?? df.shareToFeed, coverSec: it.coverSec ?? '', audioName: it.audioName || '', altText: it.altText || '' },
      fields: optFields(it),
      onSave: async o => { await api(`/api/igpost/${it.id}`, { method: 'PATCH', body: o }); refresh(); } });
    if (it.type !== 'story' && !it.caption) { const ta = $('#modal [data-f="caption"]'); if (ta) ta.placeholder = (df.caption || '').replace(/\{name\}/g, it.name); }
  });
  $('#igBulkOpt') && ($('#igBulkOpt').onclick = () => formModal({ title: `Options for ${sel.length} posts`, saveLabel: 'Apply', values: {},
    fields: [{ k: 'caption', label: 'Caption (empty = leave as is)', type: 'textarea', rows: 5 }, { k: 'firstComment', label: 'First comment (empty = leave as is)', type: 'textarea', rows: 2 }, { k: 'collaborators', label: 'Collaborators (empty = leave as is)', placeholder: '@artist' }],
    onSave: async o => { const p = {}; for (const [k, v] of Object.entries(o)) if (v) p[k] = v; if (!Object.keys(p).length) return; const res = await api('/api/igpost/bulk', { method: 'POST', body: { ids: sel.map(x => x.id), patch: p } }); toast(`Updated ${res.n}`); refresh(); } }));
  $('#igBulkType') && ($('#igBulkType').onchange = guard(async e => { if (!e.target.value) return; const res = await api('/api/igpost/bulk', { method: 'POST', body: { ids: sel.map(x => x.id), patch: { type: e.target.value } } }); toast(`${res.n} set to ${IG_TYPES[e.target.value]}`); refresh(); }));
  $('#igCombine') && ($('#igCombine').onclick = guard(async () => { await api('/api/igpost/combine', { method: 'POST', body: { ids: sel.map(x => x.id) } }); S.igSel.clear(); toast('Carousel made. Its caption is the first item\'s.'); refresh(); }));
  $('#igClear') && ($('#igClear').onclick = guard(async () => { await api('/api/igpost/clear-posted', { method: 'POST' }); refresh(); }));
  $$('[data-iretry]').forEach(b => b.onclick = guard(async () => { await api(`/api/igpost/${b.dataset.iretry}/retry`, { method: 'POST' }); refresh(); }));
  $$('[data-iunq]').forEach(b => b.onclick = guard(async () => { await api(`/api/igpost/${b.dataset.iunq}/unschedule`, { method: 'POST' }); refresh(); }));
  $$('[data-iwhenedit]').forEach(b => b.onclick = () => { const it = r.items.find(x => x.id === b.dataset.iwhenedit);
    formModal({ title: `Move "${it.name}"`, saveLabel: 'Move', values: { at: localInput(it.at) }, fields: [{ k: 'at', label: 'Posts on', type: 'datetime-local' }],
      onSave: async o => { await api(`/api/igpost/${it.id}/reschedule`, { method: 'POST', body: { at: new Date(o.at).toISOString() } }); toast('Moved'); refresh(); } }); });
  $$('[data-idel]').forEach(b => b.onclick = guard(async () => { const it = r.items.find(x => x.id === b.dataset.idel); if (it.status !== 'draft' && it.status !== 'published' && !confirm('Remove this post from the schedule?')) return; await api(`/api/igpost/${it.id}`, { method: 'DELETE' }); refresh(); }));
  $$('[data-isplit]').forEach(b => b.onclick = guard(async () => { await api(`/api/igpost/${b.dataset.isplit}/split`, { method: 'POST' }); refresh(); }));
  if (active.some(x => ['converting', 'uploading', 'processing'].includes(x.status)) || active.some(x => x.status === 'queued' && new Date(x.at) <= new Date())) {
    clearTimeout(S.igTimer); S.igTimer = setTimeout(() => { if (S.view === 'instagram') refresh(); }, 6000);
  }
  if (!drafts.length) return;
  $$('[data-isel]').forEach(c => c.onchange = () => { c.checked ? S.igSel.add(c.dataset.isel) : S.igSel.delete(c.dataset.isel); refresh(); });
  $('#igAll').onclick = () => { S.igSel = S.igSel.size === drafts.length ? new Set() : new Set(drafts.map(x => x.id)); refresh(); };
  $$('[data-iname]').forEach(i => i.onchange = guard(async () => { await api(`/api/igpost/${i.dataset.iname}`, { method: 'PATCH', body: { name: i.value } }); }));
  $$('[data-itype]').forEach(s => s.onchange = guard(async () => { await api(`/api/igpost/${s.dataset.itype}`, { method: 'PATCH', body: { type: s.value } }); refresh(); }));
  $$('[data-iup]').forEach(b => b.onclick = guard(async () => { await api(`/api/igpost/${b.dataset.iup}/move`, { method: 'POST', body: { dir: -1 } }); refresh(); }));
  $$('[data-idown]').forEach(b => b.onclick = guard(async () => { await api(`/api/igpost/${b.dataset.idown}/move`, { method: 'POST', body: { dir: 1 } }); refresh(); }));
  $$('[data-iwhen]').forEach(b => b.onclick = () => { S.igWhen = b.dataset.iwhen; refresh(); });
  $('#igAtIn') && ($('#igAtIn').onchange = e => { S.igAt = e.target.value; });
  $('#igPreset') && ($('#igPreset').onchange = e => { S.igPlan.preset = e.target.value; refresh(); });
  $$('[data-iday]').forEach(b => b.onclick = () => { const d = +b.dataset.iday; S.igPlan.days = S.igPlan.days.includes(d) ? S.igPlan.days.filter(x => x !== d) : [...S.igPlan.days, d].sort(); refresh(); });
  $$('[data-itime]').forEach(i => i.onchange = () => { S.igPlan.times[+i.dataset.itime] = i.value; igPreview(sel.length); });
  $$('[data-itimedel]').forEach(b => b.onclick = () => { S.igPlan.times.splice(+b.dataset.itimedel, 1); refresh(); });
  $('#igTimeAdd') && ($('#igTimeAdd').onclick = () => { const last = S.igPlan.times[S.igPlan.times.length - 1] || '12:00'; const h = (+last.split(':')[0] + 5) % 24; S.igPlan.times.push(`${String(h).padStart(2, '0')}:00`); refresh(); });
  $('#igStart') && ($('#igStart').onchange = e => { S.igPlan.start = e.target.value; igPreview(sel.length); });
  if (S.igWhen === 'auto') igPreview(sel.length);
  $('#igGo').onclick = guard(async () => {
    if (!r.account && !confirm('Instagram isn\'t connected yet. Schedule anyway? Posts will fail until you connect it in Settings.')) return;
    if (S.igWhen === 'now' && !confirm(`Post ${sel.length} post${sel.length > 1 ? 's' : ''} on @${r.account?.username || 'Instagram'} right now?`)) return;
    if (S.igWhen === 'custom' && !S.igAt) throw new Error('Pick a date and time first.');
    await api('/api/igpost/schedule', { method: 'POST', body: { ids: sel.map(x => x.id), mode: S.igWhen, plan: igPlanOut(), at: S.igWhen === 'custom' ? new Date(S.igAt).toISOString() : undefined } });
    toast(S.igWhen === 'now' ? 'Posting now. Watch it below.' : `Scheduled ${sel.length} post${sel.length > 1 ? 's' : ''}`);
    S.igSel.clear(); refresh();
  });
}
async function igPreview(n) {
  const el = $('#igPrev'); if (!el || !n) return;
  const dates = await api('/api/igpost/plan-preview', { method: 'POST', body: { count: n, plan: igPlanOut() } }).catch(() => []);
  if (!dates.length) { el.textContent = 'Pick at least one day and one time.'; return; }
  const f = d => new Date(d).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const fd = d => new Date(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  el.innerHTML = `${n} post${n > 1 ? 's' : ''} from <b style="color:var(--text)">${fd(dates[0])}</b> to <b style="color:var(--text)">${fd(dates[dates.length - 1])}</b>, in list order
    <div class="chips" style="margin-top:8px">${dates.slice(0, 8).map(d => `<span class="tag">${f(d)}</span>`).join('')}${dates.length > 8 ? `<span class="tag">+${dates.length - 8} more</span>` : ''}</div>`;
}
function igRow(it) {
  const waiting = it.waitUntil && new Date(it.waitUntil) > new Date();
  const label = { queued: waiting ? 'Waiting for limit' : new Date(it.at) <= new Date() ? 'Posting soon' : 'Scheduled', converting: 'Converting', uploading: 'Uploading', processing: 'Instagram processing', published: 'Posted', error: 'Failed' }[it.status] || it.status;
  const cls = it.status === 'published' ? 'posted' : it.status === 'error' ? 'err' : 'scheduled';
  const canMove = ['queued', 'error'].includes(it.status);
  return `<div class="li" style="cursor:default"><div style="width:30px;height:44px;border-radius:5px;flex:none;background:var(--s3) url('${igThumb(it)}') center/cover"></div>
    <div class="nm" style="flex:1;min-width:0"><b>${esc(it.name)} <span class="tag" style="margin-left:6px">${esc(IG_TYPES[it.type] || 'Reel')}</span></b><small class="ell" style="display:block">${it.type === 'story' ? '' : esc(igCap(it, S.igq || {}))}</small>
      ${it.error ? `<div class="err">${esc(it.error)}</div>` : it.note ? `<div class="faint small">${esc(it.note)}</div>` : ''}</div>
    <span class="st ${cls}" style="width:150px">${esc(label)}</span>
    ${canMove ? `<button class="when" data-iwhenedit="${it.id}" style="all:unset;cursor:pointer;width:150px;font-size:12px;color:var(--dim)" title="Change the date">${it.now ? 'Right away' : fmtDate(it.at)} ✎</button>` : `<span class="when" style="width:150px">${it.status === 'published' ? fmtDate(it.postedAt) : it.now ? 'Right away' : fmtDate(it.at)}</span>`}
    <div style="display:flex;gap:6px;width:170px;justify-content:flex-end">
      ${it.permalink ? `<a class="btn small" href="${esc(it.permalink)}" target="_blank">Open</a>` : ''}
      ${it.status === 'error' ? `<button class="btn small" data-iretry="${it.id}">Retry</button>` : ''}
      ${canMove ? `<button class="btn small ghost" data-iunq="${it.id}" title="Back to 'To schedule'">Unschedule</button><button class="iconbtn" data-idel="${it.id}" title="Remove">${ic('x')}</button>` : ''}</div></div>`;
}
