// Instagram page: drop videos (or pick a folder), write captions, and Milo Hub posts them as Reels on your schedule.
P.instagram = 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM17.5 6.5h.01';

const igPlanOut = () => {
  const pl = S.igPlan;
  if (pl.preset === 'tw') return { mode: 'weekdays', days: [1, 4], time: pl.time, start: pl.start };
  if (pl.preset === 'custom') return { mode: 'weekdays', days: pl.days, time: pl.time, start: pl.start };
  return { mode: 'interval', every: Number(pl.preset), time: pl.time, start: pl.start };
};
const igThumb = it => `/api/igpost/thumb/${it.id}?v=${encodeURIComponent(it.createdAt || '')}`;
const igLen = s => s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '';

async function renderInstagram() {
  const r = S.igq = await api('/api/igpost').catch(e => ({ items: [], error: e.message }));
  if (!S.igSel) S.igSel = new Set();
  if (!S.igWhen) S.igWhen = 'auto';
  if (!S.igPlan) S.igPlan = { preset: '1', time: '18:00', start: today(), days: [1, 3, 5] };
  if (!S.igAt) { const d = new Date(Date.now() + 2 * 3600e3); d.setMinutes(0, 0, 0); S.igAt = new Date(d - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 16); }
  const drafts = r.items.filter(x => x.status === 'draft');
  const active = r.items.filter(x => ['queued', 'converting', 'uploading', 'processing', 'error'].includes(x.status)).sort((a, b) => new Date(a.at) - new Date(b.at));
  const posted = r.items.filter(x => x.status === 'published').sort((a, b) => new Date(b.postedAt) - new Date(a.postedAt));
  [...S.igSel].forEach(id => { if (!drafts.find(x => x.id === id)) S.igSel.delete(id); });
  const sel = drafts.filter(x => S.igSel.has(x.id));
  const capLine = it => (it.caption?.trim() ? it.caption : (r.caption || '').replace(/\{name\}/g, it.name)).split('\n')[0];

  $('#main').innerHTML = `<div class="wrap">
    <div class="head"><h1>Instagram</h1><div class="grow"></div>
      <div class="conn"><span class="dot ${r.account ? 'on' : ''}"></span>${r.account ? `<span class="muted">@${esc(r.account.username)}</span>` : '<span class="muted">Not connected</span> <a class="btn small" href="#settings">Connect</a>'}</div></div>
    ${r.account ? '' : `<div class="card" style="margin-bottom:16px"><b style="font-weight:500">Connect Instagram first</b><div class="muted small">Go to <a href="#settings">Settings → Instagram</a>. When you make the token, tick <b>instagram_content_publish</b> so Milo Hub can post.</div></div>`}

    <div class="drop" id="igDrop" style="padding:34px;margin-bottom:10px">${ic('upload')}<div style="margin-top:6px;color:var(--text);font-weight:500">Drop videos here to post as Reels</div>
      <div class="small">.mp4 or .mov, vertical works best. Dropped videos are kept only until they're posted, then deleted.</div><input type="file" multiple hidden id="igIn" accept=".mp4,.mov,.m4v,video/mp4,video/quicktime"></div>
    <div style="display:flex;gap:8px;margin-bottom:24px;flex-wrap:wrap"><button class="btn small" id="igFolder">${ic('folder')}Add a folder of videos</button><button class="btn small" id="igCap">${ic('notes')}Default caption</button><div class="grow"></div>
      <span class="muted small" style="align-self:center">Posted in the last 24h: <b style="color:var(--text)">${r.last24h || 0}</b> / ${r.limit || 50}</span></div>

    ${drafts.length ? `
    <div class="head" style="margin-bottom:10px"><h2 style="margin:0">To schedule · ${drafts.length}</h2><div class="grow"></div>
      <button class="btn small ghost" id="igAll">${S.igSel.size === drafts.length ? 'Select none' : 'Select all'}</button></div>
    <div class="table" style="margin-bottom:16px">
      <div class="tr th" style="grid-template-columns:22px 34px 1fr 1.6fr 60px 120px;cursor:default"><span></span><span></span><span>Name</span><span>Caption</span><span>Length</span><span></span></div>
      ${drafts.map((it, i) => `<div class="tr" style="grid-template-columns:22px 34px 1fr 1.6fr 60px 120px;cursor:default">
        <input type="checkbox" data-isel="${it.id}" ${S.igSel.has(it.id) ? 'checked' : ''}>
        <div style="width:30px;height:44px;border-radius:5px;background:var(--s3) url('${igThumb(it)}') center/cover"></div>
        <div style="min-width:0"><input class="input" data-iname="${it.id}" value="${esc(it.name)}">${it.warn ? `<div class="small" style="color:var(--warn);margin-top:3px">${esc(it.warn)}</div>` : ''}${it.own ? '' : '<div class="faint small ell" title="' + esc(it.src) + '">Stays in its folder</div>'}</div>
        <button class="ell" data-icap="${it.id}" style="all:unset;cursor:pointer;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;${it.caption?.trim() ? '' : 'color:var(--dim)'}" title="Edit caption">${esc(capLine(it)) || '<span class="faint">Add a caption</span>'}${it.caption?.trim() ? '' : ' <span class="faint small">(default)</span>'}</button>
        <span class="muted small">${igLen(it.duration)}</span>
        <div style="display:flex;justify-content:flex-end"><button class="iconbtn" data-iup="${it.id}" title="Move up" ${i ? '' : 'disabled'} style="transform:rotate(90deg)">${ic('left')}</button><button class="iconbtn" data-idown="${it.id}" title="Move down" ${i < drafts.length - 1 ? '' : 'disabled'} style="transform:rotate(90deg)">${ic('right')}</button><button class="iconbtn" data-icap="${it.id}" title="Edit caption">${ic('notes')}</button><button class="iconbtn" data-idel="${it.id}" title="Remove">${ic('x')}</button></div></div>`).join('')}
    </div>
    <div class="card" style="margin-bottom:8px">
      <div style="display:flex;gap:14px;align-items:flex-end;flex-wrap:wrap">
        <div class="field" style="margin:0"><label>When</label><div class="seg">${[['now', 'Post now'], ['auto', 'Spread out'], ['custom', 'Pick a date']].map(([v, l]) => `<button data-iwhen="${v}" class="${S.igWhen === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        ${S.igWhen === 'auto' ? `<div class="field" style="margin:0"><label>How often</label><select id="igPreset" style="width:160px">${PRESETS.map(([v, l]) => `<option value="${v}" ${S.igPlan.preset === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        ${S.igPlan.preset === 'custom' ? `<div class="field" style="margin:0"><label>Days</label><div class="daypick">${DAYS.map((d, i) => `<button data-iday="${i}" class="${S.igPlan.days.includes(i) ? 'on' : ''}">${d}</button>`).join('')}</div></div>` : ''}
        <div class="field" style="margin:0"><label>At</label><input type="time" class="input" id="igTime" value="${esc(S.igPlan.time)}" style="width:120px"></div>
        <div class="field" style="margin:0"><label>Starting</label><input type="date" class="input" id="igStart" value="${esc(S.igPlan.start)}" style="width:150px"></div>` : ''}
        ${S.igWhen === 'custom' ? `<div class="field" style="margin:0"><label>Posts on</label><input type="datetime-local" class="input" id="igAtIn" value="${esc(S.igAt)}" style="width:210px"></div>` : ''}
        <div class="grow"></div>
        <button class="btn primary" id="igGo" ${sel.length ? '' : 'disabled'}>${S.igWhen === 'now' ? `Post ${sel.length === 1 ? 'it' : sel.length || ''} now` : `Schedule ${sel.length} video${sel.length === 1 ? '' : 's'}`}</button>
      </div>
      <div id="igPrev" class="muted small" style="margin-top:12px">${!sel.length ? 'Select videos to see their dates. They go out in the order of this list (top first).' : S.igWhen === 'now' ? 'Posts straight away, one after the other.' : S.igWhen === 'custom' ? 'All selected videos get this time.' : 'Working out dates…'}</div>
    </div>
    <p class="faint small">Milo Hub posts from this Mac, so it needs to be on and Milo Hub open at posting time. If the Mac was asleep, missed posts go out when it wakes, spaced 90 minutes apart.</p>` : ''}

    <h2 style="margin-top:28px">Scheduled · ${active.length}</h2>
    ${active.length ? `<div class="list">${active.map(igRow).join('')}</div>` : '<p class="faint">Nothing scheduled.</p>'}
    ${posted.length ? `<div class="head" style="margin:26px 0 10px"><h2 style="margin:0">Posted · ${posted.length}</h2><div class="grow"></div><button class="btn small ghost" id="igClear">Clear list</button></div><div class="list">${posted.slice(0, 60).map(igRow).join('')}</div>` : ''}</div>`;

  const refresh = () => renderInstagram();
  const drop = $('#igDrop');
  drop.onclick = () => $('#igIn').click();
  const dropFiles = guard(async files => {
    files = [...(files || [])].filter(f => /\.(mp4|mov|m4v)$/i.test(f.name));
    if (!files.length) throw new Error('Drop .mp4 or .mov videos.');
    const fd = new FormData(); for (const f of files) fd.append('files', f);
    toast(`Adding ${files.length} video${files.length > 1 ? 's' : ''}…`);
    const res = await api('/api/igpost/drop', { method: 'POST', body: fd });
    res.added.forEach(id => S.igSel.add(id)); refresh();
  });
  $('#igIn').onchange = e => dropFiles(e.target.files);
  dnd(drop, dropFiles);
  $('#igFolder').onclick = guard(async () => {
    let p = S.remote ? null : (await api('/api/pick-folder', { method: 'POST', body: { prompt: 'Choose the folder with your Instagram videos' } })).path;
    if (S.remote) p = prompt('Folder path on your Mac');
    if (!p) return;
    toast('Reading the folder…');
    const res = await api('/api/igpost/folder', { method: 'POST', body: { path: p } });
    res.added.forEach(id => S.igSel.add(id));
    toast(`Added ${res.added.length} video${res.added.length === 1 ? '' : 's'}${res.skipped ? ` · ${res.skipped} already in the list` : ''}`); refresh();
  });
  $('#igCap').onclick = () => formModal({ title: 'Default caption', saveLabel: 'Save', values: { text: r.caption },
    fields: [{ k: 'text', label: 'Used for every video that has no caption of its own. {name} = the video\'s name, {credit} = your producer credit, {beatstars} = your store link', type: 'textarea', rows: 8 }],
    onSave: async o => { await api('/api/igpost/caption', { method: 'POST', body: { text: o.text } }); toast('Saved'); refresh(); } });
  $$('[data-icap]').forEach(b => b.onclick = guard(async () => {
    const it = r.items.find(x => x.id === b.dataset.icap);
    formModal({ title: it.name, saveLabel: 'Save caption', values: { caption: it.caption?.trim() ? it.caption : (r.caption || '').replace(/\{name\}/g, it.name) },
      fields: [{ k: 'caption', label: 'Caption (up to 2,200 characters, 30 hashtags)', type: 'textarea', rows: 10 }],
      onSave: async o => { await api(`/api/igpost/${it.id}`, { method: 'PATCH', body: { caption: o.caption } }); refresh(); },
      onDelete: async () => { await api(`/api/igpost/${it.id}`, { method: 'PATCH', body: { caption: '' } }); toast('Uses the default caption'); refresh(); } });
    const del = $('#modal [data-del]'); if (del) del.textContent = 'Use default caption';
  }));
  $('#igClear') && ($('#igClear').onclick = guard(async () => { await api('/api/igpost/clear-posted', { method: 'POST' }); refresh(); }));
  $$('[data-iretry]').forEach(b => b.onclick = guard(async () => { await api(`/api/igpost/${b.dataset.iretry}/retry`, { method: 'POST' }); refresh(); }));
  $$('[data-iunq]').forEach(b => b.onclick = guard(async () => { await api(`/api/igpost/${b.dataset.iunq}/unschedule`, { method: 'POST' }); refresh(); }));
  $$('[data-idel]').forEach(b => b.onclick = guard(async () => { const it = r.items.find(x => x.id === b.dataset.idel); if (it.status !== 'draft' && it.status !== 'published' && !confirm('Remove this video from the schedule?')) return; await api(`/api/igpost/${it.id}`, { method: 'DELETE' }); refresh(); }));
  if (active.some(x => ['converting', 'uploading', 'processing'].includes(x.status)) || active.some(x => x.status === 'queued' && new Date(x.at) <= new Date())) {
    clearTimeout(S.igTimer); S.igTimer = setTimeout(() => { if (S.view === 'instagram') refresh(); }, 6000);
  }
  if (!drafts.length) return;
  $$('[data-isel]').forEach(c => c.onchange = () => { c.checked ? S.igSel.add(c.dataset.isel) : S.igSel.delete(c.dataset.isel); refresh(); });
  $('#igAll').onclick = () => { S.igSel = S.igSel.size === drafts.length ? new Set() : new Set(drafts.map(x => x.id)); refresh(); };
  $$('[data-iname]').forEach(i => i.onchange = guard(async () => { await api(`/api/igpost/${i.dataset.iname}`, { method: 'PATCH', body: { name: i.value } }); }));
  $$('[data-iup]').forEach(b => b.onclick = guard(async () => { await api(`/api/igpost/${b.dataset.iup}/move`, { method: 'POST', body: { dir: -1 } }); refresh(); }));
  $$('[data-idown]').forEach(b => b.onclick = guard(async () => { await api(`/api/igpost/${b.dataset.idown}/move`, { method: 'POST', body: { dir: 1 } }); refresh(); }));
  $$('[data-iwhen]').forEach(b => b.onclick = () => { S.igWhen = b.dataset.iwhen; refresh(); });
  $('#igAtIn') && ($('#igAtIn').onchange = e => { S.igAt = e.target.value; });
  $('#igPreset') && ($('#igPreset').onchange = e => { S.igPlan.preset = e.target.value; refresh(); });
  $$('[data-iday]').forEach(b => b.onclick = () => { const d = +b.dataset.iday; S.igPlan.days = S.igPlan.days.includes(d) ? S.igPlan.days.filter(x => x !== d) : [...S.igPlan.days, d].sort(); refresh(); });
  $('#igTime') && ($('#igTime').onchange = e => { S.igPlan.time = e.target.value; igPreview(sel.length); });
  $('#igStart') && ($('#igStart').onchange = e => { S.igPlan.start = e.target.value; igPreview(sel.length); });
  if (S.igWhen === 'auto') igPreview(sel.length);
  $('#igGo').onclick = guard(async () => {
    if (!r.account && !confirm('Instagram isn\'t connected yet. Schedule anyway? Posts will fail until you connect it in Settings.')) return;
    if (S.igWhen === 'now' && !confirm(`Post ${sel.length} video${sel.length > 1 ? 's' : ''} on @${r.account?.username || 'Instagram'} right now?`)) return;
    if (S.igWhen === 'custom' && !S.igAt) throw new Error('Pick a date and time first.');
    await api('/api/igpost/schedule', { method: 'POST', body: { ids: sel.map(x => x.id), mode: S.igWhen, plan: igPlanOut(), at: S.igWhen === 'custom' ? new Date(S.igAt).toISOString() : undefined } });
    toast(S.igWhen === 'now' ? 'Posting now. Watch it below.' : `Scheduled ${sel.length} video${sel.length > 1 ? 's' : ''}`);
    S.igSel.clear(); refresh();
  });
}
async function igPreview(n) {
  const el = $('#igPrev'); if (!el || !n) return;
  const dates = await api('/api/igpost/plan-preview', { method: 'POST', body: { count: n, plan: igPlanOut() } }).catch(() => []);
  if (!dates.length) { el.textContent = 'Pick at least one day.'; return; }
  const f = d => new Date(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  el.innerHTML = `${n} video${n > 1 ? 's' : ''} from <b style="color:var(--text)">${f(dates[0])}</b> to <b style="color:var(--text)">${f(dates[dates.length - 1])}</b> at ${esc(S.igPlan.time)}, in list order
    <div class="chips" style="margin-top:8px">${dates.slice(0, 8).map(d => `<span class="tag">${f(d)}</span>`).join('')}${dates.length > 8 ? `<span class="tag">+${dates.length - 8} more</span>` : ''}</div>`;
}
function igRow(it) {
  const waiting = it.waitUntil && new Date(it.waitUntil) > new Date();
  const label = { queued: waiting ? 'Waiting for limit' : new Date(it.at) <= new Date() ? 'Posting soon' : 'Scheduled', converting: 'Converting', uploading: 'Uploading', processing: 'Instagram processing', published: 'Posted', error: 'Failed' }[it.status] || it.status;
  const cls = it.status === 'published' ? 'posted' : it.status === 'error' ? 'err' : 'scheduled';
  return `<div class="li" style="cursor:default"><div style="width:30px;height:44px;border-radius:5px;flex:none;background:var(--s3) url('${igThumb(it)}') center/cover"></div>
    <div class="nm" style="flex:1;min-width:0"><b>${esc(it.name)}</b><small class="ell" style="display:block">${esc((it.caption?.trim() ? it.caption : (S.igq?.caption || '').replace(/\{name\}/g, it.name)).split('\n')[0])}</small>
      ${it.error ? `<div class="err">${esc(it.error)}</div>` : it.note ? `<div class="faint small">${esc(it.note)}</div>` : ''}</div>
    <span class="st ${cls}" style="width:150px">${esc(label)}</span>
    <span class="when" style="width:150px">${it.status === 'published' ? fmtDate(it.postedAt) : it.now ? 'Right away' : fmtDate(it.at)}</span>
    <div style="display:flex;gap:6px;width:150px;justify-content:flex-end">
      ${it.permalink ? `<a class="btn small" href="${esc(it.permalink)}" target="_blank">Open</a>` : ''}
      ${it.status === 'error' ? `<button class="btn small" data-iretry="${it.id}">Retry</button>` : ''}
      ${it.status === 'queued' ? `<button class="btn small ghost" data-iunq="${it.id}" title="Back to 'To schedule'">Unschedule</button>` : ''}
      ${['queued', 'error'].includes(it.status) ? `<button class="iconbtn" data-idel="${it.id}" title="Remove">${ic('x')}</button>` : ''}</div></div>`;
}
