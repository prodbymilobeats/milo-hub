// Instagram (Instagram API with Instagram Login): your professional accounts' profile, posts and insights.
// You paste the access token generated in your Meta app's dashboard; Milo Hub keeps it refreshed (tokens last 60 days).
const fs = require('fs');
const path = require('path');
const store = require('./store');

const API = 'https://graph.instagram.com/v26.0';
const FB = 'https://graph.facebook.com/v26.0';
// tokens from Facebook / Unified login (system-user tokens) start with "EAA" and use graph.facebook.com
const isFb = token => /^EAA/.test(String(token || ''));
const base = a => a.fb ? FB : API;
const TOKENS = () => path.join(store.DATA_DIR, 'instagram.json');
const DATA = () => path.join(store.DATA_DIR, 'instagram-data.json');
const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJ = (f, d) => fs.writeFileSync(f, JSON.stringify(d));
const day = () => new Date().toISOString().slice(0, 10);

async function get(url, token, params = {}) {
  const u = new URL(url);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  if (token && !u.searchParams.has('access_token')) u.searchParams.set('access_token', token);
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch(u, { signal: ctrl.signal });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) {
      const m = j.error?.message || `Instagram answered ${r.status}`;
      const e = new Error(/expired|session/i.test(m) ? 'Your Instagram key expired. Generate a new one in your Meta app and paste it in Settings.' : m);
      e.code = j.error?.code; throw e;
    }
    return j;
  } finally { clearTimeout(t); }
}

const PROFILE = 'user_id,username,name,profile_picture_url,followers_count,follows_count,media_count,account_type';
async function addToken(token, igId) {
  token = String(token || '').trim();
  igId = String(igId || '').replace(/\D/g, '');
  if (token.length < 40) throw new Error('That doesn\'t look like an access token. Copy the whole token from your Meta app.');
  const d = readJ(TOKENS(), { accounts: {} });
  const added = [];
  if (isFb(token) && igId) {
    // the account ID shown next to the account in the Meta app: go straight to it
    const ig = await get(`${FB}/${igId}`, token, { fields: 'id,username,name,profile_picture_url' });
    d.accounts[ig.id] = { id: ig.id, username: ig.username, name: ig.name || '', pic: ig.profile_picture_url || '', token, fb: true, tokenAt: new Date().toISOString(), expiresAt: null };
    added.push(ig.username);
  } else if (isFb(token)) {
    // Unified / Facebook login: find the Instagram accounts linked to the Pages this token can see
    const r = await get(FB + '/me/accounts', token, { fields: 'name,instagram_business_account{id,username,name,profile_picture_url}', limit: 50 });
    for (const pg of r.data || []) {
      const ig = pg.instagram_business_account; if (!ig) continue;
      d.accounts[ig.id] = { id: ig.id, username: ig.username, name: ig.name || '', pic: ig.profile_picture_url || '', token, fb: true, page: pg.name, tokenAt: new Date().toISOString(), expiresAt: null };
      added.push(ig.username);
    }
    // system-user tokens may hold the Instagram account directly instead of through a Page
    if (!added.length) {
      const tries = [
        async () => (await get(FB + '/me/instagram_accounts', token, { fields: 'id,username,profile_picture_url', limit: 50 })).data || [],
        async () => { const b = await get(FB + '/me/businesses', token, { fields: 'instagram_accounts{id,username,profile_picture_url},owned_instagram_accounts{id,username,profile_picture_url}', limit: 20 });
          return (b.data || []).flatMap(x => [...(x.instagram_accounts?.data || []), ...(x.owned_instagram_accounts?.data || [])]); },
        async () => { const me = await get(API + '/me', token, { fields: PROFILE }); return [{ id: String(me.user_id || me.id), username: me.username, profile_picture_url: me.profile_picture_url, ig: true }]; },
      ];
      for (const t of tries) {
        let list = []; try { list = await t(); } catch {}
        for (const ig of list) { if (!ig?.id) continue; d.accounts[ig.id] = { id: ig.id, username: ig.username, pic: ig.profile_picture_url || '', token, fb: !ig.ig, tokenAt: new Date().toISOString(), expiresAt: null }; added.push(ig.username); }
        if (added.length) break;
      }
    }
    if (!added.length) throw new Error('This token works, but Milo Hub couldn\'t find the Instagram account on its own. Paste the account ID too: it\'s the number shown under milo.beats in your Meta app (Customize → Generate access tokens).');
  } else {
    const me = await get(API + '/me', token, { fields: PROFILE });
    const id = String(me.user_id || me.id);
    d.accounts[id] = { id, username: me.username, name: me.name || '', pic: me.profile_picture_url || '', token, tokenAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 60 * 864e5).toISOString() };
    added.push(me.username);
  }
  writeJ(TOKENS(), d);
  refresh().catch(() => {});
  return { username: added.join(', @') };
}
function remove(id) { const d = readJ(TOKENS(), { accounts: {} }); delete d.accounts[id]; writeJ(TOKENS(), d); const x = readJ(DATA(), { accounts: {} }); delete x.accounts[id]; writeJ(DATA(), x); }

// long-lived tokens can be refreshed once they're a day old; refresh weekly so they never lapse
async function refreshTokens() {
  const d = readJ(TOKENS(), { accounts: {} });
  for (const a of Object.values(d.accounts)) {
    if (a.fb || Date.now() - new Date(a.tokenAt) < 7 * 864e5) continue;
    try {
      const r = await get('https://graph.instagram.com/refresh_access_token', a.token, { grant_type: 'ig_refresh_token' });
      if (r.access_token) { a.token = r.access_token; a.tokenAt = new Date().toISOString(); a.expiresAt = new Date(Date.now() + (r.expires_in || 60 * 86400) * 1000).toISOString(); a.error = null; }
    } catch (e) { a.error = e.message; }
  }
  writeJ(TOKENS(), d);
}

// a post's insights; metric names differ by post type, so ask one by one and keep what works
const MEDIA_METRICS = ['views', 'reach', 'saved', 'shares', 'total_interactions'];
async function mediaInsights(id, token, B = API) {
  const out = {};
  try {
    const r = await get(`${B}/${id}/insights`, token, { metric: MEDIA_METRICS.join(',') });
    for (const m of r.data || []) out[m.name] = m.values?.[0]?.value ?? m.total_value?.value ?? 0;
    return out;
  } catch {}
  for (const m of MEDIA_METRICS) {
    try { const r = await get(`${B}/${id}/insights`, token, { metric: m }); const x = r.data?.[0]; if (x) out[m] = x.values?.[0]?.value ?? x.total_value?.value ?? 0; } catch {}
  }
  return out;
}
async function accountInsights(id, token, B = API) {
  const out = {};
  const until = Math.floor(Date.now() / 1000), since = until - 28 * 86400;
  for (const m of ['reach', 'views', 'accounts_engaged', 'total_interactions', 'profile_links_taps']) {
    try {
      const r = await get(`${B}/${id}/insights`, token, { metric: m, period: 'day', metric_type: 'total_value', since, until });
      const x = r.data?.[0]; if (x) out[m] = x.total_value?.value ?? (x.values || []).reduce((n, v) => n + (v.value || 0), 0);
    } catch {}
  }
  return out;
}

let running = null;
async function refresh() {
  if (running) return running;
  running = (async () => {
    await refreshTokens().catch(() => {});
    const tk = readJ(TOKENS(), { accounts: {} });
    const d = readJ(DATA(), { accounts: {} });
    const errors = [];
    for (const a of Object.values(tk.accounts)) {
      try {
        const B = base(a);
        const me = a.fb ? await get(`${FB}/${a.id}`, a.token, { fields: 'username,name,profile_picture_url,followers_count,follows_count,media_count' }) : await get(API + '/me', a.token, { fields: PROFILE });
        const acc = d.accounts[a.id] = { ...(d.accounts[a.id] || {}), id: a.id, username: me.username, name: me.name || '', pic: me.profile_picture_url || '',
          followers: me.followers_count || 0, follows: me.follows_count || 0, mediaCount: me.media_count || 0, updatedAt: new Date().toISOString() };
        acc.history = (acc.history || []).filter(h => h.d !== day()); acc.history.push({ d: day(), followers: acc.followers }); acc.history = acc.history.slice(-400);
        acc.last28 = await accountInsights(a.id, a.token, B);
        // posts (newest first), insights for the most recent 60
        const media = [];
        let next = null, page = 0;
        do {
          const r = next ? await get(next) : await get(`${B}/${a.id}/media`, a.token, { fields: 'id,caption,media_type,media_product_type,timestamp,permalink,thumbnail_url,media_url,like_count,comments_count', limit: 50 });
          media.push(...(r.data || [])); next = r.paging?.next || null; page++;
        } while (next && page < 8);
        const old = Object.fromEntries((acc.media || []).map(m => [m.id, m]));
        acc.media = [];
        for (const [i, m] of media.entries()) {
          const o = { id: m.id, caption: (m.caption || '').slice(0, 300), type: m.media_product_type === 'REELS' ? 'reel' : m.media_type === 'CAROUSEL_ALBUM' ? 'carousel' : m.media_type === 'VIDEO' ? 'video' : 'photo',
            at: m.timestamp, link: m.permalink, thumb: m.thumbnail_url || (m.media_type === 'IMAGE' ? m.media_url : '') || '', likes: m.like_count || 0, comments: m.comments_count || 0, ...(old[m.id]?.ins ? { ins: old[m.id].ins } : {}) };
          if (i < 60) o.ins = await mediaInsights(m.id, a.token, B);
          acc.media.push(o);
        }
        acc.error = null;
      } catch (e) { errors.push(`@${a.username}: ${e.message}`); if (d.accounts[a.id]) d.accounts[a.id].error = e.message; }
    }
    d.updatedAt = new Date().toISOString(); d.errors = errors;
    writeJ(DATA(), d);
    return d;
  })();
  try { return await running; } finally { running = null; }
}
function status() {
  const tk = readJ(TOKENS(), { accounts: {} });
  return Object.values(tk.accounts).map(a => ({ id: a.id, username: a.username, pic: a.pic, expiresAt: a.expiresAt, fb: !!a.fb, error: a.error || null }));
}
function data() { return readJ(DATA(), { accounts: {} }); }
function start() {
  setTimeout(() => refresh().catch(() => {}), 45 * 1000);
  setInterval(() => refresh().catch(() => {}), 6 * 3600 * 1000);
}
module.exports = { addToken, remove, refresh, status, data, start };
