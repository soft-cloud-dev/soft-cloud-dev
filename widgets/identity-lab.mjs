/**
 * widgets/identity-lab.mjs
 * SoftCloud Geometric Identity Laboratory (v1.0.0-rc.4).
 * Self-hosted MyST anywidget operating exclusively via DOM constructors and
 * SVG namespace elements (pure DOM nodes, no external network dependencies).
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const MODES = ['construction', 'composition', 'pattern', 'palette', 'motion', 'optics'];
const THEMES = ['light', 'dark', 'mono-light', 'mono-dark'];
const FAMILIES = ['pinwheel', 'asterisk', 'triskelion', 'path', 'junction', 'cross'];
const OPTICAL_SIZES = [16, 24, 32, 48, 64, 128, 256];

const MOTION_VECTORS = {
  pinwheel: [[-45, 25, -90], [30, -10, 0]],
  asterisk: [[-110, 100, 0], [110, -90, 0]],
  triskelion: [[-35, 40, -120], [30, -25, 120]],
  path: [[-150, -40, 0], [140, 40, 0]],
  junction: [[90, 0, 0], [-90, -60, 0]],
  cross: [[-125, -95, 0], [125, 95, 0]],
};

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (k === 'textContent') node.textContent = String(v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const ch of children) {
    if (ch === null || ch === undefined) continue;
    node.append(typeof ch === 'string' ? document.createTextNode(ch) : ch);
  }
  return node;
}

function svgEl(tag, attrs = {}, children = []) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null) continue;
    node.setAttribute(k, String(v));
  }
  for (const ch of children) {
    if (ch === null || ch === undefined) continue;
    node.append(typeof ch === 'string' ? document.createTextNode(ch) : ch);
  }
  return node;
}

function fmt(v) {
  if (Math.abs(v) <= 0.0000005) return '0';
  return Number(v.toFixed(6)).toString();
}

function parsePoints(str) {
  return str.trim().split(/\s+/).map((pair) => {
    const [x, y] = pair.split(',').map(Number);
    return [x, y];
  });
}

function pointStr(pts) {
  return pts.map(([x, y]) => `${fmt(x)},${fmt(y)}`).join(' ');
}

function clipHalfPlane(poly, dir, side) {
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
  const dist = (p) => side * cross(dir, [p[0] - 256, p[1] - 256]);
  const res = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const dp = dist(p);
    const dq = dist(q);
    const ip = dp >= -1e-8;
    const iq = dq >= -1e-8;
    if (ip) res.push(p);
    if (ip !== iq) {
      const t = dp / (dp - dq);
      res.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
  }
  return res;
}

function sectorPoints(family, rawPoints, canon, grammar) {
  const axis = grammar.families[family].axis;
  const half = 180 / canon.symbols[family].symmetryOrder;
  const vec = (deg) => {
    const rad = (deg * Math.PI) / 180;
    return [Math.cos(rad), Math.sin(rad)];
  };
  return clipHalfPlane(clipHalfPlane(rawPoints, vec(axis - half), 1), vec(axis + half), -1);
}

function mixHex(surfaceHex, targetHex, ratio) {
  const parse = (h) => [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
  const s = parse(surfaceHex);
  const b = parse(targetHex);
  const hex = (n) => Math.round(n).toString(16).padStart(2, '0').toUpperCase();
  return '#' + [0, 1, 2].map((i) => hex(s[i] * (1 - ratio) + b[i] * ratio)).join('');
}

function relLuminance(hexColor) {
  const clean = hexColor.replace('#', '');
  const vals = [0, 2, 4].map((idx) => {
    const s = parseInt(clean.slice(idx, idx + 2), 16) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * vals[0] + 0.7152 * vals[1] + 0.0722 * vals[2];
}

function contrastRatio(hex1, hex2) {
  const l1 = relLuminance(hex1);
  const l2 = relLuminance(hex2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function resolvePalette(family, theme, useHc, tokens, grammar, typography) {
  const mode = theme.endsWith('dark') ? 'dark' : 'light';
  const surface = typography.text[mode].surface;
  if (theme.startsWith('mono')) {
    const accent = mode === 'dark' ? '#FFFFFF' : '#0B0F19';
    const base = mixHex(surface, accent, 0.38);
    return {
      mode,
      surface,
      base,
      accent,
      baseOpacity: 0.38,
      quiet: mixHex(surface, accent, grammar.toneMix.quiet),
      structure: mixHex(surface, accent, grammar.toneMix.structure),
      layer: mixHex(surface, accent, grammar.toneMix.layer),
    };
  }
  const sourcePair = useHc && tokens[family].hc ? tokens[family].hc[mode] : tokens[family][mode];
  return {
    mode,
    surface,
    base: sourcePair.base,
    accent: sourcePair.cutter,
    baseOpacity: 1,
    quiet: mixHex(surface, sourcePair.base, grammar.toneMix.quiet),
    structure: mixHex(surface, sourcePair.base, grammar.toneMix.structure),
    layer: mixHex(surface, sourcePair.base, grammar.toneMix.layer),
  };
}

function standaloneStroke(size, canon) {
  for (const [maxSize, stroke] of canon.channel.standaloneSteps) {
    if (size <= maxSize) return stroke;
  }
  return canon.channel.defaultMaskStroke;
}

function buildPrimitiveNode(family, kind, fill, canon, grammar) {
  const sym = canon.symbols[family];
  const base = sym.base;
  const cutter = sym.cutter;

  if (kind === 'branch') {
    if (cutter.type === 'rotational-path') {
      return svgEl('path', { d: cutter.bladePath, fill });
    }
    const clipped = sectorPoints(family, parsePoints(cutter.points), canon, grammar);
    return svgEl('polygon', { points: pointStr(clipped), fill });
  }

  const isContour = kind === 'contour';
  const ink = isContour ? 'none' : fill;
  const strokeAttrs = isContour
    ? { stroke: fill, 'stroke-width': '8', 'stroke-linejoin': 'round' }
    : {};

  if (base.type === 'circle') {
    if (kind === 'facet') {
      const half = 180 / sym.symmetryOrder;
      const axis = grammar.families[family].axis;
      const r = base.r;
      const rad1 = ((axis - half) * Math.PI) / 180;
      const rad2 = ((axis + half) * Math.PI) / 180;
      const d = `M 256 256 L ${fmt(256 + r * Math.cos(rad1))} ${fmt(256 + r * Math.sin(rad1))} A ${r} ${r} 0 0 1 ${fmt(256 + r * Math.cos(rad2))} ${fmt(256 + r * Math.sin(rad2))} Z`;
      return svgEl('path', { d, fill: ink });
    }
    return svgEl('circle', { cx: base.cx, cy: base.cy, r: base.r, fill: ink, ...strokeAttrs });
  }

  if (kind === 'facet') {
    const clipped = sectorPoints(family, parsePoints(base.points), canon, grammar);
    return svgEl('polygon', { points: pointStr(clipped), fill: ink });
  }
  return svgEl('polygon', { points: base.points, fill: ink, ...strokeAttrs });
}

function atTransform(family, kind, fill, x, y, size, rot, canon, grammar) {
  const inner = buildPrimitiveNode(family, kind, fill, canon, grammar);
  const t = `translate(${fmt(x)} ${fmt(y)}) rotate(${fmt(rot)}) scale(${fmt(size / 512)}) translate(-256 -256)`;
  return svgEl('g', { transform: t }, [inner]);
}

function buildCanonicalMarkSvg(family, theme, useHc, size, maskId, canon, pal, animated = false) {
  const sym = canon.symbols[family];
  const stroke = Math.max(canon.channel.defaultMaskStroke, 1024 / size);
  const defs = svgEl('defs');
  const mask = svgEl('mask', {
    id: maskId,
    maskUnits: 'userSpaceOnUse',
    'mask-type': 'luminance',
    x: '0',
    y: '0',
    width: '512',
    height: '512',
  });
  mask.append(svgEl('rect', { width: '512', height: '512', fill: '#FFFFFF' }));

  const cutterGroup = svgEl('g', { class: 'sc-lab-mark-action' });
  const maskCutterGroup = svgEl('g', { class: 'sc-lab-mark-action' });

  if (sym.cutter.type === 'rotational-path') {
    for (const rot of sym.cutter.rotations) {
      const tr = rot ? `rotate(${rot} 256 256)` : undefined;
      maskCutterGroup.append(
        svgEl('path', {
          d: sym.cutter.bladePath,
          transform: tr,
          fill: '#000000',
          stroke: '#000000',
          'stroke-width': fmt(stroke),
          'stroke-linejoin': 'round',
        })
      );
      cutterGroup.append(svgEl('path', { d: sym.cutter.bladePath, transform: tr, fill: pal.accent }));
    }
  } else {
    maskCutterGroup.append(
      svgEl('polygon', {
        points: sym.cutter.points,
        fill: '#000000',
        stroke: '#000000',
        'stroke-width': fmt(stroke),
        'stroke-linejoin': 'miter',
      })
    );
    cutterGroup.append(svgEl('polygon', { points: sym.cutter.points, fill: pal.accent }));
  }
  mask.append(maskCutterGroup);
  defs.append(mask);

  const baseEl =
    sym.base.type === 'circle'
      ? svgEl('circle', {
          cx: sym.base.cx,
          cy: sym.base.cy,
          r: sym.base.r,
          fill: pal.base,
          'fill-opacity': pal.baseOpacity,
          mask: `url(#${maskId})`,
        })
      : svgEl('polygon', {
          points: sym.base.points,
          fill: pal.base,
          'fill-opacity': pal.baseOpacity,
          mask: `url(#${maskId})`,
        });

  const svg = svgEl(
    'svg',
    {
      xmlns: SVG_NS,
      viewBox: '0 0 512 512',
      width: size,
      height: size,
      role: 'img',
      'aria-label': `${family} canonical mark (${theme}${useHc && family === 'junction' ? ' HC' : ''}) at ${size}px`,
      'shape-rendering': 'geometricPrecision',
      class: animated ? `sc-lab-mark sc-lab-mark--animated sc-lab-mark--${family}` : 'sc-lab-mark',
    },
    [defs, baseEl, cutterGroup]
  );

  if (animated) {
    svg.style.setProperty('--mark-turn', `${sym.hoverRotationDeg}deg`);
  }
  return svg;
}

async function loadIdentitySpec() {
  const candidates = [];
  if (typeof window !== 'undefined' && typeof window.__SC_ROOT_BASE_URL__ === 'string') {
    const clean = window.__SC_ROOT_BASE_URL__.replace(/\/+$/, '');
    candidates.push(`${clean}/static/identity/rc.4/`);
  }
  try {
    let raw = new URL('../', import.meta.url).pathname.replace(/\/+$/, '');
    raw = raw.replace(/\/(?:en|pl|de|es|fr)$/, '');
    candidates.push(`${raw}/static/identity/rc.4/`);
  } catch {
    // ignore
  }
  candidates.push('/static/identity/rc.4/');

  for (const base of candidates) {
    try {
      const files = ['canonical-geometry.json', 'grammar.json', 'tokens.json', 'typography.json', 'brand-map.json'];
      const resps = await Promise.all(files.map((f) => fetch(base + f)));
      if (resps.every((r) => r.ok)) {
        const [canon, grammar, tokens, typography, brandMap] = await Promise.all(resps.map((r) => r.json()));
        return { baseUrl: base, canon, grammar, tokens, typography, brandMap };
      }
    } catch {
      // try next base
    }
  }
  throw new Error('Unable to load SoftCloud identity rc.4 specification JSON assets.');
}

function serializeSvg(svgNode) {
  return new XMLSerializer().serializeToString(svgNode);
}

const LAB_STYLES = `
.sc-id-lab {
  font-family: var(--sc-id-font-sans, 'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif);
  border: 1px solid var(--sc-lab-border, #ced4dd);
  border-radius: 12px;
  padding: 1.25rem;
  background: var(--sc-lab-surface, #ffffff);
  color: var(--sc-lab-ink, #090a0d);
  display: grid;
  gap: 1rem;
  margin-block: 1.25rem;
}
:host { display: block; max-width: 100%; }
.sc-id-lab__header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--sc-lab-border, #ced4dd);
}
.sc-id-lab__title-wrap { display: grid; gap: 0.25rem; }
.sc-id-lab__eyebrow {
  font: 600 0.72rem/1.3 var(--sc-id-font-mono, 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--sc-lab-muted, #40444e);
}
.sc-id-lab__title { margin: 0; font-size: 1.15rem; font-weight: 700; }
.sc-id-lab__status {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.25rem 0.65rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 600;
}
.sc-id-lab__status[data-kind="canonical"] {
  background: var(--sc-lab-canon-bg, #e8f3ec);
  color: var(--sc-lab-canon-fg, #14523e);
  border: 1px solid var(--sc-lab-canon-border, #b8dec6);
}
.sc-id-lab__status[data-kind="experimental"] {
  background: var(--sc-lab-exp-bg, #fef3c7);
  color: var(--sc-lab-exp-fg, #78350f);
  border: 1px solid var(--sc-lab-exp-border, #fcd34d);
}
.sc-id-lab__tabs, .sc-id-lab__pills {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.sc-id-lab button {
  font: 600 0.8rem/1.3 inherit;
  padding: 0.42rem 0.78rem;
  min-height: 34px;
  border-radius: 6px;
  border: 1px solid var(--sc-lab-border, #ced4dd);
  background: var(--sc-lab-panel, #f8f9fb);
  color: var(--sc-lab-ink, #090a0d);
  cursor: pointer;
  transition: background-color 0.12s ease, border-color 0.12s ease;
}
.sc-id-lab button:hover:not([aria-pressed="true"]):not([aria-selected="true"]) {
  background: var(--sc-lab-hover, #e9eef5);
}
.sc-id-lab button[aria-pressed="true"],
.sc-id-lab button[aria-selected="true"] {
  background: #be0015;
  color: #ffffff;
  border-color: #be0015;
}
.sc-id-lab button[aria-pressed="true"]:hover,
.sc-id-lab button[aria-selected="true"]:hover {
  background: #a40014;
  border-color: #a40014;
}
.sc-id-lab button:focus-visible,
.sc-id-lab input:focus-visible,
.sc-id-lab select:focus-visible {
  outline: 2px solid var(--sc-lab-focus, #2a5db4);
  outline-offset: 2px;
}
.sc-id-lab__toolbar {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
  gap: 0.75rem;
}
.sc-id-lab__group { display: grid; gap: 0.35rem; align-content: start; }
.sc-id-lab__label {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--sc-lab-muted, #40444e);
}
.sc-id-lab__workspace {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  gap: 1rem;
  align-items: start;
}
@media (max-width: 820px) {
  .sc-id-lab__workspace { grid-template-columns: minmax(0, 1fr); }
}
.sc-id-lab__stage {
  border: 1px solid var(--sc-lab-border, #ced4dd);
  border-radius: 10px;
  padding: 1.25rem;
  display: grid;
  place-items: center;
  min-height: 300px;
  overflow: hidden;
}
.sc-id-lab__stage svg { max-width: 100%; height: auto; display: block; }
.sc-id-lab__controls {
  display: grid;
  gap: 0.75rem;
  padding: 1rem;
  border: 1px solid var(--sc-lab-border, #ced4dd);
  border-radius: 10px;
  background: var(--sc-lab-panel, #f8f9fb);
}
.sc-id-lab__field { display: grid; gap: 0.3rem; font-size: 0.82rem; }
.sc-id-lab__field-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
}
.sc-id-lab__check-row {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  font-size: 0.84rem;
  line-height: 1.4;
  cursor: pointer;
}
.sc-id-lab__check-row input[type="checkbox"] {
  flex: none;
  width: 1rem;
  height: 1rem;
  margin: 0.15rem 0 0;
  accent-color: #be0015;
  cursor: pointer;
}
.sc-id-lab select {
  font: 500 0.82rem/1.3 inherit;
  padding: 0.35rem 0.6rem;
  border: 1px solid var(--sc-lab-border, #ced4dd);
  border-radius: 6px;
  background: var(--sc-lab-surface, #ffffff);
  color: var(--sc-lab-ink, #090a0d);
  max-width: 100%;
}
.sc-id-lab input[type="range"] {
  accent-color: #be0015;
  max-width: 100%;
  cursor: pointer;
}
.sc-id-lab__metrics {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(10.5rem, 1fr));
  gap: 0.5rem;
  font: 500 0.78rem/1.4 var(--sc-id-font-mono, 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace);
}
.sc-id-lab__metric {
  padding: 0.5rem 0.65rem;
  border: 1px solid var(--sc-lab-border, #ced4dd);
  border-radius: 6px;
  background: var(--sc-lab-surface, #ffffff);
  overflow-wrap: anywhere;
}
.sc-id-lab__optics-grid {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 1.25rem;
  justify-content: center;
}
.sc-id-lab__optics-cell {
  display: grid;
  justify-items: center;
  gap: 0.35rem;
  font: 500 0.72rem/1.3 var(--sc-id-font-mono, 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace);
}
.sc-id-lab__export {
  display: grid;
  gap: 0.65rem;
  border-top: 1px solid var(--sc-lab-border, #ced4dd);
  padding-top: 0.9rem;
}
.sc-id-lab__export-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 0.75rem;
}
.sc-id-lab__code {
  margin: 0;
  padding: 0.8rem 0.9rem;
  max-height: 180px;
  overflow: auto;
  border-radius: 8px;
  border: 1px solid var(--sc-lab-border, #ced4dd);
  background: var(--sc-lab-panel, #f8f9fb);
  color: var(--sc-lab-ink, #090a0d);
  font: 400 0.75rem/1.5 var(--sc-id-font-mono, 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.sc-id-lab__note {
  margin: 0;
  font-size: 0.8rem;
  line-height: 1.45;
  color: var(--sc-lab-muted, #40444e);
}
@media (prefers-reduced-motion: no-preference) {
  .sc-lab-mark--animated .sc-lab-mark-action {
    transform-box: view-box;
    transform-origin: 256px 256px;
  }
  .sc-lab-mark--animated:hover .sc-lab-mark-action,
  .sc-lab-mark--animated[data-hover-play="true"] .sc-lab-mark-action {
    animation: sc-lab-symmetry-step 520ms cubic-bezier(0.22, 1, 0.36, 1) 1;
  }
  @keyframes sc-lab-symmetry-step {
    to { transform: rotate(var(--mark-turn, 90deg)); }
  }
  .sc-lab-motion-stage[data-playing="true"] .part-a {
    animation: sc-lab-motion-a 900ms cubic-bezier(0.22, 1, 0.36, 1) 1 backwards;
  }
  .sc-lab-motion-stage[data-playing="true"] .part-b {
    animation: sc-lab-motion-b 900ms cubic-bezier(0.22, 1, 0.36, 1) 1 backwards;
  }
  @keyframes sc-lab-motion-a {
    from { opacity: 0.3; transform: translate(var(--ax, 0px), var(--ay, 0px)) rotate(var(--ar, 0deg)); }
    to { opacity: 1; transform: translate(0px, 0px) rotate(0deg); }
  }
  @keyframes sc-lab-motion-b {
    from { opacity: 0.3; transform: translate(var(--bx, 0px), var(--by, 0px)) rotate(var(--br, 0deg)); }
    to { opacity: 1; transform: translate(0px, 0px) rotate(0deg); }
  }
}
.sc-lab-motion-stage .part-a, .sc-lab-motion-stage .part-b {
  transform-box: fill-box;
  transform-origin: center;
}
`;

export default {
  async render({ model, el: host }) {
    const initialMode = MODES.includes(model.get('mode')) ? model.get('mode') : 'construction';
    const showTabs = model.get('mode') === 'full' || !model.get('mode');
    const state = {
      mode: initialMode,
      family: FAMILIES.includes(model.get('initialFamily')) ? model.get('initialFamily') : 'asterisk',
      theme: THEMES.includes(model.get('initialTheme')) ? model.get('initialTheme') : 'light',
      useHc: false,
      showGrid: true,
      showSector: true,
      showCutter: true,
      showQuietZone: true,
      // Composition controls
      compLayers: [
        { kind: 'field', role: 'structure', scale: 1.0, rot: 0, dx: 0, dy: 0 },
        { kind: 'facet', role: 'base', scale: 0.9, rot: 0, dx: 0, dy: 0 },
        { kind: 'branch', role: 'accent', scale: 0.85, rot: 45, dx: 24, dy: -16 },
      ],
      // Pattern controls
      patternPreset: 'architecture',
      patternScale: 1.0,
      patternDensity: 3,
      patternRotation: 0,
      patternArrangement: 'staggered',
      // Export
      exportKind: 'svg',
      copyFeedback: '',
    };

    const styleNode = el('style', { textContent: LAB_STYLES });
    const root = el('section', {
      className: 'sc-id-lab',
      'aria-label': 'SoftCloud Geometric Identity Laboratory',
    });
    const loading = el('p', { className: 'sc-id-lab__note', textContent: 'Loading rc.4 identity specification…' });
    root.append(loading);
    host.append(styleNode, root);

    let spec;
    try {
      spec = await loadIdentitySpec();
    } catch (err) {
      loading.textContent = err?.message || 'Failed to load identity specification.';
      return;
    }

    const { canon, grammar, tokens, typography, brandMap } = spec;
    const uidBytes = new Uint8Array(4);
    globalThis.crypto.getRandomValues(uidBytes);
    const uid = Array.from(uidBytes, (b) => b.toString(16).padStart(2, '0')).join('');
    let currentArtifactSvg = null;
    let currentParams = {};

    function isExperimentalMode() {
      return state.mode === 'composition' || state.mode === 'pattern';
    }

    function updateDarkThemeVars() {
      const darkRoot = document.documentElement.classList.contains('dark') ||
        document.documentElement.classList.contains('wa-dark') ||
        document.documentElement.getAttribute('data-theme') === 'dark';
      root.style.setProperty('--sc-lab-surface', darkRoot ? '#0b0f19' : '#ffffff');
      root.style.setProperty('--sc-lab-panel', darkRoot ? '#121b29' : '#f8f9fb');
      root.style.setProperty('--sc-lab-hover', darkRoot ? '#1c283b' : '#e9eef5');
      root.style.setProperty('--sc-lab-border', darkRoot ? '#334256' : '#ced4dd');
      root.style.setProperty('--sc-lab-ink', darkRoot ? '#f7f9ff' : '#090a0d');
      root.style.setProperty('--sc-lab-muted', darkRoot ? '#bdcadd' : '#40444e');
      root.style.setProperty('--sc-lab-focus', darkRoot ? '#91cdff' : '#2a5db4');
      root.style.setProperty('--sc-lab-canon-bg', darkRoot ? '#133022' : '#e8f3ec');
      root.style.setProperty('--sc-lab-canon-fg', darkRoot ? '#a7f3d0' : '#14523e');
      root.style.setProperty('--sc-lab-canon-border', darkRoot ? '#1f7055' : '#b8dec6');
      root.style.setProperty('--sc-lab-exp-bg', darkRoot ? '#422006' : '#fef3c7');
      root.style.setProperty('--sc-lab-exp-fg', darkRoot ? '#fde68a' : '#78350f');
      root.style.setProperty('--sc-lab-exp-border', darkRoot ? '#92400e' : '#fcd34d');
    }

    function buildConstructionSvg(pal) {
      const svg = buildCanonicalMarkSvg(
        state.family,
        state.theme,
        state.useHc,
        512,
        `sc-lab-mask-${uid}`,
        canon,
        pal,
        false
      );
      svg.setAttribute('width', '340');
      svg.setAttribute('height', '340');

      if (!state.showCutter) {
        const action = svg.querySelector('.sc-lab-mark-action');
        if (action) action.setAttribute('opacity', '0.12');
      }

      if (state.showGrid) {
        const strokeCol = pal.mode === 'dark' ? '#A3ADBF' : '#4B5565';
        const overlay = svgEl('g', {
          fill: 'none',
          stroke: strokeCol,
          'stroke-width': '1.5',
          opacity: '0.65',
          'pointer-events': 'none',
        });
        overlay.append(
          svgEl('rect', { x: 36, y: 36, width: 440, height: 440, 'stroke-dasharray': '6 6' }),
          svgEl('circle', { cx: 256, cy: 256, r: 220, 'stroke-dasharray': '4 8' }),
          svgEl('path', { d: 'M 36 256 H 476 M 256 36 V 476', opacity: '0.55' }),
          svgEl('circle', { cx: 256, cy: 256, r: 4, fill: strokeCol })
        );
        svg.append(overlay);
      }

      if (state.showSector) {
        const sym = canon.symbols[state.family];
        const axis = grammar.families[state.family].axis;
        const step = 360 / sym.symmetryOrder;
        const ray = (deg) => {
          const rad = (deg * Math.PI) / 180;
          return `${fmt(256 + 220 * Math.cos(rad))} ${fmt(256 + 220 * Math.sin(rad))}`;
        };
        const sectorStroke = pal.mode === 'dark' ? '#FFB84D' : '#C90018';
        svg.append(
          svgEl('path', {
            d: `M ${ray(axis - step / 2)} L 256 256 L ${ray(axis + step / 2)}`,
            fill: 'none',
            stroke: sectorStroke,
            'stroke-width': '2.5',
            'stroke-dasharray': '8 5',
            'pointer-events': 'none',
          })
        );
      }

      return svg;
    }

    function buildCompositionSvg(pal) {
      const svg = svgEl('svg', {
        xmlns: SVG_NS,
        viewBox: '0 0 512 512',
        width: '340',
        height: '340',
        role: 'img',
        'aria-label': `Experimental derivative composition based on ${state.family} primitives`,
        'shape-rendering': 'geometricPrecision',
      });
      svg.append(svgEl('rect', { width: '512', height: '512', fill: pal.surface }));
      for (const layer of state.compLayers) {
        const fill = pal[layer.role] || pal.base;
        svg.append(
          atTransform(
            state.family,
            layer.kind,
            fill,
            256 + layer.dx,
            256 + layer.dy,
            512 * layer.scale,
            layer.rot,
            canon,
            grammar
          )
        );
      }
      return svg;
    }

    function buildPatternSvg(pal) {
      const w = 720;
      const h = 405;
      const svg = svgEl('svg', {
        xmlns: SVG_NS,
        viewBox: `0 0 ${w} ${h}`,
        width: '480',
        height: '270',
        role: 'img',
        'aria-label': `Experimental pattern study (${state.family} / ${state.patternArrangement})`,
        'shape-rendering': 'geometricPrecision',
      });
      svg.append(svgEl('rect', { width: w, height: h, fill: pal.surface }));
      const step = canon.symbols[state.family].hoverRotationDeg;
      const cols = state.patternDensity + 2;
      const rows = Math.max(2, Math.round((cols * h) / w));
      const dx = w / cols;
      const dy = h / rows;
      const tileSize = Math.min(dx, dy) * 0.9 * state.patternScale;

      for (let r = 0; r <= rows; r++) {
        for (let c = 0; c <= cols; c++) {
          const offset = state.patternArrangement === 'staggered' && r % 2 === 1 ? dx * 0.5 : 0;
          const x = c * dx + offset;
          const y = r * dy;
          const rot = state.patternRotation + ((r + c) % canon.symbols[state.family].symmetryOrder) * step;
          if (state.patternPreset === 'lattice') {
            svg.append(atTransform(state.family, 'contour', pal.structure, x, y, tileSize * 1.15, rot, canon, grammar));
            if ((r + c) % 3 === 0) {
              svg.append(atTransform(state.family, 'facet', pal.quiet, x, y, tileSize * 0.8, rot, canon, grammar));
            }
          } else if (state.patternPreset === 'rhythm') {
            svg.append(atTransform(state.family, 'field', pal.quiet, x, y, tileSize, 0, canon, grammar));
            svg.append(atTransform(state.family, 'facet', (r + c) % 2 ? pal.layer : pal.base, x - 8, y - 4, tileSize * 0.85, rot, canon, grammar));
            if ((r * 2 + c) % 3 === 0) {
              svg.append(atTransform(state.family, 'branch', pal.accent, x + tileSize * 0.25, y + tileSize * 0.15, tileSize * 0.55, rot + step / 2, canon, grammar));
            }
          } else {
            svg.append(atTransform(state.family, 'field', pal.quiet, x, y, tileSize * 1.2, rot, canon, grammar));
            const inQuiet = x >= 220 && x <= 500 && y >= 90 && y <= 315;
            if (!inQuiet && (r + c) % 2 === 0) {
              svg.append(atTransform(state.family, 'branch', pal.accent, x, y, tileSize * 0.65, rot, canon, grammar));
            } else {
              svg.append(atTransform(state.family, 'contour', pal.structure, x, y, tileSize * 0.9, rot, canon, grammar));
            }
          }
        }
      }

      if (state.showQuietZone && state.patternPreset === 'architecture') {
        svg.append(
          svgEl('rect', {
            x: 220,
            y: 90,
            width: 280,
            height: 225,
            fill: 'none',
            stroke: pal.accent,
            'stroke-width': '2',
            'stroke-dasharray': '6 4',
          })
        );
      }
      return svg;
    }

    function buildMotionStage(pal) {
      const sym = canon.symbols[state.family];
      const [vA, vB] = MOTION_VECTORS[state.family];
      const svg = svgEl('svg', {
        xmlns: SVG_NS,
        viewBox: '0 0 720 480',
        width: '480',
        height: '320',
        role: 'img',
        'aria-label': `${state.family} decorative motion sequence`,
        'shape-rendering': 'geometricPrecision',
      });
      svg.append(svgEl('rect', { width: '720', height: '480', fill: pal.surface }));
      svg.append(atTransform(state.family, 'contour', pal.layer, 360, 240, 420, 0, canon, grammar));
      svg.append(atTransform(state.family, 'field', pal.quiet, 360, 240, 382, 0, canon, grammar));
      const partA = svgEl('g', { class: 'part-a' }, [
        atTransform(state.family, 'facet', pal.base, 235, 270, 400, 0, canon, grammar),
      ]);
      const partB = svgEl('g', { class: 'part-b' }, [
        atTransform(state.family, 'branch', pal.accent, 485, 205, 410, sym.hoverRotationDeg, canon, grammar),
      ]);
      partA.style.setProperty('--ax', `${vA[0]}px`);
      partA.style.setProperty('--ay', `${vA[1]}px`);
      partA.style.setProperty('--ar', `${vA[2]}deg`);
      partB.style.setProperty('--bx', `${vB[0]}px`);
      partB.style.setProperty('--by', `${vB[1]}px`);
      partB.style.setProperty('--br', `${vB[2]}deg`);
      svg.append(svgEl('g', { class: 'sc-lab-motion-stage', id: `play-${uid}` }, [partA, partB]));
      return svg;
    }

    function renderAll() {
      updateDarkThemeVars();
      root.replaceChildren();
      const pal = resolvePalette(state.family, state.theme, state.useHc, tokens, grammar, typography);
      const sym = canon.symbols[state.family];
      const famSpec = grammar.families[state.family];
      const experimental = isExperimentalMode();

      const header = el('div', { className: 'sc-id-lab__header' }, [
        el('div', { className: 'sc-id-lab__title-wrap' }, [
          el('span', { className: 'sc-id-lab__eyebrow', textContent: 'SOFTCLOUD IDENTITY LABORATORY / v1.0.0-rc.4' }),
          el('h3', { className: 'sc-id-lab__title', textContent: `${state.family.toUpperCase()} — ${famSpec.description}` }),
        ]),
        el('span', {
          className: 'sc-id-lab__status',
          'data-kind': experimental ? 'experimental' : 'canonical',
          textContent: experimental
            ? 'Experimental Derivative (Non-Canonical)'
            : state.family === 'pinwheel'
            ? 'Canonical Immutable (Corporate Hold)'
            : 'Canonical Immutable Asset',
        }),
      ]);
      root.append(header);

      if (showTabs) {
        const tabBar = el(
          'div',
          { className: 'sc-id-lab__tabs', role: 'tablist', 'aria-label': 'Laboratory modes' },
          MODES.map((m) =>
            el('button', {
              type: 'button',
              role: 'tab',
              'aria-selected': String(state.mode === m),
              'data-lab-mode': m,
              textContent: m.charAt(0).toUpperCase() + m.slice(1),
            })
          )
        );
        tabBar.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-lab-mode]');
          if (!btn) return;
          state.mode = btn.getAttribute('data-lab-mode');
          renderAll();
        });
        root.append(tabBar);
      }

      // Family & treatment toolbar
      const famPills = el(
        'div',
        { className: 'sc-id-lab__pills', role: 'group', 'aria-label': 'Mark family' },
        FAMILIES.map((f) =>
          el('button', {
            type: 'button',
            'aria-pressed': String(state.family === f),
            'data-lab-family': f,
            textContent: f,
          })
        )
      );
      famPills.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-lab-family]');
        if (!btn) return;
        state.family = btn.getAttribute('data-lab-family');
        if (state.family !== 'junction') state.useHc = false;
        renderAll();
      });

      const themePills = el(
        'div',
        { className: 'sc-id-lab__pills', role: 'group', 'aria-label': 'Approved treatment' },
        THEMES.map((t) =>
          el('button', {
            type: 'button',
            'aria-pressed': String(state.theme === t),
            'data-lab-theme': t,
            textContent: t,
          })
        )
      );
      if (state.family === 'junction' && !state.theme.startsWith('mono')) {
        themePills.append(
          el('button', {
            type: 'button',
            'aria-pressed': String(state.useHc),
            'data-lab-hc': 'toggle',
            textContent: 'HC pair',
          })
        );
      }
      themePills.addEventListener('click', (e) => {
        const hcBtn = e.target.closest('[data-lab-hc]');
        if (hcBtn) {
          state.useHc = !state.useHc;
          renderAll();
          return;
        }
        const btn = e.target.closest('[data-lab-theme]');
        if (!btn) return;
        state.theme = btn.getAttribute('data-lab-theme');
        if (state.theme.startsWith('mono')) state.useHc = false;
        renderAll();
      });

      root.append(
        el('div', { className: 'sc-id-lab__toolbar' }, [
          el('div', { className: 'sc-id-lab__group' }, [
            el('span', { className: 'sc-id-lab__label', textContent: 'Mark / Grammar Family' }),
            famPills,
          ]),
          el('div', { className: 'sc-id-lab__group' }, [
            el('span', { className: 'sc-id-lab__label', textContent: 'Approved Treatment Surface' }),
            themePills,
          ]),
        ])
      );

      // Workspace
      const stage = el('div', { className: 'sc-id-lab__stage' });
      stage.style.background = pal.surface;
      stage.style.color = pal.mode === 'dark' ? '#E8ECF4' : '#0B0F19';

      const controls = el('div', { className: 'sc-id-lab__controls' });

      if (state.mode === 'construction') {
        const svg = buildConstructionSvg(pal);
        currentArtifactSvg = buildCanonicalMarkSvg(
          state.family,
          state.theme,
          state.useHc,
          512,
          `sc-lab-export-${uid}`,
          canon,
          pal,
          false
        );
        currentParams = {
          version: '1.0.0-rc.4',
          classification: 'canonical-immutable',
          family: state.family,
          theme: state.theme,
          highContrast: state.useHc,
          viewBox: canon.viewBox,
          origin: canon.origin,
          safeArea: canon.safeArea,
          symmetryOrder: sym.symmetryOrder,
          hoverRotationDeg: sym.hoverRotationDeg,
          sectorAxisDeg: famSpec.axis,
          channelFormula: canon.channel.formula,
        };
        stage.append(svg);

        const mkCheckbox = (label, checked, onChange) => {
          const cb = el('input', { type: 'checkbox', checked });
          cb.addEventListener('change', () => onChange(cb.checked));
          return el('label', { className: 'sc-id-lab__check-row' }, [cb, el('span', { textContent: label })]);
        };
        controls.append(
          el('strong', { textContent: 'Construction Overlay' }),
          mkCheckbox('Safe area [36..476] & r=220 envelope', state.showGrid, (v) => {
            state.showGrid = v;
            renderAll();
          }),
          mkCheckbox(`Derived sector rays (axis ${famSpec.axis}°, ±${180 / sym.symmetryOrder}°)`, state.showSector, (v) => {
            state.showSector = v;
            renderAll();
          }),
          mkCheckbox('Show cutter channel', state.showCutter, (v) => {
            state.showCutter = v;
            renderAll();
          }),
          el('p', {
            className: 'sc-id-lab__note',
            textContent: `Base geometry type: ${sym.base.type}. Cutter type: ${sym.cutter.type}. Spatial cue: ${famSpec.cue}.`,
          }),
          el('pre', {
            className: 'sc-id-lab__code',
            textContent:
              sym.base.type === 'circle'
                ? `Base circle: cx=${sym.base.cx}, cy=${sym.base.cy}, r=${sym.base.r} (maxRadius=${canon.safeArea.maxRadius})\nBlade path: ${sym.cutter.bladePath}`
                : `Base vertices (${parsePoints(sym.base.points).length}): ${sym.base.points}\nMax radius from (256,256): ${Math.max(...parsePoints(sym.base.points).map(([x, y]) => Math.hypot(x - 256, y - 256))).toFixed(2)} / ${canon.safeArea.maxRadius}\nCutter vertices (${parsePoints(sym.cutter.points).length}): ${sym.cutter.points}`,
          })
        );
      } else if (state.mode === 'composition') {
        const svg = buildCompositionSvg(pal);
        currentArtifactSvg = svg;
        currentParams = {
          version: '1.0.0-rc.4',
          classification: 'experimental-derivative',
          family: state.family,
          theme: state.theme,
          layers: state.compLayers,
        };
        stage.append(svg);
        controls.append(el('strong', { textContent: 'Primitive Layer Composer (Experimental)' }));
        state.compLayers.forEach((layer, idx) => {
          const kindSel = el(
            'select',
            { 'aria-label': `Layer ${idx + 1} primitive` },
            grammar.primitives.map((k) => el('option', { value: k, selected: layer.kind === k, textContent: k }))
          );
          kindSel.addEventListener('change', () => {
            layer.kind = kindSel.value;
            renderAll();
          });
          const roleSel = el(
            'select',
            { 'aria-label': `Layer ${idx + 1} tone role` },
            ['base', 'accent', 'layer', 'structure', 'quiet'].map((r) =>
              el('option', { value: r, selected: layer.role === r, textContent: r })
            )
          );
          roleSel.addEventListener('change', () => {
            layer.role = roleSel.value;
            renderAll();
          });
          const rotInput = el('input', {
            type: 'range',
            min: '-180',
            max: '180',
            step: '15',
            value: String(layer.rot),
            'aria-label': `Layer ${idx + 1} rotation`,
          });
          rotInput.addEventListener('input', () => {
            layer.rot = Number(rotInput.value);
            renderAll();
          });
          controls.append(
            el('div', { className: 'sc-id-lab__field' }, [
              el('span', { className: 'sc-id-lab__label', textContent: `Layer ${idx + 1} (${layer.rot}°)` }),
              el('div', { className: 'sc-id-lab__field-row' }, [kindSel, roleSel, rotInput]),
            ])
          );
        });
      } else if (state.mode === 'pattern') {
        const svg = buildPatternSvg(pal);
        currentArtifactSvg = svg;
        currentParams = {
          version: '1.0.0-rc.4',
          classification: 'experimental-derivative',
          family: state.family,
          theme: state.theme,
          preset: state.patternPreset,
          arrangement: state.patternArrangement,
          scale: state.patternScale,
          density: state.patternDensity,
          rotation: state.patternRotation,
          quietZoneOverlay: state.showQuietZone,
        };
        stage.append(svg);

        const presetSel = el(
          'select',
          { 'aria-label': 'Pattern preset' },
          grammar.patterns.map((p) => el('option', { value: p, selected: state.patternPreset === p, textContent: p }))
        );
        presetSel.addEventListener('change', () => {
          state.patternPreset = presetSel.value;
          renderAll();
        });
        const arrSel = el(
          'select',
          { 'aria-label': 'Arrangement' },
          ['staggered', 'grid'].map((a) => el('option', { value: a, selected: state.patternArrangement === a, textContent: a }))
        );
        arrSel.addEventListener('change', () => {
          state.patternArrangement = arrSel.value;
          renderAll();
        });
        const scaleInp = el('input', { type: 'range', min: '0.6', max: '1.8', step: '0.1', value: String(state.patternScale) });
        scaleInp.addEventListener('input', () => {
          state.patternScale = Number(scaleInp.value);
          renderAll();
        });
        const densInp = el('input', { type: 'range', min: '1', max: '5', step: '1', value: String(state.patternDensity) });
        densInp.addEventListener('input', () => {
          state.patternDensity = Number(densInp.value);
          renderAll();
        });
        const rotInp = el('input', { type: 'range', min: '0', max: '360', step: '15', value: String(state.patternRotation) });
        rotInp.addEventListener('input', () => {
          state.patternRotation = Number(rotInp.value);
          renderAll();
        });

        controls.append(
          el('strong', { textContent: 'Pattern Generator Controls' }),
          el('div', { className: 'sc-id-lab__field-row' }, [presetSel, arrSel]),
          el('label', { className: 'sc-id-lab__field' }, [`Scale: ${state.patternScale.toFixed(1)}x`, scaleInp]),
          el('label', { className: 'sc-id-lab__field' }, [`Density: ${state.patternDensity}`, densInp]),
          el('label', { className: 'sc-id-lab__field' }, [`Rotation: ${state.patternRotation}°`, rotInp])
        );
      } else if (state.mode === 'palette') {
        const svg = buildCanonicalMarkSvg(state.family, state.theme, state.useHc, 512, `sc-lab-pal-${uid}`, canon, pal, false);
        svg.setAttribute('width', '260');
        svg.setAttribute('height', '260');
        currentArtifactSvg = svg;
        currentParams = {
          version: '1.0.0-rc.4',
          classification: 'canonical-immutable',
          family: state.family,
          theme: state.theme,
          highContrast: state.useHc,
          resolvedPalette: pal,
        };
        stage.append(svg);

        const baseCr = contrastRatio(pal.base, pal.surface);
        const accentCr = contrastRatio(pal.accent, pal.surface);
        const internalCr = contrastRatio(pal.base, pal.accent);

        controls.append(
          el('strong', { textContent: 'Chromatic Verification & Tone Mix' }),
          el('div', { className: 'sc-id-lab__metrics' }, [
            el('div', { className: 'sc-id-lab__metric', textContent: `surface: ${pal.surface}` }),
            el('div', { className: 'sc-id-lab__metric', textContent: `base: ${pal.base} (${baseCr.toFixed(2)}:1)` }),
            el('div', { className: 'sc-id-lab__metric', textContent: `cutter: ${pal.accent} (${accentCr.toFixed(2)}:1)` }),
            el('div', { className: 'sc-id-lab__metric', textContent: `internal: ${internalCr.toFixed(2)}:1` }),
            el('div', { className: 'sc-id-lab__metric', textContent: `quiet (8%): ${pal.quiet}` }),
            el('div', { className: 'sc-id-lab__metric', textContent: `structure (19%): ${pal.structure}` }),
            el('div', { className: 'sc-id-lab__metric', textContent: `layer (38%): ${pal.layer}` }),
          ]),
          el('p', {
            className: 'sc-id-lab__note',
            textContent: 'Approved mark surfaces are strictly #FFFFFF and #0B0F19. Quiet/structure/layer tones are decorative only.',
          })
        );
      } else if (state.mode === 'motion') {
        const motionSvg = buildMotionStage(pal);
        const hoverMark = buildCanonicalMarkSvg(state.family, state.theme, state.useHc, 96, `sc-lab-hover-${uid}`, canon, pal, true);
        currentArtifactSvg = motionSvg;
        currentParams = {
          version: '1.0.0-rc.4',
          classification: 'canonical-and-grammar-motion',
          family: state.family,
          markHover: { durationMs: 520, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', rotationDeg: sym.hoverRotationDeg },
          grammarMotion: { name: famSpec.motion, ...grammar.motion },
        };
        stage.append(motionSvg);

        const playBtn = el('button', { type: 'button', textContent: `Play ${famSpec.motion} (900ms)` });
        playBtn.addEventListener('click', () => {
          const target = motionSvg.querySelector('.sc-lab-motion-stage');
          target.removeAttribute('data-playing');
          void target.getBoundingClientRect();
          target.setAttribute('data-playing', 'true');
        });
        const hoverBtn = el('button', { type: 'button', textContent: `Trigger mark step (${sym.hoverRotationDeg}°)` });
        hoverBtn.addEventListener('click', () => {
          hoverMark.removeAttribute('data-hover-play');
          void hoverMark.getBoundingClientRect();
          hoverMark.setAttribute('data-hover-play', 'true');
        });

        controls.append(
          el('strong', { textContent: 'Motion Sequences & Parameters' }),
          el('div', { className: 'sc-id-lab__field-row' }, [playBtn, hoverBtn]),
          hoverMark,
          el('p', {
            className: 'sc-id-lab__note',
            textContent: `Decorative motion: ${famSpec.motion}, ${grammar.motion.durationMs}ms ${grammar.motion.easing}, 1 iteration, reduced-motion static. Canonical hover: 520ms, ${sym.hoverRotationDeg}° symmetry step.`,
          })
        );
      } else if (state.mode === 'optics') {
        const strip = el('div', { className: 'sc-id-lab__optics-grid' });
        OPTICAL_SIZES.forEach((sz, i) => {
          const mark = buildCanonicalMarkSvg(
            state.family,
            state.theme,
            state.useHc,
            sz,
            `sc-lab-opt-${uid}-${i}`,
            canon,
            pal,
            false
          );
          const stroke = standaloneStroke(sz, canon);
          const cssPx = ((stroke * sz) / 1024).toFixed(2);
          strip.append(
            el('div', { className: 'sc-id-lab__optics-cell' }, [
              mark,
              el('span', { textContent: `${sz}px` }),
              el('span', { textContent: `ch ${cssPx}px` }),
            ])
          );
        });
        stage.append(strip);
        currentArtifactSvg = buildCanonicalMarkSvg(state.family, state.theme, state.useHc, 64, `sc-lab-opt-exp-${uid}`, canon, pal, false);
        currentParams = {
          version: '1.0.0-rc.4',
          classification: 'canonical-immutable',
          family: state.family,
          theme: state.theme,
          minimumCssSize: canon.channel.minimumCssSize,
          formula: canon.channel.formula,
          sizes: OPTICAL_SIZES.map((sz) => ({
            sizePx: sz,
            standaloneMaskStroke: standaloneStroke(sz, canon),
            nominalChannelCssPx: Number(((standaloneStroke(sz, canon) * sz) / 1024).toFixed(3)),
          })),
        };
        controls.append(
          el('strong', { textContent: 'Optical Sizing & Channel Guard' }),
          el('p', {
            className: 'sc-id-lab__note',
            textContent: `React inline formula: ${canon.channel.formula}. Standalone breakpoints guarantee >= 1.00 CSS px transparent channel for all sizes >= 16px.`,
          })
        );
      }

      // Live metrics row
      const metrics = el('div', { className: 'sc-id-lab__metrics' }, [
        el('div', { className: 'sc-id-lab__metric', textContent: `symmetryOrder: ${sym.symmetryOrder}` }),
        el('div', { className: 'sc-id-lab__metric', textContent: `hoverRotation: ${sym.hoverRotationDeg}°` }),
        el('div', { className: 'sc-id-lab__metric', textContent: `sectorAxis: ${famSpec.axis}°` }),
        el('div', {
          className: 'sc-id-lab__metric',
          textContent: `products: ${
            brandMap.products
              .filter((p) => p.mark === state.family)
              .map((p) => p.name)
              .join(', ') || 'None'
          }`,
        }),
      ]);
      controls.append(metrics);

      root.append(el('div', { className: 'sc-id-lab__workspace' }, [stage, controls]));

      // Export bar
      const svgText = currentArtifactSvg ? serializeSvg(currentArtifactSvg) : '';
      const paramsText = JSON.stringify(currentParams, null, 2);
      const codePreview = el('pre', {
        className: 'sc-id-lab__code',
        textContent: state.exportKind === 'svg' ? svgText : paramsText,
      });
      const copySvgBtn = el('button', {
        type: 'button',
        'aria-pressed': String(state.exportKind === 'svg'),
        textContent: 'Show SVG',
      });
      copySvgBtn.addEventListener('click', () => {
        state.exportKind = 'svg';
        renderAll();
      });
      const showJsonBtn = el('button', {
        type: 'button',
        'aria-pressed': String(state.exportKind === 'json'),
        textContent: 'Show Parameters JSON',
      });
      showJsonBtn.addEventListener('click', () => {
        state.exportKind = 'json';
        renderAll();
      });
      const copyActiveBtn = el('button', { type: 'button', textContent: 'Copy Active Output' });
      copyActiveBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(state.exportKind === 'svg' ? svgText : paramsText);
          state.copyFeedback = 'Copied to clipboard.';
        } catch {
          state.copyFeedback = 'Copy unavailable in this context.';
        }
        renderAll();
      });
      const downloadBtn = el('button', { type: 'button', textContent: 'Download SVG' });
      downloadBtn.addEventListener('click', () => {
        const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = el('a', {
          href: url,
          download: `softcloud-${state.family}-${state.mode}-${state.theme}.svg`,
        });
        document.body.append(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      });

      const exportSection = el('div', { className: 'sc-id-lab__export' }, [
        el('div', { className: 'sc-id-lab__export-bar' }, [
          el('strong', { textContent: 'Deterministic Export' }),
          el('div', { className: 'sc-id-lab__field-row' }, [
            copySvgBtn,
            showJsonBtn,
            copyActiveBtn,
            downloadBtn,
          ]),
        ]),
        state.copyFeedback ? el('span', { className: 'sc-id-lab__note', textContent: state.copyFeedback }) : null,
        codePreview,
      ]);
      root.append(exportSection);
    }

    const obs = new MutationObserver(() => updateDarkThemeVars());
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    renderAll();
  },
};
