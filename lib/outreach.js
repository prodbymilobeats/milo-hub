// Reach out: find up-and-coming artists (to send beats) and producers (to send loops) on YouTube,
// by genre, with the contacts they publish themselves (business email, Instagram) in their channel/video descriptions.
const fs = require('fs');
const path = require('path');
const store = require('./store');

const FILE = () => path.join(store.DATA_DIR, 'outreach.json');
const read = () => { try { return JSON.parse(fs.readFileSync(FILE(), 'utf8')); } catch { return { artists: [], producers: [], skipped: [] }; } };
const write = d => fs.writeFileSync(FILE(), JSON.stringify(d));

const GENRES = {
  rnb: { label: 'R&B', artist: ['r&b new single', 'rnb official music video'], producer: ['r&b type beat'] },
  trap: { label: 'Trap', artist: ['trap new song official video', 'rap new single official audio'], producer: ['trap type beat'] },
  afro: { label: 'Afro', artist: ['afrobeats new single', 'afroswing official video'], producer: ['afrobeat type beat'] },
};
// artist search is done per country (YouTube region + language), and only channels from these countries are kept
const DEFAULT_COUNTRIES = ['FR', 'BE', 'CH', 'GB', 'AU', 'JP', 'US'];
const LANG = { FR: 'fr', BE: 'fr', CH: 'fr', JP: 'ja' };
const LOCAL = {
  fr: { rnb: 'rnb nouveau single', trap: 'rap trap nouveau clip', afro: 'afro nouveau son clip' },
  ja: { rnb: 'R&B 新曲 MV', trap: 'ラップ 新曲 MV', afro: 'アフロビーツ 新曲' },
};
const BIG = /vevo|- topic$|records$|music group|official channel|worldstar|lyrical lemonade|colors/i;

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/ig;
function contactsFrom(text) {
  const t = String(text || '');
  const emails = [...new Set((t.match(EMAIL) || []).map(e => e.toLowerCase()).filter(e => !/example|youtube|gmail\.co$|\.png|\.jpg/.test(e)))];
  let ig = (t.match(/instagram\.com\/([A-Za-z0-9._]{2,30})/i) || [])[1] || (t.match(/(?:\big\b|insta(?:gram)?)\s*(?:[:\-–]\s*@?|@)([A-Za-z0-9._]{2,30})/i) || [])[1] || '';
  if (/^(p|reel|explore|stories)$/i.test(ig)) ig = '';
  return { email: emails[0] || '', emails, instagram: ig.replace(/\.$/, '') };
}

async function find(kind, genres, opts = {}) {
  const { min = 300, max = 50000 } = opts;
  const yt = require('./youtube');
  const { youtube } = require('@googleapis/youtube');
  const api = youtube({ version: 'v3', auth: yt.oauth() });
  const d = read();
  const since = new Date(Date.now() - (kind === 'producers' ? 14 : 45) * 864e5).toISOString();
  const found = new Map(); // channelId -> { genre, videos[] }
  const errors = [];
  const countries = (opts.countries && opts.countries.length ? opts.countries : DEFAULT_COUNTRIES).map(c => c.toUpperCase());
  const searches = [];
  for (const g of genres) {
    if (kind === 'producers') { for (const q of GENRES[g]?.producer || []) searches.push({ g, q }); continue; }
    // one search per genre per country, in the local language
    for (const c of countries) { const lang = LANG[c] || 'en'; searches.push({ g, c, lang, q: LOCAL[lang]?.[g] || GENRES[g].artist[0] }); }
  }
  for (const { g, q, c, lang } of searches) {
    try {
      const r = await api.search.list({ part: ['snippet'], q, type: ['video'], order: kind === 'producers' ? 'date' : 'relevance', publishedAfter: since, maxResults: 50, relevanceLanguage: lang || 'en', ...(c ? { regionCode: c } : {}), videoCategoryId: '10' });
      for (const it of r.data.items || []) {
        const ch = it.snippet.channelId;
        if (!found.has(ch)) found.set(ch, { genre: g, videos: [], regions: new Set() });
        found.get(ch).videos.push({ id: it.id.videoId, title: it.snippet.title, at: it.snippet.publishedAt });
        if (c) found.get(ch).regions.add(c);
      }
    } catch (e) { const m = e?.errors?.[0]?.reason || e.message; errors.push(`${q}${c ? ' (' + c + ')' : ''}: ${m}`); if (/quota/i.test(m)) break; }
  }
  // channel details (cheap: 50 per call)
  const ids = [...found.keys()].filter(id => !d.skipped.includes(id));
  const out = [];
  for (let i = 0; i < ids.length; i += 50) {
    try {
      const r = await api.channels.list({ part: ['snippet', 'statistics', 'contentDetails'], id: ids.slice(i, i + 50), maxResults: 50 });
      for (const ch of r.data.items || []) {
        const subs = Number(ch.statistics.subscriberCount || 0);
        if (ch.statistics.hiddenSubscriberCount || subs < min || subs > max || BIG.test(ch.snippet.title)) continue;
        const f = found.get(ch.id);
        // artists: keep only the chosen countries (the channel's stated country, or the region it was found in when it doesn't say)
        let country = ch.snippet.country || '', guessed = false;
        if (kind === 'artists') {
          if (country && !countries.includes(country)) continue;
          if (!country) { const r = [...(f.regions || [])]; if (!r.length) continue; country = r[0]; guessed = true; }
        }
        out.push({ id: ch.id, name: ch.snippet.title, handle: ch.snippet.customUrl || '', thumb: ch.snippet.thumbnails?.default?.url || '', country, countryGuessed: guessed,
          subs, videoCount: Number(ch.statistics.videoCount || 0), totalViews: Number(ch.statistics.viewCount || 0), genre: f.genre, videos: f.videos.slice(0, 3), ...contactsFrom(ch.snippet.description),
          desc: ch.snippet.description || '', uploads: ch.contentDetails?.relatedPlaylists?.uploads || '' });
      }
    } catch (e) { errors.push(e.message); }
  }
  // their last ~12 uploads: how often they release, how those do, and signs they invest in their music
  const recent = {};
  for (const o of out.slice(0, 80)) {
    if (!o.uploads) continue;
    try { const r = await api.playlistItems.list({ part: ['contentDetails'], playlistId: o.uploads, maxResults: 12 }); recent[o.id] = (r.data.items || []).map(i => i.contentDetails.videoId); } catch {}
  }
  const allIds = Object.values(recent).flat();
  const vinfo = {};
  for (let i = 0; i < allIds.length; i += 50) {
    try { const r = await api.videos.list({ part: ['statistics', 'snippet', 'status', 'contentDetails'], id: allIds.slice(i, i + 50), maxResults: 50 }); for (const v of r.data.items || []) vinfo[v.id] = v; } catch (e) { errors.push(e.message); }
  }
  for (const o of out) {
    const vs = (recent[o.id] || []).map(id => vinfo[id]).filter(Boolean);
    if (vs[0]) { o.latestViews = Number(vs[0].statistics.viewCount || 0); o.videos = [{ id: vs[0].id, title: vs[0].snippet.title, at: vs[0].snippet.publishedAt }, ...o.videos.filter(v => v.id !== vs[0].id)].slice(0, 3); }
    for (const v of vs) { const c = contactsFrom(v.snippet.description); if (!o.email && c.email) o.email = c.email; if (!o.instagram && c.instagram) o.instagram = c.instagram; }
    Object.assign(o, scoreLead(o, vs, kind));
    o.ai = aiSignals(o, vs, kind);
  }
  // no AI artists or AI music channels, ever
  const aiHidden = out.filter(o => o.ai).length;
  for (let i = out.length - 1; i >= 0; i--) if (out[i].ai) out.splice(i, 1);
  out.forEach(o => { delete o.desc; });
  d[`${kind}AiHidden`] = aiHidden;
  out.sort((a, b) => b.score - a.score);
  d[kind] = out; d[`${kind}At`] = new Date().toISOString(); d[`${kind}Errors`] = errors;
  write(d);
  return { list: out, errors };
}
// AI-made music: explicit mentions, YouTube's "altered or synthetic content" label, or mass-produced uploads
const AI_WORDS = /\b(a\.?i\.?|ai[- ]?generated|ai music|ai song|ai cover|ai artist|ai voice|made with ai|created with ai|virtual (artist|singer)|suno|udio|riffusion|mubert|boomy|soundraw|aiva|voicify|kits\.ai|synthetic (voice|vocals))\b/i;
function aiSignals(o, vs, kind) {
  const text = [o.name, o.handle, o.desc, ...vs.map(v => `${v.snippet.title}\n${v.snippet.description || ''}\n${(v.snippet.tags || []).join(' ')}`)].join('\n');
  if (AI_WORDS.test(text.replace(/\b(ai)\b(?=\s*(?:&|and)\s*\w)/gi, ''))) return 'mentions AI';
  if (vs.some(v => v.status?.containsSyntheticMedia === true)) return 'labelled synthetic by YouTube';
  if (kind === 'artists') {
    // dozens of "songs" in a few weeks with no visuals is how AI channels look
    const in30 = vs.filter(v => Date.now() - new Date(v.snippet.publishedAt) < 30 * 864e5).length;
    if (vs.length >= 12 && in30 >= 12) return 'releases too many songs too fast';
    if (o.videoCount > 300 && o.subs < 5000 && vs.length >= 10 && in30 >= 8) return 'mass uploads';
  }
  return '';
}
// Lead score 0–100: are they doing numbers for their size, releasing consistently, and spending on their music?
const medN = a => { const s = a.filter(x => x != null).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
function scoreLead(o, vs, kind) {
  const why = [], warn = [];
  const views = vs.map(v => Number(v.statistics.viewCount || 0));
  const mv = medN(views);
  const titles = vs.map(v => v.snippet.title).join('\n');
  const descs = [o.desc, ...vs.map(v => v.snippet.description || '')].join('\n');
  const in90 = vs.filter(v => Date.now() - new Date(v.snippet.publishedAt) < 90 * 864e5).length;
  const lastDays = vs[0] ? (Date.now() - new Date(vs[0].snippet.publishedAt)) / 864e5 : 999;
  const likes = vs.reduce((n, v) => n + Number(v.statistics.likeCount || 0), 0), vsum = views.reduce((n, x) => n + x, 0);
  const comments = vs.reduce((n, v) => n + Number(v.statistics.commentCount || 0), 0);
  const eng = vsum ? (likes + comments * 3) / vsum : 0;
  let s = 0;
  // 1) real audience for their size (up to 30)
  const ratio = mv / Math.max(100, o.subs);
  if (mv >= 1000) { s += 8; } if (mv >= 5000) s += 6; if (mv >= 20000) s += 4;
  if (ratio >= 0.5) { s += 6; why.push(`${Math.round(ratio * 100)}% of subs watch each release`); } if (ratio >= 1.5) { s += 6; why.push('rising: views beat their size'); }
  if (mv < 300) warn.push('few views per upload');
  // 2) consistency (up to 20)
  if (in90 >= 2) s += 8; if (in90 >= 4) s += 6; if (lastDays < 30) s += 6;
  if (in90 >= 3) why.push(`${in90} releases in 90 days`); if (lastDays > 75) warn.push('inactive lately');
  // 3) engagement (up to 12)
  if (eng >= 0.03) s += 6; if (eng >= 0.06) { s += 6; why.push('very engaged fans'); }
  if (kind === 'artists') {
    // 4) invests in their art (up to 38): shoots videos, pays producers, distributes, has a team
    if (/official (music )?video|music video|\bdir\.|directed by|shot by/i.test(titles + descs)) { s += 10; why.push('shoots music videos'); }
    if (/\bprod(\.|uced)?\s*(by)?\s*[@\w]/i.test(titles + descs)) { s += 10; why.push('credits / pays producers'); }
    if (/spotify|apple music|music\.apple|distrokid|tunecore|believe|unitedmasters|amuse|linktr\.ee|ffm\.to|hypeddit|stream (it|now)/i.test(descs)) { s += 8; why.push('releases on streaming'); }
    if (/mgmt|management|booking|manager|a&r|label|business inquir/i.test(descs) || /mgmt|management|booking/i.test(o.email || '')) { s += 6; why.push('has a team / business contact'); }
    if (/merch|tour|tickets|show\b|concert/i.test(descs)) { s += 4; why.push('merch / live shows'); }
    if (/type beat/i.test(titles)) { s -= 15; warn.push('posts type beats (producer?)'); }
  } else {
    // producers: business-minded, active sellers → likely to buy / trade loops
    if (/beatstars|airbit|traktrain|bsta\.rs|purchase|lease|buy (this )?beat/i.test(descs)) { s += 14; why.push('sells beats (BeatStars etc.)'); }
    if (/loops?|samples?|collab|send (me )?(loops|melodies)|loopmaker/i.test(descs)) { s += 10; why.push('open to loops / collabs'); }
    if (in90 >= 8) { s += 8; why.push('uploads very often'); }
    if (/(placements?|worked with|credits)/i.test(descs)) { s += 6; why.push('has placements'); }
  }
  // reachable
  if (o.email) s += 6; else warn.push('no email (DM on Instagram)');
  if (o.instagram) s += 2;
  s = Math.max(0, Math.min(100, Math.round(s)));
  return { score: s, tier: s >= 60 ? 'A' : s >= 40 ? 'B' : 'C', why: why.slice(0, 4), warn: warn.slice(0, 2), medViews: mv, releases90: in90 };
}
function skip(id) { const d = read(); if (!d.skipped.includes(id)) d.skipped.push(id); for (const k of ['artists', 'producers']) d[k] = (d[k] || []).filter(x => x.id !== id); write(d); }
module.exports = { DEFAULT_COUNTRIES, scoreLead, find, skip, read, GENRES: Object.fromEntries(Object.entries(GENRES).map(([k, v]) => [k, v.label])) };
