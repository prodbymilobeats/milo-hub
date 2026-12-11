// ---------- Placements & rights ----------
// Every released (or upcoming) song that uses one of your beats: deal, split, SACEM declaration, streams.
const DEALS = [['lease', 'Lease'], ['exclusive', 'Exclusive'], ['free', 'Free download'], ['collab', 'Collab / co-prod'], ['placement', 'Label placement'], ['other', 'Other']];
const PSTAT = [['progress', 'In progress'], ['released', 'Released']];
const SACEM = [['todo', 'Not declared'], ['declared', 'Declared'], ['confirmed', 'Confirmed'], ['na', 'Not needed']];
const sacemPill = st => {
  const m = { todo: ['err', 'Not declared'], declared: ['scheduled', 'Declared'], confirmed: ['posted', 'Confirmed'], na: ['', 'Not needed'] }[st || 'todo'];
  return `<span class="st ${m[0]}">${m[1]}</span>`;
};
const fmtNum = n => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'K' : String(Math.round(n || 0));
const needsSacem = p => p.status === 'released' && (!p.sacem || p.sacem === 'todo');

function renderPlacements() {
  const L = S.placements || [];
  const f = S.plf || 'all', q = (S.plq || '').toLowerCase();
  const list = L.filter(p => (f === 'all' || (f === 'sacem' ? needsSacem(p) : p.status === f))
      && (!q || `${p.title} ${p.artist} ${p.label || ''} ${p.isrc || ''} ${beat(p.beatId)?.name || ''}`.toLowerCase().includes(q)))
    .sort((a, b) => (b.releaseDate || '9999').localeCompare(a.releaseDate || '9999'));
  const released = L.filter(p => p.status === 'released');
  const todo = L.filter(needsSacem);
  const streams = L.reduce((n, p) => n + (+p.streams || 0), 0);
  const cols = '1.6fr 1.1fr 1fr 110px 80px 120px 90px';
  $('#main').innerHTML = `<div class="wrap">
    <div class="head"><h1>Placements</h1><div class="grow"></div><input class="input search" id="plq" placeholder="Search songs, artists, ISRC…" value="${esc(S.plq || '')}">
      <button class="btn primary" id="newPl">${ic('plus')}Placement</button></div>
    <p class="sub">Every song that uses one of your beats. Track the deal and your split, and make sure each release is declared to SACEM so you get paid.</p>
    <div class="stats">
      <div class="stat"><b>${released.length}</b><span>released</span></div>
      <div class="stat"><b>${L.length - released.length}</b><span>in progress</span></div>
      <div class="stat"><b style="${todo.length ? 'color:var(--err, #ff6b6b)' : ''}">${todo.length}</b><span>to declare to SACEM</span></div>
      <div class="stat"><b>${fmtNum(streams)}</b><span>streams noted</span></div>
    </div>
    ${todo.length ? `<div class="card" style="display:flex;gap:12px;align-items:center;margin-bottom:16px;border-color:#5a2a2a"><span class="dotc" style="background:var(--err, #ff6b6b)"></span>
      <div style="flex:1"><b style="font-weight:500">${todo.length} released song${todo.length > 1 ? 's' : ''} not declared to SACEM yet</b><div class="muted small">Declare each work in your SACEM member space, then mark it here. Undeclared works can't collect royalties.</div></div>
      <a class="btn small" href="https://www.sacem.fr" target="_blank">SACEM ${ic('ext')}</a><button class="btn small" id="plSacem">Show them</button></div>` : ''}
    <div class="chips" style="margin-bottom:14px">${[['all', 'All'], ['released', 'Released'], ['progress', 'In progress'], ['sacem', 'To declare']].map(([v, l]) => `<button class="chip ${f === v ? 'on' : ''}" data-plf="${v}">${l}</button>`).join('')}</div>
    ${L.length ? `<div class="table"><div class="tr th" style="grid-template-columns:${cols}"><span>Song</span><span>Beat</span><span>Deal</span><span>Release</span><span>Split</span><span>SACEM</span><span>Streams</span></div>
      ${list.map(p => { const b = beat(p.beatId); return `<div class="tr" data-pl="${p.id}" style="grid-template-columns:${cols}">
        <div class="nm" style="min-width:0"><b class="ell" style="display:block">${esc(p.title || 'Untitled')}</b><small class="ell" style="display:block">${esc(p.artist || '')}${p.label ? ' · ' + esc(p.label) : ''}</small></div>
        <span class="ell muted">${b ? esc(b.name) : esc(p.beatName || '—')}</span>
        <span class="muted">${esc((DEALS.find(d => d[0] === p.deal) || [, '—'])[1])}</span>
        <span class="muted small">${p.status === 'released' ? (p.releaseDate ? fmtDay(p.releaseDate) : 'Released') : `<span class="faint">${p.releaseDate ? 'Due ' + fmtDay(p.releaseDate) : 'In progress'}</span>`}</span>
        <span class="muted">${p.split ? esc(String(p.split)) + '%' : '—'}</span>
        <span>${p.status === 'released' ? `<button class="linkbtn" data-sac="${p.id}" title="Click to change">${sacemPill(p.sacem)}</button>` : '<span class="faint small">after release</span>'}</span>
        <span class="muted">${p.streams ? fmtNum(+p.streams) : '—'}</span></div>`; }).join('') || '<p class="faint" style="padding:14px">Nothing here.</p>'}</div>`
    : '<div class="empty"><b>No placements yet</b>Add each song an artist released (or is working on) with one of your beats. Milo Hub reminds you to declare it to SACEM once it\'s out.</div>'}</div>`;
  $('#plq').oninput = e => { S.plq = e.target.value; const p = e.target.selectionStart; renderPlacements(); $('#plq').focus(); $('#plq').setSelectionRange(p, p); };
  $$('[data-plf]').forEach(b => b.onclick = () => { S.plf = b.dataset.plf; renderPlacements(); });
  $('#plSacem') && ($('#plSacem').onclick = () => { S.plf = 'sacem'; renderPlacements(); });
  $('#newPl').onclick = () => placementModal(null);
  $$('[data-pl]').forEach(r => r.onclick = e => { if (e.target.closest('[data-sac]')) return; placementModal(L.find(p => p.id === r.dataset.pl)); });
  $$('[data-sac]').forEach(b => b.onclick = guard(async e => {
    e.stopPropagation();
    const p = L.find(x => x.id === b.dataset.sac), order = ['todo', 'declared', 'confirmed', 'na'];
    await cUpdate('placements', p.id, { sacem: order[(order.indexOf(p.sacem || 'todo') + 1) % order.length], sacemAt: new Date().toISOString() });
    renderPlacements(); renderNav();
  }));
}

function placementModal(p, preset = {}) {
  const isNew = !p;
  const beats = [...S.beats].sort((a, b) => a.name.localeCompare(b.name));
  formModal({
    title: isNew ? 'New placement' : 'Edit placement',
    values: p ? { ...p } : { status: 'released', deal: 'lease', sacem: 'todo', releaseDate: today(), ...preset },
    fields: [
      { k: 'title', label: 'Song title', half: true }, { k: 'artist', label: 'Artist', half: true, placeholder: 'Who released it' },
      { k: 'contactId', label: 'Contact (optional)', type: 'select', half: true, options: [{ v: '', l: '—' }, ...[...S.contacts].sort((a, b) => a.name.localeCompare(b.name)).map(c => ({ v: c.id, l: c.name }))] },
      { k: 'beatId', label: 'Your beat', type: 'select', half: true, options: [{ v: '', l: '— not in library —' }, ...beats.map(b => ({ v: b.id, l: b.name }))] },
      { k: 'status', label: 'Status', type: 'select', half: true, options: PSTAT.map(([v, l]) => ({ v, l })) }, { k: 'releaseDate', label: 'Release date', type: 'date', half: true },
      { k: 'deal', label: 'Deal', type: 'select', half: true, options: DEALS.map(([v, l]) => ({ v, l })) }, { k: 'split', label: 'Your split (%)', type: 'number', half: true, placeholder: 'e.g. 50' },
      { k: 'coProducers', label: 'Co-producers & their splits', half: true, placeholder: '@keyzee 50%' }, { k: 'label', label: 'Label / distributor', half: true, placeholder: 'DistroKid, Believe…' },
      { k: 'isrc', label: 'ISRC', half: true, placeholder: 'FR-XXX-26-00001' }, { k: 'link', label: 'Link', type: 'url', half: true, placeholder: 'Spotify / YouTube link' },
      { k: 'sacem', label: 'SACEM', type: 'select', half: true, options: SACEM.map(([v, l]) => ({ v, l })) }, { k: 'sacemWork', label: 'SACEM work code / ISWC', half: true },
      { k: 'streams', label: 'Streams (last check)', type: 'number', half: true }, { k: 'contract', label: 'Contract / licence link', half: true, placeholder: 'Link to the signed licence' },
      { k: 'notes', label: 'Notes', type: 'textarea', rows: 3 },
    ],
    onSave: async o => {
      if (!o.title) throw new Error('Add the song title');
      if (!o.artist && o.contactId) o.artist = contact(o.contactId)?.name || '';
      if (p && String(o.streams || '') !== String(p.streams || '')) o.streamsAt = new Date().toISOString();
      if (isNew) S.placements = S.placements || [];
      isNew ? await cCreate('placements', o) : await cUpdate('placements', p.id, o);
      render();
    },
    onDelete: p ? async () => { if (!confirm(`Delete "${p.title}"?`)) return; await cDelete('placements', p.id); render(); } : null,
  });
}

// ---------- Analytics (YouTube) ----------
// artists from a type beat title: '(FREE) kwn x khamari Type Beat - "heaven"' -> ['kwn', 'khamari']
function titleArtists(t) {
  const m = String(t || '').replace(/^\s*[\[(]?\s*free\s*[\])]?\s*/i, '').match(/^(.*?)\s*type\s*beat/i);
  if (!m) return [];
  return m[1].split(/\s+(?:x|&|and|ft\.?|feat\.?)\s+|,|\//i).map(a => a.trim().toLowerCase()).filter(a => a && a.length < 40);
}
const daysSince = iso => Math.max(1, (Date.now() - new Date(iso)) / 864e5);

function barChart(points, { h = 140, label = v => fmtNum(v) } = {}) {
  if (!points.length) return '<p class="faint small">Not enough days yet. Milo Hub saves your numbers every day, so this fills in over the next few days.</p>';
  const max = Math.max(1, ...points.map(p => p.v)), w = 100 / points.length;
  return `<svg viewBox="0 0 100 ${h / 3}" preserveAspectRatio="none" style="width:100%;height:${h}px;display:block">${points.map((p, i) => {
    const bh = (p.v / max) * (h / 3 - 2);
    return `<rect x="${i * w + w * 0.15}" y="${h / 3 - bh}" width="${w * 0.7}" height="${Math.max(bh, 0.3)}" rx="0.6" fill="var(--text)" opacity="${i === points.length - 1 ? 1 : 0.55}"><title>${p.d}: ${label(p.v)}</title></rect>`;
  }).join('')}</svg>
  <div style="display:flex;justify-content:space-between" class="faint small"><span>${fmtDay(points[0].d)}</span><span>${fmtDay(points[points.length - 1].d)}</span></div>`;
}

async function renderYtAnalytics() {
  $('#main').innerHTML = '<div class="wrap"><div class="head"><h1>Analytics</h1></div><p class="faint">Loading…</p></div>';
  let A = S.analytics;
  if (!A) { A = S.analytics = await api('/api/analytics').catch(() => ({ channels: {}, videos: {} })); }
  if (!Object.keys(A.channels || {}).length && !S.anTried) { S.anTried = true; try { A = S.analytics = await api('/api/analytics/refresh', { method: 'POST' }); } catch {} }
  const chans = Object.values(A.channels || {});
  if (!chans.length) {
    $('#main').innerHTML = `<div class="wrap"><div class="head"><h1>Analytics</h1></div><div class="empty"><b>No channel data yet</b>Connect YouTube in <a href="#settings">Settings</a>, then come back here.${(A.errors || []).length ? `<div class="err" style="margin-top:10px">${esc(A.errors[0])}</div>` : ''}</div></div>`;
    return;
  }
  if (!S.anCh || !A.channels[S.anCh]) S.anCh = (S.yt?.channel?.id && A.channels[S.yt.channel.id]) ? S.yt.channel.id : chans.sort((a, b) => b.videoCount - a.videoCount)[0].id;
  const ch = A.channels[S.anCh];
  // only public videos: unlisted (old type beats on Milo.) and private/scheduled ones are left out
  const allVids = Object.values(A.videos || {}).filter(v => v.channelId === ch.id && (!v.privacy || v.privacy === 'public'));
  // format filter: everything on the page below follows it (except subscribers, which YouTube only gives per channel)
  const FMT = [['all', 'All formats'], ['long', 'Long-form'], ['short', 'Shorts'], ['live', 'Lives']];
  const fmtOf = v => v.fmt || (v.secs && v.secs <= 60 ? 'short' : 'long');
  const fmtCount = Object.fromEntries(FMT.map(([k]) => [k, k === 'all' ? allVids.length : allVids.filter(v => fmtOf(v) === k).length]));
  if (!S.anFmt || (S.anFmt !== 'all' && !fmtCount[S.anFmt])) S.anFmt = 'all';
  const fmt = S.anFmt;
  const vids = fmt === 'all' ? allVids : allVids.filter(v => fmtOf(v) === fmt);
  const fmtName = { long: 'Long-form', short: 'Shorts', live: 'Lives' };
  const hist = ch.history || [];
  const ago = n => { const t = ymd(Date.now() - n * 864e5); return [...hist].reverse().find(h => h.d <= t); };
  const h7 = ago(7), h30 = ago(30);
  const delta = (cur, old, k) => old ? cur - old[k] : null;
  const dSubs = delta(ch.subs, h7, 'subs'), dViews = delta(ch.views, h7, 'views');
  // daily views gained, from the saved daily totals
  const daily = [];
  if (fmt === 'all') for (let i = 1; i < hist.length; i++) daily.push({ d: hist[i].d, v: Math.max(0, hist[i].views - hist[i - 1].views) });
  else {
    // one format: add up each video's own daily views
    const days = [...new Set(vids.flatMap(v => Object.keys(v.history || {})))].sort();
    const at = (v, d) => { const k = Object.keys(v.history || {}).filter(x => x <= d).sort().pop(); return k ? v.history[k] : 0; };
    for (let i = 1; i < days.length; i++) daily.push({ d: days[i], v: Math.max(0, vids.reduce((n, v) => n + at(v, days[i]) - at(v, days[i - 1]), 0)) });
  }
  const fmtViews = vids.reduce((n, v) => n + v.views, 0);
  const fmtWeek = fmt === 'all' ? null : vids.reduce((n, v) => { const ks = Object.keys(v.history || {}).sort(), t7 = ymd(Date.now() - 7 * 864e5), b = [...ks].reverse().find(k => k <= t7); return b == null ? n : n + v.views - v.history[b]; }, 0);
  // format comparison (always over all formats)
  const byFmt = {};
  for (const v of allVids) { const k = fmtOf(v); const o = byFmt[k] = byFmt[k] || { n: 0, views: 0, perDay: 0, recent: 0, rn: 0 }; o.n++; o.views += v.views; o.perDay += v.views / daysSince(v.publishedAt); if (daysSince(v.publishedAt) <= 30) { o.recent += v.views; o.rn++; } }
  const fmtMax = Math.max(1, ...Object.values(byFmt).map(o => o.views / o.n));
  // per-video: views in the last 7 days (when we have history) and views per day since release
  const vStats = vids.map(v => {
    const keys = Object.keys(v.history || {}).sort();
    const t7 = ymd(Date.now() - 7 * 864e5), base = [...keys].reverse().find(k => k <= t7);
    const beatRow = S.beats.find(b => b.youtube?.videoId === v.id);
    return { ...v, last7: base ? v.views - v.history[base] : null, perDay: v.views / daysSince(v.publishedAt), beat: beatRow };
  });
  const recent = vStats.filter(v => daysSince(v.publishedAt) <= 30);
  const avgRecent = recent.length ? recent.reduce((n, v) => n + v.views, 0) / recent.length : 0;
  // which type beat artists do best on this channel
  const byArtist = {};
  for (const v of vStats) for (const a of titleArtists(v.title)) { const o = byArtist[a] = byArtist[a] || { a, n: 0, views: 0, perDay: 0, best: null }; o.n++; o.views += v.views; o.perDay += v.perDay; if (!o.best || v.views > o.best.views) o.best = v; }
  const artists = Object.values(byArtist).map(o => ({ ...o, avg: o.views / o.n, avgDay: o.perDay / o.n })).sort((a, b) => b.avg - a.avg);
  // BPM / key from Milo Hub's beats (only videos posted from the hub have these)
  const withBeat = vStats.filter(v => v.beat?.bpm);
  const bucket = bpm => bpm < 80 ? 'under 80' : bpm < 100 ? '80–99' : bpm < 120 ? '100–119' : bpm < 140 ? '120–139' : '140+';
  const byBpm = {}; for (const v of withBeat) { const k = bucket(v.beat.bpm); const o = byBpm[k] = byBpm[k] || { k, n: 0, views: 0 }; o.n++; o.views += v.views; }
  const sort = S.anSort || 'views';
  const top = [...vStats].sort((a, b) => sort === 'recent' ? new Date(b.publishedAt) - new Date(a.publishedAt) : sort === 'week' ? (b.last7 ?? -1) - (a.last7 ?? -1) : sort === 'day' ? b.perDay - a.perDay : b.views - a.views).slice(0, S.anAll ? 500 : 15);
  const sign = n => n == null ? '' : `<small style="color:${n >= 0 ? 'var(--ok, #4ade80)' : 'var(--err, #ff6b6b)'};font-weight:500;margin-left:6px">${n >= 0 ? '+' : ''}${fmtNum(n)} this week</small>`;
  const maxAvg = Math.max(1, ...artists.map(a => a.avg));

  $('#main').innerHTML = `<div class="wrap">
    <div class="head"><h1>Analytics</h1><div class="grow"></div>
      ${chans.length > 1 ? `<select id="anCh" style="width:auto">${chans.map(c => `<option value="${c.id}" ${c.id === ch.id ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}</select>` : `<span class="muted">${esc(ch.title)}</span>`}
      <button class="btn" id="anRefresh">${ic('shuffle')}Refresh</button></div>
    <p class="sub">Updated ${A.updatedAt ? fmtDate(A.updatedAt) : 'never'} · refreshes every 6 hours. Growth numbers fill in as Milo Hub saves a snapshot each day.</p>
    <div class="stats">
      <div class="stat"><b>${ch.hiddenSubs ? 'hidden' : fmtNum(ch.subs)}${sign(dSubs)}</b><span>subscribers</span></div>
      ${fmt === 'all' ? `<div class="stat"><b>${fmtNum(ch.views)}${sign(dViews)}</b><span>total views</span></div>` : `<div class="stat"><b>${fmtNum(fmtViews)}${fmtWeek != null ? sign(fmtWeek) : ''}</b><span>views on ${fmtName[fmt]}</span></div>`}
      <div class="stat"><b>${vids.length}</b><span>public ${fmt === 'all' ? 'videos' : fmtName[fmt]}</span></div>
      <div class="stat"><b>${fmtNum(avgRecent)}</b><span>avg views · ${fmt === 'all' ? 'videos' : fmtName[fmt]} from the last 30 days</span></div>
    </div>
    <div class="chips" style="margin-bottom:16px">${FMT.filter(([k]) => fmtCount[k]).map(([k, l]) => `<button class="chip ${fmt === k ? 'on' : ''}" data-anf="${k}">${l} <span class="faint">${fmtCount[k]}</span></button>`).join('')}</div>
    ${ytPlanHtml(vStats, artists, ch)}
    <div style="display:grid;grid-template-columns:1.2fr 1fr 1fr;gap:16px;margin-bottom:16px">
      <div class="card"><h2>Views per day${fmt === 'all' ? '' : ' · ' + fmtName[fmt]}</h2>${barChart(daily.slice(-30))}</div>
      <div class="card"><h2>By format</h2>${Object.entries(byFmt).sort((x, y) => y[1].views / y[1].n - x[1].views / x[1].n).map(([k, o]) => `<div style="display:grid;grid-template-columns:76px 1fr 64px;gap:10px;align-items:center;margin:8px 0;${fmt !== 'all' && fmt !== k ? 'opacity:.45' : ''}"><span class="muted small">${fmtName[k]}</span><div style="height:8px;background:var(--s3);border-radius:4px"><div style="height:100%;width:${(o.views / o.n / fmtMax) * 100}%;background:var(--text);border-radius:4px"></div></div><span class="small" style="text-align:right">${fmtNum(o.views / o.n)}</span></div><div class="faint small" style="margin:-4px 0 6px 86px">${o.n} videos · ${fmtNum(o.perDay / o.n)}/day each${o.rn ? ` · last 30 days ${fmtNum(o.recent / o.rn)} avg` : ''}</div>`).join('')}<p class="faint small" style="margin-bottom:0">Average views per video. Shorts are spotted automatically.</p></div>
      <div class="card"><h2>Views by BPM</h2>${Object.keys(byBpm).length ? ['under 80', '80–99', '100–119', '120–139', '140+'].filter(k => byBpm[k]).map(k => { const o = byBpm[k], avg = o.views / o.n, mx = Math.max(...Object.values(byBpm).map(x => x.views / x.n)); return `<div style="display:grid;grid-template-columns:70px 1fr 70px;gap:10px;align-items:center;margin:7px 0"><span class="muted small">${k}</span><div style="height:8px;background:var(--s3);border-radius:4px"><div style="height:100%;width:${(avg / mx) * 100}%;background:var(--text);border-radius:4px"></div></div><span class="small" style="text-align:right">${fmtNum(avg)} <span class="faint">· ${o.n}</span></span></div>`; }).join('') + '<p class="faint small" style="margin-bottom:0">Average views per video. Only videos posted from Milo Hub have a BPM.</p>' : '<p class="faint small">Shows up once you have a few videos posted from Milo Hub (they carry the BPM).</p>'}</div>
    </div>
    <div class="card" style="margin-bottom:16px"><h2>Best type beat artists on this channel</h2>
      ${artists.length ? `<div class="table" style="border:0"><div class="tr th" style="grid-template-columns:1.2fr 2fr 80px 90px 90px;cursor:default"><span>Artist</span><span>Average views per video</span><span>Videos</span><span>Per day</span><span>Best</span></div>
        ${artists.slice(0, S.anArtAll ? 100 : 12).map(o => `<div class="tr" style="grid-template-columns:1.2fr 2fr 80px 90px 90px;cursor:default"><b style="font-weight:500">${esc(o.a)}</b>
          <div style="display:flex;gap:10px;align-items:center"><div style="flex:1;height:8px;background:var(--s3);border-radius:4px"><div style="height:100%;width:${(o.avg / maxAvg) * 100}%;background:var(--text);border-radius:4px"></div></div><span class="small" style="width:52px;text-align:right">${fmtNum(o.avg)}</span></div>
          <span class="muted">${o.n}</span><span class="muted">${fmtNum(o.avgDay)}</span><a class="muted small" href="https://youtu.be/${o.best.id}" target="_blank">${fmtNum(o.best.views)}</a></div>`).join('')}</div>
        ${artists.length > 12 ? `<button class="btn small ghost" id="anArtAll" style="margin-top:8px">${S.anArtAll ? 'Show fewer' : `Show all ${artists.length}`}</button>` : ''}
        <p class="faint small" style="margin-bottom:0">Read from your video titles ("… Type Beat"). A beat tagged "kwn x khamari" counts for both artists. Artists with only one video can be luck, so look at the ones with several.</p>`
      : '<p class="faint small">No "Type Beat" titles found on this channel yet.</p>'}</div>
    <div class="card"><div style="display:flex;align-items:center;gap:10px;margin-bottom:10px"><h2 style="margin:0">Videos</h2><div class="grow"></div>
      <div class="seg">${[['views', 'Most views'], ['week', 'This week'], ['day', 'Per day'], ['recent', 'Newest']].map(([v, l]) => `<button data-ans="${v}" class="${sort === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <div class="table" style="border:0"><div class="tr th" style="grid-template-columns:64px 1fr 90px 80px 80px 70px 80px;cursor:default"><span></span><span>Title</span><span>Posted</span><span>Views</span><span>7 days</span><span>Likes</span><span>BPM · key</span></div>
      ${top.map(v => `<a class="tr" href="https://youtu.be/${v.id}" target="_blank" style="grid-template-columns:64px 1fr 90px 80px 80px 70px 80px;color:inherit;text-decoration:none">
        <img src="${esc(v.thumb)}" style="width:56px;aspect-ratio:16/9;object-fit:cover;border-radius:5px;background:#111" loading="lazy">
        <span class="ell">${fmt === 'all' && fmtOf(v) !== 'long' ? `<span class="st" style="margin-right:6px">${fmtOf(v) === 'short' ? 'Short' : 'Live'}</span>` : ''}${esc(v.title)}</span><span class="faint small">${fmtDay(ymd(v.publishedAt))}</span><b style="font-weight:500">${fmtNum(v.views)}</b>
        <span class="muted">${v.last7 == null ? '—' : '+' + fmtNum(v.last7)}</span><span class="muted">${fmtNum(v.likes)}</span><span class="faint small">${v.beat ? `${v.beat.bpm || ''} ${esc((v.beat.key || '').replace(' Minor', 'm').replace(' Major', ''))}` : ''}</span></a>`).join('')}</div>
      ${vStats.length > 15 ? `<button class="btn small ghost" id="anAll" style="margin-top:8px">${S.anAll ? 'Show fewer' : `Show all ${vStats.length}`}</button>` : ''}</div>
    ${(A.errors || []).length ? `<p class="err small" style="margin-top:12px">${esc(A.errors[0])}</p>` : ''}
  </div>`;
  $('#anCh') && ($('#anCh').onchange = e => { S.anCh = e.target.value; renderAnalytics(); });
  $('#anRefresh').onclick = guard(async () => { $('#anRefresh').disabled = true; toast('Fetching the latest numbers…'); S.analytics = await api('/api/analytics/refresh', { method: 'POST' }); renderAnalytics(); toast('Updated'); });
  $$('[data-ans]').forEach(b => b.onclick = () => { S.anSort = b.dataset.ans; renderAnalytics(); });
  $$('[data-anf]').forEach(b => b.onclick = () => { S.anFmt = b.dataset.anf; renderAnalytics(); });
  $('#anAll') && ($('#anAll').onclick = () => { S.anAll = !S.anAll; renderAnalytics(); });
  $('#anArtAll') && ($('#anArtAll').onclick = () => { S.anArtAll = !S.anArtAll; renderAnalytics(); });
}

// ---------- Analytics: YouTube / Instagram switch ----------
function platSwitch() {
  const h = $('#main .head'); if (!h || $('#anPlat')) return;
  h.querySelector('h1').insertAdjacentHTML('afterend', `<div class="seg" id="anPlat" style="margin-left:12px">${[['youtube', 'YouTube'], ['instagram', 'Instagram'], ['inspire', 'Inspiration']].map(([v, l]) => `<button data-plat="${v}" class="${(S.anPlat || 'youtube') === v ? 'on' : ''}">${l}</button>`).join('')}</div>`);
  $$('[data-plat]').forEach(b => b.onclick = () => { S.anPlat = b.dataset.plat; renderAnalytics(); });
}
async function renderAnalytics() {
  const p = S.anPlat || 'youtube';
  if (p === 'inspire') { if (!S.analytics) S.analytics = await api('/api/analytics').catch(() => ({})); if (!S.igData) S.igData = await api('/api/instagram').catch(() => ({})); await renderInspiration(); return; }
  if (p === 'instagram') await renderIgAnalytics(); else await renderYtAnalytics();
  platSwitch();
}

async function renderIgAnalytics() {
  $('#main').innerHTML = '<div class="wrap"><div class="head"><h1>Analytics</h1></div><p class="faint">Loading…</p></div>';
  let r = S.igData;
  if (!r) r = S.igData = await api('/api/instagram').catch(() => ({ accounts: [], data: { accounts: {} } }));
  const accs = Object.values(r.data?.accounts || {});
  if (!r.accounts.length) {
    $('#main').innerHTML = `<div class="wrap"><div class="head"><h1>Analytics</h1></div><div class="empty"><b>Instagram isn't connected yet</b>Follow the steps in <a href="#settings">Settings → Instagram</a> (about 10 minutes, once).</div></div>`;
    return;
  }
  if (!accs.length) {
    $('#main').innerHTML = `<div class="wrap"><div class="head"><h1>Analytics</h1><div class="grow"></div><button class="btn" id="igRef">${ic('shuffle')}Load now</button></div><div class="empty"><b>Loading your posts…</b>The first load takes a minute or two. ${(r.data?.errors || []).map(esc).join(' ')}</div></div>`;
    $('#igRef').onclick = guard(async () => { $('#igRef').disabled = true; toast('Fetching from Instagram…'); await api('/api/instagram/refresh', { method: 'POST' }); S.igData = null; renderAnalytics(); });
    return;
  }
  if (!S.igAcc || !accs.find(a => a.id === S.igAcc)) S.igAcc = accs[0].id;
  const a = accs.find(x => x.id === S.igAcc);
  const allMedia = (a.media || []).map(m => ({ ...m, views: m.ins?.views ?? null, reach: m.ins?.reach ?? null, saves: m.ins?.saved ?? 0, shares: m.ins?.shares ?? 0 }));
  // format filter: stats, plan, timing and the post list follow it (followers and reach are account-wide)
  const IGF = [['all', 'All formats'], ['reel', 'Reels'], ['carousel', 'Carousels'], ['photo', 'Photos'], ['video', 'Videos']];
  const igCount = Object.fromEntries(IGF.map(([k]) => [k, k === 'all' ? allMedia.length : allMedia.filter(m => m.type === k).length]));
  if (!S.igFmt || (S.igFmt !== 'all' && !igCount[S.igFmt])) S.igFmt = 'all';
  const igFmt = S.igFmt;
  const media = igFmt === 'all' ? allMedia : allMedia.filter(m => m.type === igFmt);
  const hist = a.history || [];
  const t7 = ymd(Date.now() - 7 * 864e5), h7 = [...hist].reverse().find(h => h.d <= t7);
  const dF = h7 ? a.followers - h7.followers : null;
  const recent = media.filter(m => Date.now() - new Date(m.at) < 30 * 864e5);
  const avg = (L, k) => { const v = L.map(m => m[k]).filter(x => x != null); return v.length ? v.reduce((n, x) => n + x, 0) / v.length : 0; };
  const byType = {}; for (const m of allMedia.filter(x => x.ins)) { const o = byType[m.type] = byType[m.type] || { n: 0, views: 0, likes: 0 }; o.n++; o.views += m.views || m.reach || 0; o.likes += m.likes; }
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const byDay = {}; for (const m of media.filter(x => x.ins)) { const d = new Date(m.at).getDay(); const o = byDay[d] = byDay[d] || { n: 0, v: 0 }; o.n++; o.v += m.views || m.reach || 0; }
  const byHour = {}; for (const m of media.filter(x => x.ins)) { const hb = Math.floor(new Date(m.at).getHours() / 3) * 3; const o = byHour[hb] = byHour[hb] || { n: 0, v: 0 }; o.n++; o.v += m.views || m.reach || 0; }
  const bestDay = Object.entries(byDay).filter(([, o]) => o.n >= 2).sort((x, y) => y[1].v / y[1].n - x[1].v / x[1].n)[0];
  const bestHour = Object.entries(byHour).filter(([, o]) => o.n >= 2).sort((x, y) => y[1].v / y[1].n - x[1].v / x[1].n)[0];
  const sort = S.igSort || 'views';
  const top = [...media].sort((x, y) => sort === 'recent' ? new Date(y.at) - new Date(x.at) : sort === 'likes' ? y.likes - x.likes : sort === 'saves' ? y.saves - x.saves : (y.views ?? -1) - (x.views ?? -1)).slice(0, S.igAll ? 300 : 15);
  const sign = n => n == null ? '' : `<small style="color:${n >= 0 ? 'var(--ok, #4ade80)' : 'var(--err, #ff6b6b)'};font-weight:500;margin-left:6px">${n >= 0 ? '+' : ''}${fmtNum(n)} this week</small>`;
  const typeName = { reel: 'Reels', carousel: 'Carousels', photo: 'Photos', video: 'Videos' };
  const mx = Math.max(1, ...Object.values(byType).map(o => o.views / o.n));
  $('#main').innerHTML = `<div class="wrap">
    <div class="head"><h1>Analytics</h1><div class="grow"></div>
      ${accs.length > 1 ? `<select id="igAcc" style="width:auto">${accs.map(x => `<option value="${x.id}" ${x.id === a.id ? 'selected' : ''}>@${esc(x.username)}</option>`).join('')}</select>` : `<span class="muted">@${esc(a.username)}</span>`}
      <button class="btn" id="igRef">${ic('shuffle')}Refresh</button></div>
    <p class="sub">Updated ${a.updatedAt ? fmtDate(a.updatedAt) : 'never'} · refreshes every 6 hours.${a.error ? ` <span class="err">${esc(a.error)}</span>` : ''}</p>
    <div class="stats">
      <div class="stat"><b>${fmtNum(a.followers)}${sign(dF)}</b><span>followers</span></div>
      <div class="stat"><b>${fmtNum(a.last28?.reach ?? 0)}</b><span>accounts reached · last 28 days</span></div>
      <div class="stat"><b>${fmtNum(avg(recent, 'views') || avg(recent, 'reach'))}</b><span>avg views per ${igFmt === 'all' ? 'post' : typeName[igFmt].slice(0, -1).toLowerCase()} · last 30 days</span></div>
      <div class="stat"><b>${recent.length}</b><span>${igFmt === 'all' ? 'posts' : typeName[igFmt].toLowerCase()} in the last 30 days</span></div>
    </div>
    <div class="chips" style="margin-bottom:16px">${IGF.filter(([k]) => igCount[k]).map(([k, l]) => `<button class="chip ${igFmt === k ? 'on' : ''}" data-igf="${k}">${l} <span class="faint">${igCount[k]}</span></button>`).join('')}</div>
    ${igPlanHtml(media, a)}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
      <div class="card"><h2>What works: by format</h2>${Object.keys(byType).length ? Object.entries(byType).sort((x, y) => y[1].views / y[1].n - x[1].views / x[1].n).map(([k, o]) => `<div style="display:grid;grid-template-columns:90px 1fr 110px;gap:10px;align-items:center;margin:8px 0;${igFmt !== 'all' && igFmt !== k ? 'opacity:.45' : ''}"><span class="muted small">${typeName[k] || k}</span><div style="height:8px;background:var(--s3);border-radius:4px"><div style="height:100%;width:${(o.views / o.n / mx) * 100}%;background:var(--text);border-radius:4px"></div></div><span class="small" style="text-align:right">${fmtNum(o.views / o.n)} <span class="faint">avg · ${o.n}</span></span></div>`).join('') : '<p class="faint small">Shows up once insights load.</p>'}</div>
      <div class="card"><h2>When to post</h2>${bestDay ? `<p style="margin:0 0 6px">Best day: <b>${days[bestDay[0]]}</b> <span class="faint">(${fmtNum(bestDay[1].v / bestDay[1].n)} avg views)</span></p>` : ''}${bestHour ? `<p style="margin:0">Best time: <b>${String(bestHour[0]).padStart(2, '0')}:00–${String(+bestHour[0] + 3).padStart(2, '0')}:00</b> <span class="faint">(${fmtNum(bestHour[1].v / bestHour[1].n)} avg views)</span></p>` : ''}
        ${bestDay || bestHour ? '<p class="faint small" style="margin-bottom:0">From your own posts. It gets more reliable the more you post.</p>' : '<p class="faint small">Needs a few more posts with insights.</p>'}</div>
    </div>
    <div class="card"><div style="display:flex;align-items:center;gap:10px;margin-bottom:10px"><h2 style="margin:0">${igFmt === 'all' ? 'Posts' : typeName[igFmt]}</h2><div class="grow"></div>
      <div class="seg">${[['views', 'Most views'], ['likes', 'Likes'], ['saves', 'Saves'], ['recent', 'Newest']].map(([v, l]) => `<button data-igs="${v}" class="${sort === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <div class="table" style="border:0"><div class="tr th" style="grid-template-columns:52px 1fr 80px 80px 70px 70px 70px 70px;cursor:default"><span></span><span>Caption</span><span>Type</span><span>Posted</span><span>Views</span><span>Likes</span><span>Saves</span><span>Shares</span></div>
      ${top.map(m => `<a class="tr" href="${esc(m.link)}" target="_blank" style="grid-template-columns:52px 1fr 80px 80px 70px 70px 70px 70px;color:inherit;text-decoration:none">
        ${m.thumb ? `<img src="${esc(m.thumb)}" style="width:44px;height:44px;object-fit:cover;border-radius:6px;background:#111" loading="lazy">` : '<span></span>'}
        <span class="ell">${esc(m.caption || '(no caption)')}</span><span class="muted small">${typeName[m.type]?.slice(0, -1) || m.type}</span><span class="faint small">${fmtDay(ymd(m.at))}</span>
        <b style="font-weight:500">${m.views == null ? '—' : fmtNum(m.views)}</b><span class="muted">${fmtNum(m.likes)}</span><span class="muted">${fmtNum(m.saves)}</span><span class="muted">${fmtNum(m.shares)}</span></a>`).join('')}</div>
      ${media.length > 15 ? `<button class="btn small ghost" id="igAll" style="margin-top:8px">${S.igAll ? 'Show fewer' : `Show all ${media.length}`}</button>` : ''}
      <p class="faint small" style="margin-bottom:0">Views, saves and shares are loaded for your 60 newest posts.</p></div>
  </div>`;
  $('#igAcc') && ($('#igAcc').onchange = e => { S.igAcc = e.target.value; renderAnalytics(); });
  $('#igRef').onclick = guard(async () => { $('#igRef').disabled = true; toast('Fetching from Instagram…'); await api('/api/instagram/refresh', { method: 'POST' }); S.igData = null; renderAnalytics(); toast('Updated'); });
  $$('[data-igs]').forEach(b => b.onclick = () => { S.igSort = b.dataset.igs; renderAnalytics(); });
  $$('[data-igf]').forEach(b => b.onclick = () => { S.igFmt = b.dataset.igf; renderAnalytics(); });
  $('#igAll') && ($('#igAll').onclick = () => { S.igAll = !S.igAll; renderAnalytics(); });
}
