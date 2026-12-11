// Send emails from your own Gmail (same Google connection as YouTube).
// Each recipient gets their own personalised email. Supports "send later" while the app is open.
const fs = require('fs');
const path = require('path');
const store = require('./store');

const MAX_ATTACH = 22 * 1024 * 1024;

const b64 = s => Buffer.from(s, 'utf8').toString('base64');
const wrap76 = s => s.replace(/(.{76})/g, '$1\r\n');
const encHeader = s => /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`;
const mime = { '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.zip': 'application/zip', '.jpg': 'image/jpeg', '.png': 'image/png' };

function htmlBody(text) {
  const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const linked = esc.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>');
  return `<div style="font-family:-apple-system,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.55;color:#111">${linked.replace(/\n/g, '<br>')}</div>`;
}

function buildMime({ to, subject, text, attachments }) {
  const boundary = 'milo_' + Math.random().toString(36).slice(2);
  const alt = 'alt_' + Math.random().toString(36).slice(2);
  const lines = [
    `To: ${to}`, `Subject: ${encHeader(subject)}`, 'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`, '',
    `--${boundary}`, `Content-Type: multipart/alternative; boundary="${alt}"`, '',
    `--${alt}`, 'Content-Type: text/plain; charset="UTF-8"', 'Content-Transfer-Encoding: base64', '', wrap76(b64(text)),
    `--${alt}`, 'Content-Type: text/html; charset="UTF-8"', 'Content-Transfer-Encoding: base64', '', wrap76(b64(htmlBody(text))),
    `--${alt}--`,
  ];
  for (const a of attachments) {
    const data = fs.readFileSync(a.path).toString('base64');
    const type = mime[path.extname(a.filename).toLowerCase()] || 'application/octet-stream';
    lines.push(`--${boundary}`, `Content-Type: ${type}; name="${encHeader(a.filename)}"`, `Content-Disposition: attachment; filename="${encHeader(a.filename)}"`, 'Content-Transfer-Encoding: base64', '', wrap76(data));
  }
  lines.push(`--${boundary}--`, '');
  return lines.join('\r\n');
}

function personalize(tpl, vars) { return String(tpl || '').replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)); }

// collects beats → links text + attachment files
function beatBits(beatIds, attach) {
  const s = store.settings();
  const beats = beatIds.map(id => store.beat(id)).filter(Boolean);
  const lines = beats.map(b => {
    const art = b.artists?.length ? ` (${b.artists.join(' x ')} type beat)` : '';
    const meta = [b.bpm ? `${b.bpm} BPM` : '', b.key].filter(Boolean).join(', ');
    const link = b.beatstars?.url || b.youtube?.url || '';
    return `• ${b.name}${art}${meta ? ' · ' + meta : ''}${link ? '\n  ' + link : ''}`;
  });
  const attachments = [];
  if (attach) {
    for (const b of beats) {
      const f = b.files.find(x => x.role === 'tagged') || b.files.find(x => x.role === 'mp3');
      if (f) attachments.push({ path: store.abs(f.path), filename: f.filename, size: f.size });
    }
  }
  const total = attachments.reduce((n, a) => n + a.size, 0);
  if (total > MAX_ATTACH) throw new Error(`Attachments are ${(total / 1e6).toFixed(1)} MB. Gmail's limit is about 25 MB. Send fewer beats, or untick "Attach MP3s" to send links instead.`);
  return { text: lines.join('\n'), attachments, names: beats.map(b => b.name), producer: s.producerCredit || s.producerName || '', beatstars: s.beatstarsUrl || '' };
}

function hasScope(oauth) {
  const sc = oauth?.credentials?.scope || '';
  return sc.includes('gmail.send');
}

async function sendOne(oauth, { to, subject, text, attachments }) {
  const raw = buildMime({ to, subject, text, attachments });
  const r = await oauth.request({
    url: 'https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=media',
    method: 'POST', headers: { 'Content-Type': 'message/rfc822' }, data: raw,
  });
  return r.data;
}

// recipients: [{ email, name, contactId }]
async function sendCampaign(oauth, email) {
  const bits = beatBits(email.beatIds || [], email.attach);
  const results = [];
  for (const r of email.recipients) {
    const first = (r.name || '').split(' ')[0] || 'there';
    const vars = { name: r.name || first, firstName: first, beats: bits.text, producer: bits.producer, beatstars: bits.beatstars };
    const subject = personalize(email.subject, vars);
    let text = personalize(email.body, vars);
    if (bits.text && !String(email.body).includes('{beats}')) text += `\n\n${bits.text}`;
    try {
      const to = r.name ? `${encHeader(r.name)} <${r.email}>` : r.email;
      const res = await sendOne(oauth, { to, subject, text, attachments: bits.attachments });
      results.push({ email: r.email, ok: true, id: res.id });
      if (r.contactId) {
        const c = store.get('contacts', r.contactId);
        // outreach shortlist: first email moves them from "To contact" to "Sent"
        store.update('contacts', r.contactId, { lastContacted: new Date().toISOString(), ...(c && (c.tags || []).includes('outreach') && (!c.outreach || c.outreach === 'todo') ? { outreach: 'sent' } : {}) });
      }
    } catch (e) {
      results.push({ email: r.email, ok: false, error: e?.response?.data?.error?.message || e.message });
    }
  }
  return results;
}

module.exports = { sendCampaign, hasScope, beatBits };
