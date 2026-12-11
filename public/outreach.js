// ---------- Reach out: find artists to send beats to, producers to send loops to ----------
const OUT_STATUS = [['todo', 'To contact'], ['sent', 'Sent'], ['replied', 'Replied'], ['working', 'Working together'], ['no', 'Not interested']];
const SIZES = [['300-10000', 'Small (under 10K)'], ['1000-50000', 'Growing (1K–50K)'], ['10000-200000', 'Bigger (10K–200K)']];
const OUT_TEMPLATES = {
  artists: { name: 'Beats for artists', subject: 'Beats for you 🎹', body: 'Hey {firstName},\n\nI came across your music and really like your sound. I\'m a producer (R&B / trap / afro) and made a few beats I think would fit you:\n\n{beats}\n\nIf something catches your ear, reply and we can talk. Happy to make something custom too.\n\n{producer}\n{beatstars}' },
  producers: { name: 'Loops for producers', subject: 'Free loops for you 🎹', body: 'Hey {firstName},\n\nBeen hearing your beats, hard work. I make melodies / loops and put a pack together you can use:\n\n{download}\n\nIf you make something with them, tag me and send it over, I\'d love to hear it. Down to collab too.\n\n{producer}' },
};
async function ensureOutTemplate(kind) {
  const t = OUT_TEMPLATES[kind];
  return S.templates.find(x => x.name === t.name) || await cCreate('templates', t);
}

async function renderOutreach() {
  const kind = S.outKind || 'artists';
  if (!S.out) S.out = await api('/api/outreach').catch(() => ({ artists: [], producers: [], genres: { rnb: 'R&B', trap: 'Trap', afro: 'Afro' } }));
  const O = S.out, G = O.genres || {};
  S.outGenres = S.outGenres || ['rnb', 'trap', 'afro'];
  S.outSize = S.outSize || '1000-50000';
  S.outCountries = S.outCountries || ['FR', 'BE', 'CH', 'GB', 'AU', 'JP', 'US'];
  const ALLC = ['FR', 'BE', 'CH', 'GB', 'AU', 'JP', 'US'];
  S.outSel = S.outSel || new Set();
  const known = new Set(S.contacts.flatMap(c => [c.email?.toLowerCase(), (c.instagram || '').replace(/^@/, '').toLowerCase(), c.youtubeId]).filter(Boolean));
  const inContacts = r => known.has(r.id) || (r.email && known.has(r.email)) || (r.instagram && known.has(r.instagram.toLowerCase()));
  S.outBest = S.outBest ?? true;
  const L = (O[kind] || []).filter(r => (kind !== 'artists' || !r.country || S.outCountries.includes(r.country)) && S.outGenres.includes(r.genre) && (S.outFilter !== 'email' || r.email) && (!S.outBest || r.score == null || r.tier !== 'C'));
  const shortlist = S.contacts.filter(c => (c.tags || []).includes('outreach') && (kind === 'artists' ? c.role !== 'Producer' : c.role === 'Producer'));
  const cols = '26px 64px 1.5fr 1.6fr 70px 1.2fr 130px 150px';
  $('#main').innerHTML = `<div class="wrap">
    <div class="head"><h1>Reach out</h1><div class="grow"></div><div class="seg">${[['artists', 'Artists · send beats'], ['producers', 'Producers · send loops']].map(([v, l]) => `<button data-ok="${v}" class="${kind === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <p class="sub">${kind === 'artists' ? 'Up-and-coming artists who just released songs on YouTube, ranked by how likely they are to be good clients: real views for their size, consistent releases, and signs they spend on their music (music videos, producer credits, streaming releases, a team).' : 'Smaller producers actively uploading beats in your genres. Send them loops: they make beats with them, tag you, and it spreads your name.'}</p>
    <div class="card" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:14px">
      <span class="muted small">Genres</span>${Object.entries(G).map(([k, l]) => `<button class="chip ${S.outGenres.includes(k) ? 'on' : ''}" data-og="${k}">${l}</button>`).join('')}
      ${kind === 'artists' ? `<span class="muted small" style="margin-left:8px">Countries</span>${ALLC.map(c => `<button class="chip ${S.outCountries.includes(c) ? 'on' : ''}" data-oc="${c}" title="${esc(countryName(c))}">${flag(c)}</button>`).join('')}` : ''}
      <span class="muted small" style="margin-left:8px">Size</span><select id="outSize" style="width:auto">${SIZES.map(([v, l]) => `<option value="${v}" ${S.outSize === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <label class="small" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="outBest" ${S.outBest ? 'checked' : ''}> Best leads only</label>
      <label class="small" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="outEmail" ${S.outFilter === 'email' ? 'checked' : ''}> Only with email</label>
      <div class="grow"></div><span class="faint small">${O[`${kind}At`] ? 'Last search ' + fmtDate(O[`${kind}At`]) : ''}</span><button class="btn primary" id="outFind">${ic('shuffle')}Find new ${kind}</button></div>
    ${(O[`${kind}Errors`] || []).length && !L.length ? `<p class="err small">${esc(O[`${kind}Errors`][0])}</p>` : ''}
    ${L.length ? `<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px"><b>${L.length} ${S.outBest ? 'good leads' : 'found'}</b><span class="faint small">${O[`${kind}AiHidden`] ? `· ${O[`${kind}AiHidden`]} AI channels removed ` : ''}· ${L.filter(r => r.tier === 'A').length} top (A) · ${L.filter(r => r.email).length} with email · ${L.filter(r => r.instagram).length} with Instagram</span><div class="grow"></div>
        ${S.outSel.size ? `<button class="btn small" id="outAdd">Add ${S.outSel.size} to shortlist</button><button class="btn small primary" id="outMail">Email ${[...S.outSel].filter(id => L.find(r => r.id === id)?.email).length} now</button>` : '<span class="faint small">Tick people to shortlist or email them</span>'}</div>
      <div class="table"><div class="tr th" style="grid-template-columns:${cols}"><span></span><span>Lead</span><span>${kind === 'artists' ? 'Artist' : 'Producer'}</span><span>Why</span><span>Subs</span><span>Latest upload</span><span>Contact</span><span></span></div>
      ${L.map(r => `<div class="tr" style="grid-template-columns:${cols};cursor:default">
        <input type="checkbox" data-osel="${r.id}" ${S.outSel.has(r.id) ? 'checked' : ''} ${inContacts(r) ? 'disabled title="Already in your contacts"' : ''}>
        <span title="Lead score ${r.score ?? '–'}/100" style="display:flex;gap:6px;align-items:center"><b style="width:24px;height:24px;border-radius:6px;display:grid;place-items:center;font-size:12px;background:${({ A: '#1f4d33', B: '#3d3a1a', C: '#2a2a2a' })[r.tier] || '#2a2a2a'};color:${({ A: '#4ade80', B: '#facc15', C: 'var(--dim)' })[r.tier] || 'var(--dim)'}">${r.tier || '–'}</b><span class="faint small">${r.score ?? ''}</span></span>
        <div style="display:flex;gap:10px;align-items:center;min-width:0">${r.thumb ? `<img src="${esc(r.thumb)}" class="avatar" style="width:30px;height:30px;object-fit:cover;padding:0">` : ''}<div style="min-width:0"><a class="ell" style="display:block;font-weight:500;color:inherit" href="https://youtube.com/channel/${r.id}" target="_blank">${esc(r.name)}</a>
          <small class="faint">${r.country ? flag(r.country) + ' ' : ''}${esc(G[r.genre] || r.genre)}${r.releases90 != null ? ` · ${r.medViews != null ? fmtNum(r.medViews) + ' views/release' : ''}` : ''}</small></div></div>
        <div style="display:flex;gap:4px;flex-wrap:wrap;min-width:0">${(r.why || []).map(w => `<span class="tag" style="font-size:11px">${esc(w)}</span>`).join('')}${(r.warn || []).map(w => `<span class="tag faint" style="font-size:11px;opacity:.6">${esc(w)}</span>`).join('')}</div>
        <span class="muted">${fmtNum(r.subs)}</span>
        <a class="small ell muted" href="https://youtu.be/${r.videos[0]?.id}" target="_blank" title="${esc(r.videos[0]?.title || '')}">${esc(r.videos[0]?.title || '')}${r.latestViews != null ? ` <span class="faint">· ${fmtNum(r.latestViews)} views</span>` : ''}</a>
        <span class="small">${r.email ? `<span title="${esc(r.email)}">✉ email</span>` : '<span class="faint">no email</span>'}${r.instagram ? ` · <a href="https://instagram.com/${esc(r.instagram)}" target="_blank">IG</a>` : ''}</span>
        <span style="display:flex;gap:6px;justify-content:flex-end">${inContacts(r) ? '<span class="st posted">in contacts</span>' : `<button class="btn small" data-oadd="${r.id}">Shortlist</button><button class="iconbtn" data-oskip="${r.id}" title="Not for me, never show again">${ic('x')}</button>`}</span></div>`).join('')}</div>`
    : `<div class="empty"><b>No ${kind} yet</b>Pick genres and click "Find new ${kind}". Each search takes about 20 seconds; once a day is plenty.</div>`}
    <h2 style="margin-top:26px">Your shortlist · ${shortlist.length}</h2>
    ${shortlist.length ? `<div class="table"><div class="tr th" style="grid-template-columns:1.6fr 1fr 1fr 150px 120px"><span>Name</span><span>Email</span><span>Instagram</span><span>Status</span><span>Last contact</span></div>
      ${shortlist.sort((a, b) => OUT_STATUS.findIndex(s => s[0] === (a.outreach || 'todo')) - OUT_STATUS.findIndex(s => s[0] === (b.outreach || 'todo'))).map(c => `<div class="tr" style="grid-template-columns:1.6fr 1fr 1fr 150px 120px" data-ocid="${c.id}">
        <div style="display:flex;gap:10px;align-items:center">${avatarOf(c)}<b style="font-weight:500" class="ell">${esc(c.name)}</b></div>
        <span class="ell muted small">${esc(c.email || '—')}</span><span class="ell muted small">${c.instagram ? '@' + esc(c.instagram.replace(/^@/, '')) : '—'}</span>
        <select data-ostat="${c.id}" style="padding:5px 8px">${OUT_STATUS.map(([v, l]) => `<option value="${v}" ${(c.outreach || 'todo') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <span class="faint small">${c.lastContacted ? fmtDay(ymd(c.lastContacted)) : '—'}</span></div>`).join('')}</div>
      <div style="display:flex;gap:8px;margin-top:10px"><button class="btn small" id="outMailTodo">Email everyone "To contact" (${shortlist.filter(c => (c.outreach || 'todo') === 'todo' && c.email).length})</button></div>`
    : '<p class="faint">Shortlisted people appear here (and in Contacts, tagged <b>outreach</b>). Track who you sent to and who replied.</p>'}
    <p class="faint small" style="margin-top:16px">AI-made music is always filtered out (channels that mention AI tools, are labelled synthetic by YouTube, or mass-upload songs). Only contacts people publish themselves are used. Send personal, short messages and not too many per day. Gmail limits bulk sending, and it keeps your emails out of spam.</p>
  </div>`;
  $$('[data-ok]').forEach(b => b.onclick = () => { S.outKind = b.dataset.ok; S.outSel = new Set(); renderOutreach(); });
  $$('[data-og]').forEach(b => b.onclick = () => { const g = b.dataset.og; S.outGenres = S.outGenres.includes(g) ? S.outGenres.filter(x => x !== g) : [...S.outGenres, g]; if (!S.outGenres.length) S.outGenres = [g]; renderOutreach(); });
  $('#outSize').onchange = e => { S.outSize = e.target.value; };
  $$('[data-oc]').forEach(b => b.onclick = () => { const c = b.dataset.oc; S.outCountries = S.outCountries.includes(c) ? S.outCountries.filter(x => x !== c) : [...S.outCountries, c]; if (!S.outCountries.length) S.outCountries = [c]; renderOutreach(); });
  $('#outEmail').onchange = e => { S.outFilter = e.target.checked ? 'email' : ''; renderOutreach(); };
  $('#outBest').onchange = e => { S.outBest = e.target.checked; renderOutreach(); };
  $('#outFind').onclick = guard(async () => {
    const [min, max] = S.outSize.split('-').map(Number);
    $('#outFind').disabled = true; $('#outFind').textContent = 'Searching YouTube…';
    S.out = await api('/api/outreach/find', { method: 'POST', body: { kind, genres: S.outGenres, min, max, countries: S.outCountries } });
    S.outSel = new Set(); renderOutreach();
  });
  $$('[data-osel]').forEach(c => c.onchange = () => { c.checked ? S.outSel.add(c.dataset.osel) : S.outSel.delete(c.dataset.osel); renderOutreach(); });
  const toContact = async r => cCreate('contacts', { name: r.name, role: kind === 'artists' ? 'Artist' : 'Producer', email: r.email || '', instagram: r.instagram || '', youtubeId: r.id,
    country: r.country || '', tags: ['outreach', (G[r.genre] || r.genre).toLowerCase(), ...(r.tier ? [`lead-${r.tier.toLowerCase()}`] : [])], outreach: 'todo', leadScore: r.score, notes: `Found on YouTube (${fmtNum(r.subs)} subs, lead ${r.tier || '?'} ${r.score ?? ''}/100): https://youtube.com/channel/${r.id}\n${(r.why || []).join(' · ')}\nLatest: ${r.videos[0]?.title || ''}` });
  $$('[data-oadd]').forEach(b => b.onclick = guard(async () => { await toContact(L.find(r => r.id === b.dataset.oadd)); toast('Added to your shortlist'); renderOutreach(); }));
  $$('[data-oskip]').forEach(b => b.onclick = guard(async () => { await api('/api/outreach/skip', { method: 'POST', body: { id: b.dataset.oskip } }); S.out[kind] = S.out[kind].filter(r => r.id !== b.dataset.oskip); renderOutreach(); }));
  $('#outAdd') && ($('#outAdd').onclick = guard(async () => { for (const id of S.outSel) { const r = L.find(x => x.id === id); if (r && !inContacts(r)) await toContact(r); } toast(`Added ${S.outSel.size} to your shortlist`); S.outSel = new Set(); renderOutreach(); }));
  const goEmail = async people => {
    const t = await ensureOutTemplate(kind);
    S.compose = { recipients: people.map(c => ({ email: c.email, name: c.name, contactId: c.id })), subject: t.subject, body: t.body, beatIds: [], attach: kind === 'artists', templateId: t.id, cleared: true, outreach: true };
    S.mailTab = 'compose'; location.hash = '#email';
    toast(kind === 'artists' ? 'Add the beats, then send. Use SwissTransfer for WAVs.' : 'Use "Get a SwissTransfer link" for your loop pack, then send.');
  };
  $('#outMail') && ($('#outMail').onclick = guard(async () => {
    const people = [];
    for (const id of S.outSel) { const r = L.find(x => x.id === id); if (!r?.email) continue; const c = S.contacts.find(x => x.youtubeId === r.id) || await toContact(r); people.push(c); }
    if (!people.length) throw new Error('None of the selected have an email. Reach them on Instagram instead.');
    S.outSel = new Set(); await goEmail(people);
  }));
  $('#outMailTodo') && ($('#outMailTodo').onclick = guard(async () => { const p = shortlist.filter(c => (c.outreach || 'todo') === 'todo' && c.email); if (!p.length) throw new Error('Nobody with an email is waiting to be contacted.'); await goEmail(p); }));
  $$('[data-ostat]').forEach(s => s.onchange = guard(async () => { await cUpdate('contacts', s.dataset.ostat, { outreach: s.value }); renderOutreach(); }));
  $$('[data-ocid]').forEach(r => r.onclick = e => { if (e.target.closest('select')) return; location.hash = '#contacts'; setTimeout(() => openContact(r.dataset.ocid), 50); });
}
