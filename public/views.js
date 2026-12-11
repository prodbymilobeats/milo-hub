// Milo Hub — productivity views: home, calendar, to-do, sessions, contacts, email, notes.
const EVC = { post: '#ffffff', session: '#7aa2ff', task: '#f5a524', revision: '#f472b6', email: '#3ecf8e' };
const EVL = { post: 'YouTube post', session: 'Session', task: 'Task', revision: 'Revision', email: 'Email' };

function dueLabel(t) {
  if (!t.due) return '';
  const d = t.due, td = today();
  const cls = !t.done && d < td ? 'late' : d === td ? 'today' : '';
  const txt = d === td ? 'Today' : d === ymd(Date.now() + 864e5) ? 'Tomorrow' : fmtDay(d);
  return `<span class="due ${cls}">${txt}</span>`;
}

function allEvents() {
  const ev = [];
  for (const b of S.beats) {
    const y = b.youtube || {};
    const when = y.publishAt || (['published', 'uploaded-private'].includes(y.status) ? y.uploadedAt : null);
    if (when && y.status !== 'none' && y.status !== 'error') ev.push({ date: ymd(when), time: new Date(when).toTimeString().slice(0, 5), type: 'post', title: b.name, ref: b.id, done: y.status === 'published' });
  }
  for (const s of S.sessions) if (s.date) ev.push({ date: s.date, time: s.time || '', type: 'session', title: s.title || 'Session', ref: s.id, done: s.date < today() });
  for (const t of S.tasks) if (t.due) ev.push({ date: t.due, time: '', type: t.kind === 'revision' ? 'revision' : 'task', title: t.title, ref: t.id, done: !!t.done });
  for (const e of S.emails) if (e.status === 'scheduled' && e.sendAt) ev.push({ date: ymd(e.sendAt), time: new Date(e.sendAt).toTimeString().slice(0, 5), type: 'email', title: e.subject, ref: e.id });
  return ev.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}
function openEvent(e) {
  if (e.type === 'post') openBeat(e.ref);
  else if (e.type === 'session') sessionModal(S.sessions.find(s => s.id === e.ref));
  else if (e.type === 'task' || e.type === 'revision') taskModal(S.tasks.find(t => t.id === e.ref));
  else if (e.type === 'email') { S.mailTab = 'scheduled'; location.hash = '#email'; }
}
const evRow = e => `<div class="li" data-ev='${esc(JSON.stringify({ type: e.type, ref: e.ref }))}'><span class="dotc" style="background:${EVC[e.type]}"></span>
  <div class="nm" style="flex:1"><b style="${e.done ? 'color:var(--faint);text-decoration:line-through' : ''}">${esc(e.title)}</b><small>${EVL[e.type]}</small></div>
  <span class="when">${e.date === today() ? 'Today' : fmtDay(e.date)}${e.time ? ' · ' + e.time : ''}</span></div>`;
function bindEvents(root = document) {
  $$('[data-ev]', root).forEach(el => el.onclick = () => openEvent(JSON.parse(el.dataset.ev)));
}

// ---------- home ----------
function renderHome() {
  const h = new Date().getHours();
  const hello = h < 5 ? 'Late night session' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const td = today(), in14 = ymd(Date.now() + 14 * 864e5);
  const upcoming = allEvents().filter(e => e.date >= td && e.date <= in14 && !e.done).slice(0, 8);
  const openRevs = S.tasks.filter(t => !t.done).sort((a, b) => String(a.due || '9').localeCompare(String(b.due || '9'))).slice(0, 6);
  const recent = S.beats.filter(b => b.source !== 'drop').sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5);
  const scheduled = S.beats.filter(b => b.youtube?.status === 'scheduled').length;
  const ps = S.poolStats || {};
  $('#main').innerHTML = `<div class="wrap">
    <div class="head"><div><h1>${hello}, ${esc(S.settings.producerName || 'Milo')}</h1><div class="muted" style="margin-top:2px">${new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</div></div><div class="grow"></div>
      <button class="btn" id="qImport">${ic('upload')}Import</button><button class="btn" id="qSession">${ic('sessions')}Session</button><button class="btn" id="qTask">${ic('plus')}Task</button><button class="btn primary" id="qMail">${ic('email')}Email</button></div>
    <div class="stats">
      <div class="stat"><b>${S.beats.filter(b => b.source !== 'drop').length}</b><span>beats</span></div>
      <div class="stat"><b>${scheduled}</b><span>posts scheduled</span></div>
      <div class="stat"><b>${S.tasks.filter(t => !t.done).length}</b><span>open to-dos</span></div>
      <div class="stat"><b>${ps.free ?? 0}</b><span>unused covers</span></div>
    </div>
    ${scheduled > (ps.free || 0) || (ps.free ?? 0) < 3 ? `<div class="card" style="margin-bottom:18px;display:flex;align-items:center;gap:12px"><span class="dotc" style="background:var(--warn)"></span><span style="flex:1">Your cover pool is running low (${ps.free || 0} left). Add more pictures so every video keeps its own image.</span><a class="btn small" href="#covers">Add covers</a></div>` : ''}
    <div class="grid3">
      <div><h2>Next 2 weeks</h2>${upcoming.length ? `<div class="list">${upcoming.map(evRow).join('')}</div>` : '<div class="empty" style="padding:30px">Nothing planned. <a href="#calendar">Open calendar</a></div>'}</div>
      <div><h2>To-do</h2>${openRevs.length ? `<div class="list">${openRevs.map(taskRow).join('')}</div>` : '<div class="empty" style="padding:30px">All clear</div>'}</div>
      <div><h2>Recently added</h2>${recent.length ? `<div class="list">${recent.map(b => `<div class="li" data-ob="${b.id}"><div class="cov" style="background-image:url('${cover(b)}')"><button data-play="${b.id}">${PLAY}</button></div><div class="nm" style="flex:1"><b>${esc(b.name)}</b><small>${esc(artistsLabel(b))}</small></div><span class="st ${b.status}"></span></div>`).join('')}</div>` : '<div class="empty" style="padding:30px">No beats yet. <a href="#library">Import</a></div>'}</div>
    </div></div>`;
  bindEvents();
  bindTasks(renderHome);
  $$('[data-ob]').forEach(r => r.onclick = e => { if (e.target.closest('[data-play]')) { e.stopPropagation(); togglePlay(r.dataset.ob); return; } openBeat(r.dataset.ob); });
  $('#qImport').onclick = openImport;
  $('#qSession').onclick = () => sessionModal(null, renderHome);
  $('#qTask').onclick = () => taskModal(null, renderHome);
  $('#qMail').onclick = () => { S.mailTab = 'compose'; location.hash = '#email'; };
}

// ---------- tasks / revisions ----------
function taskRow(t) {
  const b = t.beatId && beat(t.beatId), c = t.contactId && contact(t.contactId);
  return `<div class="task ${t.done ? 'done' : ''}"><input type="checkbox" data-tdone="${t.id}" ${t.done ? 'checked' : ''}>
    <div class="t" data-tedit="${t.id}"><b>${esc(t.title)}</b><div class="meta">${t.kind === 'revision' ? '<span class="tag" style="color:#f472b6">revision</span>' : ''}${b ? `<span class="tag">${esc(b.name)}</span>` : ''}${c ? `<span class="tag">${esc(c.name)}</span>` : ''}</div></div>${dueLabel(t)}</div>`;
}
function bindTasks(rerender) {
  $$('[data-tdone]').forEach(c => c.onchange = guard(async () => { await cUpdate('tasks', c.dataset.tdone, { done: c.checked, doneAt: c.checked ? new Date().toISOString() : null }); rerender(); renderNav(); }));
  $$('[data-tedit]').forEach(t => t.onclick = () => taskModal(S.tasks.find(x => x.id === t.dataset.tedit), rerender));
}
function taskModal(t, after) {
  const isNew = !t || !t.id;
  const v = t || {};
  formModal({
    title: isNew ? (v.kind === 'revision' ? 'New revision' : 'New task') : (v.kind === 'revision' ? 'Revision' : 'Task'),
    values: { kind: 'task', ...v },
    fields: [
      { k: 'title', label: 'What needs doing', placeholder: v.kind === 'revision' ? 'Lower the 808, add a 4-bar intro…' : 'Finish 3 beats for the pack…' },
      { k: 'kind', label: 'Type', type: 'select', half: true, options: [{ v: 'task', l: 'Task' }, { v: 'revision', l: 'Revision (change on a beat)' }] },
      { k: 'due', label: 'Due', type: 'date', half: true },
      { k: 'beatId', label: 'Beat', type: 'select', half: true, options: [{ v: '', l: '—' }, ...S.beats.map(b => ({ v: b.id, l: b.name }))] },
      { k: 'contactId', label: 'For / from', type: 'select', half: true, options: [{ v: '', l: '—' }, ...S.contacts.map(c => ({ v: c.id, l: c.name }))] },
      { k: 'notes', label: 'Notes', type: 'textarea', rows: 3 },
      ...(isNew ? [] : [{ k: 'done', label: 'Status', type: 'check', text: 'Done' }]),
    ],
    onSave: async o => {
      if (!o.title) throw new Error('Give it a title');
      if (isNew) await cCreate('tasks', { ...o, done: false }); else await cUpdate('tasks', v.id, o);
      (after || render)(); renderNav();
    },
    onDelete: isNew ? null : async () => { await cDelete('tasks', v.id); (after || render)(); renderNav(); },
  });
}
function renderTodo() {
  const f = S.todoF || 'open', k = S.todoK || 'all';
  let list = S.tasks.filter(t => (f === 'all' || (f === 'open' ? !t.done : t.done)) && (k === 'all' || (k === 'revision' ? t.kind === 'revision' : t.kind !== 'revision')));
  const td = today(), wk = ymd(Date.now() + 7 * 864e5);
  const groups = f === 'done' ? [['Done', list.sort((a, b) => new Date(b.doneAt || 0) - new Date(a.doneAt || 0))]] : [
    ['Overdue', list.filter(t => t.due && t.due < td && !t.done)],
    ['Today', list.filter(t => t.due === td)],
    ['Next 7 days', list.filter(t => t.due > td && t.due <= wk)],
    ['Later', list.filter(t => t.due > wk)],
    ['No date', list.filter(t => !t.due)],
    ...(f === 'all' ? [['Done (overdue)', list.filter(t => t.due && t.due < td && t.done)]] : []),
  ].map(([n, l]) => [n, l.sort((a, b) => String(a.due || '').localeCompare(String(b.due || '')))]);
  $('#main').innerHTML = `<div class="wrap" style="max-width:860px">
    <div class="head"><h1>To-do</h1><div class="grow"></div>
      <div class="seg">${['open', 'done', 'all'].map(x => `<button data-tf="${x}" class="${f === x ? 'on' : ''}">${{ open: 'Open', done: 'Done', all: 'All' }[x]}</button>`).join('')}</div>
      <div class="seg">${['all', 'task', 'revision'].map(x => `<button data-tk="${x}" class="${k === x ? 'on' : ''}">${{ all: 'Everything', task: 'Tasks', revision: 'Revisions' }[x]}</button>`).join('')}</div></div>
    <div class="addbar"><input class="input" id="tTitle" placeholder="Add a task or revision. Press Enter to add"><select id="tKind" style="width:130px"><option value="task">Task</option><option value="revision">Revision</option></select>
      <select id="tBeat" style="width:170px"><option value="">No beat</option>${S.beats.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select>
      <input type="date" class="input" id="tDue" style="width:150px"><button class="btn primary" id="tAdd">Add</button></div>
    ${groups.filter(([, l]) => l.length).map(([n, l]) => `<h2 style="margin-top:18px">${n} · ${l.length}</h2><div class="list">${l.map(taskRow).join('')}</div>`).join('') || '<div class="empty"><b>Nothing here</b>Add tasks for your week and revisions artists ask for on beats.</div>'}</div>`;
  $$('[data-tf]').forEach(b => b.onclick = () => { S.todoF = b.dataset.tf; renderTodo(); });
  $$('[data-tk]').forEach(b => b.onclick = () => { S.todoK = b.dataset.tk; renderTodo(); });
  const add = guard(async () => {
    const title = $('#tTitle').value.trim(); if (!title) return;
    await cCreate('tasks', { title, kind: $('#tKind').value, beatId: $('#tBeat').value, due: $('#tDue').value, done: false });
    renderTodo(); renderNav(); $('#tTitle').focus();
  });
  $('#tAdd').onclick = add;
  $('#tTitle').onkeydown = e => { if (e.key === 'Enter') add(); };
  bindTasks(renderTodo);
}

// ---------- calendar ----------
function renderCalendar() {
  const m = S.calMonth ? new Date(S.calMonth) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  S.calMonth = m.toISOString();
  const sel = S.calSel || today();
  const start = new Date(m); start.setDate(1 - ((m.getDay() + 6) % 7)); // Monday start
  const evs = allEvents();
  const byDay = {};
  for (const e of evs) (byDay[e.date] = byDay[e.date] || []).push(e);
  const cells = [];
  for (let i = 0; i < 42; i++) { const d = new Date(start); d.setDate(start.getDate() + i); cells.push(d); }
  const selEv = byDay[sel] || [];
  $('#main').innerHTML = `<div class="wrap" style="max-width:1280px">
    <div class="head"><h1>${m.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h1>
      <button class="iconbtn" id="cPrev">${ic('left')}</button><button class="iconbtn" id="cNext">${ic('right')}</button><button class="btn small" id="cToday">Today</button>
      <div class="grow"></div><div class="legend">${Object.keys(EVC).map(k => `<span><i class="dotc" style="background:${EVC[k]}"></i>${EVL[k]}</span>`).join('')}</div></div>
    <div style="display:grid;grid-template-columns:1fr 300px;gap:18px">
      <div class="cal">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<div class="dow">${d}</div>`).join('')}
        ${cells.map(d => { const k = ymd(d); const list = byDay[k] || []; return `<div class="day ${d.getMonth() !== m.getMonth() ? 'out' : ''} ${k === today() ? 'today' : ''} ${k === sel ? 'sel' : ''}" data-day="${k}">
          <span class="num">${d.getDate()}</span>${list.slice(0, 3).map(e => `<div class="ev ${e.done ? 'done' : ''}"><i class="dotc" style="background:${EVC[e.type]}"></i>${esc(e.title)}</div>`).join('')}${list.length > 3 ? `<div class="faint small" style="margin-top:2px">+${list.length - 3} more</div>` : ''}</div>`; }).join('')}
      </div>
      <div><div class="card" style="position:sticky;top:0">
        <h3>${sel === today() ? 'Today' : new Date(sel + 'T12:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
        <div class="faint small" style="margin-bottom:12px">${selEv.length} item${selEv.length === 1 ? '' : 's'}</div>
        ${selEv.length ? `<div class="list" style="margin-bottom:14px">${selEv.map(evRow).join('')}</div>` : '<p class="muted small">Nothing on this day.</p>'}
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn small" id="cSess">${ic('sessions')}Session</button><button class="btn small" id="cTask">${ic('plus')}Task</button><button class="btn small" id="cRev">${ic('plus')}Revision</button></div>
      </div></div>
    </div></div>`;
  const shift = n => { const d = new Date(m); d.setMonth(d.getMonth() + n); S.calMonth = d.toISOString(); renderCalendar(); };
  $('#cPrev').onclick = () => shift(-1); $('#cNext').onclick = () => shift(1);
  $('#cToday').onclick = () => { S.calMonth = null; S.calSel = today(); renderCalendar(); };
  $$('[data-day]').forEach(d => d.onclick = () => { S.calSel = d.dataset.day; renderCalendar(); });
  $$('[data-day]').forEach(d => d.ondblclick = () => sessionModal({ date: d.dataset.day }, renderCalendar));
  bindEvents($('#main'));
  $('#cSess').onclick = () => sessionModal({ date: sel }, renderCalendar);
  $('#cTask').onclick = () => taskModal({ due: sel, kind: 'task' }, renderCalendar);
  $('#cRev').onclick = () => taskModal({ due: sel, kind: 'revision' }, renderCalendar);
}

// ---------- sessions ----------
function sessionModal(s, after) {
  const isNew = !s || !s.id;
  const v = { date: today(), time: '20:00', duration: '3', ...(s || {}) };
  formModal({
    title: isNew ? 'New session' : 'Session',
    values: v,
    fields: [
      { k: 'title', label: 'Title', placeholder: 'Studio with Jay, cook-up, mixing…' },
      { k: 'date', label: 'Date', type: 'date', half: true },
      { k: 'time', label: 'Start', type: 'time', half: true },
      { k: 'duration', label: 'Hours', type: 'number', half: true },
      { k: 'location', label: 'Where', half: true, placeholder: 'Home studio, FaceTime…' },
      { k: 'contactIds', label: 'With', type: 'multi', options: S.contacts.map(c => ({ v: c.id, l: `${c.name}${c.role ? ' · ' + c.role : ''}` })), emptyText: 'Add people in Contacts first' },
      { k: 'beatIds', label: 'Beats made or worked on', type: 'multi', options: S.beats.map(b => ({ v: b.id, l: b.name })), emptyText: 'No beats in your library yet' },
      { k: 'notes', label: 'Notes', type: 'textarea', rows: 4, placeholder: 'Ideas, what you made, what to follow up on…' },
    ],
    onSave: async o => {
      if (!o.title) o.title = 'Session';
      if (isNew) await cCreate('sessions', o); else await cUpdate('sessions', v.id, o);
      (after || render)();
    },
    onDelete: isNew ? null : async () => { await cDelete('sessions', v.id); (after || render)(); },
  });
}
function renderSessions() {
  const td = today();
  const up = S.sessions.filter(s => (s.date || '') >= td).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const past = S.sessions.filter(s => (s.date || '') < td).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const row = s => {
    const d = new Date((s.date || td) + 'T12:00');
    const who = (s.contactIds || []).map(contact).filter(Boolean).map(c => c.name);
    return `<div class="li" data-sess="${s.id}"><div style="width:44px;text-align:center;flex:none"><div class="faint small" style="text-transform:uppercase">${d.toLocaleDateString(undefined, { month: 'short' })}</div><div style="font-size:19px;font-weight:600;line-height:1.1">${d.getDate()}</div></div>
      <div class="nm" style="flex:1"><b>${esc(s.title)}</b><small>${[s.time, s.duration ? s.duration + 'h' : '', s.location].filter(Boolean).map(esc).join(' · ')}${who.length ? ' · with ' + esc(who.join(', ')) : ''}</small></div>
      ${(s.beatIds || []).length ? `<span class="tag">${s.beatIds.length} beat${s.beatIds.length > 1 ? 's' : ''}</span>` : ''}</div>`;
  };
  const hours = S.sessions.filter(s => s.date >= ymd(Date.now() - 30 * 864e5) && s.date <= td).reduce((n, s) => n + (+s.duration || 0), 0);
  $('#main').innerHTML = `<div class="wrap" style="max-width:900px">
    <div class="head"><h1>Sessions</h1><div class="grow"></div><button class="btn primary" id="newSess">${ic('plus')}New session</button></div>
    <div class="stats" style="grid-template-columns:repeat(3,1fr)"><div class="stat"><b>${up.length}</b><span>upcoming</span></div><div class="stat"><b>${hours}</b><span>studio hours in the last 30 days</span></div><div class="stat"><b>${S.sessions.reduce((n, s) => n + (s.beatIds || []).length, 0)}</b><span>beats linked to sessions</span></div></div>
    <h2>Upcoming</h2>${up.length ? `<div class="list">${up.map(row).join('')}</div>` : '<div class="empty" style="padding:30px">No sessions planned.</div>'}
    ${past.length ? `<h2 style="margin-top:24px">Past</h2><div class="list">${past.map(row).join('')}</div>` : ''}</div>`;
  $('#newSess').onclick = () => sessionModal(null, renderSessions);
  $$('[data-sess]').forEach(r => r.onclick = () => sessionModal(S.sessions.find(s => s.id === r.dataset.sess), renderSessions));
}

// ---------- contacts ----------
// countries: stored as ISO codes (FR, US, NG…), shown with flag + name
const COUNTRY_CODES = 'AF AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI CV KH CM CA CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GR GD GT GN GW GY HT HN HK HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KI XK KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MR MU MX FM MD MC MN ME MA MZ MM NA NR NP NL NZ NI NE NG KP MK NO OM PK PW PS PA PG PY PE PH PL PT PR QA RE RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO ZA KR SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VA VE VN YE ZM ZW GP MQ GF YT NC PF CW AW'.split(' ');
const COMMON_COUNTRIES = ['FR', 'US', 'GB', 'CA', 'BE', 'CH', 'DE', 'NL', 'NG', 'GH', 'ZA', 'JM', 'BR', 'AU', 'SE', 'IT', 'ES', 'JP', 'KR'];
let _cn;
const countryName = code => { try { _cn = _cn || new Intl.DisplayNames(['en'], { type: 'region' }); return _cn.of(code) || code; } catch { return code; } };
const flag = code => code && /^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...[...code].map(ch => 127397 + ch.charCodeAt(0))) : '';
const countryLabel = code => code ? `${flag(code)} ${countryName(code)}` : '';
// accepts "France", "fr", "FRA"-ish names from imports and returns a code
function toCountry(v) {
  v = String(v || '').trim(); if (!v) return '';
  if (/^[A-Za-z]{2}$/.test(v) && COUNTRY_CODES.includes(v.toUpperCase())) return v.toUpperCase();
  const alias = { usa: 'US', 'united states': 'US', america: 'US', uk: 'GB', england: 'GB', 'united kingdom': 'GB', scotland: 'GB', wales: 'GB', 'south korea': 'KR', korea: 'KR', 'ivory coast': 'CI', "côte d'ivoire": 'CI', holland: 'NL', uae: 'AE', dubai: 'AE' }[v.toLowerCase()];
  if (alias) return alias;
  return COUNTRY_CODES.find(c => countryName(c).toLowerCase() === v.toLowerCase()) || '';
}
function countryOptions() {
  const all = [...COUNTRY_CODES].sort((a, b) => countryName(a).localeCompare(countryName(b)));
  const used = [...new Set(S.contacts.map(c => c.country).filter(Boolean))];
  const top = [...new Set([...used, ...COMMON_COUNTRIES])];
  return [{ v: '', l: '—' }, ...top.map(c => ({ v: c, l: countryLabel(c) })), { v: '__', l: '──────────', disabled: true }, ...all.map(c => ({ v: c, l: countryLabel(c) }))];
}

// profile picture if we have one, initials otherwise
const avatarOf = (c, size = 30, fs = 11) => c?.avatar ? `<img class="avatar" src="/api/contacts/${c.id}/avatar?v=${encodeURIComponent(c.avatarAt || '')}" style="width:${size}px;height:${size}px;object-fit:cover;padding:0" alt="" onerror="this.outerHTML='<span class=&quot;avatar&quot; style=&quot;width:${size}px;height:${size}px;font-size:${fs}px&quot;>${initials(c.name).replace(/'/g, '')}</span>'">` : `<span class="avatar" style="width:${size}px;height:${size}px;font-size:${fs}px">${initials(c?.name)}</span>`;

const CROLES = ['Artist', 'Manager', 'A&R', 'Producer', 'Engineer', 'Label', 'Other'];
function renderContacts() {
  const q = (S.cq || '').toLowerCase(), rf = S.crole || 'all', cf = S.ccountry || '';
  const tags = [...new Set(S.contacts.flatMap(c => c.tags || []))].sort();
  const counts = {}; S.contacts.forEach(c => { if (c.country) counts[c.country] = (counts[c.country] || 0) + 1; });
  const ctrs = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || countryName(a).localeCompare(countryName(b)));
  const noCountry = S.contacts.filter(c => !c.country).length;
  const list = S.contacts.filter(c => (rf === 'all' || c.role === rf || (c.tags || []).includes(rf))
      && (!cf || (cf === '-' ? !c.country : c.country === cf))
      && (!q || `${c.name} ${c.email} ${c.instagram} ${(c.tags || []).join(' ')} ${c.notes} ${c.city || ''} ${c.country ? countryName(c.country) : ''}`.toLowerCase().includes(q)))
    .sort((a, b) => S.cgroup ? (countryName(a.country || 'ZZ').localeCompare(countryName(b.country || 'ZZ')) || a.name.localeCompare(b.name)) : a.name.localeCompare(b.name));
  const cols = '30px 1.3fr 90px 1.3fr 1.1fr 1fr 1fr 100px';
  const row = c => `<div class="tr" data-cid="${c.id}" style="grid-template-columns:${cols}">${avatarOf(c)}<span class="ell" style="font-weight:500">${esc(c.name)}</span>
        <span class="muted">${esc(c.role || '—')}</span><span class="ell muted">${esc(c.email || '—')}</span>
        <span class="ell" title="${esc(c.city ? `${c.city}, ` : '')}${c.country ? esc(countryName(c.country)) : ''}">${c.country ? `${flag(c.country)} <span class="muted">${esc(c.city || countryName(c.country))}</span>` : (c.city ? `<span class="muted">${esc(c.city)}</span>` : '<span class="faint">—</span>')}</span>
        <span class="ell muted hide-s">${c.instagram ? '@' + esc(c.instagram.replace(/^@/, '')) : '—'}</span>
        <span class="hide-s" style="display:flex;gap:4px;overflow:hidden">${(c.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join('')}</span><span class="faint small">${c.lastContacted ? fmtDay(ymd(c.lastContacted)) : '—'}</span></div>`;
  let body = '';
  if (S.cgroup) { let cur = null; for (const c of list) { const k = c.country || ''; if (k !== cur) { cur = k; const n = list.filter(x => (x.country || '') === k).length; body += `<div class="tr th" style="display:flex;gap:6px;cursor:default;color:var(--text);padding-top:14px"><span>${k ? countryLabel(k) : 'No country'}</span><span class="faint">${n}</span></div>`; } body += row(c); } }
  else body = list.map(row).join('');
  $('#main').innerHTML = `<div class="wrap">
    <div class="head"><h1>Contacts</h1><div class="grow"></div><input class="input search" id="cq" placeholder="Search people, cities, countries…" value="${esc(S.cq || '')}">
      <button class="btn" id="cImport">Import CSV</button><button class="btn primary" id="newC">${ic('plus')}Contact</button></div>
    <div style="display:flex;gap:10px;align-items:flex-start;margin-bottom:16px">
      <div class="chips" style="flex:1;margin:0"><button class="chip ${rf === 'all' ? 'on' : ''}" data-cr="all">All</button>${CROLES.filter(r => S.contacts.some(c => c.role === r)).map(r => `<button class="chip ${rf === r ? 'on' : ''}" data-cr="${r}">${r}</button>`).join('')}${tags.map(t => `<button class="chip ${rf === t ? 'on' : ''}" data-cr="${esc(t)}">#${esc(t)}</button>`).join('')}</div>
      ${S.contacts.length ? `<select id="cCountry" style="width:auto"><option value="">🌍 All countries</option>${ctrs.map(c => `<option value="${c}" ${cf === c ? 'selected' : ''}>${countryLabel(c)} · ${counts[c]}</option>`).join('')}${noCountry ? `<option value="-" ${cf === '-' ? 'selected' : ''}>No country set · ${noCountry}</option>` : ''}</select>
      <button class="btn small ${S.cgroup ? 'primary' : ''}" id="cGroup" title="Group the list by country">By country</button>` : ''}</div>
    ${S.contacts.length === 0 ? '<div class="empty"><b>No contacts yet</b>Add the artists, managers and A&Rs you work with. Then send them beats, link them to sessions and track revisions.</div>' :
    `<div class="table"><div class="tr th" style="grid-template-columns:${cols}"><span></span><span>Name</span><span>Role</span><span>Email</span><span>Country</span><span class="hide-s">Instagram</span><span class="hide-s">Tags</span><span>Last contact</span></div>
      ${body || '<p class="faint" style="padding:14px">Nobody matches.</p>'}</div>`}</div>`;
  $('#cq').oninput = e => { S.cq = e.target.value; const p = e.target.selectionStart; renderContacts(); $('#cq').focus(); $('#cq').setSelectionRange(p, p); };
  $$('[data-cr]').forEach(b => b.onclick = () => { S.crole = b.dataset.cr; renderContacts(); });
  $('#cCountry') && ($('#cCountry').onchange = e => { S.ccountry = e.target.value; renderContacts(); });
  $('#cGroup') && ($('#cGroup').onclick = () => { S.cgroup = !S.cgroup; renderContacts(); });
  $('#newC').onclick = () => contactModal(null);
  $('#cImport').onclick = importContactsCSV;
  $$('[data-cid]').forEach(r => r.onclick = () => openContact(r.dataset.cid));
}
function contactModal(c, after) {
  const isNew = !c;
  formModal({
    title: isNew ? 'New contact' : 'Edit contact', values: c ? { ...c, tags: (c.tags || []).join(', '), country: c.country || '', city: c.city || '' } : { role: 'Artist', country: S.ccountry && S.ccountry !== '-' ? S.ccountry : '' },
    fields: [
      { k: 'name', label: 'Name', half: true }, { k: 'role', label: 'Role', type: 'select', half: true, options: CROLES.map(r => ({ v: r, l: r })) },
      { k: 'email', label: 'Email', type: 'email', half: true }, { k: 'phone', label: 'Phone', half: true },
      { k: 'country', label: 'Country', type: 'select', half: true, options: countryOptions() }, { k: 'city', label: 'City', half: true, placeholder: 'e.g. Lagos, Atlanta, London' },
      { k: 'instagram', label: 'Instagram', half: true, placeholder: '@handle' }, { k: 'tags', label: 'Tags', half: true, placeholder: 'rnb, afro, priority' },
      { k: 'notes', label: 'Notes', type: 'textarea', rows: 3, placeholder: 'Sound they like, what they’re working on…' },
    ],
    onSave: async o => {
      if (!o.name) throw new Error('Add a name');
      o.tags = o.tags.split(',').map(t => t.trim().toLowerCase()).filter(Boolean);
      const r = isNew ? await cCreate('contacts', o) : await cUpdate('contacts', c.id, o);
      if (o.instagram && (isNew || o.instagram !== c.instagram)) setTimeout(async () => { try { await load(); if (S.view === 'contacts') { renderContacts(); if ($('#drawer').classList.contains('open')) openContact(r.id); } } catch {} }, 4000);
      if (after) after(r); else { renderContacts(); openContact(r.id); }
    },
  });
}
function openContact(id) {
  const c = contact(id);
  if (!c) return;
  const sent = S.emails.filter(e => (e.recipients || []).some(r => r.contactId === id || r.email === c.email));
  const sess = S.sessions.filter(s => (s.contactIds || []).includes(id));
  const tasks = S.tasks.filter(t => t.contactId === id);
  const pls = (S.placements || []).filter(p => p.contactId === id || (p.artist && p.artist.toLowerCase() === c.name.toLowerCase()));
  const d = $('#drawer');
  d.innerHTML = `<button class="iconbtn close" id="drClose">${ic('x')}</button>
    <div style="display:flex;gap:14px;align-items:center;margin:4px 0 18px"><label class="avdrop" id="avDrop" title="Drop or pick a photo to use as their picture">${avatarOf(c, 64, 18)}<input type="file" accept="image/*" hidden id="avIn"></label>
      <div style="flex:1"><h1 style="font-size:20px">${esc(c.name)}</h1><div class="muted">${esc(c.role || '')}${c.country || c.city ? ` · ${c.country ? flag(c.country) + ' ' : ''}${esc([c.city, c.country ? countryName(c.country) : ''].filter(Boolean).join(', '))}` : ''}</div></div>
      <div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end;margin-top:26px">${c.instagram ? `<button class="btn small" id="avFetch">${c.avatar ? 'Refresh picture' : 'Get Instagram picture'}</button>` : ''}${c.avatar ? '<button class="btn small ghost" id="avDel">Remove picture</button>' : ''}</div></div>
    ${[['Email', c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ''], ['Phone', esc(c.phone || '')], ['Instagram', c.instagram ? `<a target="_blank" href="https://instagram.com/${esc(c.instagram.replace(/^@/, ''))}">@${esc(c.instagram.replace(/^@/, ''))}</a>` : ''],
      ['Tags', (c.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join(' ')], ['Last contact', c.lastContacted ? fmtDate(c.lastContacted) : '']].filter(([, v]) => v).map(([k, v]) => `<div class="copyrow" style="grid-template-columns:100px 1fr"><span class="k">${k}</span><span class="v">${v}</span></div>`).join('')}
    ${c.notes ? `<p class="muted" style="white-space:pre-wrap">${esc(c.notes)}</p>` : ''}
    <div class="actions"><button class="btn primary" id="cMail" ${c.email ? '' : 'disabled'}>${ic('email')}Send beats</button><button class="btn" id="cSess">${ic('sessions')}Session</button><button class="btn" id="cTask">${ic('plus')}Revision</button><div class="grow"></div><button class="btn small" id="cEdit">Edit</button><button class="iconbtn" id="cDel">${ic('trash')}</button></div>
    <div class="sect"><h2>Emails · ${sent.length}</h2>${sent.length ? `<div class="list">${sent.slice(0, 10).map(e => `<div class="li" style="cursor:default"><div class="nm" style="flex:1"><b>${esc(e.subject)}</b><small>${(e.beatIds || []).length} beat(s) · ${e.status}</small></div><span class="when">${fmtDay(ymd(e.sentAt || e.sendAt || e.createdAt))}</span></div>`).join('')}</div>` : '<p class="faint small" style="margin:0">Nothing sent yet.</p>'}</div>
    <div class="sect"><h2>Placements · ${pls.length}</h2>${pls.length ? `<div class="list">${pls.map(p => `<div class="li" data-cpl="${p.id}"><div class="nm" style="flex:1"><b>${esc(p.title)}</b><small>${p.releaseDate ? fmtDay(p.releaseDate) : ''}${p.split ? ' · ' + esc(String(p.split)) + '%' : ''}</small></div>${p.status === 'released' ? sacemPill(p.sacem) : '<span class="faint small">in progress</span>'}</div>`).join('')}</div>` : '<p class="faint small" style="margin:0">No placements yet.</p>'}<button class="btn small" id="cPl" style="margin-top:8px">${ic('plus')}Placement</button></div>
    <div class="sect"><h2>Sessions · ${sess.length}</h2>${sess.length ? `<div class="list">${sess.map(s => `<div class="li" data-sess="${s.id}"><div class="nm" style="flex:1"><b>${esc(s.title)}</b><small>${fmtDay(s.date)}</small></div></div>`).join('')}</div>` : '<p class="faint small" style="margin:0">No sessions yet.</p>'}</div>
    <div class="sect"><h2>Revisions & tasks · ${tasks.length}</h2>${tasks.length ? `<div class="list">${tasks.map(taskRow).join('')}</div>` : '<p class="faint small" style="margin:0">None.</p>'}</div>`;
  d.classList.add('open');
  $('#drClose').onclick = closeDrawer;
  $('#cEdit').onclick = () => contactModal(c);
  $('#cPl').onclick = () => placementModal(null, { contactId: id, artist: c.name });
  $$('[data-cpl]').forEach(r => r.onclick = () => placementModal(S.placements.find(p => p.id === r.dataset.cpl)));
  const setPic = guard(async f => { if (!f) return; const fd = new FormData(); fd.append('file', f); const r = await api(`/api/contacts/${id}/avatar`, { method: 'POST', body: fd }); Object.assign(contact(id), r); renderContacts(); openContact(id); toast('Picture saved'); });
  $('#avIn').onchange = e => setPic(e.target.files[0]);
  dnd($('#avDrop'), files => setPic(files[0]));
  $('#avFetch') && ($('#avFetch').onclick = guard(async () => { $('#avFetch').disabled = true; toast('Looking up their Instagram picture…'); const r = await api(`/api/contacts/${id}/avatar/fetch`, { method: 'POST' }); Object.assign(contact(id), r); renderContacts(); openContact(id); toast('Picture updated'); }));
  $('#avDel') && ($('#avDel').onclick = guard(async () => { const r = await api(`/api/contacts/${id}/avatar`, { method: 'DELETE' }); Object.assign(contact(id), r); renderContacts(); openContact(id); }));
  $('#cDel').onclick = guard(async () => { if (!confirm(`Delete ${c.name}?`)) return; await cDelete('contacts', id); closeDrawer(); render(); });
  $('#cMail').onclick = () => { S.compose = { ...(S.compose || {}), recipients: [{ email: c.email, name: c.name, contactId: c.id }] }; S.mailTab = 'compose'; location.hash = '#email'; };
  $('#cSess').onclick = () => sessionModal({ contactIds: [id] }, () => openContact(id));
  $('#cTask').onclick = () => taskModal({ contactId: id, kind: 'revision' }, () => openContact(id));
  $$('[data-sess]', d).forEach(r => r.onclick = () => sessionModal(S.sessions.find(s => s.id === r.dataset.sess), () => openContact(id)));
  bindTasks(() => openContact(id));
}
function importContactsCSV() {
  openModal(`<button class="iconbtn close" data-close>${ic('x')}</button><h1 style="margin-bottom:8px">Import contacts</h1>
    <p class="muted" style="margin-top:0">Paste rows like <code>name, email, role, instagram, tags, country, city</code>, one person per line. Exports from Google Contacts or a spreadsheet work too: columns named Name and Email are detected automatically.</p>
    <textarea id="csv" rows="10" class="mono" placeholder="Jay Bello, jay@mail.com, Artist, @jaybello, rnb paris"></textarea>
    <div class="actions"><div class="grow"></div><button class="btn" data-close>Cancel</button><button class="btn primary" id="csvGo">Import</button></div>`);
  $$('[data-close]', $('#modal')).forEach(b => b.onclick = closeModal);
  $('#csvGo').onclick = guard(async () => {
    const rows = $('#csv').value.split(/\r?\n/).map(l => l.split(/,|\t|;/).map(x => x.trim().replace(/^"|"$/g, ''))).filter(r => r.some(Boolean));
    if (!rows.length) return;
    let head = rows[0].map(h => h.toLowerCase()), map = null;
    if (head.some(h => /name/.test(h)) && head.some(h => /mail/.test(h))) { map = { name: head.findIndex(h => /name/.test(h)), email: head.findIndex(h => /mail/.test(h)), role: head.findIndex(h => /role|title/.test(h)), instagram: head.findIndex(h => /insta/.test(h)), tags: head.findIndex(h => /tag|group|label/.test(h)), country: head.findIndex(h => /country|pays|nation/.test(h)), city: head.findIndex(h => /city|ville|town/.test(h)) }; rows.shift(); }
    else map = { name: 0, email: 1, role: 2, instagram: 3, tags: 4, country: 5, city: 6 };
    let n = 0;
    for (const r of rows) {
      const name = r[map.name] || (r[map.email] || '').split('@')[0];
      if (!name) continue;
      const email = r[map.email] || '';
      if (email && S.contacts.some(c => c.email?.toLowerCase() === email.toLowerCase())) continue;
      const role = CROLES.find(x => x.toLowerCase() === String(r[map.role] || '').toLowerCase()) || 'Artist';
      await cCreate('contacts', { name, email, role, instagram: (r[map.instagram] || '').replace(/^@/, ''), tags: String(r[map.tags] || '').split(/\s+/).map(t => t.toLowerCase()).filter(Boolean), country: toCountry(r[map.country]), city: map.city >= 0 ? (r[map.city] || '') : '' });
      n++;
    }
    closeModal(); toast(`Imported ${n} contact${n === 1 ? '' : 's'}`); renderContacts();
  });
}

// ---------- email ----------
function renderEmail() {
  const tab = S.mailTab || 'compose';
  const sched = S.emails.filter(e => e.status === 'scheduled');
  const sent = S.emails.filter(e => e.status !== 'scheduled');
  $('#main').innerHTML = `<div class="wrap">
    <div class="head"><h1>Email</h1><div class="grow"></div>${S.yt && !S.yt.gmail ? '<a class="btn small" href="#settings">Enable sending in Settings</a>' : ''}</div>
    <div class="mailgrid"><div class="subnav">
      ${[['compose', 'Compose', ''], ['scheduled', 'Scheduled', sched.length || ''], ['sent', 'Sent', sent.length || ''], ['templates', 'Templates', S.templates.length || '']].map(([k, l, n]) => `<button data-mt="${k}" class="${tab === k ? 'on' : ''}">${l}<span class="faint">${n}</span></button>`).join('')}
    </div><div id="mailBody"></div></div></div>`;
  $$('[data-mt]').forEach(b => b.onclick = () => { S.mailTab = b.dataset.mt; renderEmail(); });
  ({ compose: renderCompose, scheduled: () => renderMailList(sched, true), sent: () => renderMailList(sent, false), templates: renderTemplates })[tab]();
  if (!S.yt) api('/api/youtube/status').then(r => { S.yt = r; if (!r.gmail && S.view === 'email') renderEmail(); }).catch(() => {});
}
function renderCompose() {
  const c = S.compose = { recipients: [], subject: '', body: '', beatIds: [], attach: true, ...(S.compose || {}) };
  if (!c.subject && !c.body && !c.cleared && S.templates[0]) { c.subject = S.templates[0].subject; c.body = S.templates[0].body; c.templateId = S.templates[0].id; }
  const tags = [...new Set(S.contacts.flatMap(x => x.tags || []))].sort();
  const roles = [...new Set(S.contacts.map(x => x.role).filter(Boolean))];
  const ctrs = [...new Set(S.contacts.filter(x => x.email && x.country).map(x => x.country))].sort((a, b) => countryName(a).localeCompare(countryName(b)));
  const beatsSel = c.beatIds.map(beat).filter(Boolean);
  const size = beatsSel.reduce((n, b) => n + ((b.files.find(f => f.role === 'tagged') || b.files.find(f => f.role === 'mp3'))?.size || 0), 0);
  $('#mailBody').innerHTML = `
    <div class="field"><label>To</label><div class="tobox" id="tobox">${c.recipients.map((r, i) => `<span class="tag">${esc(r.name || r.email)}<span class="x" data-rmr="${i}">✕</span></span>`).join('')}
      <input id="toIn" placeholder="${c.recipients.length ? '' : 'Type a name or email…'}" autocomplete="off"><div class="suggest" id="sug" hidden></div></div>
      ${tags.length || roles.length || ctrs.length ? `<div class="chips" style="margin-top:6px"><span class="faint small" style="align-self:center">Add a group:</span>${roles.map(r => `<button class="chip" data-grp="role:${esc(r)}">${esc(r)}s</button>`).join('')}${tags.map(t => `<button class="chip" data-grp="tag:${esc(t)}">#${esc(t)}</button>`).join('')}${ctrs.map(k => `<button class="chip" data-grp="country:${k}" title="Everyone in ${esc(countryName(k))}">${flag(k)} ${esc(countryName(k))}</button>`).join('')}</div>` : ''}</div>
    <div class="f2"><div class="field"><label>Template</label><select id="tplSel"><option value="">—</option>${S.templates.map(t => `<option value="${t.id}" ${t.id === c.templateId ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div>
      <div class="field"><label>Subject</label><input class="input" id="subj" value="${esc(c.subject)}"></div></div>
    <div class="field"><label>Message</label><textarea id="body" rows="10">${esc(c.body)}</textarea>
      <div class="faint small">Each person gets their own email. Placeholders: <code>{firstName}</code> <code>{name}</code> <code>{beats}</code> (list of beats with links) <code>{producer}</code> <code>{beatstars}</code> <code>{download}</code> (SwissTransfer link)</div></div>
    <div class="field"><label>Beats</label><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">${beatsSel.map(b => `<span class="tag">${esc(b.name)}<span class="x" data-rmb="${b.id}">✕</span></span>`).join('')}<button class="btn small" id="addBeats">${ic('plus')}Add beats</button></div>
      <label style="display:flex;gap:8px;align-items:center;margin-top:8px;cursor:pointer"><input type="checkbox" id="attach" ${c.attach ? 'checked' : ''}> Attach tagged MP3s ${beatsSel.length ? `<span class="faint">(${fmtSize(size)}${size > 22e6 ? ', too big for Gmail. Untick to send links instead' : ''})</span>` : ''}</label></div>
    <div class="card" style="margin:4px 0 14px;padding:14px">
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b style="font-weight:500">Big files via SwissTransfer</b><span class="faint small">WAVs and stems as a download link instead of attachments</span><div class="grow"></div>
        ${[['wav', 'WAV'], ['stems', 'Stems'], ['mp3', 'Untagged MP3'], ['tagged', 'Tagged MP3']].map(([r, l]) => `<label class="small" style="display:flex;gap:5px;align-items:center;cursor:pointer"><input type="checkbox" data-strole="${r}" ${(c.stRoles || ['wav', 'stems']).includes(r) ? 'checked' : ''}>${l}</label>`).join('')}
        <button class="btn small" id="stPrep" ${beatsSel.length ? '' : 'disabled title="Add beats first"'}>${c.stDir ? 'Again' : 'Get a SwissTransfer link'}</button></div>
      ${c.stDir ? `<div class="faint small" style="margin-top:10px">${c.stInfo || ''} Drag everything from the Finder window into SwissTransfer, choose <b>Link</b>, then paste the link here. <a href="#" id="stReveal">Show files again</a></div>` : ''}
      ${c.stDir || c.stLink ? `<div style="display:flex;gap:8px;margin-top:10px"><input class="input" id="stLink" placeholder="Paste the SwissTransfer link (https://www.swisstransfer.com/d/…)" value="${esc(c.stLink || '')}"><button class="btn small primary" id="stAdd">Add to email</button></div>` : ''}
    </div>
    <div class="actions"><button class="btn primary" id="sendNow">${ic('send')}Send${c.recipients.length > 1 ? ` to ${c.recipients.length}` : ''}</button>
      <span class="faint">or</span><input type="datetime-local" class="input" id="sendAt" style="width:auto"><button class="btn" id="sendLater">Schedule</button>
      <div class="grow"></div><button class="btn ghost small" id="saveTpl">Save as template</button><button class="btn ghost small" id="clearC">Clear</button></div>
    <p class="faint small">Sends from your own Gmail. Scheduled emails go out while Milo Hub is open.</p>`;
  const sync = () => { c.subject = $('#subj').value; c.body = $('#body').value; c.attach = $('#attach').checked; c.stRoles = $$('[data-strole]').filter(x => x.checked).map(x => x.dataset.strole); if ($('#stLink')) c.stLink = $('#stLink').value.trim(); };
  $('#stPrep').onclick = guard(async () => {
    sync();
    if (!c.stRoles.length) throw new Error('Tick which files to send (WAV, stems…)');
    $('#stPrep').disabled = true; $('#stPrep').textContent = 'Preparing…';
    const r = await api('/api/swisstransfer/prepare', { method: 'POST', body: { beatIds: c.beatIds, roles: c.stRoles } });
    c.stDir = r.dir;
    c.stInfo = `${r.count} file${r.count > 1 ? 's' : ''} (${fmtSize(r.bytes)}) ready in Finder, and SwissTransfer is open in your browser.${r.missing.length ? ` No ${c.stRoles.join('/')} for: ${r.missing.join(', ')}.` : ''}`;
    renderCompose(); $('#stLink')?.focus();
  });
  $('#stReveal') && ($('#stReveal').onclick = e => { e.preventDefault(); api('/api/swisstransfer/reveal', { method: 'POST', body: { dir: c.stDir } }); });
  const addLink = guard(() => {
    sync();
    const link = c.stLink;
    if (!/^https?:\/\/\S+$/.test(link || '')) throw new Error('Paste the full link SwissTransfer gave you.');
    const what = c.stRoles.map(r => ({ wav: 'WAV', stems: 'stems', mp3: 'MP3', tagged: 'tagged MP3' })[r]).join(' + ');
    if (c.body.includes(link)) return toast('Already in the message');
    c.body = /\{download\}/.test(c.body) ? c.body.replace(/\{download\}/g, link) : `${c.body.trimEnd()}\n\n📁 Download (${what}): ${link}\n(link valid for a limited time)`;
    c.attach = false;
    renderCompose(); toast('Link added. Attachments turned off, the files go through SwissTransfer.');
  });
  $('#stAdd') && ($('#stAdd').onclick = addLink);
  $('#stLink') && ($('#stLink').onkeydown = e => { if (e.key === 'Enter') addLink(); });
  $$('[data-strole]').forEach(x => x.onchange = sync);
  ['subj', 'body'].forEach(id => $('#' + id).oninput = sync);
  $('#attach').onchange = () => { sync(); renderCompose(); };
  $$('[data-rmr]').forEach(x => x.onclick = () => { sync(); c.recipients.splice(+x.dataset.rmr, 1); renderCompose(); });
  $$('[data-rmb]').forEach(x => x.onclick = () => { sync(); c.beatIds = c.beatIds.filter(i => i !== x.dataset.rmb); renderCompose(); });
  const addR = r => { if (!c.recipients.some(x => x.email.toLowerCase() === r.email.toLowerCase())) c.recipients.push(r); };
  $$('[data-grp]').forEach(b => b.onclick = () => {
    sync(); const [kind, val] = b.dataset.grp.split(/:(.*)/);
    S.contacts.filter(x => x.email && (kind === 'role' ? x.role === val : kind === 'country' ? x.country === val : (x.tags || []).includes(val))).forEach(x => addR({ email: x.email, name: x.name, contactId: x.id }));
    renderCompose();
  });
  const toIn = $('#toIn'), sug = $('#sug');
  toIn.oninput = () => {
    const q = toIn.value.toLowerCase().trim();
    const m = q ? S.contacts.filter(x => x.email && `${x.name} ${x.email} ${(x.tags || []).join(' ')} ${x.city || ''} ${x.country ? countryName(x.country) : ''}`.toLowerCase().includes(q)).slice(0, 8) : [];
    sug.hidden = !m.length;
    sug.innerHTML = m.map(x => `<div data-pick="${x.id}"><span>${esc(x.name)}</span><span class="faint">${esc(x.email)}</span></div>`).join('');
    $$('[data-pick]', sug).forEach(el => el.onmousedown = e => { e.preventDefault(); sync(); const x = contact(el.dataset.pick); addR({ email: x.email, name: x.name, contactId: x.id }); renderCompose(); $('#toIn').focus(); });
  };
  toIn.onkeydown = e => {
    if ((e.key === 'Enter' || e.key === ',') && toIn.value.trim()) {
      e.preventDefault(); const v = toIn.value.trim().replace(/,$/, '');
      if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { sync(); const k = S.contacts.find(x => x.email?.toLowerCase() === v.toLowerCase()); addR(k ? { email: k.email, name: k.name, contactId: k.id } : { email: v }); renderCompose(); $('#toIn').focus(); }
      else { const first = $('[data-pick]', sug); if (first) first.dispatchEvent(new MouseEvent('mousedown')); else toast('That doesn\'t look like an email address', true); }
    }
    if (e.key === 'Backspace' && !toIn.value && c.recipients.length) { sync(); c.recipients.pop(); renderCompose(); $('#toIn').focus(); }
  };
  toIn.onblur = () => setTimeout(() => sug.hidden = true, 150);
  $('#tplSel').onchange = e => { const t = S.templates.find(x => x.id === e.target.value); if (t) { c.templateId = t.id; c.subject = t.subject; c.body = t.body; renderCompose(); } };
  $('#addBeats').onclick = () => { sync(); formModal({ title: 'Add beats', values: { ids: c.beatIds }, saveLabel: 'Done',
    fields: [{ k: 'ids', label: 'Pick the beats to send', type: 'multi', options: S.beats.filter(b => b.files.length).map(b => ({ v: b.id, l: `${b.name}${b.artists.length ? ' · ' + b.artists.join(' x ') : ''}` })) }],
    onSave: async o => { c.beatIds = o.ids; renderCompose(); } }); };
  const send = later => guard(async () => {
    sync();
    if (!c.recipients.length) throw new Error('Add at least one recipient.');
    if (/\{download\}/.test(c.body)) throw new Error('The message has {download} but no SwissTransfer link yet. Add one, or remove {download}.');
    const body = { recipients: c.recipients, subject: c.subject, body: c.body, beatIds: c.beatIds, attach: c.attach, transferLink: c.stLink || '' };
    if (later) { const v = $('#sendAt').value; if (!v) throw new Error('Pick a date and time to schedule.'); body.sendAt = new Date(v).toISOString(); }
    else if (c.recipients.length > 1 && !confirm(`Send this to ${c.recipients.length} people now?`)) return;
    const btn = later ? $('#sendLater') : $('#sendNow'); btn.disabled = true; btn.textContent = later ? 'Scheduling…' : 'Sending…';
    try {
      const r = await api('/api/email/send', { method: 'POST', body });
      if (r.status === 'failed') toast(r.error || 'Sending failed', true);
      else toast(later ? `Scheduled for ${fmtDate(body.sendAt)}` : r.error ? r.error : `Sent to ${c.recipients.length} ${c.recipients.length === 1 ? 'person' : 'people'}`);
      S.compose = null; await load(); S.mailTab = later ? 'scheduled' : 'sent'; renderEmail();
    } catch (e) { btn.disabled = false; btn.textContent = later ? 'Schedule' : 'Send'; throw e; }
  });
  $('#sendNow').onclick = send(false);
  $('#sendLater').onclick = send(true);
  $('#saveTpl').onclick = () => { sync(); formModal({ title: 'Save as template', fields: [{ k: 'name', label: 'Template name' }], values: { name: c.subject }, onSave: async o => { const t = await cCreate('templates', { name: o.name || c.subject, subject: c.subject, body: c.body }); c.templateId = t.id; toast('Template saved'); renderCompose(); } }); };
  $('#clearC').onclick = () => { S.compose = { recipients: [], subject: '', body: '', beatIds: [], attach: true, templateId: '', cleared: true }; renderCompose(); };
}
function renderMailList(list, scheduled) {
  $('#mailBody').innerHTML = list.length ? `<div class="list">${list.map(e => `<div class="li" data-mail="${e.id}">
    <div class="nm" style="flex:1"><b>${esc(e.subject)}</b><small>To ${esc(e.recipients.map(r => r.name || r.email).slice(0, 3).join(', '))}${e.recipients.length > 3 ? ` +${e.recipients.length - 3}` : ''} · ${(e.beatIds || []).length} beat(s)</small>${e.error ? `<div class="err">${esc(e.error)}</div>` : ''}</div>
    <span class="st ${e.status === 'sent' ? 'posted' : e.status === 'failed' ? 'err' : e.status === 'scheduled' ? 'scheduled' : ''}">${e.status}</span>
    <span class="when" style="width:150px;text-align:right">${fmtDate(e.sentAt || e.sendAt || e.createdAt)}</span>
    ${scheduled ? `<button class="btn small" data-cancel="${e.id}">Cancel</button>` : ''}</div>`).join('')}</div>` : `<div class="empty">${scheduled ? 'No scheduled emails.' : 'Nothing sent yet.'}</div>`;
  $$('[data-cancel]').forEach(b => b.onclick = guard(async ev => { ev.stopPropagation(); await api(`/api/email/${b.dataset.cancel}/cancel`, { method: 'POST' }); await load(); renderEmail(); }));
  $$('[data-mail]').forEach(r => r.onclick = () => {
    const e = S.emails.find(x => x.id === r.dataset.mail);
    openModal(`<button class="iconbtn close" data-close>${ic('x')}</button><h1 style="margin-bottom:4px">${esc(e.subject)}</h1><p class="muted" style="margin-top:0">${e.status} · ${fmtDate(e.sentAt || e.sendAt || e.createdAt)}</p>
      <div class="list" style="margin-bottom:14px">${e.recipients.map(rc => { const res = (e.results || []).find(x => x.email === rc.email); return `<div class="li" style="cursor:default">${avatarOf(contact(rc.contactId) || S.contacts.find(x => x.email && x.email === rc.email) || { name: rc.name || rc.email })}<div class="nm" style="flex:1"><b>${esc(rc.name || rc.email)}</b><small>${esc(rc.email)}</small></div>${res ? (res.ok ? '<span class="st posted">sent</span>' : `<span class="err">${esc(res.error)}</span>`) : ''}</div>`; }).join('')}</div>
      ${(e.beatIds || []).length ? `<h2>Beats</h2><div class="chips" style="margin-bottom:14px">${e.beatIds.map(beat).filter(Boolean).map(b => `<span class="tag">${esc(b.name)}</span>`).join('')}</div>` : ''}
      ${e.transferLink ? `<p class="small" style="margin:0 0 12px">📁 SwissTransfer: <a href="${esc(e.transferLink)}" target="_blank">${esc(e.transferLink)}</a></p>` : ''}
      <h2>Message</h2><div class="card" style="white-space:pre-wrap">${esc(e.body)}</div>
      <div class="actions"><button class="btn" id="dupMail">Use again</button><div class="grow"></div><button class="btn danger small" id="delMail">Delete from log</button></div>`);
    $('[data-close]', $('#modal')).onclick = closeModal;
    $('#dupMail').onclick = () => { S.compose = { recipients: [...e.recipients], subject: e.subject, body: e.body, beatIds: [...(e.beatIds || [])], attach: e.attach }; S.mailTab = 'compose'; closeModal(); renderEmail(); };
    $('#delMail').onclick = guard(async () => { await api(`/api/email/${e.id}`, { method: 'DELETE' }); closeModal(); await load(); renderEmail(); });
  });
}
function renderTemplates() {
  $('#mailBody').innerHTML = `<div class="head" style="margin-bottom:12px"><span class="muted">Reusable emails for sending packs, following up and pitching.</span><div class="grow"></div><button class="btn primary small" id="newTpl">${ic('plus')}Template</button></div>
    ${S.templates.length ? `<div class="list">${S.templates.map(t => `<div class="li" data-tpl="${t.id}"><div class="nm" style="flex:1"><b>${esc(t.name)}</b><small>${esc(t.subject)}</small></div><button class="btn small" data-use="${t.id}">Use</button></div>`).join('')}</div>` : '<div class="empty">No templates yet.</div>'}`;
  const edit = t => formModal({ title: t ? 'Edit template' : 'New template', values: t || {}, fields: [{ k: 'name', label: 'Name' }, { k: 'subject', label: 'Subject' }, { k: 'body', label: 'Message', type: 'textarea', rows: 10 }],
    onSave: async o => { if (t) await cUpdate('templates', t.id, o); else await cCreate('templates', o); renderEmail(); },
    onDelete: t ? async () => { await cDelete('templates', t.id); renderEmail(); } : null });
  $('#newTpl').onclick = () => edit(null);
  $$('[data-tpl]').forEach(r => r.onclick = e => { if (e.target.closest('[data-use]')) return; edit(S.templates.find(x => x.id === r.dataset.tpl)); });
  $$('[data-use]').forEach(b => b.onclick = () => { const t = S.templates.find(x => x.id === b.dataset.use); S.compose = { ...(S.compose || {}), subject: t.subject, body: t.body, templateId: t.id }; S.mailTab = 'compose'; renderEmail(); });
}

// ---------- notes ----------
let noteTimer = null;
function renderNotes() {
  const notes = [...S.notes].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  if (!S.noteSel || !S.notes.find(n => n.id === S.noteSel)) S.noteSel = notes[0]?.id;
  const n = S.notes.find(x => x.id === S.noteSel);
  $('#main').innerHTML = `<div class="wrap">
    <div class="head"><h1>Notes</h1><div class="grow"></div><button class="btn primary" id="newNote">${ic('plus')}Note</button></div>
    ${notes.length ? `<div class="notes"><div class="nl">${notes.map(x => `<div class="ni ${x.id === S.noteSel ? 'sel' : ''}" data-note="${x.id}"><b>${esc(x.title || 'Untitled')}</b><small>${fmtDay(ymd(x.updatedAt))} · ${esc((x.body || '').slice(0, 40)) || 'Empty'}</small></div>`).join('')}</div>
      <div class="ed"><div style="display:flex;align-items:center;padding-right:12px"><input id="nTitle" value="${esc(n.title || '')}" placeholder="Title" style="flex:1"><button class="iconbtn" id="nDel" title="Delete note">${ic('trash')}</button></div>
      <textarea id="nBody" placeholder="Ideas, lyrics for a hook, sample sources, goals, a release plan…">${esc(n.body || '')}</textarea></div></div>` :
      '<div class="empty"><b>No notes yet</b>Ideas, goals, sample sources, release plans. Keep them all here.</div>'}</div>`;
  $('#newNote').onclick = guard(async () => { const x = await cCreate('notes', { title: '', body: '' }); S.noteSel = x.id; renderNotes(); $('#nTitle').focus(); });
  $$('[data-note]').forEach(el => el.onclick = () => { S.noteSel = el.dataset.note; renderNotes(); });
  if (!n) return;
  const save = () => { clearTimeout(noteTimer); noteTimer = setTimeout(guard(async () => { await cUpdate('notes', n.id, { title: $('#nTitle').value, body: $('#nBody').value }); const el = $(`[data-note="${n.id}"] b`); if (el) el.textContent = $('#nTitle').value || 'Untitled'; }), 500); };
  $('#nTitle').oninput = save; $('#nBody').oninput = save;
  $('#nDel').onclick = guard(async () => { if (!confirm('Delete this note?')) return; await cDelete('notes', n.id); S.noteSel = null; renderNotes(); });
}
