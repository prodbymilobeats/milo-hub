// Inspiration: what's working for others right now.
//  - YouTube: for each type beat artist you follow, the most-viewed "[artist] type beat" videos of the last 30 days
//    (demand vs how many people upload them, winning title words and tags, thumbnails to study)
//  - Instagram: accounts you want to learn from (via Business Discovery): their best recent posts and formats
const fs = require('fs');
const path = require('path');
const store = require('./store');

const FILE = () => path.join(store.DATA_DIR, 'inspiration.json');
const read = () => { try { return JSON.parse(fs.readFileSync(FILE(), 'utf8')); } catch { return { yt: {}, ig: {} }; } };
const write = d => fs.writeFileSync(FILE(), JSON.stringify(d));

const DEFAULT_ARTISTS = ['brent faiyaz', 'sza', 'daniel caesar', 'giveon', 'summer walker', 'bryson tiller', 'partynextdoor', '6lack', 'khamari', 'kwn', 'isaiah falls', 'sasha keable', 'tems', 'ravyn lenae', 'leon thomas', 'chris brown'];
const DEFAULT_TOPICS = ['making a beat', 'cookup', 'producer vlog', 'how i made', 'beat breakdown', 'studio session', 'making beats for', 'r&b producer'];
function settings() { const s = store.settings(); return { artists: s.inspireArtists?.length ? s.inspireArtists : DEFAULT_ARTISTS, accounts: s.inspireAccounts || [], topics: s.inspireTopics?.length ? s.inspireTopics : DEFAULT_TOPICS, channels: s.inspireChannels || [] }; }

const STOP = new Set('type beat beats free the a and x feat ft prod by with for of in on to instrumental music new 2024 2025 2026 2027 official video r&b rnb hip hop rap'.split(' '));
async function ytTrends(force) {
  const d = read();
  if (!force && d.yt?.at && Date.now() - new Date(d.yt.at) < 20 * 3600e3) return d.yt;
  const yt = require('./youtube');
  const { youtube } = require('@googleapis/youtube');
  const api = youtube({ version: 'v3', auth: yt.oauth() });
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const out = { at: new Date().toISOString(), artists: [], errors: [] };
  for (const artist of settings().artists.slice(0, 20)) {
    try {
      const r = await api.search.list({ part: ['snippet'], q: `${artist} type beat`, type: ['video'], order: 'viewCount', publishedAfter: since, maxResults: 15, relevanceLanguage: 'en' });
      const ids = (r.data.items || []).map(i => i.id.videoId).filter(Boolean);
      if (!ids.length) { out.artists.push({ artist, videos: [], supply: 0 }); continue; }
      const v = await api.videos.list({ part: ['snippet', 'statistics', 'contentDetails'], id: ids, maxResults: 50 });
      const videos = (v.data.items || []).filter(x => new RegExp(artist.split(' ')[0], 'i').test(x.snippet.title) && /type\s*beat/i.test(x.snippet.title)).map(x => ({
        id: x.id, title: x.snippet.title, channel: x.snippet.channelTitle, at: x.snippet.publishedAt, views: Number(x.statistics.viewCount || 0), likes: Number(x.statistics.likeCount || 0),
        tags: (x.snippet.tags || []).slice(0, 30), thumb: x.snippet.thumbnails?.medium?.url || x.snippet.thumbnails?.default?.url || '' }));
      out.artists.push({ artist, videos, supply: r.data.pageInfo?.totalResults || videos.length });
    } catch (e) {
      const m = e?.errors?.[0]?.reason || e.message;
      out.errors.push(`${artist}: ${m}`);
      if (/quota/i.test(m)) break; // YouTube's daily limit: stop here, keep what we have
    }
  }
  d.yt = out; write(d);
  return out;
}

async function igAccounts(force) {
  const d = read();
  const want = settings().accounts;
  if (!force && d.ig?.at && Date.now() - new Date(d.ig.at) < 20 * 3600e3 && want.every(h => d.ig.accounts?.[h])) return d.ig;
  const tk = (() => { try { return JSON.parse(fs.readFileSync(path.join(store.DATA_DIR, 'instagram.json'), 'utf8')); } catch { return { accounts: {} }; } })();
  const me = Object.values(tk.accounts).find(a => a.fb) || Object.values(tk.accounts)[0];
  const out = { at: new Date().toISOString(), accounts: {}, errors: [] };
  if (!me) { out.errors.push('Connect Instagram in Settings first.'); d.ig = out; write(d); return out; }
  for (const h of want) {
    try {
      const fields = `business_discovery.username(${h}){username,name,profile_picture_url,followers_count,media_count,media.limit(30){caption,like_count,comments_count,media_type,media_product_type,permalink,timestamp,thumbnail_url,media_url}}`;
      const u = new URL(`https://graph.facebook.com/v26.0/${me.id}`); u.searchParams.set('fields', fields); u.searchParams.set('access_token', me.token);
      const r = await fetch(u); const j = await r.json();
      if (j.error) throw new Error(/does not exist|cannot be found|not.*business/i.test(j.error.message) ? `@${h} isn't a public professional account (only Business/Creator accounts can be studied).` : j.error.message);
      const b = j.business_discovery;
      out.accounts[h] = { username: b.username, name: b.name || '', pic: b.profile_picture_url || '', followers: b.followers_count || 0, mediaCount: b.media_count || 0,
        media: (b.media?.data || []).map(m => ({ caption: (m.caption || '').slice(0, 300), likes: m.like_count || 0, comments: m.comments_count || 0, type: m.media_product_type === 'REELS' ? 'reel' : m.media_type === 'CAROUSEL_ALBUM' ? 'carousel' : m.media_type === 'VIDEO' ? 'video' : 'photo', link: m.permalink, at: m.timestamp, thumb: m.thumbnail_url || (m.media_type === 'IMAGE' ? m.media_url : '') || '' })) };
    } catch (e) { out.errors.push(`@${h}: ${e.message}`); }
  }
  d.ig = out; write(d);
  return out;
}
// ---------- personal brand (Milo. on YouTube + milo.beats on Instagram) ----------
const dur = iso => { const m = String(iso || '').match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };
const vid = x => ({ id: x.id, title: x.snippet.title, channel: x.snippet.channelTitle, at: x.snippet.publishedAt, views: Number(x.statistics?.viewCount || 0), likes: Number(x.statistics?.likeCount || 0),
  comments: Number(x.statistics?.commentCount || 0), secs: dur(x.contentDetails?.duration), thumb: x.snippet.thumbnails?.medium?.url || x.snippet.thumbnails?.default?.url || '' });
async function brandTrends(force) {
  const d = read();
  const st = settings();
  if (!force && d.brand?.at && Date.now() - new Date(d.brand.at) < 20 * 3600e3 && st.channels.every(c => d.brand.channels?.[c])) return d.brand;
  const yt = require('./youtube');
  const { youtube } = require('@googleapis/youtube');
  const api = youtube({ version: 'v3', auth: yt.oauth() });
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const out = { at: new Date().toISOString(), topics: [], channels: {}, errors: [] };
  for (const topic of st.topics.slice(0, 12)) {
    try {
      const r = await api.search.list({ part: ['snippet'], q: topic, type: ['video'], order: 'viewCount', publishedAfter: since, maxResults: 15, relevanceLanguage: 'en' });
      const ids = (r.data.items || []).map(i => i.id.videoId).filter(Boolean);
      const v = ids.length ? await api.videos.list({ part: ['snippet', 'statistics', 'contentDetails'], id: ids, maxResults: 50 }) : { data: { items: [] } };
      out.topics.push({ topic, videos: (v.data.items || []).filter(x => !/type\s*beat/i.test(x.snippet.title)).map(vid) });
    } catch (e) { const m = e?.errors?.[0]?.reason || e.message; out.errors.push(`${topic}: ${m}`); if (/quota/i.test(m)) break; }
  }
  // creators you want to learn from (cheap: no search needed)
  for (const c of st.channels.slice(0, 12)) {
    try {
      const h = c.replace(/^https?:\/\/(www\.)?youtube\.com\//, '').replace(/^@?/, '@').replace(/\/.*$/, '');
      const ch = (/^@UC[\w-]{20,}$/.test(h) ? await api.channels.list({ part: ['snippet', 'statistics', 'contentDetails'], id: [h.slice(1)] }) : await api.channels.list({ part: ['snippet', 'statistics', 'contentDetails'], forHandle: h })).data.items?.[0];
      if (!ch) throw new Error('channel not found (use the @handle from their channel page)');
      const pl = await api.playlistItems.list({ part: ['contentDetails'], playlistId: ch.contentDetails.relatedPlaylists.uploads, maxResults: 30 });
      const ids = (pl.data.items || []).map(i => i.contentDetails.videoId);
      const v = ids.length ? await api.videos.list({ part: ['snippet', 'statistics', 'contentDetails'], id: ids, maxResults: 50 }) : { data: { items: [] } };
      out.channels[c] = { title: ch.snippet.title, thumb: ch.snippet.thumbnails?.default?.url || '', subs: Number(ch.statistics.subscriberCount || 0), videos: (v.data.items || []).map(vid) };
    } catch (e) { out.errors.push(`${c}: ${e?.errors?.[0]?.reason || e.message}`); }
  }
  d.brand = out; write(d);
  return out;
}
function get() { return read(); }
module.exports = { brandTrends, ytTrends, igAccounts, get, settings, DEFAULT_ARTISTS, STOP: [...STOP] };
