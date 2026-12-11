// Cover template: turns any picture into an on-brand 16:9 thumbnail, automatically.
// Format (crop, or blurred frame for vertical photos) → colour grade → vignette + grain → text.
const fs = require('fs');
const path = require('path');
const store = require('./store');

let sharp = null;
function lib() {
  if (sharp === null) { try { sharp = require('sharp'); } catch (e) { console.error('sharp unavailable:', e.message); sharp = false; } }
  return sharp;
}

const FONTS = path.resolve(__dirname, '..', 'assets', 'fonts');
const F = {
  heavy: path.join(FONTS, 'Montserrat_800ExtraBold.ttf'),
  semi: path.join(FONTS, 'Montserrat_600SemiBold.ttf'),
  serif: path.join(FONTS, 'PlayfairDisplay_400Regular_Italic.ttf'),
};
const W = 1920, H = 1080;

const DEFAULTS = {
  enabled: true,
  layout: 'bars',        // bars (photo between black bars) | auto | crop | frame (photo over blurred copy)
  grade: 'none',         // warm | cool | mono | none
  grain: true,           // film grain on the photo
  grainAmount: 'medium', // light | medium | heavy
  radius: 36,            // rounded corners (px) for the black-bars layout
  shape: 'square',       // square (cropped, same size every time) | original (keeps the photo's shape)
  vignette: false,
  showArtist: false,
  showName: false,
  showCredit: false,
  textPosition: 'left',  // left | center
  creditText: '',        // empty = settings.producerCredit
  accent: '#ffffff',
};
function settings() {
  const saved = store.settings().coverTemplate || {};
  // settings saved before the black-bars style existed are ignored so the new look applies
  return { ...DEFAULTS, ...('radius' in saved ? saved : {}) };
}

const escMarkup = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function textPng(markup, fontfile, font, width, align = 'left') {
  const s = lib();
  return s({ text: { text: markup, fontfile, font, rgba: true, width, align, dpi: 72, wrap: 'word' } }).png().toBuffer({ resolveWithObject: true });
}

let grainCache = null;
async function grainPng() {
  if (grainCache) return grainCache;
  const s = lib();
  const w = 960, h = 540, buf = Buffer.alloc(w * h * 2);
  for (let i = 0; i < w * h; i++) { buf[i * 2] = 128 + Math.round((Math.random() - 0.5) * 255); buf[i * 2 + 1] = 34; }
  grainCache = await s(buf, { raw: { width: w, height: h, channels: 2 } }).resize(W, H, { kernel: 'nearest' }).png().toBuffer();
  return grainCache;
}

const GRAIN = { light: [140, 40], medium: [200, 60], heavy: [255, 85] }; // [noise spread, opacity]
async function grainFor(w, h, amount) {
  const s = lib();
  const [spread, alpha] = GRAIN[amount] || GRAIN.medium;
  const gw = Math.ceil(w / 1.5), gh = Math.ceil(h / 1.5), buf = Buffer.alloc(gw * gh * 2);
  for (let i = 0; i < gw * gh; i++) { buf[i * 2] = Math.max(0, Math.min(255, 128 + Math.round((Math.random() + Math.random() - 1) * spread))); buf[i * 2 + 1] = alpha; }
  return s(buf, { raw: { width: gw, height: gh, channels: 2 } }).resize(w, h).png().toBuffer();
}

// where to take the square from: tall photos (most pins, usually people) keep the top so faces stay in;
// wide photos use the most interesting area
async function squareAnchor(src) {
  const s = lib();
  const m = await s(src).rotate().metadata();
  const w = m.autoOrient?.width || m.width, h = m.autoOrient?.height || m.height;
  return w / h < 0.9 ? 'north' : s.strategy.attention;
}

// classic look: the photo, fitted between black bars, with film grain and rounded corners
async function barsLayout(src, t) {
  const s = lib();
  // full height: the picture touches the top and bottom, black bars only on the sides
  const side = H;
  let img = t.shape === 'original'
    ? s(src).rotate().resize({ width: W, height: H, fit: 'inside' })
    : s(src).rotate().resize({ width: side, height: side, fit: 'cover', position: await squareAnchor(src) });
  const g = GRADES[t.grade];
  if (g) { if (g.recomb) img = img.recomb(g.recomb); img = img.modulate(g.mod).linear(g.linear[0], g.linear[1]); }
  const { data, info } = await img.toBuffer({ resolveWithObject: true });
  const layers = [];
  if (t.grain) layers.push({ input: await grainFor(info.width, info.height, t.grainAmount), blend: 'overlay' });
  const r = Math.max(0, Math.min(Number(t.radius) || 0, Math.floor(Math.min(info.width, info.height) / 2)));
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${info.width}" height="${info.height}"><rect width="100%" height="100%" rx="${r}" ry="${r}" fill="#fff"/></svg>`);
  layers.push({ input: mask, blend: 'dest-in' });
  const photo = await s(data).ensureAlpha().composite(layers).png().toBuffer();
  return s({ create: { width: W, height: H, channels: 3, background: '#000000' } })
    .composite([{ input: photo, left: Math.round((W - info.width) / 2), top: Math.round((H - info.height) / 2) }]);
}

const GRADES = {
  warm: { recomb: [[1.08, 0.04, 0], [0.02, 1.0, 0], [0, 0.02, 0.86]], mod: { brightness: 0.9, saturation: 0.86 }, linear: [1.08, -10] },
  cool: { recomb: [[0.9, 0, 0.04], [0, 1.0, 0.03], [0.02, 0.04, 1.1]], mod: { brightness: 0.9, saturation: 0.8 }, linear: [1.1, -12] },
  mono: { mono: true, mod: { brightness: 0.92, saturation: 0 }, linear: [1.15, -18] },
  none: null,
};

// Build the formatted, graded background (1920x1080)
async function background(src, t) {
  const s = lib();
  const meta = await s(src).rotate().metadata();
  const ow = meta.autoOrient?.width || meta.width, oh = meta.autoOrient?.height || meta.height;
  const vertical = ow / oh < 1.25;
  const layout = t.layout === 'auto' ? (vertical ? 'frame' : 'crop') : t.layout;
  let img;
  if (layout === 'frame') {
    const blurred = await s(src).rotate().resize(W, H, { fit: 'cover' }).blur(40).modulate({ brightness: 0.55 }).toBuffer();
    const fg = await s(src).rotate().resize({ height: H, width: Math.round(W * 0.62), fit: 'cover', position: s.strategy.attention }).toBuffer({ resolveWithObject: true });
    const left = t.textPosition === 'center' ? Math.round((W - fg.info.width) / 2) : W - fg.info.width - Math.round(W * 0.06);
    img = s(blurred).composite([{ input: fg.data, left, top: 0 }]);
    img = s(await img.toBuffer());
  } else {
    img = s(src).rotate().resize(W, H, { fit: 'cover', position: s.strategy.attention });
  }
  const g = GRADES[t.grade];
  if (g) {
    if (g.recomb) img = img.recomb(g.recomb);
    img = img.modulate(g.mod).linear(g.linear[0], g.linear[1]);
  }
  return { buf: await img.toBuffer(), layout };
}

function overlaySvg(t, hasText) {
  const left = t.textPosition !== 'center';
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs>
      <radialGradient id="v" cx="50%" cy="50%" r="75%"><stop offset="55%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity="${t.vignette ? 0.62 : 0}"/></radialGradient>
      <linearGradient id="b" x1="0" y1="0" x2="${left ? 1 : 0}" y2="${left ? 0 : 1}"><stop offset="0" stop-color="#000" stop-opacity="${hasText ? (left ? 0.55 : 0) : 0}"/><stop offset="${left ? 0.55 : 0.55}" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${hasText && !left ? 0.6 : 0}"/></linearGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#b)"/><rect width="100%" height="100%" fill="url(#v)"/></svg>`);
}

async function textLayers(t, info, credit, artistLine) {
  const layers = [];
  const pad = 110;
  const center = t.textPosition === 'center';
  const boxW = center ? W - pad * 2 : Math.round(W * 0.5);
  const align = center ? 'centre' : 'left';
  const blocks = [];
  if (t.showName && info.name) blocks.push(await textPng(`<span foreground="${t.accent}">“${escMarkup(info.name)}”</span>`, F.serif, 'Playfair Display Italic 118', boxW, align));
  if (t.showArtist) blocks.push(await textPng(`<span foreground="${t.accent}" letter_spacing="5000">${escMarkup(artistLine)}</span>`, F.heavy, 'Montserrat ExtraBold 52', boxW, align));
  // stack from the bottom up
  let y = H - pad;
  for (const b of blocks.reverse()) {
    y -= b.info.height;
    const x = center ? Math.round((W - b.info.width) / 2) : pad;
    layers.push({ input: b.data, left: Math.max(0, x), top: Math.max(0, y) });
    y -= 18;
  }
  if (t.showCredit && credit) {
    const c = await textPng(`<span foreground="#ffffff" letter_spacing="3000">${escMarkup(credit.toUpperCase())}</span>`, F.semi, 'Montserrat SemiBold 30', 900, 'right');
    layers.push({ input: c.data, left: W - pad + 40 - c.info.width, top: pad - 50 });
  }
  return layers;
}

/**
 * Render a templated cover.
 * @param src   image path
 * @param info  { artist, name, credit }
 * @param out   output .jpg path
 */
async function render(src, info, out, override = null) {
  const s = lib();
  if (!s) { fs.copyFileSync(src, out); return out; }
  const t = { ...settings(), ...(override || {}) };
  const credit = t.creditText || info.credit || store.settings().producerCredit || '';
  const artistLine = info.artist ? `${info.artist} type beat`.toUpperCase() : 'TYPE BEAT';
  const hasText = t.showArtist || t.showName;
  if (t.layout === 'bars') {
    let canvas = await barsLayout(src, t);
    const extra = await textLayers(t, info, credit, artistLine);
    if (extra.length) canvas = s(await canvas.png().toBuffer()).composite(extra);
    await canvas.jpeg({ quality: 92, mozjpeg: true }).toFile(out);
    return out;
  }
  const { buf } = await background(src, t);
  const layers = [{ input: overlaySvg(t, hasText) }];
  if (t.grain) layers.push({ input: await grainPng(), blend: 'overlay' });

  layers.push(...await textLayers(t, info, credit, artistLine));
  await s(buf).composite(layers).jpeg({ quality: 90, mozjpeg: true }).toFile(out);
  return out;
}

// square artwork for BeatStars: same crop, colour and grain as the YouTube picture, no bars or rounded corners
async function renderSquare(src, out, size = 1500) {
  const s = lib();
  if (!s) { fs.copyFileSync(src, out); return out; }
  const t = settings();
  let img = s(src).rotate().resize({ width: size, height: size, fit: 'cover', position: await squareAnchor(src) });
  const g = t.enabled ? GRADES[t.grade] : null;
  if (g) { if (g.recomb) img = img.recomb(g.recomb); img = img.modulate(g.mod).linear(g.linear[0], g.linear[1]); }
  if (t.enabled && t.grain) img = s(await img.toBuffer()).composite([{ input: await grainFor(size, size, t.grainAmount), blend: 'overlay' }]);
  await img.jpeg({ quality: 93, mozjpeg: true }).toFile(out);
  return out;
}

module.exports = { renderSquare, render, settings, DEFAULTS, available: () => !!lib() };
