// ---------- Action plan: turns the numbers into "do more / fix / try" ----------
// Medians, not averages, so one viral post doesn't skew every conclusion.
const med = a => { const s = a.filter(x => x != null && !isNaN(x)).sort((x, y) => x - y); if (!s.length) return 0; const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const pct = r => `${r >= 1 ? '+' : ''}${Math.round((r - 1) * 100)}%`;
const times = r => r >= 10 ? `${Math.round(r)}×` : r >= 1.95 ? `${r.toFixed(1).replace(/\.0$/, '')}×` : pct(r);
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function planCards(items) {
  if (!items.length) return '';
  const col = (kind, title, color) => {
    const L = items.filter(i => i.kind === kind);
    return L.length ? `<div class="plancol"><div class="planhead"><span class="dotc" style="background:${color}"></span>${title}</div>
      ${L.map(i => `<div class="plancard"><b>${i.title}</b><div class="muted small">${i.why}</div>${i.how ? `<div class="small" style="margin-top:6px">→ ${i.how}</div>` : ''}</div>`).join('')}</div>` : '';
  };
  return `<div class="card" style="margin-bottom:16px"><h2 style="margin-bottom:12px">What to do</h2><div class="plangrid">
    ${col('more', 'Do more of this', '#4ade80')}${col('fix', 'Fix', '#ff6b6b')}${col('try', 'Try next', '#60a5fa')}</div>
    <p class="faint small" style="margin:10px 0 0">Based on your own posts (medians, so one viral post doesn't skew it). Gets sharper the more you post.</p></div>`;
}

// views per post, oldest → newest; highlighted posts in full white, a dashed line at your usual (median) level
function postsChart(items, { h = 170, hlLabel = '', label = 'views' } = {}) {
  if (items.length < 3) return '<p class="faint small">Needs a few more posts.</p>';
  const W = 100, H = h / 3, max = Math.max(...items.map(i => i.v), 1), m = med(items.map(i => i.v)), w = W / items.length;
  const y = v => H - (v / max) * (H - 2);
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${h}px;display:block">
    ${items.map((it, i) => `<rect x="${i * w + w * 0.12}" y="${y(it.v)}" width="${w * 0.76}" height="${Math.max(H - y(it.v), 0.3)}" rx="0.4" fill="var(--text)" opacity="${it.hl ? 1 : 0.3}"><title>${esc(fmtDay(ymd(it.at)))} · ${fmtNum(it.v)} ${label}${it.label ? ' · ' + esc(it.label.slice(0, 80)) : ''}</title></rect>`).join('')}
    <line x1="0" x2="${W}" y1="${y(m)}" y2="${y(m)}" stroke="var(--text)" stroke-width="0.25" stroke-dasharray="1 1" vector-effect="non-scaling-stroke" opacity=".7"/></svg>
    <div style="display:flex;justify-content:space-between" class="faint small"><span>${fmtDay(ymd(items[0].at))}</span><span>dashed line = your usual (${fmtNum(m)})${hlLabel ? ` · bright = ${hlLabel}` : ''}</span><span>${fmtDay(ymd(items[items.length - 1].at))}</span></div>`;
}
function hbars(rows, { fmt = fmtNum, ref = null } = {}) {
  if (!rows.length) return '<p class="faint small">Not enough data yet.</p>';
  const mx = Math.max(...rows.map(r => r.v), ref || 0, 1);
  return rows.map(r => `<div style="display:grid;grid-template-columns:120px 1fr 92px;gap:10px;align-items:center;margin:7px 0">
    <span class="small ell ${r.dim ? 'faint' : 'muted'}" title="${esc(r.k)}">${esc(r.k)}</span>
    <div style="height:9px;background:var(--s3);border-radius:4px;position:relative"><div style="height:100%;width:${(r.v / mx) * 100}%;background:${r.color || 'var(--text)'};border-radius:4px;opacity:${r.dim ? 0.45 : 1}"></div>${ref ? `<div style="position:absolute;top:-3px;bottom:-3px;left:${(ref / mx) * 100}%;border-left:1px dashed var(--dim)"></div>` : ''}</div>
    <span class="small" style="text-align:right">${fmt(r.v)} <span class="faint">· ${r.n}</span></span></div>`).join('') + (ref ? `<p class="faint small" style="margin:4px 0 0">Median views per post · number of posts. Dashed line = your usual.</p>` : '');
}
function dowRows(items) {
  const by = {}; for (const it of items) { const d = new Date(it.at).getDay(); (by[d] = by[d] || []).push(it.v); }
  return [1, 2, 3, 4, 5, 6, 0].filter(d => by[d]).map(d => ({ k: DOW[d], v: med(by[d]), n: by[d].length, dim: by[d].length < 2 }));
}

// ----- Instagram -----
const IG_THEMES = [
  ['Songs with a feature', c => /\bfeat\.?\b|\bft\.?\s|\(with /i.test(c)],
  ['Song releases', c => /song\s*:|out (now|everywhere)|link in bio|stream/i.test(c)],
  ['POV / storytelling', c => /\bpov\b/i.test(c)],
  ['Studio / cookups', c => /cook ?up|studio|making|session|beat ?making|how i made/i.test(c)],
  ['Acoustic / live', c => /acoustic|live\b|performance|freestyle/i.test(c)],
  ['Snippets / unreleased', c => /snippet|unreleased|preview|coming soon|soon\b/i.test(c)],
];
function featuredNames(c) { const m = c.match(/(?:feat\.?|ft\.?)\s*([^)\n-]+)/i); return m ? m[1].split(/,|&|\band\b/).map(s => s.trim().replace(/^@/, '')).filter(Boolean) : []; }

function igAdvice(media, acc) {
  const P = media.filter(m => m.ins && (m.views ?? m.reach) != null).map(m => ({ ...m, v: m.views ?? m.reach ?? 0 }));
  if (P.length < 5) return { cards: [], P, themes: [] };
  const all = med(P.map(p => p.v)), out = [];
  const themes = IG_THEMES.map(([k, f]) => { const L = P.filter(p => f(p.caption || '')); return { k, n: L.length, v: med(L.map(p => p.v)), L }; }).filter(t => t.n >= 2).sort((a, b) => b.v - a.v);
  const best = themes.find(t => t.v / all >= 1.4);
  if (best) {
    const names = [...new Set(best.L.sort((a, b) => b.v - a.v).slice(0, 4).flatMap(p => featuredNames(p.caption || '')))].slice(0, 3);
    out.push({ kind: 'more', title: best.k, why: `${best.n} posts, usually ${fmtNum(best.v)} views: ${times(best.v / all)} your usual ${fmtNum(all)}.`, how: names.length ? `Plan more with ${names.join(', ')}, or new features from your contacts.` : 'Make this your weekly anchor post.' });
  }
  const second = themes.filter(t => t !== best && t.v / all >= 1.25)[0];
  if (second) out.push({ kind: 'more', title: second.k, why: `${second.n} posts, usually ${fmtNum(second.v)} views (${times(second.v / all)} your usual).`, how: 'Keep it in the rotation.' });
  const weak = themes.filter(t => t.n >= 3 && t.v / all <= 0.7).slice(-1)[0];
  if (weak) out.push({ kind: 'fix', title: `${weak.k} underperform`, why: `${weak.n} posts, usually ${fmtNum(weak.v)} views (${pct(weak.v / all)} vs your usual).`, how: 'Post fewer of these, or give them a stronger hook in the first 2 seconds.' });
  // recent slump / rise
  const byDate = [...P].sort((a, b) => new Date(b.at) - new Date(a.at));
  const last = byDate.slice(0, 8), prev = byDate.slice(8, 30);
  if (last.length >= 5 && prev.length >= 5) {
    const r = med(last.map(p => p.v)) / Math.max(1, med(prev.map(p => p.v)));
    if (r < 0.65) out.push({ kind: 'fix', title: 'Reach has dropped', why: `Your last ${last.length} posts get about ${fmtNum(med(last.map(p => p.v)))} views vs ${fmtNum(med(prev.map(p => p.v)))} before (${pct(r)}).`, how: best ? `Bring back "${best.k.toLowerCase()}" posts. They're your strongest format.` : 'Go back to the formats from your best posts.' });
    else if (r > 1.4) out.push({ kind: 'more', title: 'Recent posts are taking off', why: `Last ${last.length} posts: ${fmtNum(med(last.map(p => p.v)))} views vs ${fmtNum(med(prev.map(p => p.v)))} before (${pct(r)}).`, how: 'Keep the same style and posting rhythm.' });
  }
  // posting rhythm
  const daysSinceLast = (Date.now() - new Date(byDate[0].at)) / 864e5;
  const n28 = media.filter(m => Date.now() - new Date(m.at) < 28 * 864e5).length, n56 = media.filter(m => { const d = Date.now() - new Date(m.at); return d >= 28 * 864e5 && d < 56 * 864e5; }).length;
  if (daysSinceLast > 6) out.push({ kind: 'fix', title: `No post for ${Math.floor(daysSinceLast)} days`, why: 'Gaps reset your momentum with the algorithm.', how: 'Post something from your backlog this week, even a short clip.' });
  else if (n56 >= 4 && n28 < n56 * 0.6) out.push({ kind: 'fix', title: 'Posting less than before', why: `${n28} posts in the last 4 weeks vs ${n56} the 4 weeks before.`, how: 'Set a posting goal in your content project and batch-film once a week.' });
  // link taps
  const taps = acc.last28?.profile_links_taps, reach = acc.last28?.reach;
  if (reach > 1000 && taps != null && taps < reach * 0.003) out.push({ kind: 'fix', title: 'Almost nobody clicks your link', why: `${taps} link tap${taps === 1 ? '' : 's'} from ${fmtNum(reach)} accounts reached in 28 days.`, how: 'Put one clear link in bio (BeatStars or the new song) and say "link in bio" in captions.' });
  // shares = content that spreads
  const shared = [...P].filter(p => p.shares > 0).sort((a, b) => b.shares / Math.max(1, b.v) - a.shares / Math.max(1, a.v))[0];
  if (shared && shared.shares >= 3) out.push({ kind: 'try', title: 'Make a part 2 of your most shared post', why: `"${(shared.caption || 'untitled').split('\n')[0].slice(0, 60)}" was shared ${shared.shares}×. Shares bring new people.`, how: 'Same idea, new angle: a sequel, behind-the-scenes, or reaction.' });
  // best day
  const d = dowRows(P).filter(r => !r.dim).sort((a, b) => b.v - a.v);
  if (d.length >= 3 && d[0].v / all >= 1.3) out.push({ kind: 'try', title: `Post your best stuff on ${d[0].k}`, why: `${d[0].k} posts usually get ${fmtNum(d[0].v)} views (${times(d[0].v / all)} your usual).`, how: d[d.length - 1].v / all < 0.8 ? `Avoid ${d[d.length - 1].k} for important posts.` : '' });
  // top post ever (in loaded window)
  const top = [...P].sort((a, b) => b.v - a.v)[0];
  if (top && top.v / all >= 4) out.push({ kind: 'try', title: 'Repeat your outlier', why: `"${(top.caption || '').split('\n')[0].slice(0, 60)}" hit ${fmtNum(top.v)} views, ${Math.round(top.v / all)}× your usual.`, how: 'Work out what made it different (song, feature, hook, place) and do it on purpose.' });
  return { cards: out.slice(0, 8), P, themes, all };
}
function igPlanHtml(media, acc) {
  const { cards, P, themes, all } = igAdvice(media, acc);
  if (!P.length) return '';
  const hlTheme = themes.find(t => t.v / all >= 1.4);
  const items = [...P].sort((a, b) => new Date(a.at) - new Date(b.at)).slice(-45).map(p => ({ at: p.at, v: p.v, label: (p.caption || '').split('\n')[0], hl: hlTheme ? IG_THEMES.find(t => t[0] === hlTheme.k)[1](p.caption || '') : false }));
  const anyHl = items.some(i => i.hl); if (!anyHl) items.forEach(i => { i.hl = true; });
  return planCards(cards) + `
    <div class="card" style="margin-bottom:16px"><h2>Views per post</h2>${postsChart(items, { hlLabel: anyHl ? hlTheme.k.toLowerCase() : '' })}</div>
    <div style="display:grid;grid-template-columns:1.2fr 1fr;gap:16px;margin-bottom:16px">
      <div class="card"><h2>What kind of post works</h2>${hbars(themes.map(t => ({ k: t.k, v: t.v, n: t.n, color: t.v >= all * 1.25 ? '#4ade80' : t.v <= all * 0.7 ? '#ff6b6b' : undefined })), { ref: all })}<p class="faint small" style="margin:4px 0 0">Read from your captions. One post can count in several.</p></div>
      <div class="card"><h2>Best day to post</h2>${hbars(dowRows(P), { ref: all })}</div>
    </div>`;
}

// ----- YouTube -----
function ytAdvice(vStats, artists, ch, settings) {
  const V = vStats.filter(v => v.views != null);
  if (V.length < 4) return [];
  const all = med(V.map(v => v.perDay)), out = [];
  // only give type-beat advice on a type beat channel (most titles say "type beat")
  const tb = V.filter(v => /type\s*beat/i.test(v.title)).length / V.length >= 0.3;
  const ar = !tb ? [] : artists.filter(a => a.n >= 2).map(a => ({ ...a, mdDay: med(V.filter(v => titleArtists(v.title).includes(a.a)).map(v => v.perDay)) })).sort((a, b) => b.mdDay - a.mdDay);
  const top = ar.filter(a => a.mdDay / all >= 1.3).slice(0, 2);
  if (top.length) out.push({ kind: 'more', title: `More ${top.map(a => a.a).join(' & ')} type beats`, why: top.map(a => `${a.a}: ${a.n} videos, ${times(a.mdDay / all)} your usual views per day`).join(' · '), how: 'Queue several in a row and see if it holds.' });
  const low = ar.filter(a => a.n >= 3 && a.mdDay / all <= 0.6).slice(-1)[0];
  if (low) out.push({ kind: 'fix', title: `Fewer ${low.a} type beats`, why: `${low.n} videos, about ${pct(low.mdDay / all)} vs your usual views per day.`, how: 'Swap that slot for one of your best artists, or pair the artist with a bigger name.' });
  const byDate = [...V].sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
  const daysSinceLast = (Date.now() - new Date(byDate[0].publishedAt)) / 864e5;
  if (daysSinceLast > (tb ? 3 : 10)) out.push({ kind: 'fix', title: `No upload for ${Math.floor(daysSinceLast)} days`, why: tb ? 'A daily type beat channel grows on consistency.' : 'Regular uploads keep the channel growing.', how: 'Drop a few beats on the YouTube page and schedule them.' });
  const noArtist = V.filter(v => !titleArtists(v.title).length).length;
  if (tb && noArtist >= 3) out.push({ kind: 'fix', title: `${noArtist} videos don't name an artist`, why: 'People search "[artist] type beat". Without an artist, YouTube can\'t match them.', how: 'Add the artist in the YouTube table before scheduling.' });
  const bucket = b => b < 80 ? 'under 80' : b < 100 ? '80–99' : b < 120 ? '100–119' : b < 140 ? '120–139' : '140+';
  const bb = {}; for (const v of V.filter(v => v.beat?.bpm)) (bb[bucket(v.beat.bpm)] = bb[bucket(v.beat.bpm)] || []).push(v.perDay);
  const bpm = Object.entries(bb).filter(([, L]) => L.length >= 3).map(([k, L]) => ({ k, v: med(L), n: L.length })).sort((a, b) => b.v - a.v)[0];
  if (bpm && bpm.v / all >= 1.3) out.push({ kind: 'try', title: `Lean into ${bpm.k} BPM`, why: `${bpm.n} beats at ${bpm.k} BPM get ${times(bpm.v / all)} your usual views per day.`, how: '' });
  const untried = ar.length < 3 ? null : null;
  const d = dowRows(V.map(v => ({ at: v.publishedAt, v: v.perDay }))).filter(r => !r.dim).sort((a, b) => b.v - a.v);
  if (d.length >= 4 && d[0].v / all >= 1.4) out.push({ kind: 'try', title: `Upload your strongest beats on ${d[0].k}`, why: `${d[0].k} uploads get ${times(d[0].v / all)} your usual views per day.`, how: '' });
  const recent = byDate.slice(0, 10), prev = byDate.slice(10, 40);
  if (recent.length >= 6 && prev.length >= 6) {
    const r = med(recent.map(v => v.perDay)) / Math.max(0.01, med(prev.map(v => v.perDay)));
    if (r > 1.5) out.push({ kind: 'more', title: 'New uploads are doing better', why: `Your last 10 videos get ${pct(r)} views per day vs the 30 before.`, how: 'Keep doing what changed recently.' });
    if (r < 0.6) out.push({ kind: 'fix', title: 'New uploads are slower', why: `Your last 10 videos get ${pct(r)} views per day vs the 30 before.`, how: top.length ? `Go back to ${top[0].a} type beats and check your thumbnails.` : 'Test new artists and check your thumbnails.' });
  }
  const best = [...V].sort((a, b) => b.perDay - a.perDay)[0];
  if (best && best.perDay / Math.max(0.01, all) >= 5) out.push({ kind: 'try', title: 'Repeat your outlier', why: `"${best.title.slice(0, 70)}" gets ${times(best.perDay / Math.max(0.01, all))} your usual views per day.`, how: 'Make a follow-up on the same idea, artist or format.' });
  return out.slice(0, 8);
}
function ytPlanHtml(vStats, artists, ch) {
  const cards = ytAdvice(vStats, artists, ch);
  const items = [...vStats].sort((a, b) => new Date(a.publishedAt) - new Date(b.publishedAt)).slice(-45).map(v => ({ at: v.publishedAt, v: v.views, label: v.title, hl: false }));
  const best = artists.filter(a => a.n >= 2).sort((a, b) => b.avg - a.avg)[0];
  if (best) items.forEach(it => { it.hl = titleArtists(it.label).includes(best.a); });
  const anyHl = items.some(i => i.hl);
  if (!anyHl) items.forEach(i => { i.hl = true; });
  return planCards(cards) + (items.length >= 3 ? `<div class="card" style="margin-bottom:16px"><h2>Views per video</h2>${postsChart(items, { hlLabel: anyHl ? `${best.a} type beats` : '' })}</div>` : '');
}

// ---------- Inspiration: what's working for others, turned into ideas for you ----------
// Two pages: "Type beats" (prodbymilo) and "Personal brand" (Milo. on YouTube + milo.beats on Instagram)
const daysOld = iso => Math.max(1, (Date.now() - new Date(iso)) / 864e5);
function titleWords(videos, exclude = new Set()) {
  const skip = new Set(['type', 'beat', 'free', 'prod', 'the', 'and', 'instrumental', 'with', 'for', 'this', 'that', 'you', 'your', 'how', 'from', 'what', 'into', 'are', 'was', 'its', 'shorts', 'short']);
  const wc = {}; for (const v of videos) for (const w of new Set(v.title.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/))) if (w.length > 2 && !exclude.has(w) && !skip.has(w) && !/^\d+$/.test(w)) wc[w] = (wc[w] || 0) + 1;
  return Object.entries(wc).filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).slice(0, 14);
}
function videoGrid(list, { badge = false } = {}) {
  return `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px">${list.map(v => `<a href="https://youtu.be/${v.id}" target="_blank" style="text-decoration:none;color:inherit"><div style="position:relative"><img src="${esc(v.thumb)}" style="width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:8px;background:#111" loading="lazy">${badge && v.secs ? `<span class="tag" style="position:absolute;left:6px;top:6px;background:#000c">${v.secs <= 180 ? 'Short' : Math.round(v.secs / 60) + ' min'}</span>` : ''}</div><div class="small" style="margin-top:6px;line-height:1.35">${esc(v.title)}</div><div class="faint small">${esc(v.channel)} · ${fmtNum(v.views)} views · ${Math.round(daysOld(v.at))}d ago${v.mult ? ` · <b style="color:var(--text)">${v.mult.toFixed(1)}× their usual</b>` : ''}</div></a>`).join('') || '<p class="faint small">—</p>'}</div>`;
}
function igStudyStats(I) {
  return Object.values(I.ig?.accounts || {}).map(x => {
    const M = x.media || [], eng = m => m.likes + m.comments, base = med(M.map(eng));
    const weeks = M.length > 1 ? Math.max(1, (new Date(M[0].at) - new Date(M[M.length - 1].at)) / (7 * 864e5)) : 1;
    const types = {}; for (const m of M) (types[m.type] = types[m.type] || []).push(eng(m));
    const themes = IG_THEMES.map(([k, f]) => { const L = M.filter(m => f(m.caption || '')); return { k, n: L.length, v: med(L.map(eng)) }; }).filter(t => t.n >= 2).sort((a, b) => b.v - a.v);
    return { x, base, perWeek: M.length / weeks, themes, top: [...M].sort((a, b) => eng(b) - eng(a)).slice(0, 3).map(m => ({ ...m, mult: eng(m) / Math.max(1, base) })), types: Object.entries(types).map(([k, L]) => ({ k, n: L.length, v: med(L) })).sort((a, b) => b.v - a.v) };
  });
}

async function renderInspiration() {
  const main = $('#main');
  const view = S.inspView || 'beats';
  if (!S.insp) S.insp = await api('/api/inspire').catch(() => ({ yt: {}, ig: {}, brand: {}, settings: { artists: [], accounts: [], topics: [], channels: [] } }));
  const key = view === 'beats' ? 'yt' : 'brand';
  const stale = !S.insp[key]?.at || Date.now() - new Date(S.insp[key].at) > 20 * 3600e3;
  if (stale && !S.inspLoading) {
    S.inspLoading = true;
    main.innerHTML = `<div class="wrap"><div class="head"><h1>Analytics</h1></div><div class="empty"><b>Checking what's working right now…</b>About 30 seconds, once a day.</div></div>`;
    platSwitch();
    try { S.insp = await api('/api/inspire/refresh', { method: 'POST', body: { part: view } }); } catch (e) { toast(e.message, true); } finally { S.inspLoading = false; }
  }
  const head = `<div class="head"><h1>Analytics</h1><div class="grow"></div><span class="faint small">Checked ${S.insp[key]?.at ? fmtDate(S.insp[key].at) : 'never'}</span><button class="btn" id="inRef">${ic('shuffle')}Check again</button></div>
    <div class="seg" style="margin-bottom:14px">${[['beats', 'Type beats · prodbymilo'], ['brand', 'Personal brand · Milo. + milo.beats']].map(([v, l]) => `<button data-iv="${v}" class="${view === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  main.innerHTML = `<div class="wrap">${head}<div id="inBody"></div></div>`;
  platSwitch();
  $$('[data-iv]').forEach(b => b.onclick = () => { S.inspView = b.dataset.iv; renderInspiration(); });
  $('#inRef').onclick = guard(async () => { $('#inRef').disabled = true; toast('Checking…'); S.insp = await api('/api/inspire/refresh', { method: 'POST', body: { part: view, force: true } }); renderInspiration(); });
  if (view === 'beats') renderInspBeats(S.insp); else renderInspBrand(S.insp);
}

function renderInspBeats(I) {
  const A = (I.yt?.artists || []).filter(a => a.videos?.length);
  const st = I.settings || { artists: [] };
  const mine = {}; for (const v of Object.values(S.analytics?.videos || {}).filter(v => !v.privacy || v.privacy === 'public')) for (const a of titleArtists(v.title)) (mine[a] = mine[a] || []).push(v.views);
  const rows = A.map(a => { const vs = a.videos.map(v => v.views); return { a: a.artist, demand: med(vs), best: Math.max(...vs), supply: a.supply, perDay: med(a.videos.map(v => v.views / daysOld(v.at))), mine: mine[a.artist] ? med(mine[a.artist]) : null, mineN: mine[a.artist]?.length || 0 }; });
  const maxD = Math.max(1, ...rows.map(r => r.demand));
  rows.forEach(r => { r.score = r.demand / Math.log10(Math.max(10, r.supply)); });
  rows.sort((a, b) => b.score - a.score);
  const label = (r, i) => i < 3 ? ['Hot', '#4ade80'] : r.supply > 400000 && r.demand < maxD * 0.25 ? ['Crowded', '#ff6b6b'] : r.demand > maxD * 0.4 ? ['Strong', '#60a5fa'] : ['Quiet', 'var(--dim)'];
  const allV = A.flatMap(a => a.videos);
  const words = titleWords(allV, new Set(st.artists.flatMap(a => a.toLowerCase().split(/\s+/))));
  const share = re => allV.length ? Math.round(allV.filter(v => re.test(v.title)).length / allV.length * 100) : 0;
  const pFree = share(/\bfree\b/i), pYear = share(/20\d\d/), pQuote = share(/["“”']/), pBpm = share(/\bbpm\b/i);
  const tc = {}; for (const v of allV) for (const t of new Set(v.tags.map(t => t.toLowerCase().trim()))) tc[t] = (tc[t] || 0) + 1;
  const tags = Object.entries(tc).filter(([t, n]) => n >= 3 && !st.artists.some(a => t === `${a} type beat`)).sort((a, b) => b[1] - a[1]).slice(0, 20);
  const tplTags = (S.settings.tagsTemplate || '').toLowerCase(), tplTitle = S.settings.titleTemplate || '';
  const missingTags = tags.filter(([t]) => !tplTags.includes(t)).slice(0, 8).map(([t]) => t);
  const study = [...allV].sort((a, b) => b.views / daysOld(b.at) - a.views / daysOld(a.at)).slice(0, 8);
  const ideas = [];
  for (const r of rows.slice(0, 3)) ideas.push(r.mineN ? `Make another <b>${esc(r.a)}</b> type beat: hot this month (${fmtNum(r.demand)} median views on top uploads), you've made ${r.mineN}.` : `Try a <b>${esc(r.a)}</b> type beat: top uploads this month get ${fmtNum(r.demand)} views and you haven't made one yet.`);
  const crowded = rows.find((r, i) => label(r, i)[0] === 'Crowded' && r.mineN); if (crowded) ideas.push(`Ease off <b>${esc(crowded.a)}</b>: lots of uploads, few views each.`);
  if (words.length) ideas.push(`Use the words people click on: <b>${words.slice(0, 4).map(([w]) => esc(w)).join(', ')}</b> (title or beat name).`);
  if (pFree >= 50 && !/free/i.test(tplTitle)) ideas.push(`${pFree}% of top videos say <b>(FREE)</b>. Your title template doesn't.`);
  if (pYear >= 40 && !/\{year\}|20\d\d/.test(tplTitle)) ideas.push(`${pYear}% of top videos put the <b>year</b> in the title. Add {year} to your template.`);
  if (missingTags.length) ideas.push(`Add tags the winners use: <b>${missingTags.slice(0, 5).map(esc).join(', ')}</b>.`);
  $('#inBody').innerHTML = `
    <p class="sub" style="margin-top:0">For the type beat channel: which artists people want right now, and how the winning uploads are titled and tagged.</p>
    <div class="card" style="margin-bottom:16px"><h2>Ideas for this week</h2>${ideas.length ? `<ol style="margin:0;padding-left:20px;line-height:1.7">${ideas.map(t => `<li>${t}</li>`).join('')}</ol>` : '<p class="faint">Not enough data yet. Click "Check again".</p>'}</div>
    <div class="card" style="margin-bottom:16px"><div style="display:flex;align-items:center;gap:10px"><h2 style="margin:0">Type beat demand this month</h2><div class="grow"></div><button class="btn small" id="inArt">Artists to watch</button></div>
      <p class="faint small">Top "[artist] type beat" uploads from the last 30 days: views vs how many people upload them. Hot = most views for the competition.</p>
      ${rows.length ? `<div class="table" style="border:0"><div class="tr th" style="grid-template-columns:150px 1fr 90px 90px 110px 100px;cursor:default"><span>Artist</span><span>Median views, top uploads</span><span>Best</span><span>Per day</span><span>On your channels</span><span></span></div>
      ${rows.map((r, i) => { const [l, c] = label(r, i); return `<div class="tr" style="grid-template-columns:150px 1fr 90px 90px 110px 100px;cursor:default"><b style="font-weight:500">${esc(r.a)} <span class="small" style="color:${c};font-weight:500;margin-left:4px">${l}</span></b>
        <div style="display:flex;gap:10px;align-items:center"><div style="flex:1;height:8px;background:var(--s3);border-radius:4px"><div style="height:100%;width:${(r.demand / maxD) * 100}%;background:${c};border-radius:4px"></div></div><span class="small" style="width:48px;text-align:right">${fmtNum(r.demand)}</span></div>
        <span class="muted">${fmtNum(r.best)}</span><span class="muted">${fmtNum(r.perDay)}</span><span class="small ${r.mineN ? '' : 'faint'}">${r.mineN ? `${fmtNum(r.mine)} · ${r.mineN} vids` : 'never made'}</span>
        <button class="btn small" data-mk="Make a ${esc(r.a)} type beat">+ Make one</button></div>`; }).join('')}</div>` : `<p class="faint">${(I.yt?.errors || []).length ? esc(I.yt.errors[0]) : 'No data yet.'}</p>`}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
      <div class="card"><h2>Titles that win</h2>${allV.length ? `<div class="small" style="line-height:1.9">${[['(FREE)', pFree, /free/i.test(tplTitle)], ['Year (2027)', pYear, /\{year\}|20\d\d/.test(tplTitle)], ['Beat name in quotes', pQuote, /["“”]/.test(tplTitle)], ['BPM in title', pBpm, /bpm/i.test(tplTitle)]].map(([k, p, has]) => `<div style="display:flex;gap:8px"><span style="width:160px" class="muted">${k}</span><b style="width:50px">${p}%</b><span class="${has ? '' : p >= 50 ? 'err' : 'faint'}">${has ? '✓ you do this' : p >= 50 ? '✗ you don\'t' : 'you don\'t'}</span></div>`).join('')}</div>
        <h2 style="margin-top:14px">Words in top titles</h2><div style="display:flex;gap:6px;flex-wrap:wrap">${words.map(([w, n]) => `<span class="tag">${esc(w)} <span class="faint">${Math.round(n / allV.length * 100)}%</span></span>`).join('') || '<span class="faint small">—</span>'}</div>` : '<p class="faint small">—</p>'}</div>
      <div class="card"><h2>Tags the winners use</h2>${tags.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap">${tags.map(([t, n]) => `<span class="tag" style="${tplTags.includes(t) ? '' : 'border-color:#4a3812'}">${esc(t)} <span class="faint">${Math.round(n / allV.length * 100)}%</span></span>`).join('')}</div>
        <p class="faint small">Orange outline = not in your tags template.</p>${missingTags.length ? `<button class="btn small" id="inTags">Add ${missingTags.length} missing tags to my template</button>` : '<p class="small">✓ Your template covers the common ones.</p>'}` : '<p class="faint small">—</p>'}</div>
    </div>
    <div class="card"><h2>Study these videos</h2><p class="faint small">Fastest-growing type beat uploads this month: thumbnails, titles, first seconds.</p>${videoGrid(study)}</div>`;
  bindInspCommon(I);
  $('#inTags') && ($('#inTags').onclick = guard(async () => { const t = (S.settings.tagsTemplate || '').replace(/[,\s]+$/, ''); S.settings = await api('/api/settings', { method: 'PUT', body: { tagsTemplate: `${t}, ${missingTags.join(', ')}` } }); toast('Added to your tags template'); renderInspiration(); }));
  $('#inArt').onclick = () => listModal('Type beat artists to watch', 'Artists, separated by commas (up to 20)', st.artists, 'inspireArtists', 'beats', x => x.toLowerCase());
}

function renderInspBrand(I) {
  const st = I.settings || { topics: [], channels: [], accounts: [] };
  const T = (I.brand?.topics || []).filter(t => t.videos?.length);
  const allV = T.flatMap(t => t.videos);
  const rows = T.map(t => ({ k: t.topic, v: med(t.videos.map(x => x.views)), perDay: med(t.videos.map(x => x.views / daysOld(x.at))), shorts: Math.round(t.videos.filter(x => x.secs && x.secs <= 180).length / t.videos.length * 100), n: t.videos.length })).sort((a, b) => b.perDay - a.perDay);
  const sh = allV.filter(v => v.secs && v.secs <= 180), lg = allV.filter(v => v.secs > 180);
  const shortVsLong = sh.length >= 5 && lg.length >= 5 ? med(sh.map(v => v.views / daysOld(v.at))) / Math.max(1, med(lg.map(v => v.views / daysOld(v.at)))) : null;
  const words = titleWords(allV, new Set(st.topics.flatMap(t => t.toLowerCase().split(/\s+/))));
  const study = [...allV].sort((a, b) => b.views / daysOld(b.at) - a.views / daysOld(a.at)).slice(0, 8);
  // creators you study on YouTube
  const C = Object.entries(I.brand?.channels || {}).map(([k, c]) => { const base = med(c.videos.map(v => v.views)); const weeks = c.videos.length > 1 ? Math.max(1, (new Date(c.videos[0].at) - new Date(c.videos[c.videos.length - 1].at)) / (7 * 864e5)) : 1; return { k, c, base, perWeek: c.videos.length / weeks, shorts: Math.round(c.videos.filter(v => v.secs && v.secs <= 180).length / Math.max(1, c.videos.length) * 100), top: [...c.videos].sort((a, b) => b.views - a.views).slice(0, 3).map(v => ({ ...v, mult: v.views / Math.max(1, base) })) }; });
  const IGs = igStudyStats(I);
  // your own personal-brand numbers: Instagram + the main YouTube channel
  const myIg = Object.values(S.igData?.data?.accounts || {})[0];
  const igA = (() => { try { return igAdvice((myIg?.media || []).map(m => ({ ...m, views: m.ins?.views ?? null, reach: m.ins?.reach ?? null })), myIg || {}); } catch { return { cards: [], themes: [] }; } })();
  const myWeek = myIg ? (myIg.media || []).filter(m => Date.now() - new Date(m.at) < 28 * 864e5).length / 4 : null;
  const ideas = [];
  const bestTheme = (igA.themes || []).find(t => t.v >= (igA.all || 0) * 1.2);
  if (bestTheme) ideas.push(`Post a <b>${esc(bestTheme.k.toLowerCase())}</b> reel this week. It's your strongest format on milo.beats (${times(bestTheme.v / Math.max(1, igA.all))} your usual).`);
  const fix = (igA.cards || []).find(c => c.kind === 'fix'); if (fix) ideas.push(`Fix on Instagram: <b>${esc(fix.title)}</b>. ${esc(fix.how || '')}`);
  if (rows[0]) ideas.push(`Trending producer content on YouTube: <b>"${esc(rows[0].k)}"</b> videos (${fmtNum(rows[0].perDay)} views/day on the top ones${rows[0].shorts >= 60 ? ', mostly Shorts' : ''}). Make your version for Milo.`);
  if (shortVsLong != null) ideas.push(shortVsLong >= 1.3 ? `Shorts are winning right now: ${times(shortVsLong)} the views per day of long videos. Cut your cookups into Shorts for Milo. and Reels for milo.beats.` : shortVsLong <= 0.7 ? `Long videos are outperforming Shorts in this niche (${times(1 / shortVsLong)}). Try a full "how I made" video on Milo.` : 'Shorts and long videos perform about the same here. Post both from the same session.');
  if (words.length) ideas.push(`Words in winning titles: <b>${words.slice(0, 5).map(([w]) => esc(w)).join(', ')}</b>.`);
  const c1 = C.find(c => c.top[0]?.mult >= 1.5); if (c1) ideas.push(`Study <b>${esc(c1.c.title)}</b>'s "${esc(c1.top[0].title.slice(0, 60))}": ${c1.top[0].mult.toFixed(1)}× their usual views. Copy the idea, not the video.`);
  const i1 = IGs.find(a => a.top[0]); if (i1) ideas.push(`On Instagram, @${esc(i1.x.username)}'s best post ("${esc((i1.top[0].caption || '').split('\n')[0].slice(0, 50))}…") did ${i1.top[0].mult.toFixed(1)}× their usual.${i1.themes[0] ? ` Their strongest type: ${esc(i1.themes[0].k.toLowerCase())}.` : ''}`);
  if (myWeek != null && IGs.length) { const theirs = med(IGs.map(a => a.perWeek)); if (theirs > myWeek * 1.5) ideas.push(`The accounts you study post about <b>${theirs.toFixed(1)}×/week</b>; you post ${myWeek.toFixed(1)}×/week. Film one long session and cut several posts from it.`); }
  const contentProject = (S.projects || []).find(p => p.kind === 'content' && p.status !== 'done');
  $('#inBody').innerHTML = `
    <p class="sub" style="margin-top:0">For you as the producer/artist: behind the scenes, cookups, how you made it, songs. What works in that space right now, compared with your own posts.</p>
    <div class="card" style="margin-bottom:16px"><h2>Ideas for this week</h2>${ideas.length ? `<ol style="margin:0;padding-left:20px;line-height:1.7">${ideas.map(t => `<li>${t}</li>`).join('')}</ol>` : '<p class="faint">Not enough data yet. Click "Check again".</p>'}</div>
    <div class="card" style="margin-bottom:16px"><div style="display:flex;align-items:center;gap:10px"><h2 style="margin:0">Producer content that's working on YouTube</h2><div class="grow"></div><button class="btn small" id="inTop">Topics to watch</button></div>
      <p class="faint small">Most-viewed videos from the last 30 days for each topic (type beats excluded).</p>
      ${rows.length ? `<div class="table" style="border:0"><div class="tr th" style="grid-template-columns:170px 1fr 90px 90px 110px;cursor:default"><span>Topic</span><span>Views per day, top videos</span><span>Median</span><span>Shorts</span><span></span></div>
      ${rows.map(r => { const mx = Math.max(1, ...rows.map(x => x.perDay)); return `<div class="tr" style="grid-template-columns:170px 1fr 90px 90px 110px;cursor:default"><b style="font-weight:500">${esc(r.k)}</b>
        <div style="display:flex;gap:10px;align-items:center"><div style="flex:1;height:8px;background:var(--s3);border-radius:4px"><div style="height:100%;width:${(r.perDay / mx) * 100}%;background:var(--text);border-radius:4px"></div></div><span class="small" style="width:48px;text-align:right">${fmtNum(r.perDay)}</span></div>
        <span class="muted">${fmtNum(r.v)}</span><span class="muted">${r.shorts}%</span><button class="btn small" data-plan="${esc(r.k)}">+ Plan it</button></div>`; }).join('')}</div>` : `<p class="faint">${(I.brand?.errors || []).length ? esc(I.brand.errors[0]) : 'No data yet.'}</p>`}
      ${words.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:12px"><span class="faint small" style="align-self:center">Words in top titles:</span>${words.map(([w, n]) => `<span class="tag">${esc(w)} <span class="faint">${Math.round(n / allV.length * 100)}%</span></span>`).join('')}</div>` : ''}</div>
    <div class="card" style="margin-bottom:16px"><h2>Study these videos</h2><p class="faint small">Fastest-growing producer videos this month.</p>${videoGrid(study, { badge: true })}</div>
    <div class="card" style="margin-bottom:16px"><div style="display:flex;align-items:center;gap:10px"><h2 style="margin:0">YouTube creators to learn from</h2><div class="grow"></div><button class="btn small" id="inCh">${C.length ? 'Edit list' : '+ Add creators'}</button></div>
      <p class="faint small">Producers whose channel you'd like Milo. to grow like. Use their @handle (from their channel page).</p>
      ${C.length ? C.map(a => `<div style="border-top:1px solid var(--line);padding:14px 0"><div style="display:flex;gap:10px;align-items:center;margin-bottom:10px">${a.c.thumb ? `<img src="${esc(a.c.thumb)}" class="avatar" style="width:34px;height:34px;object-fit:cover;padding:0">` : ''}<b>${esc(a.c.title)}</b><span class="muted small">${fmtNum(a.c.subs)} subscribers · ${a.perWeek.toFixed(1)} uploads/week · ${a.shorts}% Shorts · usually ${fmtNum(a.base)} views</span></div>${videoGrid(a.top, { badge: true })}</div>`).join('') : ''}</div>
    <div class="card"><div style="display:flex;align-items:center;gap:10px"><h2 style="margin:0">Instagram accounts to learn from</h2><div class="grow"></div><button class="btn small" id="inAcc">${IGs.length ? 'Edit list' : '+ Add accounts'}</button></div>
      <p class="faint small">Producers or artists whose Instagram you'd like milo.beats to look like. Public Creator/Business accounts only.</p>
      ${IGs.length ? IGs.map(a => `<div style="border-top:1px solid var(--line);padding:14px 0">
        <div style="display:flex;gap:10px;align-items:center;margin-bottom:10px">${a.x.pic ? `<img src="${esc(a.x.pic)}" class="avatar" style="width:34px;height:34px;object-fit:cover;padding:0">` : ''}<b>@${esc(a.x.username)}</b><span class="muted small">${fmtNum(a.x.followers)} followers · ${a.perWeek.toFixed(1)} posts/week · usually ${fmtNum(a.base)} likes+comments${a.themes[0] ? ` · best: ${esc(a.themes[0].k.toLowerCase())}` : ''}</span></div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">${a.top.map(m => `<a href="${esc(m.link)}" target="_blank" style="text-decoration:none;color:inherit;display:flex;gap:8px">${m.thumb ? `<img src="${esc(m.thumb)}" style="width:56px;height:56px;object-fit:cover;border-radius:6px;flex:none" loading="lazy">` : ''}<div class="small" style="min-width:0"><b style="font-weight:500">${m.mult.toFixed(1)}× their usual</b> · ${m.type}<div class="muted ell2">${esc((m.caption || '').slice(0, 120))}</div></div></a>`).join('')}</div></div>`).join('') : ''}
      ${(I.ig?.errors || []).length ? `<p class="err small">${I.ig.errors.map(esc).join('<br>')}</p>` : ''}</div>`;
  bindInspCommon(I);
  $$('[data-plan]').forEach(b => b.onclick = guard(async () => {
    const title = `${b.dataset.plan[0].toUpperCase()}${b.dataset.plan.slice(1)} video (Milo.)`;
    if (contentProject) { contentProject.posts = [...(contentProject.posts || []), { id: Math.random().toString(36).slice(2, 10), title, type: 'video', platforms: ['youtube', 'instagram', 'tiktok'], done: {}, createdAt: new Date().toISOString() }]; await cUpdate('projects', contentProject.id, { posts: contentProject.posts }); toast(`Added to the backlog of "${contentProject.name}"`); }
    else { await cCreate('tasks', { title: `Make a ${b.dataset.plan} video`, done: false }); toast('Added to your To-do (make a content project to get a backlog)'); }
  }));
  $('#inTop').onclick = () => listModal('Producer topics to watch on YouTube', 'Search topics, separated by commas (up to 12)', st.topics, 'inspireTopics', 'brandyt', x => x.toLowerCase());
  $('#inCh').onclick = () => listModal('YouTube creators to learn from', 'Their @handles, separated by commas (up to 12)', st.channels, 'inspireChannels', 'brandyt', x => x.replace(/^https?:\/\/(www\.)?youtube\.com\//, '').replace(/\/.*$/, ''));
  $('#inAcc').onclick = () => listModal('Instagram accounts to learn from', 'Instagram usernames, separated by commas', st.accounts, 'inspireAccounts', 'ig', x => x.replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/.*$/, ''));
}
function bindInspCommon() {
  $$('[data-mk]').forEach(b => b.onclick = guard(async () => { await cCreate('tasks', { title: b.dataset.mk, done: false, due: today() }); toast('Added to your To-do'); renderNav(); }));
}
function listModal(title, label, values, key, part, clean) {
  formModal({ title, saveLabel: 'Save & check', values: { list: (values || []).join(', ') }, fields: [{ k: 'list', label, type: 'textarea', rows: 5 }],
    onSave: async o => { const L = [...new Set(o.list.split(',').map(x => clean(x.trim())).filter(Boolean))].slice(0, 20); S.settings = await api('/api/settings', { method: 'PUT', body: { [key]: L } }); toast('Checking…'); S.insp = await api('/api/inspire/refresh', { method: 'POST', body: { part, force: true } }); renderInspiration(); } });
}
