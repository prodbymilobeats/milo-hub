// YouTube analytics from the public counts (Data API): channel totals and every video's views,
// saved once a day so Milo Hub can show growth over time. Uses the existing Google connection.
const fs = require('fs');
const path = require('path');
const store = require('./store');

const FILE = () => path.join(store.DATA_DIR, 'analytics.json');
function read() { try { return JSON.parse(fs.readFileSync(FILE(), 'utf8')); } catch { return { channels: {}, videos: {} }; } }
function write(d) { fs.writeFileSync(FILE(), JSON.stringify(d)); }
const day = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
const secs = iso => { const m = String(iso || '').match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/); return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0; };
// Is this video a Short? youtube.com/shorts/<id> opens (200) for a Short and redirects to /watch for a normal video.
// Returns 'short', 'long' or null when YouTube didn't give a clear answer (e.g. a consent page).
async function shortsCheck(id) {
  try {
    const r = await fetch(`https://www.youtube.com/shorts/${id}`, { method: 'HEAD', redirect: 'manual', headers: { cookie: 'SOCS=CAI; CONSENT=YES+1', 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36' }, signal: AbortSignal.timeout(8000) });
    if (r.status === 200) return 'short';
    if (r.status >= 300 && r.status < 400 && /\/watch/.test(r.headers.get('location') || '')) return 'long';
  } catch {}
  return null;
}
// short / long / live for one video. Checks youtube.com only once per video (the answer is saved).
async function formatOf(o, v) {
  if (v.liveStreamingDetails) return 'live';
  if (o.fmtChecked && o.fmt) return o.fmt;
  if (/#shorts?\b/i.test(`${v.snippet.title} ${v.snippet.description || ''}`)) { o.fmtChecked = true; return 'short'; }
  if (o.secs > 180) { o.fmtChecked = true; return 'long'; }
  const r = await shortsCheck(o.id);
  if (r) { o.fmtChecked = true; return r; }
  return o.secs && o.secs <= 60 ? 'short' : 'long'; // best guess, checked again next refresh
}

let running = null;
async function refresh() {
  if (running) return running;
  running = (async () => {
    const yt = require('./youtube');
    const { youtube } = require('@googleapis/youtube');
    const d = read();
    const today = day();
    const errors = [];
    for (const accId of Object.keys(yt.readAccounts().accounts)) {
      try {
        const api = youtube({ version: 'v3', auth: yt.oauth(accId) });
        const ch = (await api.channels.list({ part: ['snippet', 'statistics', 'contentDetails'], mine: true })).data.items?.[0];
        if (!ch) continue;
        const c = d.channels[ch.id] = { ...(d.channels[ch.id] || {}), id: ch.id, title: ch.snippet.title, thumb: ch.snippet.thumbnails?.default?.url || '',
          subs: Number(ch.statistics.subscriberCount || 0), views: Number(ch.statistics.viewCount || 0), videoCount: Number(ch.statistics.videoCount || 0),
          hiddenSubs: !!ch.statistics.hiddenSubscriberCount, updatedAt: new Date().toISOString() };
        c.history = (c.history || []).filter(h => h.d !== today);
        c.history.push({ d: today, subs: c.subs, views: c.views });
        c.history = c.history.slice(-400);
        // every upload on the channel (not only the ones posted from Milo Hub)
        const ids = [];
        let pageToken;
        const uploads = ch.contentDetails?.relatedPlaylists?.uploads;
        do {
          const r = await api.playlistItems.list({ part: ['contentDetails'], playlistId: uploads, maxResults: 50, pageToken });
          (r.data.items || []).forEach(i => ids.push(i.contentDetails.videoId));
          pageToken = r.data.nextPageToken;
        } while (pageToken && ids.length < 2000);
        for (let i = 0; i < ids.length; i += 50) {
          const r = await api.videos.list({ part: ['snippet', 'statistics', 'status', 'contentDetails', 'liveStreamingDetails'], id: ids.slice(i, i + 50), maxResults: 50 });
          const todo = [];
          for (const v of r.data.items || []) {
            const o = d.videos[v.id] = { ...(d.videos[v.id] || {}), id: v.id, channelId: ch.id, title: v.snippet.title, publishedAt: v.status?.publishAt || v.snippet.publishedAt,
              privacy: v.status?.privacyStatus, thumb: v.snippet.thumbnails?.medium?.url || v.snippet.thumbnails?.default?.url || '',
              views: Number(v.statistics.viewCount || 0), likes: Number(v.statistics.likeCount || 0), comments: Number(v.statistics.commentCount || 0),
              secs: secs(v.contentDetails?.duration) };
            todo.push([o, v]);
            o.history = o.history || {};
            o.history[today] = o.views;
            const keys = Object.keys(o.history).sort();
            if (keys.length > 120) for (const k of keys.slice(0, keys.length - 120)) delete o.history[k];
          }
          // Shorts or long-form, 10 at a time
          for (let j = 0; j < todo.length; j += 10) await Promise.all(todo.slice(j, j + 10).map(async ([o, v]) => { o.fmt = await formatOf(o, v); }));
        }
        // forget videos that were deleted from this channel
        const live = new Set(ids);
        for (const [id, v] of Object.entries(d.videos)) if (v.channelId === ch.id && !live.has(id)) delete d.videos[id];
      } catch (e) { errors.push(e.message); }
    }
    d.updatedAt = new Date().toISOString();
    d.errors = errors;
    write(d);
    return d;
  })();
  try { return await running; } finally { running = null; }
}
function start() {
  setTimeout(() => refresh().catch(() => {}), 30 * 1000);
  setInterval(() => refresh().catch(() => {}), 6 * 3600 * 1000);
}
module.exports = { read, refresh, start };
