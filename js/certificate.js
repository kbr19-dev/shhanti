// Certificates page: draws each earned certificate on a canvas, with an optional name, and saves it as a PNG.
import { getHistory, getCertificates, getSettings, saveSettings } from './store.js';
import { LEVELS, LEVEL_NAMES, mergeCertificates, formatDate } from './progress.js';

const $ = (id) => document.getElementById(id);
const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
const SKILLS = 'Arriving · Counting breaths · Slow breathing · Body scan · Sounds as practice';

const TEXT = {
  foundation: {
    body: 'completed a full Foundation session on five consecutive days, practising each of the five skills of the course:',
    detail: SKILLS,
  },
  flow: {
    body: 'completed a full Flow session on seven consecutive days: short cues, long silences, and each sound met with calm.',
    detail: 'Foundation Certified · Flow Certified',
  },
};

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

function draw() {
  const c = $('cert');
  const ctx = c.getContext('2d');
  const W = c.width;
  const H = c.height;
  const cx = W / 2;

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#141b3d');
  bg.addColorStop(1, '#080b17');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(cx, 0, 40, cx, 0, 900);
  glow.addColorStop(0, 'rgba(90, 110, 220, 0.35)');
  glow.addColorStop(1, 'rgba(90, 110, 220, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Double border
  ctx.strokeStyle = 'rgba(143, 216, 203, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(48, 48, W - 96, H - 96);
  ctx.strokeStyle = 'rgba(154, 168, 255, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(66, 66, W - 132, H - 132);

  // The orb
  const orb = ctx.createRadialGradient(cx - 18, 168, 6, cx, 190, 62);
  orb.addColorStop(0, '#effffb');
  orb.addColorStop(0.45, '#8fd8cb');
  orb.addColorStop(1, '#6f86e8');
  ctx.shadowColor = 'rgba(143, 216, 203, 0.6)';
  ctx.shadowBlur = 40;
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(cx, 190, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#8fd8cb';
  ctx.font = `600 26px ${SANS}`;
  ctx.letterSpacing = '6px';
  ctx.fillText('SHHANTI · CERTIFICATE OF PRACTICE', cx, 320);
  ctx.letterSpacing = '0px';

  ctx.fillStyle = '#eaedf7';
  ctx.font = `500 96px ${SERIF}`;
  ctx.fillText(`${LEVEL_NAMES[level]} Certified`, cx, 440);

  let y = 530;
  if (name) {
    ctx.fillStyle = '#c3c9dc';
    ctx.font = `400 30px ${SANS}`;
    ctx.fillText('This certifies that', cx, y);
    y += 78;
    ctx.fillStyle = '#eaedf7';
    ctx.font = `italic 500 66px ${SERIF}`;
    ctx.fillText(name, cx, y);
    ctx.strokeStyle = 'rgba(143, 216, 203, 0.4)';
    ctx.lineWidth = 1.5;
    const w = Math.max(360, ctx.measureText(name).width + 80);
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, y + 24);
    ctx.lineTo(cx + w / 2, y + 24);
    ctx.stroke();
    y += 90;
  } else {
    y += 10;
  }

  ctx.fillStyle = '#c3c9dc';
  ctx.font = `400 32px ${SANS}`;
  // With a name: "This certifies that NAME completed…". Without: "Awarded for completing…".
  const body = name ? TEXT[level].body : TEXT[level].body.replace(/^completed/, 'Awarded for completing');
  for (const line of wrap(ctx, body, 1100)) {
    ctx.fillText(line, cx, y);
    y += 46;
  }
  y += 18;
  ctx.fillStyle = '#8fd8cb';
  ctx.font = `600 27px ${SANS}`;
  for (const line of wrap(ctx, TEXT[level].detail, 1200)) {
    ctx.fillText(line, cx, y);
    y += 40;
  }

  ctx.fillStyle = '#eaedf7';
  ctx.font = `500 34px ${SERIF}`;
  ctx.fillText(`Earned on ${formatDate(certs[level].date)}`, cx, H - 170);
  ctx.fillStyle = '#8e97b3';
  ctx.font = `400 24px ${SANS}`;
  ctx.fillText('Meditate with the noise, not against it.', cx, H - 118);
}

function renderTabs(earned) {
  const tabs = $('levelTabs');
  tabs.hidden = earned.length < 2;
  tabs.replaceChildren(...earned.map((l) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(l === level));
    b.textContent = `${LEVEL_NAMES[l]} Certified`;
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
  $('frame').hidden = false;
  $('controls').hidden = false;
  renderTabs(earned);
  await document.fonts?.ready;
  draw();
}

init();
