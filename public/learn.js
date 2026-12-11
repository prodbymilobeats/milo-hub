// ---------- Learn ----------
// Three parts:
//  Now:      what you're learning / working on at the moment (focus items), plus today's practice at a glance
//  Practice: a daily bass / guitar routine built from blocks, with a timer, a metronome and a log
//  Lessons:  short lessons on production, arrangement, theory, mixing, bass, guitar and business (data in learn-data.js)
// Data: collection "learning" (kind focus | routine) and collection "practice" (one entry per practice session).
const FSTAT = [['now', 'Working on now'], ['next', 'Up next'], ['done', 'Done']];
const areaName = k => (AREAS.find(a => a[0] === k) || [, k || 'Other'])[1];
const lesson = id => LESSONS.find(l => l.id === id);
const exercise = id => EXERCISES.find(e => e.id === id);
const focusItems = () => (S.learning || []).filter(x => x.kind === 'focus');
const routineOf = inst => (S.learning || []).find(x => x.kind === 'routine' && x.inst === inst);
const minsFmt = m => m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}` : `${Math.round(m)} min`;

// ----- practice stats -----
function practiceStats() {
  const L = S.practice || [];
  const byDay = {}; for (const p of L) byDay[p.date] = (byDay[p.date] || 0) + (+p.minutes || 0);
  let streak = 0; const d = new Date();
  if (!byDay[ymd(d)]) d.setDate(d.getDate() - 1); // today not done yet doesn't break the streak
  while (byDay[ymd(d)]) { streak++; d.setDate(d.getDate() - 1); }
  const wk = ymd(Date.now() - 6 * 864e5);
  const week = Object.entries(byDay).filter(([k]) => k >= wk).reduce((n, [, v]) => n + v, 0);
  const days = []; for (let i = 27; i >= 0; i--) { const k = ymd(Date.now() - i * 864e5); days.push({ d: k, v: byDay[k] || 0 }); }
  // per exercise: last and best clean BPM
  const ex = {};
  for (const p of [...L].sort((a, b) => a.date.localeCompare(b.date))) for (const b of p.blocks || []) {
    const o = ex[b.exId] = ex[b.exId] || { n: 0, last: null, best: null, lastDate: null, count: null };
    o.n++; o.lastDate = p.date;
    if (b.bpm && b.clean) { o.last = +b.bpm; o.best = Math.max(o.best || 0, +b.bpm); }
    if (b.count != null && b.count !== '') o.count = +b.count;
  }
  return { byDay, streak, week, days, ex, total: L.reduce((n, p) => n + (+p.minutes || 0), 0), doneToday: !!byDay[today()] };
}

// ----- routine -----
const SHAPES = { // share of the time per block type
  balanced: [['warmup', 0.15], ['technique', 0.2], ['theory', 0.2], ['groove', 0.2], ['creative', 0.25]],
  technique: [['warmup', 0.15], ['technique', 0.4], ['theory', 0.15], ['groove', 0.3]],
  theory: [['warmup', 0.15], ['theory', 0.45], ['groove', 0.15], ['repertoire', 0.25]],
  groove: [['warmup', 0.15], ['groove', 0.45], ['repertoire', 0.15], ['creative', 0.25]],
  create: [['warmup', 0.15], ['technique', 0.15], ['creative', 0.5], ['repertoire', 0.2]],
  sg: [['warmup', 0.17], ['theory', 0.25], ['repertoire', 0.23], ['reading', 0.1], ['groove', 0.25]], // soul jazz & gospel program
};
const SHAPE_NAMES = { balanced: 'Balanced', technique: 'Technique', theory: 'Theory & fretboard', groove: 'Groove & time', create: 'Writing & loops', sg: 'Soul jazz & gospel' };
// soul jazz & gospel focus uses only its own exercises; other focuses skip them
const poolFor = (r, cat) => EXERCISES.filter(e => e.inst === r.inst && e.cat === cat && (r.shape === 'sg' ? e.track === 'sg' : !e.track));
const dayNum = () => Math.floor(new Date(today() + 'T12:00') / 864e5);
function todaysPlan(r) {
  const shape = SHAPES[r.shape] || SHAPES.balanced;
  return shape.map(([cat, share], i) => {
    const list = poolFor(r, cat);
    const ex = exercise(r.pins?.[cat]) || list[(dayNum() + i + (r.shuffle || 0)) % list.length];
    return { cat, exId: ex?.id, mins: Math.max(2, Math.round(r.minutes * share)) };
  }).filter(b => b.exId);
}
async function ensureRoutine(inst) {
  let r = routineOf(inst);
  if (!r) { S.learning = S.learning || []; r = await cCreate('learning', { kind: 'routine', inst, minutes: 30, shape: 'balanced', pins: {} }); }
  return r;
}
const beatForCreative = () => { const L = S.beats.filter(b => b.bpm && b.key); return L.length ? L[dayNum() % L.length] : null; };

// ----- metronome (Web Audio, scheduled ahead so it stays tight) -----
const Metro = {
  ctx: null, on: false, bpm: 80, beat: 0, next: 0, timer: null, beats: 4,
  start() {
    this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
    this.on = true; this.beat = 0; this.next = this.ctx.currentTime + 0.06;
    this.timer = setInterval(() => this.tick(), 25);
  },
  stop() { this.on = false; clearInterval(this.timer); },
  tick() {
    while (this.next < this.ctx.currentTime + 0.1) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain(), acc = this.beat % this.beats === 0;
      o.frequency.value = acc ? 1600 : 1000; g.gain.setValueAtTime(acc ? 0.5 : 0.3, this.next); g.gain.exponentialRampToValueAtTime(0.001, this.next + 0.05);
      o.connect(g).connect(this.ctx.destination); o.start(this.next); o.stop(this.next + 0.06);
      const t = this.next, b = this.beat % this.beats;
      setTimeout(() => { const el = $('#mDot'); if (el) { el.textContent = '●'.repeat(b + 1) + '○'.repeat(this.beats - b - 1); } }, Math.max(0, (t - this.ctx.currentTime) * 1000));
      this.next += 60 / this.bpm; this.beat++;
    }
  },
};

// ----- page -----
async function renderLearn() {
  S.learning = S.learning || []; S.practice = S.practice || [];
  const tab = S.lrnTab || 'now';
  if (S.lrnSession) return renderPracticeSession();
  Metro.stop();
  const seg = `<div class="seg" style="margin-left:12px">${[['now', 'Now'], ['practice', 'Practice'], ['lessons', 'Lessons']].map(([v, l]) => `<button data-lt="${v}" class="${tab === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const body = tab === 'practice' ? await practiceHtml() : tab === 'lessons' ? lessonsHtml() : await nowHtml();
  $('#main').innerHTML = `<div class="wrap"><div class="head"><h1>Learn</h1>${seg}<div class="grow"></div>${tab === 'now' ? `<button class="btn primary" id="newFocus">${ic('plus')}Working on</button>` : ''}</div>${body}</div>`;
  $$('[data-lt]').forEach(b => b.onclick = () => { S.lrnTab = b.dataset.lt; renderLearn(); });
  $('#newFocus') && ($('#newFocus').onclick = () => focusModal(null));
  bindNow(); bindPractice(); bindLessons();
}

// ----- Now -----
async function nowHtml() {
  const F = focusItems(), st = practiceStats();
  const inst = S.lrnInst || 'bass', r = routineOf(inst);
  const col = s => F.filter(x => (x.status || 'now') === s).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || new Date(b.updatedAt) - new Date(a.updatedAt));
  const done = col('done').slice(0, 8);
  const card = x => { const l = lesson(x.lessonId); return `<div class="card lfocus" data-focus="${x.id}" style="padding:14px;margin-bottom:10px;cursor:pointer">
      <div style="display:flex;gap:8px;align-items:center"><span class="faint small" style="text-transform:uppercase;letter-spacing:.06em">${esc(areaName(x.area))}</span><div class="grow"></div>${x.due ? `<span class="faint small">by ${fmtDay(x.due)}</span>` : ''}</div>
      <b style="display:block;font-weight:500;margin:5px 0 ${x.status === 'done' ? 0 : 8}px">${esc(x.title)}</b>
      ${x.status !== 'done' ? `<div style="display:flex;gap:8px;align-items:center"><input type="range" min="0" max="100" step="5" value="${+x.progress || 0}" data-prog="${x.id}" style="flex:1;accent-color:#fff"><span class="small muted" style="width:36px;text-align:right" data-progv="${x.id}">${+x.progress || 0}%</span></div>` : ''}
      ${x.notes ? `<div class="muted small" style="margin-top:6px;white-space:pre-wrap">${esc(x.notes.slice(0, 160))}${x.notes.length > 160 ? '…' : ''}</div>` : ''}
      <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">${l ? `<button class="btn small" data-openlesson="${l.id}">Lesson</button>` : ''}${x.link ? `<a class="btn small" href="${esc(x.link)}" target="_blank">Link ${ic('ext')}</a>` : ''}
        ${x.status === 'now' || !x.status ? `<button class="btn small ghost" data-fmove="${x.id}:done">Mark done</button>` : x.status === 'next' ? `<button class="btn small ghost" data-fmove="${x.id}:now">Start now</button>` : `<button class="btn small ghost" data-fmove="${x.id}:now">Back to now</button>`}</div></div>`; };
  const plan = r ? todaysPlan(r) : null;
  return `<p class="sub">What you're learning right now, and today's practice. Add things from Lessons, or anything else (a course, a song to learn, a technique).</p>
    <div class="stats">
      <div class="stat"><b>${st.streak} day${st.streak === 1 ? '' : 's'}</b><span>practice streak${st.doneToday ? ' · done today' : ''}</span></div>
      <div class="stat"><b>${minsFmt(st.week)}</b><span>practised · last 7 days</span></div>
      <div class="stat"><b>${col('now').length}</b><span>things in progress</span></div>
      <div class="stat"><b>${F.filter(x => x.status === 'done').length}</b><span>done</span></div>
    </div>
    <div class="card" style="margin-bottom:16px;display:flex;gap:16px;align-items:center">
      <div style="flex:1;min-width:0"><h2 style="margin:0 0 4px">Today's practice</h2>
        ${plan ? `<div class="muted small">${r.inst === 'bass' ? 'Bass' : 'Guitar'} · ${r.minutes} min · ${plan.map(b => esc(exercise(b.exId).title)).join(' → ')}</div>`
          : '<div class="muted small">Set up a routine in Practice: pick bass or guitar, how long, and what to focus on.</div>'}</div>
      <div class="seg">${[['bass', 'Bass'], ['guitar', 'Guitar']].map(([v, l]) => `<button data-ninst="${v}" class="${inst === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${plan ? `<button class="btn primary" id="nowStart">${st.doneToday ? 'Practise again' : 'Start'}</button>` : `<button class="btn primary" id="nowSetup">Set up</button>`}
    </div>
    <div style="display:grid;grid-template-columns:1.2fr 1fr 1fr;gap:16px">
      ${FSTAT.map(([s, l]) => { const items = s === 'done' ? done : col(s); return `<div><div style="display:flex;align-items:center;margin-bottom:10px"><h2 style="margin:0">${l}</h2><span class="faint small" style="margin-left:8px">${s === 'done' ? F.filter(x => x.status === 'done').length : items.length}</span><div class="grow"></div>${s !== 'done' ? `<button class="btn small ghost" data-fadd="${s}">${ic('plus')}</button>` : '<span style="height:27px"></span>'}</div>
        ${items.map(card).join('') || `<div class="faint small" style="padding:18px;border:1px dashed var(--line2);border-radius:12px;text-align:center">${s === 'now' ? 'Nothing yet. Pick a lesson, or add a song or technique you\'re working on.' : s === 'next' ? 'Things you want to learn after.' : 'Finished things land here.'}</div>`}</div>`; }).join('')}
    </div>`;
}
function bindNow() {
  $$('[data-ninst]').forEach(b => b.onclick = () => { S.lrnInst = b.dataset.ninst; renderLearn(); });
  $('#nowSetup') && ($('#nowSetup').onclick = () => { S.lrnTab = 'practice'; renderLearn(); });
  $('#nowStart') && ($('#nowStart').onclick = () => startSession(routineOf(S.lrnInst || 'bass')));
  $$('[data-fadd]').forEach(b => b.onclick = () => focusModal(null, { status: b.dataset.fadd }));
  $$('[data-focus]').forEach(c => c.onclick = e => { if (e.target.closest('button,a,input')) return; focusModal(focusItems().find(x => x.id === c.dataset.focus)); });
  $$('[data-prog]').forEach(r => {
    r.oninput = () => { $(`[data-progv="${r.dataset.prog}"]`).textContent = r.value + '%'; };
    r.onchange = guard(async () => { const v = +r.value; await cUpdate('learning', r.dataset.prog, v >= 100 ? { progress: 100, status: 'done', doneAt: today() } : { progress: v }); if (v >= 100) { toast('Done! Nice.'); renderLearn(); } });
  });
  $$('[data-fmove]').forEach(b => b.onclick = guard(async () => { const [id, s] = b.dataset.fmove.split(':'); await cUpdate('learning', id, { status: s, ...(s === 'done' ? { progress: 100, doneAt: today() } : {}) }); renderLearn(); }));
  $$('[data-openlesson]').forEach(b => b.onclick = () => lessonModal(lesson(b.dataset.openlesson)));
}
function focusModal(x, preset = {}) {
  formModal({
    title: x ? 'Edit' : "What are you working on?",
    values: x ? { ...x } : { status: 'now', area: 'production', progress: 0, ...preset },
    fields: [
      { k: 'title', label: 'What', placeholder: 'e.g. Learn the bassline of …, Get better at 808 glides, Finish the theory course' },
      { k: 'area', label: 'Area', type: 'select', half: true, options: [...AREAS.map(([v, l]) => ({ v, l })), { v: 'other', l: 'Other' }] },
      { k: 'status', label: 'Status', type: 'select', half: true, options: FSTAT.map(([v, l]) => ({ v, l })) },
      { k: 'progress', label: 'Progress (%)', type: 'number', half: true }, { k: 'due', label: 'Target date (optional)', type: 'date', half: true },
      { k: 'link', label: 'Link (course, video, tab…)', type: 'url' },
      { k: 'notes', label: 'Notes', type: 'textarea', rows: 4, placeholder: 'What you learned, what to try next…' },
    ],
    onSave: async o => {
      if (!o.title) throw new Error('Say what you\'re working on');
      o.progress = Math.max(0, Math.min(100, +o.progress || 0));
      if (o.status === 'done' && (!x || x.status !== 'done')) { o.doneAt = today(); o.progress = 100; }
      x ? await cUpdate('learning', x.id, o) : await cCreate('learning', { kind: 'focus', ...o, lessonId: preset.lessonId || undefined });
      renderLearn();
    },
    onDelete: x ? async () => { await cDelete('learning', x.id); renderLearn(); } : null,
  });
}

// ----- Practice -----
async function practiceHtml() {
  const inst = S.lrnInst || 'bass';
  const r = await ensureRoutine(inst);
  const st = practiceStats(), plan = todaysPlan(r);
  const mx = Math.max(30, ...st.days.map(d => d.v));
  const recent = [...(S.practice || [])].sort((a, b) => b.date.localeCompare(a.date) || new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 8);
  const exRows = EXERCISES.filter(e => e.inst === inst && st.ex[e.id]);
  const cb = beatForCreative();
  return `<p class="sub">A short routine you can do every day. It rotates exercises so it doesn't get stale, keeps track of the tempos you play clean, and builds your streak.</p>
    <div class="card" style="margin-bottom:16px">
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:14px">
        <div class="seg">${[['bass', 'Bass'], ['guitar', 'Guitar']].map(([v, l]) => `<button data-pinst="${v}" class="${inst === v ? 'on' : ''}">${l}</button>`).join('')}</div>
        <select id="rMin" style="width:auto">${[10, 15, 20, 30, 45, 60, 90].map(m => `<option value="${m}" ${+r.minutes === m ? 'selected' : ''}>${m} min a day</option>`).join('')}</select>
        <select id="rShape" style="width:auto">${Object.entries(SHAPE_NAMES).map(([k, l]) => `<option value="${k}" ${(r.shape || 'balanced') === k ? 'selected' : ''}>Focus: ${l}</option>`).join('')}</select>
        <div class="grow"></div><button class="btn" id="rShuffle">${ic('shuffle')}Other exercises</button><button class="btn primary" id="rStart">Start practice</button></div>
      <div class="table" style="border:0">${plan.map((b, i) => { const e = exercise(b.exId), s = st.ex[e.id]; return `<div class="tr" style="grid-template-columns:28px 130px 1fr 110px 120px;cursor:default">
        <span class="faint">${i + 1}</span><span class="muted small">${CATS[b.cat]}</span>
        <div style="min-width:0"><b style="font-weight:500">${esc(e.title)}</b>${r.pins?.[b.cat] === e.id ? ' <span class="faint small">· pinned</span>' : ''}<div class="faint small ell">${esc(e.how)}</div></div>
        <span class="small">${b.mins} min${e.bpm ? ` · ${s?.last || e.bpm} BPM` : ''}</span>
        <select data-pin="${b.cat}" class="small" style="width:auto;padding:4px 6px"><option value="">Rotate daily</option>${poolFor(r, b.cat).map(x => `<option value="${x.id}" ${r.pins?.[b.cat] === x.id ? 'selected' : ''}>${esc(x.title)}</option>`).join('')}</select></div>`; }).join('')}</div>
      ${plan.some(b => b.cat === 'creative') && cb ? `<p class="faint small" style="margin:10px 0 0">Today's beat for the Create block: <b>${esc(cb.name)}</b> · ${cb.bpm} BPM · ${esc(cb.key)}</p>` : ''}
    </div>
    <div style="display:grid;grid-template-columns:1.3fr 1fr;gap:16px;margin-bottom:16px">
      <div class="card"><div style="display:flex;align-items:baseline;gap:10px"><h2 style="margin:0">Last 4 weeks</h2><span class="muted small">${st.streak}-day streak · ${minsFmt(st.week)} this week · ${minsFmt(st.total)} total</span></div>
        <svg viewBox="0 0 280 60" preserveAspectRatio="none" style="width:100%;height:110px;display:block;margin-top:12px">${st.days.map((d, i) => { const h = d.v ? Math.max(3, d.v / mx * 56) : 1.5; return `<rect x="${i * 10 + 1.5}" y="${60 - h}" width="7" height="${h}" rx="1.2" fill="var(--text)" opacity="${d.v ? (d.d === today() ? 1 : 0.6) : 0.15}"><title>${fmtDay(d.d)}: ${d.v} min</title></rect>`; }).join('')}</svg>
        <div style="display:flex;justify-content:space-between" class="faint small"><span>${fmtDay(st.days[0].d)}</span><span>Today</span></div></div>
      <div class="card"><h2>Tempo progress</h2>${exRows.length ? exRows.map(e => { const s = st.ex[e.id]; return `<div style="display:flex;gap:8px;align-items:center;margin:7px 0"><span class="ell small" style="flex:1">${esc(e.title)}</span><span class="small muted">${s.best ? `${e.bpm} → <b style="color:var(--text);font-weight:500">${s.best}</b> BPM` : s.count != null ? `<b style="color:var(--text);font-weight:500">${s.count}</b> changes/min` : `${s.n}×`}</span></div>`; }).join('') : '<p class="faint small">Your clean tempos show up here after your first sessions. Raise the BPM by a few clicks only when it\'s clean.</p>'}</div>
    </div>
    <div class="card"><div style="display:flex;align-items:center;margin-bottom:8px"><h2 style="margin:0">Log</h2><div class="grow"></div><button class="btn small" id="pLog">${ic('plus')}Log practice</button></div>
      ${recent.length ? `<div class="table" style="border:0">${recent.map(p => `<div class="tr" data-plog="${p.id}" style="grid-template-columns:110px 70px 70px 1fr">
        <span class="muted small">${fmtDay(p.date)}</span><span class="small">${p.inst === 'guitar' ? 'Guitar' : p.inst === 'bass' ? 'Bass' : esc(p.inst || '')}</span><b style="font-weight:500">${minsFmt(+p.minutes || 0)}</b>
        <span class="faint small ell">${(p.blocks || []).map(b => esc(exercise(b.exId)?.title || '') + (b.bpm && b.clean ? ` (${b.bpm})` : '')).join(' · ')}${p.note ? ' — ' + esc(p.note) : ''}</span></div>`).join('')}</div>`
      : '<p class="faint small">Nothing logged yet. Start a practice above, or log one you did away from the computer.</p>'}</div>`;
}
function bindPractice() {
  if (!$('#rStart')) return;
  const inst = S.lrnInst || 'bass', r = routineOf(inst);
  const save = async patch => { await cUpdate('learning', r.id, patch); renderLearn(); };
  $$('[data-pinst]').forEach(b => b.onclick = () => { S.lrnInst = b.dataset.pinst; renderLearn(); });
  $('#rMin').onchange = guard(e => save({ minutes: +e.target.value }));
  $('#rShape').onchange = guard(e => save({ shape: e.target.value }));
  $('#rShuffle').onclick = guard(() => save({ shuffle: (r.shuffle || 0) + 1 }));
  $$('[data-pin]').forEach(s => s.onchange = guard(() => save({ pins: { ...(r.pins || {}), [s.dataset.pin]: s.value || undefined } })));
  $('#rStart').onclick = () => startSession(r);
  $('#pLog').onclick = () => logModal(null);
  $$('[data-plog]').forEach(row => row.onclick = () => logModal((S.practice || []).find(p => p.id === row.dataset.plog)));
}
function logModal(p) {
  formModal({
    title: p ? 'Practice session' : 'Log practice',
    values: p ? { ...p } : { date: today(), inst: S.lrnInst || 'bass', minutes: 30 },
    fields: [
      { k: 'date', label: 'Day', type: 'date', half: true }, { k: 'minutes', label: 'Minutes', type: 'number', half: true },
      { k: 'inst', label: 'Instrument', type: 'select', half: true, options: [{ v: 'bass', l: 'Bass' }, { v: 'guitar', l: 'Guitar' }, { v: 'keys', l: 'Keys' }, { v: 'production', l: 'Production' }, { v: 'other', l: 'Other' }] },
      { k: 'note', label: 'Notes', type: 'textarea', rows: 3, placeholder: 'What you worked on, what felt hard' },
    ],
    onSave: async o => { o.minutes = Math.max(1, +o.minutes || 0); S.practice = S.practice || []; p ? await cUpdate('practice', p.id, o) : await cCreate('practice', { ...o, blocks: [] }); renderLearn(); },
    onDelete: p ? async () => { await cDelete('practice', p.id); renderLearn(); } : null,
  });
}

// ----- practice session (timer + metronome) -----
function startSession(r) {
  if (!r) return;
  const st = practiceStats();
  const plan = todaysPlan(r).map(b => { const e = exercise(b.exId), s = st.ex[e.id]; return { ...b, bpm: e.bpm ? (s?.last || e.bpm) : null, clean: false, left: b.mins * 60, used: 0 }; });
  S.lrnSession = { inst: r.inst, plan, i: 0, running: false, started: Date.now() };
  renderLearn();
}
function renderPracticeSession() {
  const ss = S.lrnSession, b = ss.plan[ss.i], e = exercise(b.exId), st = practiceStats(), s = st.ex[e.id];
  const cb = e.cat === 'creative' ? beatForCreative() : null;
  if (b.bpm) Metro.bpm = b.bpm;
  $('#main').innerHTML = `<div class="wrap" style="max-width:820px">
    <div class="head"><h1>${ss.inst === 'bass' ? 'Bass' : 'Guitar'} practice</h1><div class="grow"></div><button class="btn" id="sEnd">Finish & save</button><button class="btn ghost" id="sQuit">Quit without saving</button></div>
    <div style="display:flex;gap:6px;margin-bottom:18px">${ss.plan.map((x, i) => `<button data-sgo="${i}" style="flex:${x.mins};height:6px;border:0;border-radius:3px;cursor:pointer;background:${i < ss.i || x.left <= 0 ? 'var(--text)' : i === ss.i ? '#888' : 'var(--s3)'}" title="${esc(exercise(x.exId).title)}"></button>`).join('')}</div>
    <div class="card" style="padding:28px">
      <div class="faint small" style="text-transform:uppercase;letter-spacing:.08em">${ss.i + 1} / ${ss.plan.length} · ${CATS[b.cat]}</div>
      <h1 style="margin:8px 0 10px;font-size:26px">${esc(e.title)}</h1>
      <p class="muted" style="font-size:15px;line-height:1.55;margin:0 0 6px">${esc(e.how)}</p>
      ${cb ? `<p style="margin:10px 0 0"><b>${esc(cb.name)}</b> <span class="muted">· ${cb.bpm} BPM · ${esc(cb.key)}</span> <button class="btn small" id="sPlayBeat" style="margin-left:6px">Play it</button></p>` : ''}
      ${s?.best ? `<p class="faint small" style="margin:10px 0 0">Your best clean tempo here: ${s.best} BPM${s.lastDate ? ` · last time ${fmtDay(s.lastDate)}` : ''}</p>` : ''}
      <div style="display:grid;grid-template-columns:1fr ${b.bpm ? '1fr' : ''};gap:16px;margin-top:22px">
        <div style="border:1px solid var(--line);border-radius:12px;padding:18px;text-align:center">
          <div id="sClock" style="font-size:52px;font-weight:600;letter-spacing:-.03em;font-variant-numeric:tabular-nums">${fmtTime(Math.max(0, b.left))}</div>
          <div style="display:flex;gap:8px;justify-content:center;margin-top:10px"><button class="btn primary" id="sPlay">${ss.running ? 'Pause' : 'Start timer'}</button><button class="btn" id="sPlus">+2 min</button></div></div>
        ${b.bpm ? `<div style="border:1px solid var(--line);border-radius:12px;padding:18px;text-align:center">
          <div style="display:flex;gap:10px;align-items:center;justify-content:center"><button class="btn" data-bpm="-4">−4</button><div><div id="sBpm" style="font-size:52px;font-weight:600;letter-spacing:-.03em;font-variant-numeric:tabular-nums;line-height:1">${b.bpm}</div><div class="faint small">BPM</div></div><button class="btn" data-bpm="4">+4</button></div>
          <div id="mDot" class="muted" style="letter-spacing:6px;margin:8px 0 6px;height:18px">○○○○</div>
          <div style="display:flex;gap:8px;justify-content:center"><button class="btn ${Metro.on ? 'primary' : ''}" id="sMetro">${Metro.on ? 'Stop click' : 'Click on'}</button>
            <label class="btn ${b.clean ? 'primary' : ''}" style="cursor:pointer"><input type="checkbox" id="sClean" ${b.clean ? 'checked' : ''} style="display:none">${b.clean ? '✓ Clean at ' + b.bpm : 'It\'s clean at this tempo'}</label></div></div>` : ''}
      </div>
      ${e.id === 'g-changes' ? `<div class="field" style="margin-top:16px;max-width:260px"><label>Clean changes in 60 seconds</label><input class="input" id="sCount" type="number" value="${b.count ?? ''}"></div>` : ''}
      <div style="display:flex;gap:8px;margin-top:22px"><button class="btn" id="sPrev" ${ss.i === 0 ? 'disabled' : ''}>Back</button><div class="grow"></div>
        <button class="btn primary" id="sNext">${ss.i === ss.plan.length - 1 ? 'Finish' : 'Next exercise →'}</button></div>
    </div>
    <p class="faint small" style="margin-top:10px">Only raise the tempo when it's clean and relaxed. Slow and clean builds speed faster than fast and sloppy.</p></div>`;
  const tick = () => {
    if (!S.lrnSession || !$('#sClock')) { clearInterval(ss.timer); ss.running = false; return; }
    const x = ss.plan[ss.i]; x.left--; x.used++;
    $('#sClock').textContent = fmtTime(Math.max(0, x.left));
    if (x.left === 0) { toast('Time! Move on when you\'re ready.'); try { const c = new AudioContext(), o = c.createOscillator(); o.frequency.value = 880; o.connect(c.destination); o.start(); o.stop(c.currentTime + 0.25); } catch {} }
  };
  $('#sPlay').onclick = () => { ss.running = !ss.running; clearInterval(ss.timer); if (ss.running) ss.timer = setInterval(tick, 1000); $('#sPlay').textContent = ss.running ? 'Pause' : 'Start timer'; };
  $('#sPlus').onclick = () => { b.left += 120; $('#sClock').textContent = fmtTime(Math.max(0, b.left)); };
  $$('[data-bpm]').forEach(x => x.onclick = () => { b.bpm = Math.max(30, Math.min(260, b.bpm + +x.dataset.bpm)); b.clean = false; Metro.bpm = b.bpm; $('#sBpm').textContent = b.bpm; const c = $('#sClean'); if (c) { c.checked = false; c.parentNode.className = 'btn'; c.parentNode.lastChild.textContent = "It's clean at this tempo"; } });
  $('#sMetro') && ($('#sMetro').onclick = () => { Metro.on ? Metro.stop() : Metro.start(); $('#sMetro').textContent = Metro.on ? 'Stop click' : 'Click on'; $('#sMetro').classList.toggle('primary', Metro.on); });
  $('#sClean') && ($('#sClean').onchange = e2 => { b.clean = e2.target.checked; e2.target.parentNode.className = 'btn' + (b.clean ? ' primary' : ''); e2.target.parentNode.lastChild.textContent = b.clean ? '✓ Clean at ' + b.bpm : "It's clean at this tempo"; });
  $('#sCount') && ($('#sCount').oninput = e2 => { b.count = e2.target.value; });
  $('#sPlayBeat') && ($('#sPlayBeat').onclick = () => { const f = audioFile(cb); if (f) playFile(cb.id, f.id); });
  const go = i => { clearInterval(ss.timer); const wasRunning = ss.running; ss.running = false; ss.i = i; renderPracticeSession(); if (wasRunning) $('#sPlay').click(); };
  $$('[data-sgo]').forEach(x => x.onclick = () => go(+x.dataset.sgo));
  $('#sPrev').onclick = () => go(ss.i - 1);
  $('#sNext').onclick = () => ss.i === ss.plan.length - 1 ? finishSession() : go(ss.i + 1);
  $('#sEnd').onclick = finishSession;
  $('#sQuit').onclick = () => { if (!confirm('Quit without saving this practice?')) return; clearInterval(ss.timer); Metro.stop(); S.lrnSession = null; renderLearn(); };
}
const finishSession = guard(async () => {
  const ss = S.lrnSession; clearInterval(ss.timer); Metro.stop();
  const used = ss.plan.reduce((n, b) => n + b.used, 0);
  const wall = (Date.now() - ss.started) / 1000;
  // the timer may not have been used: fall back to the time spent on the page
  const minutes = Math.max(1, Math.round((used > 60 ? used : wall) / 60));
  const blocks = ss.plan.filter(b => b.used > 0 || b.clean || b.count != null || ss.plan.indexOf(b) <= ss.i).map(b => ({ exId: b.exId, cat: b.cat, mins: Math.round(b.used / 60), bpm: b.bpm, clean: b.clean, ...(b.count != null && b.count !== '' ? { count: +b.count } : {}) }));
  S.practice = S.practice || [];
  await cCreate('practice', { date: today(), inst: ss.inst, minutes, blocks });
  S.lrnSession = null;
  const st = practiceStats();
  toast(`Saved: ${minutes} min · ${st.streak}-day streak`);
  S.lrnTab = 'practice'; renderLearn();
});

// ----- Lessons -----
function lessonsHtml() {
  const f = S.lrnArea || 'all', q = (S.lrnQ || '').toLowerCase();
  const F = focusItems(), stOf = l => F.find(x => x.lessonId === l.id)?.status;
  const list = LESSONS.filter(l => (f === 'all' || l.area === f) && (!q || `${l.title} ${l.sum} ${l.points.join(' ')}`.toLowerCase().includes(q)))
    .sort((a, b) => a.level - b.level);
  const doneN = LESSONS.filter(l => stOf(l) === 'done').length;
  return `<p class="sub">Short lessons for your sound: trap, R&B, afro, J-R&B, plus the soul jazz & gospel program for bass and guitar. Each one ends with something to try today. Add one to "Now" to work on it, and use the YouTube button to go deeper. ${doneN}/${LESSONS.length} done.</p>
    <div style="display:flex;gap:10px;align-items:center;margin-bottom:16px;flex-wrap:wrap">
      <div class="chips">${[['all', 'All'], ...AREAS].map(([v, l]) => `<button class="chip ${f === v ? 'on' : ''}" data-la="${v}">${l} <span class="faint">${v === 'all' ? LESSONS.length : LESSONS.filter(x => x.area === v).length}</span></button>`).join('')}</div>
      <div class="grow"></div><input class="input" id="lq" placeholder="Search lessons…" value="${esc(S.lrnQ || '')}" style="width:220px"></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px">${list.map(l => { const s = stOf(l); return `<div class="card" data-lesson="${l.id}" style="cursor:pointer;padding:16px;${s === 'done' ? 'opacity:.55' : ''}">
      <div style="display:flex;gap:8px;align-items:center"><span class="faint small" style="text-transform:uppercase;letter-spacing:.06em">${esc(areaName(l.area))} · ${LEVELS[l.level]}</span><div class="grow"></div>${s ? `<span class="st ${s === 'done' ? 'posted' : 'scheduled'}">${s === 'done' ? 'Done' : s === 'now' ? 'Working on it' : 'Up next'}</span>` : ''}</div>
      <b style="display:block;font-weight:500;font-size:15px;margin:6px 0 6px">${esc(l.title)}</b>
      <div class="muted small" style="line-height:1.5">${esc(l.sum)}</div></div>`; }).join('') || '<p class="faint">No lesson matches.</p>'}</div>`;
}
function bindLessons() {
  $$('[data-la]').forEach(b => b.onclick = () => { S.lrnArea = b.dataset.la; renderLearn(); });
  $('#lq') && ($('#lq').oninput = e => { S.lrnQ = e.target.value; const p = e.target.selectionStart; renderLearn().then(() => { $('#lq').focus(); $('#lq').setSelectionRange(p, p); }); });
  $$('[data-lesson]').forEach(c => c.onclick = () => lessonModal(lesson(c.dataset.lesson)));
}
function lessonModal(l) {
  if (!l) return;
  const fx = focusItems().find(x => x.lessonId === l.id);
  openModal(`<button class="iconbtn close" data-close>${ic('x')}</button>
    <div class="faint small" style="text-transform:uppercase;letter-spacing:.06em">${esc(areaName(l.area))} · ${LEVELS[l.level]}</div>
    <h1 style="margin:6px 0 10px">${esc(l.title)}</h1>
    <p class="muted" style="font-size:14.5px;line-height:1.55">${esc(l.sum)}</p>
    <ul style="line-height:1.6;padding-left:20px;margin:14px 0">${l.points.map(p => `<li style="margin-bottom:6px">${esc(p)}</li>`).join('')}</ul>
    <div class="card" style="background:var(--s2);padding:14px;margin-top:14px"><b style="font-weight:500">Try this</b><div class="muted" style="margin-top:4px;line-height:1.5">${esc(l.try)}</div></div>
    <div class="actions"><a class="btn" href="https://www.youtube.com/results?search_query=${encodeURIComponent(l.q)}" target="_blank">Go deeper on YouTube ${ic('ext')}</a><div class="grow"></div>
      ${fx ? (fx.status === 'done' ? `<span class="muted small">Done ${fx.doneAt ? fmtDay(fx.doneAt) : ''}</span><button class="btn" data-lnow>Do it again</button>` : `<button class="btn" data-ldone>Mark done</button>`) : `<button class="btn" data-lnext>Up next</button><button class="btn primary" data-lnow>Work on it now</button>`}</div>`, true);
  $$('[data-close]', $('#modal')).forEach(b => b.onclick = closeModal);
  const add = status => guard(async () => {
    S.learning = S.learning || [];
    fx ? await cUpdate('learning', fx.id, { status, ...(status === 'done' ? { progress: 100, doneAt: today() } : { progress: 0 }) })
      : await cCreate('learning', { kind: 'focus', title: l.title, area: l.area, status, progress: status === 'done' ? 100 : 0, lessonId: l.id, notes: 'Try: ' + l.try });
    closeModal(); toast(status === 'done' ? 'Marked done' : status === 'now' ? 'Added to Now' : 'Added to Up next'); renderLearn();
  });
  $('[data-lnow]', $('#modal')) && ($('[data-lnow]', $('#modal')).onclick = add('now'));
  $('[data-lnext]', $('#modal')) && ($('[data-lnext]', $('#modal')).onclick = add('next'));
  $('[data-ldone]', $('#modal')) && ($('[data-ldone]', $('#modal')).onclick = add('done'));
}
