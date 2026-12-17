// Certificates page: draws each earned certificate on a canvas, with an optional name, and saves it as a PNG.
import { getHistory, getCertificates, getSettings, saveSettings } from './store.js';
import { LEVELS, LEVEL_NAMES, mergeCertificates, formatDate } from './progress.js';

const $ = (id) => document.getElementById(id);
// Fraunces and Plus Jakarta Sans are bundled with the extension (fonts/), so the saved image looks
// the same on every computer. They are loaded before the first drawing (see loadFonts).
const SERIF = '"Fraunces", Georgia, serif';
const SANS = '"Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
const SKILLS = ['Arriving', 'Counting breaths', 'Slow breathing', 'Body scan', 'Sounds as practice'];

const TEXT = {
  foundation: 'completed a full Foundation session on five consecutive days, practising each of the five skills of the course:',
  flow: 'completed a full Flow session on seven consecutive days: short cues, long silences, and each sound met with calm.',
};

// On warm paper: Foundation in sage, Flow in clay. The colour runs through the eyebrow, the inner
// frame, the path and the seal.
const LOOK = {
  foundation: {
    glow: 'rgba(228, 236, 226, 0.9)', line: 'rgba(79, 109, 92, 0.28)', ring: '#A9BFA8', ring2: 'rgba(79, 109, 92, 0.3)', deep: '#4F6D5C',
    seal: '#C98B62', sealFill: [[0, '#FFF8EE'], [0.45, '#F1D9C2'], [1, '#E2B896']], sealInk: '#8A5230', days: 5,
    steps: SKILLS, pathW: 1000,
  },
  flow: {
    glow: 'rgba(246, 232, 220, 0.95)', line: 'rgba(138, 82, 48, 0.26)', ring: '#C98B62', ring2: 'rgba(201, 139, 98, 0.4)', deep: '#8A5230',
    seal: '#8A5230', sealFill: [[0, '#FBEBD3'], [0.55, '#E2B896'], [1, '#C98B62']], sealInk: '#FFFDF9', days: 7,
    steps: [1, 2, 3, 4, 5, 6, 7].map((n) => `Day ${n}`), pathW: 900,
  },
};
const PAPER = '#F7F4EE';
const INK = '#2E3230';

let certs = {};
let level = null;
let name = '';

function wrap(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

// The pond's soft, slightly uneven edge (border-radius 48% 52% 55% 45% / 50% 46% 54% 50%).
function pond(ctx, x, y, s) {
  const tl = [0.48 * s, 0.50 * s], tr = [0.52 * s, 0.46 * s], br = [0.55 * s, 0.54 * s], bl = [0.45 * s, 0.50 * s];
  ctx.beginPath();
  ctx.moveTo(x + tl[0], y);
  ctx.ellipse(x + s - tr[0], y + tr[1], tr[0], tr[1], 0, -Math.PI / 2, 0);
  ctx.ellipse(x + s - br[0], y + s - br[1], br[0], br[1], 0, 0, Math.PI / 2);
  ctx.ellipse(x + bl[0], y + s - bl[1], bl[0], bl[1], 0, Math.PI / 2, Math.PI);
  ctx.ellipse(x + tl[0], y + tl[1], tl[0], tl[1], 0, Math.PI, Math.PI * 1.5);
  ctx.closePath();
  const g = ctx.createRadialGradient(x + 0.38 * s, y + 0.32 * s, 0, x + 0.38 * s, y + 0.32 * s, Math.hypot(0.62 * s, 0.68 * s));
  [[0, '#FFF8EE'], [0.26, '#F1D9C2'], [0.62, '#C9D6C3'], [1, '#8FAA98']].forEach(([o, c]) => g.addColorStop(o, c));
  ctx.fillStyle = g;
  ctx.fill();
}

// One line of centred text whose box starts at `top` (as the CSS boards place it).
function text(ctx, str, x, top, size, { font = SANS, weight = 400, style = '', color = INK, lh = 1.26, spacing = 0 } = {}) {
  ctx.font = `${style} ${weight} ${size}px ${font}`.trim();
  ctx.fillStyle = color;
  ctx.letterSpacing = `${spacing}px`;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x + spacing / 2, top + (size * lh) / 2);
  ctx.letterSpacing = '0px';
  return top + size * lh;
}

function draw() {
  const c = $('cert');
  const ctx = c.getContext('2d');
  const W = c.width;
  const H = c.height;
  const cx = W / 2;
  const look = LOOK[level];
  ctx.textAlign = 'center';

  // Paper, with a soft wash of the level's colour behind the orb.
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  const rx = 0.7 * W, ry = 0.45 * H;
  ctx.translate(cx, 0.18 * H);
  ctx.scale(1, ry / rx);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  glow.addColorStop(0, look.glow);
  glow.addColorStop(0.7, 'rgba(247, 244, 238, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
  ctx.restore();

  // A double frame: a hairline, and an inner line in the level's colour.
  ctx.strokeStyle = '#E2DCD0';
  ctx.lineWidth = 1.5;
  roundRect(ctx, 36.75, 36.75, W - 73.5, H - 73.5, 28);
  ctx.stroke();
  ctx.strokeStyle = look.line;
  ctx.lineWidth = 1;
  roundRect(ctx, 50.5, 50.5, W - 101, H - 101, 20);
  ctx.stroke();

  // The pond orb inside two still rings.
  const oy = 96 + 85;
  ctx.strokeStyle = look.ring;
  ctx.lineWidth = 1.5;
  circle(ctx, cx, oy, 84.25);
  ctx.stroke();
  ctx.strokeStyle = look.ring2;
  ctx.lineWidth = 1;
  circle(ctx, cx, oy, 64.5);
  ctx.stroke();
  pond(ctx, cx - 41, oy - 41, 82);

  text(ctx, 'SHHANTI · CERTIFICATE OF PRACTICE', cx, 298, 24, { weight: 600, color: look.deep, spacing: 24 * 0.24 });
  text(ctx, `${LEVEL_NAMES[level]} Certified`, cx, 346, 100, { font: SERIF, lh: 1 });

  // With a name: "This certifies that NAME completed…". Without: "Awarded for completing…".
  let y = name ? 492 : 520;
  if (name) {
    y = text(ctx, 'This certifies that', cx, y, 28, { color: '#656A66' });
    y = text(ctx, name, cx, y + 14, 72, { font: SERIF, style: 'italic', weight: 300, lh: 1.1 });
    ctx.font = `italic 300 72px ${SERIF}`;
    const w = Math.max(280, ctx.measureText(name).width + 88);
    y += 14;
    ctx.strokeStyle = look.ring2;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, y + 0.75);
    ctx.lineTo(cx + w / 2, y + 0.75);
    ctx.stroke();
    y += 1.5;
  }
  y += 30;
  ctx.font = `400 31px ${SANS}`;
  const body = name ? TEXT[level] : TEXT[level].replace(/^completed/, 'Awarded for completing');
  for (const line of wrap(ctx, body, W - 460)) y = text(ctx, line, cx, y, 31, { color: '#4F5551', lh: 1.5 });

  // The path: five named stops (Foundation) or seven days (Flow).
  const top = Math.max(name ? 812 : 720, y + 48);
  const x0 = cx - look.pathW / 2;
  const gap = look.pathW / (look.steps.length - 1);
  ctx.strokeStyle = look.ring;
  ctx.lineWidth = 2;
  ctx.setLineDash([2, 4]);
  ctx.beginPath();
  ctx.moveTo(x0, top + 12);
  ctx.lineTo(x0 + look.pathW, top + 12);
  ctx.stroke();
  ctx.setLineDash([]);
  look.steps.forEach((label, i) => {
    const x = x0 + i * gap;
    ctx.fillStyle = PAPER;
    circle(ctx, x, top + 12, 18);
    ctx.fill();
    ctx.fillStyle = look.deep;
    circle(ctx, x, top + 12, 12);
    ctx.fill();
    text(ctx, label, x, top + 36, 21, { weight: 600, color: look.deep });
  });

  text(ctx, `Earned on ${formatDate(certs[level].date)}`, cx, H - 168 - 36 * 1.23, 36, { font: SERIF, lh: 1.23 });
  text(ctx, 'Meditate with the noise, not against it.', cx, H - 118 - 23 * 1.26, 23, { color: '#656A66' });

  // The seal, tilted a little like a stamp, with the number of days.
  ctx.save();
  ctx.translate(W - 120 - 66, H - 104 - 66);
  ctx.rotate((-8 * Math.PI) / 180);
  ctx.strokeStyle = look.seal;
  ctx.lineWidth = 2;
  circle(ctx, 0, 0, 65);
  ctx.stroke();
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  circle(ctx, 0, 0, 56.25);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  const sg = ctx.createRadialGradient(-44 + 0.38 * 88, -44 + 0.32 * 88, 0, -44 + 0.38 * 88, -44 + 0.32 * 88, Math.hypot(0.62 * 88, 0.68 * 88));
  look.sealFill.forEach(([o, col]) => sg.addColorStop(o, col));
  ctx.fillStyle = sg;
  circle(ctx, 0, 0, 44);
  ctx.fill();
  text(ctx, String(look.days), 0, -27.5, 40, { font: SERIF, lh: 1, color: look.sealInk });
  text(ctx, 'DAYS', 0, 14.5, 10, { weight: 700, color: look.sealInk, spacing: 1.8 });
  ctx.restore();

  $('certEyebrow').textContent = `${LEVEL_NAMES[level]} Certified`;
  $('certDate').textContent = `Earned on ${formatDate(certs[level].date)}`;
  $('controls').classList.toggle('flow', level === 'flow');
  c.setAttribute('aria-label', `${LEVEL_NAMES[level]} Certified${name ? `, ${name}` : ''}, earned on ${formatDate(certs[level].date)}`);
}

// Canvas text needs the fonts in hand first, or it silently falls back to another font.
async function loadFonts() {
  if (!document.fonts) return;
  await Promise.all([
    `400 100px ${SERIF}`, `italic 300 72px ${SERIF}`,
    `400 31px ${SANS}`, `600 24px ${SANS}`, `700 10px ${SANS}`,
  ].map((f) => document.fonts.load(f).catch(() => null)));
}

function renderTabs(earned) {
  const tabs = $('levelTabs');
  tabs.hidden = earned.length < 2;
  tabs.replaceChildren(...earned.map((l) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(l === level));
    b.textContent = LEVEL_NAMES[l];
    b.addEventListener('click', () => {
      level = l;
      renderTabs(earned);
      draw();
    });
    return b;
  }));
}

function save() {
  $('cert').toBlob((blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Shhanti-${LEVEL_NAMES[level]}-Certified.png`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }, 'image/png');
}

async function init() {
  const [history, stored, settings] = await Promise.all([getHistory(), getCertificates(), getSettings()]);
  certs = mergeCertificates(stored, history);
  const earned = LEVELS.filter((l) => certs[l]);
  if (!earned.length) {
    $('empty').hidden = false;
    return;
  }
  const wanted = new URLSearchParams(location.search).get('level');
  level = earned.includes(wanted) ? wanted : earned[earned.length - 1];
  name = settings.certName || '';
  $('certName').value = name;
  $('certName').addEventListener('input', (e) => {
    name = e.target.value.trim().slice(0, 40);
    draw();
  });
  $('certName').addEventListener('change', () => saveSettings({ certName: name }));
  $('saveBtn').addEventListener('click', save);
  $('layout').hidden = false;
  renderTabs(earned);
  await loadFonts();
  draw();
}

init();
