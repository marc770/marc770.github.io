/**
 * Renders an encoded QR code (see ../lib/qrcode.js) as a festive SVG card.
 *
 * Rules that keep the code scannable, whatever the decoration:
 *  - the 4-module quiet zone around the code is always plain paper colour;
 *  - every colour used for modules is dark on a light paper (contrast >= 4.5);
 *  - decorations only live outside the quiet zone, except the centre emblem,
 *    which is only offered together with error correction level H.
 */

export const THEMES = {
  classic: {
    label: 'Classic',
    paper: '#FFFDF7', ink: '#A3122A', eye: '#14532D', eyeCenter: '#A3122A',
    card: '#FFFDF7', trim: '#14532D', trim2: '#C9A227', text: '#14532D', flake: '#9FBFAE',
    red: '#C1121F', green: '#1B6B3A', gold: '#D4A72C', leaf: '#1B6B3A',
  },
  evergreen: {
    label: 'Evergreen',
    paper: '#F6FAF4', ink: '#0F3D24', eye: '#0F3D24', eyeCenter: '#A4161A',
    card: '#0F3D24', trim: '#D4A72C', trim2: '#F6FAF4', text: '#F6FAF4', flake: '#F6FAF4',
    red: '#C1121F', green: '#1B6B3A', gold: '#E0B43A', leaf: '#4E9A5E',
  },
  candy: {
    label: 'Candy cane',
    paper: '#FFFFFF', ink: '#B0102B', eye: '#B0102B', eyeCenter: '#1B6B3A',
    card: '#FFFFFF', trim: '#C8102E', trim2: '#C8102E', text: '#B0102B', flake: '#F2A7B3',
    red: '#C8102E', green: '#1B6B3A', gold: '#D4A72C', leaf: '#1B6B3A', stripes: true,
  },
  gingerbread: {
    label: 'Gingerbread',
    paper: '#FFF7EA', ink: '#4A2511', eye: '#4A2511', eyeCenter: '#A0401C',
    card: '#B8743A', trim: '#FFF7EA', trim2: '#FFF7EA', text: '#FFF7EA', flake: '#FFF7EA',
    red: '#C1121F', green: '#2F7A45', gold: '#E0B43A', leaf: '#2F7A45',
  },
  frost: {
    label: 'Frost',
    paper: '#F5F9FF', ink: '#0B1D3A', eye: '#1D4E89', eyeCenter: '#0B1D3A',
    card: '#0B1D3A', trim: '#9CC3F0', trim2: '#F5F9FF', text: '#F5F9FF', flake: '#CFE3FA',
    red: '#C1121F', green: '#1B6B3A', gold: '#E0B43A', leaf: '#3E7CB1',
  },
};

export const EMBLEMS = {
  none: 'None',
  tree: 'Tree',
  hat: 'Tomte hat',
  star: 'Star',
  gift: 'Gift',
  snowflake: 'Snowflake',
};

export const MODULE_STYLES = { square: 'Squares', rounded: 'Rounded', dots: 'Dots' };
export const EYE_STYLES = { ornament: 'Baubles', rounded: 'Rounded', square: 'Square' };
export const FRAMES = { card: 'Card', tag: 'Gift tag', none: 'Just the code' };

const PANEL = 400; // the code incl. quiet zone is always drawn 400 units wide
const QUIET = 4;   // quiet zone, in modules

/**
 * @param {ReturnType<import('../lib/qrcode.js').encodeQR>} qr
 * @param {{theme:string, modules:string, eyes:string, emblem:string, frame:string, caption:string, snow:boolean}} o
 * @returns {{ svg: string, width: number, height: number }}
 */
export function renderCard(qr, o) {
  const t = THEMES[o.theme] ?? THEMES.classic;
  const caption = (o.caption ?? '').trim();
  const n = qr.size;
  const M = PANEL / (n + QUIET * 2);

  // Card geometry, in SVG units.
  const layout = {
    none: { pad: 0, top: 0, bottom: caption ? 64 : 0 },
    card: { pad: 44, top: 44, bottom: caption ? 100 : 44 },
    tag: { pad: 44, top: 104, bottom: caption ? 100 : 44 },
  }[o.frame] ?? { pad: 44, top: 44, bottom: caption ? 100 : 44 };
  const W = PANEL + layout.pad * 2;
  const H = layout.top + PANEL + layout.bottom;
  const px = layout.pad;
  const py = layout.top;
  const extraTop = o.frame === 'tag' ? 46 : 0; // room for the tag's string

  const out = [];
  const defs = [];

  // --- Frame -------------------------------------------------------------
  const captionBox = caption
    ? { x: 72, y: py + PANEL + (o.frame === 'none' ? 6 : 14), w: W - 144, h: layout.bottom - 20 }
    : null;

  if (o.frame === 'card') {
    out.push(`<rect width="${W}" height="${H}" rx="28" fill="${t.card}"/>`);
    out.push(frameStroke(t, defs, (inset, r) => roundedRect(inset, inset, W - inset * 2, H - inset * 2, r)));
    if (o.snow) out.push(snowflakes(t, W, H, { x: px, y: py, w: PANEL, h: PANEL }, captionBox, 12));
    out.push(holly(t, 0, 0, 1, 1));
    out.push(holly(t, W, H, -1, -1));
  } else if (o.frame === 'tag') {
    const chamfer = 72;
    const tag = (d) => tagPath(W, H, chamfer, d);
    const hole = { x: W / 2, y: 44, r: 13 };
    out.push(`<path fill-rule="evenodd" fill="${t.card}" d="${tag(0)}${circlePath(hole.x, hole.y, hole.r, true)}"/>`);
    out.push(frameStroke(t, defs, (inset) => tag(inset)));
    out.push(`<circle cx="${hole.x}" cy="${hole.y}" r="${hole.r + 5}" fill="none" stroke="${t.trim2}" stroke-width="5" opacity="0.9"/>`);
    out.push(`<path d="M${hole.x - 6} ${hole.y - 4} C ${hole.x - 30} ${hole.y - 40}, ${hole.x - 70} ${hole.y - 70}, ${hole.x - 120} ${hole.y - 84}" fill="none" stroke="${t.red}" stroke-width="5" stroke-linecap="round"/>`);
    out.push(`<path d="M${hole.x + 6} ${hole.y - 4} C ${hole.x + 26} ${hole.y - 36}, ${hole.x + 40} ${hole.y - 70}, ${hole.x + 30} ${hole.y - 88}" fill="none" stroke="${t.red}" stroke-width="5" stroke-linecap="round"/>`);
    if (o.snow) out.push(snowflakes(t, W, H, { x: px, y: py, w: PANEL, h: PANEL }, captionBox, 10, { x: hole.x, y: hole.y, r: 34 }, chamfer));
  }

  // --- Paper panel (code + quiet zone) ------------------------------------
  const panelH = o.frame === 'none' ? H : PANEL;
  out.push(`<rect x="${px}" y="${py}" width="${PANEL}" height="${panelH}" rx="${f(Math.min(2 * M, 16))}" fill="${t.paper}"/>`);

  // --- Modules -----------------------------------------------------------
  const ox = px + QUIET * M; // top-left of module (0, 0)
  const oy = py + QUIET * M;
  const inEye = (x, y) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  const inAlign = new Uint8Array(n * n);
  for (const [cx, cy] of qr.alignmentCenters) {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) inAlign[(cy + dy) * n + cx + dx] = 1;
  }

  const emblem = o.emblem && o.emblem !== 'none' && EMBLEM_ART[o.emblem] ? o.emblem : null;
  const emblemModules = emblem ? emblemDiameter(n) : 0;
  const hiddenRadius = emblemModules / 2 + 0.5;
  const hidden = (x, y) => emblem && Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) < hiddenRadius;

  const drawn = (x, y) => qr.get(x, y) && !inEye(x, y) && !inAlign[y * n + x] && !hidden(x, y);

  let d = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!drawn(x, y)) continue;
      const mx = ox + x * M;
      const my = oy + y * M;
      if (o.modules === 'dots') {
        d += circlePath(mx + M / 2, my + M / 2, M * 0.45);
      } else if (o.modules === 'rounded') {
        d += circlePath(mx + M / 2, my + M / 2, M / 2);
        if (drawn(x + 1, y)) d += rectPath(mx + M / 2, my, M, M);
        if (drawn(x, y + 1)) d += rectPath(mx, my + M / 2, M, M);
      } else {
        d += rectPath(mx, my, M, M);
      }
    }
  }
  out.push(`<path fill="${t.ink}" d="${d}"/>`);

  // Finder patterns ("eyes") and alignment patterns, in the chosen style.
  const eyes = [[0, 0], [n - 7, 0], [0, n - 7]];
  for (const [ex, ey] of eyes) out.push(finder(o.eyes, ox + ex * M, oy + ey * M, M, 7, t.eye, t.eyeCenter));
  for (const [cx, cy] of qr.alignmentCenters) {
    if (emblem && Math.hypot(cx + 0.5 - n / 2, cy + 0.5 - n / 2) < hiddenRadius + 2.5) continue;
    out.push(finder(o.eyes, ox + (cx - 2) * M, oy + (cy - 2) * M, M, 5, t.ink, t.ink));
  }

  // --- Emblem --------------------------------------------------------------
  if (emblem) {
    const cx = ox + (n / 2) * M;
    const cy = oy + (n / 2) * M;
    const r = (emblemModules / 2 + 0.2) * M;
    out.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${t.paper}" stroke="${t.eye}" stroke-width="${f(M * 0.35)}"/>`);
    const s = r * 1.5;
    out.push(`<g transform="translate(${f(cx - s / 2)} ${f(cy - s / 2)}) scale(${f(s / 100)})">${EMBLEM_ART[emblem](t)}</g>`);
  }

  // --- Caption -------------------------------------------------------------
  if (captionBox) {
    const color = o.frame === 'none' ? t.eye : t.text;
    const base = o.frame === 'none' ? 34 : 42;
    const size = Math.min(base, captionBox.w / (Math.max(caption.length, 1) * 0.6));
    const baseline = captionBox.y + captionBox.h / 2 + size * 0.36;
    out.push(`<text x="${W / 2}" y="${f(baseline)}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="${f(size)}" fill="${color}">${escapeXml(caption)}</text>`);
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${-extraTop} ${W} ${H + extraTop}" width="${W}" height="${H + extraTop}">`
    + (defs.length ? `<defs>${defs.join('')}</defs>` : '')
    + out.join('')
    + '</svg>';
  return { svg, width: W, height: H + extraTop };
}

/** Diameter of the centre emblem in modules: about a quarter of the width, odd. */
function emblemDiameter(size) {
  return Math.max(7, Math.round(size * 0.25) | 1);
}

// --- Shapes ------------------------------------------------------------------

const f = (v) => Math.round(v * 100) / 100;

function rectPath(x, y, w, h) {
  return `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}z`;
}

/** A circle as a path; clockwise unless reverse is set (to cut holes). */
function circlePath(cx, cy, r, reverse = false) {
  const sweep = reverse ? 0 : 1;
  return `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 ${sweep} ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 ${sweep} ${f(-2 * r)} 0z`;
}

function roundedRect(x, y, w, h, r) {
  return `M${f(x + r)} ${f(y)}h${f(w - 2 * r)}a${f(r)} ${f(r)} 0 0 1 ${f(r)} ${f(r)}v${f(h - 2 * r)}`
    + `a${f(r)} ${f(r)} 0 0 1 ${f(-r)} ${f(r)}h${f(-(w - 2 * r))}a${f(r)} ${f(r)} 0 0 1 ${f(-r)} ${f(-r)}`
    + `v${f(-(h - 2 * r))}a${f(r)} ${f(r)} 0 0 1 ${f(r)} ${f(-r)}z`;
}

/** Gift tag outline, inset by d: cut top corners, rounded bottom corners. */
function tagPath(W, H, chamfer, d) {
  const k = d * 0.414; // tan(22.5°): keeps the inset parallel to the 45° cuts
  const r = Math.max(24 - d, 6);
  return `M${f(d)} ${f(chamfer + k)}L${f(chamfer + k)} ${f(d)}H${f(W - chamfer - k)}L${f(W - d)} ${f(chamfer + k)}`
    + `V${f(H - d - r)}Q${f(W - d)} ${f(H - d)} ${f(W - d - r)} ${f(H - d)}H${f(d + r)}Q${f(d)} ${f(H - d)} ${f(d)} ${f(H - d - r)}Z`;
}

/** The decorative border line, candy-striped for themes that want it. */
function frameStroke(t, defs, pathAt) {
  if (t.stripes) {
    defs.push('<pattern id="stripes" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
      + `<rect width="18" height="18" fill="#FFFFFF"/><rect width="9" height="18" fill="${t.trim}"/></pattern>`);
    return `<path d="${pathAt(10, 20)}" fill="none" stroke="url(#stripes)" stroke-width="12"/>`;
  }
  return `<path d="${pathAt(12, 18)}" fill="none" stroke="${t.trim}" stroke-width="3.5"/>`
    + `<path d="${pathAt(19, 12)}" fill="none" stroke="${t.trim2}" stroke-width="1.5" stroke-dasharray="6 5" opacity="0.8"/>`;
}

function finder(style, x, y, M, size, outer, center) {
  const S = size * M;
  const innerSize = size - 4; // 3 for finders, 1 for alignment patterns
  if (style === 'ornament') {
    const c = S / 2;
    const ring = circlePath(x + c, y + c, c) + circlePath(x + c, y + c, c - M, true);
    const ballR = (innerSize * M) / 2;
    let svg = `<path fill="${outer}" d="${ring}"/><circle cx="${f(x + c)}" cy="${f(y + c)}" r="${f(ballR)}" fill="${center}"/>`;
    if (innerSize > 1) {
      svg += `<ellipse cx="${f(x + c - ballR * 0.38)}" cy="${f(y + c - ballR * 0.42)}" rx="${f(ballR * 0.26)}" ry="${f(ballR * 0.16)}" transform="rotate(-35 ${f(x + c - ballR * 0.38)} ${f(y + c - ballR * 0.42)})" fill="#FFFFFF" opacity="0.55"/>`;
    }
    return svg;
  }
  if (style === 'rounded') {
    const r1 = M * (size === 7 ? 2.2 : 1.6);
    const r2 = M * (size === 7 ? 1.3 : 0.8);
    const ring = roundedRect(x, y, S, S, r1) + reverseRoundedRect(x + M, y + M, S - 2 * M, S - 2 * M, r2);
    const c = innerSize * M;
    return `<path fill="${outer}" d="${ring}"/><path fill="${center}" d="${roundedRect(x + 2 * M, y + 2 * M, c, c, Math.min(M * 0.9, c / 2))}"/>`;
  }
  const ring = rectPath(x, y, S, S) + `M${f(x + M)} ${f(y + M)}v${f(S - 2 * M)}h${f(S - 2 * M)}v${f(-(S - 2 * M))}z`;
  return `<path fill="${outer}" d="${ring}"/><path fill="${center}" d="${rectPath(x + 2 * M, y + 2 * M, innerSize * M, innerSize * M)}"/>`;
}

function reverseRoundedRect(x, y, w, h, r) {
  return `M${f(x + r)} ${f(y)}a${f(r)} ${f(r)} 0 0 0 ${f(-r)} ${f(r)}v${f(h - 2 * r)}a${f(r)} ${f(r)} 0 0 0 ${f(r)} ${f(r)}`
    + `h${f(w - 2 * r)}a${f(r)} ${f(r)} 0 0 0 ${f(r)} ${f(-r)}v${f(-(h - 2 * r))}a${f(r)} ${f(r)} 0 0 0 ${f(-r)} ${f(-r)}z`;
}

// --- Decorations -------------------------------------------------------------

/** Holly sprig tucked into a corner; sx/sy = ±1 mirror it into other corners. */
function holly(t, x, y, sx, sy) {
  return `<g transform="translate(${x} ${y}) scale(${sx} ${sy})">`
    + `<path d="${leafPath(28, 24, 64, 16)}" fill="${t.leaf}"/>`
    + `<path d="${leafPath(24, 28, 16, 64)}" fill="${t.leaf}"/>`
    + `<circle cx="27" cy="27" r="6" fill="${t.red}"/><circle cx="36" cy="31" r="5" fill="${t.red}"/><circle cx="31" cy="36" r="5" fill="${t.red}"/>`
    + '</g>';
}

/** A holly leaf from (x1,y1) to (x2,y2): three spiky scallops along each edge. */
function leafPath(x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  const w = 7;
  const pt = (along, side) => `${f(x1 + ux * along * len - uy * side * w)} ${f(y1 + uy * along * len + ux * side * w)}`;
  const stops = [0, 1 / 3, 2 / 3, 1];
  let d = `M${pt(0, 0)}`;
  for (let i = 1; i < stops.length; i++) { // out along one edge…
    d += `Q${pt((stops[i - 1] + stops[i]) / 2, 1.35)} ${pt(stops[i], i === 3 ? 0 : 0.55)}`;
  }
  for (let i = stops.length - 2; i >= 0; i--) { // …and back along the other
    d += `Q${pt((stops[i + 1] + stops[i]) / 2, -1.35)} ${pt(stops[i], i === 0 ? 0 : -0.55)}`;
  }
  return `${d}Z`;
}

function snowflakes(t, W, H, panel, captionBox, count, avoid = null, chamfer = 0) {
  const rand = mulberry32(1225);
  const flakes = [];
  const margin = 26;
  for (let tries = 0; flakes.length < count && tries < 2000; tries++) {
    const r = 6 + rand() * 8;
    const x = margin + rand() * (W - margin * 2);
    const y = margin + rand() * (H - margin * 2);
    const nearPanel = x > panel.x - r - 6 && x < panel.x + panel.w + r + 6 && y > panel.y - r - 6 && y < panel.y + panel.h + r + 6;
    const nearCaption = captionBox && x > captionBox.x - r && x < captionBox.x + captionBox.w + r && y > captionBox.y - r && y < captionBox.y + captionBox.h + r;
    const nearCorner = (x < 70 && y < 70) || (x > W - 70 && y > H - 70);
    const nearAvoid = avoid && Math.hypot(x - avoid.x, y - avoid.y) < avoid.r + r;
    const outsideTag = chamfer && (x + y < chamfer + 30 || (W - x) + y < chamfer + 30);
    const crowded = flakes.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + r + 8);
    if (!nearPanel && !nearCaption && !nearCorner && !nearAvoid && !outsideTag && !crowded) flakes.push({ x, y, r });
  }
  return `<g stroke="${t.flake}" stroke-linecap="round" fill="none" opacity="0.9">`
    + flakes.map(({ x, y, r }) => snowflakePath(x, y, r, Math.max(1.4, r / 6))).join('')
    + '</g>';
}

function snowflakePath(cx, cy, r, width) {
  let d = '';
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    const ex = cx + Math.cos(a) * r;
    const ey = cy + Math.sin(a) * r;
    d += `M${f(cx)} ${f(cy)}L${f(ex)} ${f(ey)}`;
    const bx = cx + Math.cos(a) * r * 0.55;
    const by = cy + Math.sin(a) * r * 0.55;
    for (const side of [-1, 1]) {
      const b = a + side * 0.75;
      d += `M${f(bx)} ${f(by)}L${f(bx + Math.cos(b) * r * 0.35)} ${f(by + Math.sin(b) * r * 0.35)}`;
    }
  }
  return `<path d="${d}" stroke-width="${f(width)}"/>`;
}

function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

// --- Emblem art, each drawn in a 100×100 box ----------------------------------

function starPath(cx, cy, outer, inner, points = 5) {
  let d = '';
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    d += `${i === 0 ? 'M' : 'L'}${f(cx + Math.cos(a) * r)} ${f(cy + Math.sin(a) * r)}`;
  }
  return `${d}Z`;
}

/** Small stand-alone SVG of an emblem, for buttons in the UI. */
export function emblemIcon(name, themeName) {
  const art = EMBLEM_ART[name];
  return art ? `<svg viewBox="0 0 100 100" aria-hidden="true">${art(THEMES[themeName] ?? THEMES.classic)}</svg>` : '';
}

const EMBLEM_ART = {
  tree: (t) => `<path d="M50 12L70 38H60L78 62H66L86 86H14L34 62H22L40 38H30Z" fill="${t.green}"/>`
    + '<rect x="44" y="86" width="12" height="9" rx="2" fill="#7A4A21"/>'
    + `<path d="${starPath(50, 13, 11, 4.6)}" fill="${t.gold}"/>`
    + `<circle cx="43" cy="47" r="4" fill="${t.red}"/><circle cx="58" cy="55" r="4" fill="${t.gold}"/>`
    + `<circle cx="36" cy="74" r="4.2" fill="${t.gold}"/><circle cx="63" cy="77" r="4.2" fill="${t.red}"/><circle cx="50" cy="68" r="3.6" fill="${t.red}"/>`,
  star: (t) => `<path d="${starPath(50, 54, 45, 19)}" fill="${t.gold}" stroke="#A87F12" stroke-width="3" stroke-linejoin="round"/>`
    + `<path d="${starPath(50, 54, 16, 7)}" fill="#FFF3C4" opacity="0.8"/>`,
  gift: (t) => `<rect x="16" y="46" width="68" height="42" rx="4" fill="${t.red}"/>`
    + `<rect x="11" y="34" width="78" height="15" rx="3" fill="${t.red}" stroke="#7d0d16" stroke-width="2"/>`
    + `<rect x="44" y="34" width="12" height="54" fill="${t.gold}"/>`
    + `<path d="M50 34C40 14 20 16 26 28C29 33 40 34 50 34Z" fill="${t.gold}" stroke="#A87F12" stroke-width="2"/>`
    + `<path d="M50 34C60 14 80 16 74 28C71 33 60 34 50 34Z" fill="${t.gold}" stroke="#A87F12" stroke-width="2"/>`
    + '<circle cx="50" cy="32" r="5" fill="#A87F12"/>',
  snowflake: (t) => `<g stroke="${t.eye}" stroke-width="6" stroke-linecap="round" fill="none">`
    + [0, 60, 120, 180, 240, 300].map((a) => `<g transform="rotate(${a} 50 50)"><path d="M50 50V8M50 24L39 14M50 24L61 14M50 37L41 30M50 37L59 30"/></g>`).join('')
    + '</g>',
  hat: (t) => `<path d="M20 72C22 44 40 18 66 14C78 12 87 20 88 34L81 35C80 29 75 26 70 29C60 38 64 56 80 72Z" fill="${t.red}"/>`
    + '<circle cx="84" cy="41" r="9" fill="#FFFFFF" stroke="#D9D9D9" stroke-width="2"/>'
    + '<rect x="12" y="68" width="76" height="18" rx="9" fill="#FFFFFF" stroke="#D9D9D9" stroke-width="2"/>',
};

function escapeXml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
}
