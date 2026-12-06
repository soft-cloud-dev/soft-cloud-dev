/**
 * widgets/identity-showcase.mjs
 * Self-hosted MyST anywidget integrating SoftCloud Visual Identity rc.4 marks
 * and geometric grammar patterns into the homepage and project pages.
 * Uses pure DOM constructors (no HTML string injection, no external network requests).
 */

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

function assetBase() {
  if (typeof window !== 'undefined' && typeof window.__SC_ROOT_BASE_URL__ === 'string') {
    const clean = window.__SC_ROOT_BASE_URL__.replace(/\/+$/, '');
    return `${clean}/static/identity/rc.4/`;
  }
  try {
    let raw = new URL('../', import.meta.url).pathname.replace(/\/+$/, '');
    raw = raw.replace(/\/(?:en|pl|de|es|fr)$/, '');
    return `${raw}/static/identity/rc.4/`;
  } catch {
    return '/static/identity/rc.4/';
  }
}

function isDarkActive() {
  const root = document.documentElement;
  return (
    root.classList.contains('dark') ||
    root.classList.contains('wa-dark') ||
    root.getAttribute('data-theme') === 'dark'
  );
}

const COPY = {
  en: {
    eyebrow: 'SOFTCLOUD REFERENCE PLATFORM · IDENTITY SYSTEM 1.0.0-RC.4',
    heading: 'Visual identity & design system, executable by default.',
    cards: [
      ['asterisk', 'Visual Identity System', '/identity', 'Canonical 512-unit marks, geometric grammar primitives, typography, and SHA-256 verified rc.4 assets.'],
      ['cross', 'Geometric Identity Lab', '/identity/specimen', 'Interactive construction, composition, pattern generation, chromatic switching, motion, and SVG export.'],
      ['junction', 'Unified Design System', '/design-system', 'Identity tokens bridged to Web Awesome 3.14.0, Lit SSR components, quiet-zone layouts, and WCAG gates.'],
      ['path', 'Construction Notebook', '/identity-geometry', 'Executable Python proof verifying safe-area bounds, sector clipping, channel widths, and contrast ratios.'],
    ],
    projects: [
      ['triskelion', 'canonical', 'Triskelion · Lifecycle & flow', 'Node Linux & FreeBSD Lab', 'Reproducible node builds and lifecycle workflows using the triskelion lattice and arc-sweep grammar.', null],
      ['path', 'canonical', 'Path · Routing & transit', 'NSDB & RIRDB', 'DNS delegation and RIR allocation pipelines framed with hexagonal path lattice patterns.', null],
      ['asterisk', 'canonical', 'Asterisk · Intelligence', 'TokenDB & Index Realms', 'Lexicon discovery and federated search using pentagonal asterisk rhythm compositions.', null],
      ['cross', 'canonical', 'Cross · Exchange & security', 'Browser & Identity Gateways', 'Controlled exchange and attestation surfaces; upstream FreeIPA retains its own identity.', ['/identity/applications', 'Registry details']],
      ['junction', 'experimental', 'Junction · Conditional', 'networks.solutions', 'Routing and classification logic retaining crimson/coral junction architecture and HC variants.', null],
    ],
    linuxBadge: 'Triskelion · Lifecycle & flow',
    linuxTitle: 'Capability Identity',
    linuxBody: 'Node Linux maps to the triskelion capability family (3-fold symmetry, 120° step, #14523E/#42A574 light, #1F7055/#62D99D dark) paired with the lattice pattern for reproducible image build and enrollment documentation.',
    freeipaBadge: 'Cross · Conditional Gateway',
    freeipaTitle: 'Identity & Attestation Boundary',
    freeipaBody: 'Upstream FreeIPA retains its own independent project identity. First-party SoftCloud identity and attestation gateway wrappers map to the cross capability family (#103F50/#0A9BE5 light, #24758D/#59C4FF dark).',
    marksLink: 'Marks',
    patternsLink: 'Patterns',
    registryLink: 'Registry',
  },
  pl: {
    eyebrow: 'PLATFORMA REFERENCYJNA SOFTCLOUD · SYSTEM TOŻSAMOŚCI 1.0.0-RC.4',
    heading: 'Tożsamość wizualna i system projektowy jako kod wykonywalny.',
    cards: [
      ['asterisk', 'System tożsamości wizualnej', '/identity', 'Kanoniczne znaki 512-jednostkowe, prymitywy gramatyki geometrycznej, typografia i zasoby rc.4 z SHA-256.'],
      ['cross', 'Laboratorium geometryczne', '/identity/specimen', 'Interaktywna konstrukcja, kompozycja, generowanie wzorów, transformacje barwne, ruch i eksport SVG.'],
      ['junction', 'Zunifikowany system projektowy', '/design-system', 'Tokeny tożsamości połączone z Web Awesome 3.14.0, komponenty Lit SSR, układy i testy kontrastu WCAG.'],
      ['path', 'Notatnik konstrukcyjny', '/identity-geometry', 'Wykonywalny dowód w Pythonie weryfikujący bezpieczny obszar, wycinanie sektorów, kanały i kontrast.'],
    ],
    projects: [
      ['triskelion', 'canonical', 'Triskelion · Cykl życia', 'Node Linux i FreeBSD Lab', 'Powtarzalne obrazy węzłów i przepływy pracy wykorzystujące siatkę i gramatykę triskelion.', null],
      ['path', 'canonical', 'Path · Trasowanie i dane', 'NSDB i RIRDB', 'Potoki delegacji DNS i alokacji RIR w oprawie heksagonalnej siatki path.', null],
      ['asterisk', 'canonical', 'Asterisk · Wyszukiwanie', 'TokenDB i Index Realms', 'Eksploracja leksykonu i wyszukiwanie federacyjne z pięciokątnym rytmem asterisk.', null],
      ['cross', 'canonical', 'Cross · Bramy i bezpieczeństwo', 'Browser & Identity Gateways', 'Kontrolowana wymiana i atestacja; projekt FreeIPA zachowuje własną tożsamość.', ['/identity/applications', 'Rejestr']],
      ['junction', 'experimental', 'Junction · Warunkowy', 'networks.solutions', 'Logika trasowania i klasyfikacji zachowująca architekturę i wariant HC znaku junction.', null],
    ],
    linuxBadge: 'Triskelion · Cykl życia',
    linuxTitle: 'Tożsamość możliwości',
    linuxBody: 'Node Linux należy do rodziny triskelion (symetria 3-krotna, krok 120°, #14523E/#42A574 jasny, #1F7055/#62D99D ciemny) z wzorem lattice dla dokumentacji powtarzalnego budowania obrazów.',
    freeipaBadge: 'Cross · Brama warunkowa',
    freeipaTitle: 'Granica tożsamości i atestacji',
    freeipaBody: 'Projekt FreeIPA zachowuje własną niezależną tożsamość. Własne bramy atestacji i tożsamości SoftCloud należą do rodziny cross (#103F50/#0A9BE5 jasny, #24758D/#59C4FF ciemny).',
    marksLink: 'Znaki',
    patternsLink: 'Wzory',
    registryLink: 'Rejestr',
  },
  de: {
    eyebrow: 'SOFTCLOUD-REFERENZPLATTFORM · IDENTITÄTSSYSTEM 1.0.0-RC.4',
    heading: 'Visuelle Identität & Designsystem, standardmäßig ausführbar.',
    cards: [
      ['asterisk', 'Visuelles Identitätssystem', '/identity', 'Kanonische 512-Einheiten-Zeichen, geometrische Grammatik, Typografie und SHA-256-geprüfte rc.4-Assets.'],
      ['cross', 'Geometrisches Labor', '/identity/specimen', 'Interaktive Konstruktion, Komposition, Mustererzeugung, Farbwechsel, Bewegung und SVG-Export.'],
      ['junction', 'Einheitliches Designsystem', '/design-system', 'Identitäts-Tokens mit Web Awesome 3.14.0 verknüpft, Lit-SSR-Komponenten, Layouts und WCAG-Prüfungen.'],
      ['path', 'Konstruktions-Notebook', '/identity-geometry', 'Ausführbarer Python-Nachweis für Schutzbereich, Sektor-Clipping, Kanalbreiten und Kontrastwerte.'],
    ],
    projects: [
      ['triskelion', 'canonical', 'Triskelion · Lebenszyklus', 'Node Linux & FreeBSD Lab', 'Reproduzierbare Node-Builds und Abläufe mit triskelion-Gitter und Bogengeometrie.', null],
      ['path', 'canonical', 'Path · Routing & Transit', 'NSDB & RIRDB', 'DNS-Delegations- und RIR-Datenpipelines mit hexagonalen path-Gittern.', null],
      ['asterisk', 'canonical', 'Asterisk · Intelligenz', 'TokenDB & Index Realms', 'Lexikon-Analyse und föderierte Suche mit pentagonalen asterisk-Rhythmusmustern.', null],
      ['cross', 'canonical', 'Cross · Austausch & Schutz', 'Browser & Identity Gateways', 'Kontrollierter Austausch und Attestierung; FreeIPA behält seine eigene Marke.', ['/identity/applications', 'Register']],
      ['junction', 'experimental', 'Junction · Bedingt', 'networks.solutions', 'Routing- und Klassifizierungslogik mit karminroter junction-Architektur und HC-Variante.', null],
    ],
    linuxBadge: 'Triskelion · Lebenszyklus',
    linuxTitle: 'Fähigkeitsidentität',
    linuxBody: 'Node Linux gehört zur Familie triskelion (3-zählige Symmetrie, 120°-Schritt, #14523E/#42A574 hell, #1F7055/#62D99D dunkel) mit dem Muster lattice für reproduzierbare Image-Builds.',
    freeipaBadge: 'Cross · Bedingtes Gateway',
    freeipaTitle: 'Identitäts- & Attestierungsgrenze',
    freeipaBody: 'Upstream-FreeIPA behält seine eigene unabhängige Projektidentität. Eigene SoftCloud-Identitäts- und Attestierungs-Gateways nutzen die Familie cross (#103F50/#0A9BE5 hell, #24758D/#59C4FF dunkel).',
    marksLink: 'Zeichen',
    patternsLink: 'Muster',
    registryLink: 'Register',
  },
  es: {
    eyebrow: 'PLATAFORMA DE REFERENCIA SOFTCLOUD · SISTEMA DE IDENTIDAD 1.0.0-RC.4',
    heading: 'Identidad visual y sistema de diseño, ejecutables por defecto.',
    cards: [
      ['asterisk', 'Sistema de identidad visual', '/identity', 'Marcas canónicas de 512 unidades, gramática geométrica, tipografía y recursos rc.4 verificados con SHA-256.'],
      ['cross', 'Laboratorio geométrico', '/identity/specimen', 'Construcción interactiva, composición, generación de patrones, paletas, movimiento y exportación SVG.'],
      ['junction', 'Sistema de diseño unificado', '/design-system', 'Tokens de identidad enlazados con Web Awesome 3.14.0, componentes Lit SSR, diseños y contraste WCAG.'],
      ['path', 'Cuaderno de construcción', '/identity-geometry', 'Prueba ejecutable en Python que verifica límites seguros, recorte de sectores, canales y contraste.'],
    ],
    projects: [
      ['triskelion', 'canonical', 'Triskelion · Ciclo de vida', 'Node Linux y FreeBSD Lab', 'Compilaciones reproducibles y flujos de ciclo de vida con retícula y arcos triskelion.', null],
      ['path', 'canonical', 'Path · Enrutamiento', 'NSDB y RIRDB', 'Canalizaciones de delegación DNS y asignaciones RIR con retícula hexagonal path.', null],
      ['asterisk', 'canonical', 'Asterisk · Descubrimiento', 'TokenDB e Index Realms', 'Exploración léxica y búsqueda federada con patrones pentagonales de ritmo asterisk.', null],
      ['cross', 'canonical', 'Cross · Intercambio y seguridad', 'Browser & Identity Gateways', 'Intercambio controlado y atestación; FreeIPA conserva su propia identidad.', ['/identity/applications', 'Registro']],
      ['junction', 'experimental', 'Junction · Condicional', 'networks.solutions', 'Lógica de enrutamiento y clasificación con arquitectura carmesí junction y variante HC.', null],
    ],
    linuxBadge: 'Triskelion · Ciclo de vida',
    linuxTitle: 'Identidad de capacidad',
    linuxBody: 'Node Linux pertenece a la familia triskelion (simetría de orden 3, paso de 120°, #14523E/#42A574 claro, #1F7055/#62D99D oscuro) con el patrón lattice para compilación reproducible de imágenes.',
    freeipaBadge: 'Cross · Pasarela condicional',
    freeipaTitle: 'Límite de identidad y atestación',
    freeipaBody: 'FreeIPA conserva su propia identidad independiente. Las pasarelas de identidad y atestación propias de SoftCloud usan la familia cross (#103F50/#0A9BE5 claro, #24758D/#59C4FF oscuro).',
    marksLink: 'Marcas',
    patternsLink: 'Patrones',
    registryLink: 'Registro',
  },
  fr: {
    eyebrow: 'PLATEFORME DE RÉFÉRENCE SOFTCLOUD · SYSTÈME D\'IDENTITÉ 1.0.0-RC.4',
    heading: 'Identité visuelle et système de design, exécutables par défaut.',
    cards: [
      ['asterisk', 'Système d\'identité visuelle', '/identity', 'Marques canoniques 512 unités, grammaire géométrique, typographie et ressources rc.4 vérifiées par SHA-256.'],
      ['cross', 'Laboratoire géométrique', '/identity/specimen', 'Construction interactive, composition, génération de motifs, palettes, mouvement et exportation SVG.'],
      ['junction', 'Système de design unifié', '/design-system', 'Jetons d\'identité reliés à Web Awesome 3.14.0, composants Lit SSR, mises en page et contraste WCAG.'],
      ['path', 'Notebook de construction', '/identity-geometry', 'Preuve exécutable en Python vérifiant la zone sûre, le découpage sectoriel, les canaux et le contraste.'],
    ],
    projects: [
      ['triskelion', 'canonical', 'Triskelion · Cycle de vie', 'Node Linux et FreeBSD Lab', 'Builds reproductibles et flux continus dotés du treillis et des arcs triskelion.', null],
      ['path', 'canonical', 'Path · Routage et transit', 'NSDB et RIRDB', 'Pipelines de délégation DNS et d\'allocations RIR encadrés par le treillis hexagonal path.', null],
      ['asterisk', 'canonical', 'Asterisk · Découverte', 'TokenDB et Index Realms', 'Exploration lexicale et recherche fédérée avec les motifs pentagonaux rythmés asterisk.', null],
      ['cross', 'canonical', 'Cross · Échange et sécurité', 'Browser & Identity Gateways', 'Échange contrôlé et attestation ; FreeIPA conserve son identité amont.', ['/identity/applications', 'Registre']],
      ['junction', 'experimental', 'Junction · Conditionnel', 'networks.solutions', 'Logique de routage et de classification conservant l\'architecture junction et la variante HC.', null],
    ],
    linuxBadge: 'Triskelion · Cycle de vie',
    linuxTitle: 'Identité de capacité',
    linuxBody: 'Node Linux est associé à la famille triskelion (symétrie d\'ordre 3, pas de 120°, #14523E/#42A574 clair, #1F7055/#62D99D sombre) et au motif lattice pour les builds reproductibles.',
    freeipaBadge: 'Cross · Passerelle conditionnelle',
    freeipaTitle: 'Frontière d\'identité et d\'attestation',
    freeipaBody: 'Le projet FreeIPA conserve sa propre identité indépendante. Les passerelles d\'identité et d\'attestation SoftCloud relèvent de la famille cross (#103F50/#0A9BE5 clair, #24758D/#59C4FF sombre).',
    marksLink: 'Marques',
    patternsLink: 'Motifs',
    registryLink: 'Registre',
  },
};

const SHOWCASE_CSS = `
:host { display: block; max-width: 100%; }
.sc-show-root {
  font-family: 'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  --s-surface: #ffffff;
  --s-panel: #f3f5f8;
  --s-ink: #0b0f19;
  --s-muted: #4b5565;
  --s-border: #d9dfe7;
  --s-link: #b80017;
}
.sc-show-root[data-dark="true"] {
  --s-surface: #0b0f19;
  --s-panel: #101725;
  --s-ink: #e8ecf4;
  --s-muted: #a3adbf;
  --s-border: #303c50;
  --s-link: #ff8592;
}
.sc-show-platform {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  margin-top: 1.5rem;
  padding: clamp(1.1rem, 2.8vw, 1.85rem);
  border: 1px solid var(--s-border);
  border-radius: 12px;
  background: var(--s-surface);
}
.sc-show-bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  z-index: -1;
  pointer-events: none;
  opacity: 0.78;
}
.sc-show-frame {
  background: var(--s-surface);
  color: var(--s-ink);
  border: 1px solid var(--s-border);
  border-radius: 10px;
  padding: clamp(1rem, 2.4vw, 1.6rem);
  display: grid;
  gap: 1.1rem;
}
.sc-show-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 1rem;
}
.sc-show-eyebrow {
  display: block;
  margin-bottom: 0.35rem;
  font: 600 0.72rem/1.3 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--s-muted);
}
.sc-show-title {
  margin: 0;
  font-size: clamp(1.25rem, 2.1vw, 1.6rem);
  line-height: 1.2;
  letter-spacing: -0.025em;
  color: var(--s-ink);
}
.sc-show-marks {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.65rem;
}
.sc-show-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(13.5rem, 1fr));
  gap: 0.85rem;
}
.sc-show-card {
  display: grid;
  gap: 0.45rem;
  align-content: start;
  padding: 0.9rem 1rem;
  border: 1px solid var(--s-border);
  border-radius: 8px;
  background: var(--s-panel);
  color: var(--s-ink);
}
.sc-show-card-head {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}
.sc-show-card a {
  color: var(--s-link);
  font-weight: 650;
  text-decoration: none;
}
.sc-show-card a:hover { text-decoration: underline; }
.sc-show-card a:focus-visible { outline: 2px solid #2458ae; outline-offset: 2px; border-radius: 3px; }
.sc-show-card p, .sc-show-panel p {
  margin: 0;
  font-size: 0.84rem;
  line-height: 1.5;
  color: var(--s-muted);
}
.sc-show-badge {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  padding: 0.14rem 0.52rem;
  border-radius: 9999px;
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}
.sc-show-badge[data-kind="canonical"] {
  background: #e8f3ec;
  color: #14523e;
  border: 1px solid #b8dec6;
}
.sc-show-badge[data-kind="experimental"] {
  background: #fef3c7;
  color: #78350f;
  border: 1px solid #fcd34d;
}
.sc-show-root[data-dark="true"] .sc-show-badge[data-kind="canonical"] {
  background: #133022;
  color: #a7f3d0;
  border-color: #1f7055;
}
.sc-show-root[data-dark="true"] .sc-show-badge[data-kind="experimental"] {
  background: #422006;
  color: #fde68a;
  border-color: #92400e;
}
.sc-show-panel {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  min-height: 15rem;
  display: grid;
  place-items: center;
  padding: 1.5rem;
  border-radius: 12px;
  border: 1px solid var(--s-border);
  background: var(--s-surface);
  margin-top: 1.25rem;
}
.sc-show-panel-card {
  background: var(--s-surface);
  color: var(--s-ink);
  border: 1px solid var(--s-border);
  border-radius: 10px;
  padding: 1.25rem 1.4rem;
  max-width: 36rem;
  width: 100%;
  display: grid;
  gap: 0.7rem;
  box-shadow: 0 12px 28px rgb(0 0 0 / 0.14);
}
.sc-show-panel-card h3 { margin: 0.15rem 0 0; font-size: 1.05rem; color: var(--s-ink); }
.sc-show-panel-card a { color: var(--s-link); font-weight: 600; text-decoration: none; }
.sc-show-panel-card a:hover { text-decoration: underline; }
@media (forced-colors: active) {
  .sc-show-bg { display: none; }
}
`;

export default {
  render({ model, el: host }) {
    const mode = model.get('mode') || 'homepage';
    const lang = (document.documentElement.lang || 'en').slice(0, 2).toLowerCase();
    const t = COPY[lang] || COPY.en;
    const base = assetBase();

    const styleNode = el('style', { textContent: SHOWCASE_CSS });
    const wrapper = el('div', { className: 'sc-show-root' });
    host.append(styleNode, wrapper);

    function markUrl(name, dark) {
      return `${base}svg/${name}${dark ? '-dark' : ''}.svg`;
    }
    function patternUrl(name, pattern, dark) {
      return `${base}graphics/${dark ? 'dark' : 'light'}/${name}/pattern/${pattern}.svg`;
    }

    function paint() {
      const dark = isDarkActive();
      wrapper.setAttribute('data-dark', String(dark));
      wrapper.replaceChildren();

      if (mode === 'homepage') {
        const marks = ['asterisk', 'triskelion', 'path', 'junction', 'cross'].map((name) =>
          el('img', { src: markUrl(name, dark), alt: `${name} capability mark`, width: 28, height: 28 })
        );
        const grid = el(
          'div',
          { className: 'sc-show-grid' },
          t.cards.map(([mark, title, href, desc]) =>
            el('div', { className: 'sc-show-card' }, [
              el('div', { className: 'sc-show-card-head' }, [
                el('img', { src: markUrl(mark, dark), alt: '', width: 24, height: 24 }),
                el('a', { href, textContent: title }),
              ]),
              el('p', { textContent: desc }),
            ])
          )
        );
        wrapper.append(
          el('section', { className: 'sc-show-platform', 'aria-labelledby': 'sc-show-platform-heading' }, [
            el('img', { className: 'sc-show-bg', src: patternUrl('asterisk', 'architecture', dark), alt: '' }),
            el('div', { className: 'sc-show-frame' }, [
              el('div', { className: 'sc-show-head' }, [
                el('div', {}, [
                  el('span', { className: 'sc-show-eyebrow', textContent: t.eyebrow }),
                  el('h2', { id: 'sc-show-platform-heading', className: 'sc-show-title', textContent: t.heading }),
                ]),
                el('div', { className: 'sc-show-marks', 'aria-label': 'SoftCloud capability marks' }, marks),
              ]),
              grid,
            ]),
          ])
        );
      } else if (mode === 'projects') {
        const grid = el(
          'div',
          { className: 'sc-show-grid' },
          t.projects.map(([mark, badgeKind, badgeText, title, desc, linkSpec]) => {
            const pChildren = [desc];
            if (linkSpec) {
              pChildren.push(' ');
              pChildren.push(el('a', { href: linkSpec[0], textContent: linkSpec[1] }));
            }
            return el('article', { className: 'sc-show-card' }, [
              el('span', { className: 'sc-show-badge', 'data-kind': badgeKind, textContent: badgeText }),
              el('div', { className: 'sc-show-card-head' }, [
                el('img', { src: markUrl(mark, dark), alt: `${mark} capability mark`, width: 32, height: 32 }),
                el('strong', { textContent: title }),
              ]),
              el('p', {}, pChildren),
            ]);
          })
        );
        wrapper.append(
          el('section', { className: 'sc-show-panel', 'aria-label': 'SoftCloud project capability marks' }, [
            el('img', { className: 'sc-show-bg', src: patternUrl('path', 'lattice', dark), alt: '' }),
            el('div', { className: 'sc-show-frame' }, [grid]),
          ])
        );
      } else if (mode === 'project-linux' || mode === 'project-freeipa') {
        const isLinux = mode === 'project-linux';
        const family = isLinux ? 'triskelion' : 'cross';
        const badgeText = isLinux ? t.linuxBadge : t.freeipaBadge;
        const titleText = isLinux ? t.linuxTitle : t.freeipaTitle;
        const bodyText = isLinux ? t.linuxBody : t.freeipaBody;
        const links = isLinux
          ? [el('a', { href: '/identity/marks', textContent: t.marksLink }), ' · ', el('a', { href: '/identity/patterns', textContent: t.patternsLink })]
          : [el('a', { href: '/identity/applications', textContent: t.registryLink })];

        wrapper.append(
          el('section', { className: 'sc-show-panel', 'aria-label': titleText }, [
            el('img', { className: 'sc-show-bg', src: patternUrl(family, 'lattice', dark), alt: '' }),
            el('div', { className: 'sc-show-panel-card' }, [
              el('div', { className: 'sc-show-card-head' }, [
                el('img', { src: markUrl(family, dark), alt: `${family} capability mark`, width: 44, height: 44 }),
                el('div', {}, [
                  el('span', { className: 'sc-show-badge', 'data-kind': 'canonical', textContent: badgeText }),
                  el('h3', { textContent: titleText }),
                ]),
              ]),
              el('p', {}, [bodyText, ' ', ...links]),
            ]),
          ])
        );
      }
    }

    const obs = new MutationObserver(() => paint());
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    paint();
  },
};
