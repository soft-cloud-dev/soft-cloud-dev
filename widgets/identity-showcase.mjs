/**
 * widgets/identity-showcase.mjs
 * Self-hosted MyST anywidget framing the SoftCloud World Model across the
 * homepage, projects directory, and individual capability pillar dossiers
 * using Visual Identity rc.4 marks and geometric grammar patterns.
 * Uses pure DOM constructors (no HTML string injection, no external network requests).
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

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

function buildPillarDiagram(index) {
  const box = (x, y, width, height, rx = 4) =>
    svgEl('rect', { x, y, width, height, rx });
  const dot = (cx, cy, r = 3) =>
    svgEl('circle', { cx, cy, r, fill: 'currentColor', stroke: 'none' });
  const path = (d, extra = {}) =>
    svgEl('path', { ...extra, d });

  let content = [];
  if (index === 0) {
    content = [0, 1, 2].map((i) =>
      svgEl('g', { transform: `translate(0 ${50 - i * 24})` }, [
        path('M14 39L78 11 142 39V50L78 79 14 50Z', { class: 'fill' }),
        path('M14 39L78 68 142 39M78 68V79M25 35L78 13 130 35M32 40L78 60 124 40'),
        dot(26, 50, 1.8),
        dot(33, 53, 1.8),
      ])
    );
  } else if (index === 1) {
    content = [
      ...[15, 31, 45, 54].map((rx) => svgEl('ellipse', { cx: 76, cy: 68, rx, ry: 54 })),
      ...[18, 35, 48].map((ry) => svgEl('ellipse', { cx: 76, cy: 68, rx: 54, ry })),
      path('M76 14V122M22 68H130M25 86L61 43 102 66 137 30'),
      dot(25, 86),
      dot(61, 43),
      dot(102, 66),
      dot(137, 30),
    ];
  } else if (index === 2) {
    content = [
      box(32, 16, 92, 25),
      path('M78 41V53M26 66V53H130V66M78 53V66M26 89V104M78 89V104M130 89V104'),
      ...[0, 1, 2].flatMap((k) => [
        box(5 + k * 52, 66, 42, 23),
        box(15 + k * 52, 104, 22, 12),
        path(`M${15 + k * 52} 77h22`),
      ]),
      svgEl(
        'text',
        {
          x: 78,
          y: 33,
          fill: 'currentColor',
          stroke: 'none',
          'font-family': 'monospace',
          'font-size': 12,
          'text-anchor': 'middle',
        },
        ['softcloud.dev']
      ),
    ];
  } else if (index === 3) {
    content = [
      path('M16 68H45M111 68H140M14 36H28L49 54M107 82L128 100H142'),
      dot(16, 68),
      dot(140, 68),
      dot(14, 36),
      dot(142, 100),
      ...[1, 0.82, 0.65].map((k) =>
        svgEl('g', { transform: `translate(78 68) scale(${k})` }, [
          path('M0 -55L45 -37V-3Q45 33 0 56Q-45 33 -45 -3V-37Z'),
        ])
      ),
      path('M64 68L75 79 94 55'),
    ];
  }

  return el('div', { className: 'diagram', 'aria-hidden': 'true' }, [
    svgEl(
      'svg',
      {
        viewBox: '0 0 156 136',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 1.5,
        'stroke-linejoin': 'round',
        'stroke-linecap': 'round',
      },
      content
    ),
  ]);
}

function rootBase() {
  if (typeof window !== 'undefined' && typeof window.__SC_ROOT_BASE_URL__ === 'string') {
    return window.__SC_ROOT_BASE_URL__.replace(/\/+$/, '');
  }
  try {
    let raw = new URL('../', import.meta.url).pathname.replace(/\/+$/, '');
    raw = raw.replace(/\/(?:en|pl|de|es|fr)$/, '');
    return raw;
  } catch {
    return '';
  }
}

function assetBase() {
  return `${rootBase()}/static/identity/rc.4/`;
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
    heading: 'Reference Platform',
    enTitle: 'English documentation',
    cards: [
      [
        'triskelion',
        'Systems & Laboratories',
        '/projects/#systems-and-laboratories',
        'Reproducible Linux node images and isolated FreeBSD virtual-machine laboratories.',
        [['Node Linux', '/projects/linux/'], ['FreeBSD Lab', '/projects/freebsd-lab']],
      ],
      [
        'path',
        'Internet Registries',
        '/projects/registries',
        'Daily domain delegation snapshots and global IP and routing registry datasets.',
        [['NSDB & RIRDB', '/projects/registries']],
      ],
      [
        'asterisk',
        'Lexical Intelligence',
        '/projects/tokendb',
        'Domain word-segmentation lexicons, fast C decoders, and evaluation benchmarks.',
        [['TokenDB & Market', '/projects/tokendb']],
      ],
      [
        'cross',
        'Security, Access & Routing',
        '/projects/#security-access-and-routing',
        'Sandboxed browser gateway with signed audit logs, FreeIPA identity, and routing.',
        [['Browser Gateway', '/projects/browser-gateway'], ['FreeIPA', '/projects/freeipa/']],
      ],
    ],
    layersLabel: 'Reference Platform foundation:',
    designFoundations: 'Design foundations',
    layers: [
      ['asterisk', 'Visual Identity rc.4', '/identity'],
      ['cross', 'Identity Lab', '/identity/specimen'],
      ['junction', 'Unified Design System', '/design-system'],
      ['path', 'Geometry Proof', '/identity-geometry'],
    ],
    projects: [
      [
        'triskelion',
        'canonical',
        'Triskelion · Systems & Labs',
        'Systems & Laboratories',
        'Reproducible Linux Kubernetes node builds and privilege-separated FreeBSD VNET jail / vm-bhyve execution.',
        [['Node Linux', '/projects/linux/'], ['FreeBSD Lab', '/projects/freebsd-lab']],
      ],
      [
        'path',
        'canonical',
        'Path · Internet Registries',
        'Internet Registries',
        'Daily ICANN CZDS DNS delegations (NSDB) and merged 5-RIR allocations (RIRDB) with SHA-256 provenance.',
        [['NSDB & RIRDB', '/projects/registries']],
      ],
      [
        'asterisk',
        'canonical',
        'Asterisk · Lexical Intelligence',
        'Lexical Intelligence',
        'Content-addressed DNS/CT segmentation lexicons, native C Viterbi decoders, and appraisal backtests.',
        [['TokenDB & Market', '/projects/tokendb']],
      ],
      [
        'cross',
        'canonical',
        'Cross · Security & Routing',
        'Security, Access & Routing',
        'Isolated Firefox ESR MCP gateway with Ed25519 audit chain, FreeIPA directory services, and networks.solutions.',
        [['Browser Gateway', '/projects/browser-gateway'], ['FreeIPA', '/projects/freeipa/'], ['networks.solutions', '/identity/applications']],
      ],
    ],
    panels: {
      'project-linux': ['triskelion', 'lattice', 'canonical', 'Triskelion · Lifecycle & flow', 'Capability Identity', 'Node Linux maps to triskelion (3-fold symmetry, 120° step) with lattice backdrops for reproducible VM builds.', [['Marks', '/identity/marks'], ['Patterns', '/identity/patterns']]],
      'project-freebsd': ['triskelion', 'lattice', 'experimental', 'Triskelion · Conditional Lab', 'Execution Isolation Identity', 'FreeBSD Laboratory aligns with triskelion (3-fold lifecycle separation) to frame jail and bhyve trust boundaries.', [['Systems & Labs', '/projects'], ['Marks', '/identity/marks']]],
      'project-registries': ['path', 'lattice', 'canonical', 'Path · Routing & transit', 'Registry Dataset Identity', 'NSDB and RIRDB share the hexagonal path capability family (2-fold symmetry, 180° step) and lattice framing.', [['Applications', '/identity/applications'], ['All projects', '/projects']]],
      'project-tokendb': ['asterisk', 'rhythm', 'canonical', 'Asterisk · Intelligence', 'Lexical Search Identity', 'TokenDB and Lexical Market map to pentagonal asterisk (5-fold symmetry, 72° step) and rhythm geometry.', [['Identity Lab', '/identity/specimen'], ['All projects', '/projects']]],
      'project-browser-gateway': ['cross', 'architecture', 'canonical', 'Cross · Exchange & security', 'Gateway & Attestation Boundary', 'SoftCloud Browser Gateway maps to cross (4-fold security quadrant geometry, architecture backdrop).', [['Browser Gateway', '/projects/browser-gateway'], ['Registry', '/identity/applications']]],
      'project-freeipa': ['cross', 'lattice', 'canonical', 'Cross · Conditional Gateway', 'Identity & Attestation Boundary', 'Upstream FreeIPA retains its own independent identity; first-party SoftCloud wrappers use cross (#103F50/#0A9BE5 light, #24758D/#59C4FF dark).', [['Registry', '/identity/applications']]],
    },
  },
  pl: {
    heading: 'Platforma referencyjna',
    enTitle: 'Dokumentacja w języku angielskim',
    cards: [
      ['triskelion', 'Systemy i laboratoria', '/pl/projects/#systemy-i-laboratoria', 'Powtarzalne obrazy węzłów Linux oraz izolowane laboratoria maszyn wirtualnych FreeBSD.', [['Node Linux', '/pl/projects/linux/'], ['FreeBSD Lab', '/projects/freebsd-lab']]],
      ['path', 'Rejestry internetowe', '/projects/registries', 'Codzienne migawki delegacji domen oraz globalne zbiory adresacji IP i routingu.', [['NSDB i RIRDB', '/projects/registries']]],
      ['asterisk', 'Inteligencja leksykalna', '/projects/tokendb', 'Słowniki segmentacji nazw domen, szybkie dekodery w C i testy porównawcze.', [['TokenDB i rynek', '/projects/tokendb']]],
      ['cross', 'Bezpieczeństwo i dostęp', '/pl/projects/#bezpieczenstwo-dostep-i-trasowanie', 'Izolowana brama przeglądarkowa z podpisanym dziennikiem audytu i tożsamością FreeIPA.', [['Browser Gateway', '/projects/browser-gateway'], ['FreeIPA', '/pl/projects/freeipa/']]],
    ],
    layersLabel: 'Fundamenty platformy:',
    designFoundations: 'Podstawy projektowania',
    layers: [
      ['asterisk', 'Identyfikacja wizualna rc.4', '/identity'],
      ['cross', 'Laboratorium geometrii', '/identity/specimen'],
      ['junction', 'System projektowy', '/design-system'],
      ['path', 'Dowód konstrukcji', '/identity-geometry'],
    ],
    projects: [
      ['triskelion', 'canonical', 'Triskelion · Systemy i laboratoria', 'Systemy i laboratoria', 'Powtarzalne obrazy węzłów Kubernetes oraz izolowane wykonanie w jailach VNET / vm-bhyve.', [['Node Linux', '/pl/projects/linux/'], ['FreeBSD Lab', '/projects/freebsd-lab']]],
      ['path', 'canonical', 'Path · Rejestry internetowe', 'Rejestry internetowe', 'Dzienne migawki delegacji DNS CZDS (NSDB) i alokacji 5 RIR (RIRDB) z sumami SHA-256.', [['NSDB i RIRDB', '/projects/registries']]],
      ['asterisk', 'canonical', 'Asterisk · Inteligencja leksykalna', 'Inteligencja leksykalna', 'Leksykony segmentacji CAS, natywne dekodery Viterbiego w C oraz walidacja wycen domen.', [['TokenDB i rynek', '/projects/tokendb']]],
      ['cross', 'canonical', 'Cross · Bezpieczeństwo i trasowanie', 'Bezpieczeństwo, dostęp i trasowanie', 'Izolowana brama Firefox ESR z audytem Ed25519, usługi katalogowe FreeIPA oraz networks.solutions.', [['Browser Gateway', '/projects/browser-gateway'], ['FreeIPA', '/pl/projects/freeipa/'], ['networks.solutions', '/identity/applications']]],
    ],
    panels: {
      'project-linux': ['triskelion', 'lattice', 'canonical', 'Triskelion · Cykl życia', 'Tożsamość możliwości', 'Node Linux należy do rodziny triskelion (symetria 3-krotna, krok 120°) z wzorem lattice.', [['Znaki', '/identity/marks'], ['Wzory', '/identity/patterns']]],
      'project-freebsd': ['triskelion', 'lattice', 'experimental', 'Triskelion · Laboratorium', 'Izolacja wykonania', 'FreeBSD Laboratory korzysta z gramatyki triskelion dla granic zaufania VNET jail i bhyve.', [['Projekty', '/pl/projects'], ['Znaki', '/identity/marks']]],
      'project-registries': ['path', 'lattice', 'canonical', 'Path · Rejestry i dane', 'Tożsamość zbiorów danych', 'NSDB i RIRDB należą do heksagonalnej rodziny path (symetria 2-krotna, krok 180°).', [['Zastosowania', '/identity/applications']]],
      'project-tokendb': ['asterisk', 'rhythm', 'canonical', 'Asterisk · Wyszukiwanie', 'Tożsamość analizy leksykonu', 'TokenDB i Lexical Market wykorzystują pięciokątny znak asterisk oraz wzór rhythm.', [['Laboratorium', '/identity/specimen']]],
      'project-browser-gateway': ['cross', 'architecture', 'canonical', 'Cross · Bramy i bezpieczeństwo', 'Granica izolacji bramy', 'SoftCloud Browser Gateway należy do rodziny cross (symetria 4-krotna) na tle architecture.', [['Rejestr', '/identity/applications']]],
      'project-freeipa': ['cross', 'lattice', 'canonical', 'Cross · Brama warunkowa', 'Granica tożsamości i atestacji', 'Projekt FreeIPA zachowuje własną niezależną tożsamość; bramy SoftCloud używają rodziny cross.', [['Rejestr', '/identity/applications']]],
    },
  },
  de: {
    heading: 'Referenzplattform',
    enTitle: 'Englischsprachige Dokumentation',
    cards: [
      ['triskelion', 'Systeme & Labore', '/de/projects/#systeme-und-labore', 'Reproduzierbare Linux-Knoten-Images und isolierte FreeBSD-Laborumgebungen.', [['Node Linux', '/de/projects/linux/'], ['FreeBSD Lab', '/projects/freebsd-lab']]],
      ['path', 'Internet-Register', '/projects/registries', 'Tägliche Domain-Delegationen sowie globale IP- und Routing-Registerdaten.', [['NSDB & RIRDB', '/projects/registries']]],
      ['asterisk', 'Lexikalische Intelligenz', '/projects/tokendb', 'Wortsegmentierungs-Lexika für Domains, schnelle C-Decoder und Benchmarks.', [['TokenDB & Markt', '/projects/tokendb']]],
      ['cross', 'Sicherheit & Zugang', '/de/projects/#sicherheit-zugang-und-routing', 'Isoliertes Browser-Gateway mit signierten Prüfprotokollen und FreeIPA-Identität.', [['Browser Gateway', '/projects/browser-gateway'], ['FreeIPA', '/de/projects/freeipa/']]],
    ],
    layersLabel: 'Plattform-Fundament:',
    designFoundations: 'Gestaltungsgrundlagen',
    layers: [
      ['asterisk', 'Visuelle Identität rc.4', '/identity'],
      ['cross', 'Geometrisches Labor', '/identity/specimen'],
      ['junction', 'Designsystem', '/design-system'],
      ['path', 'Konstruktionsbeweis', '/identity-geometry'],
    ],
    projects: [
      ['triskelion', 'canonical', 'Triskelion · Systeme & Labore', 'Systeme und Labore', 'Reproduzierbare Kubernetes-Nodes und privileggetrennte VNET-Jail- / vm-bhyve-Ausführung.', [['Node Linux', '/de/projects/linux/'], ['FreeBSD Lab', '/projects/freebsd-lab']]],
      ['path', 'canonical', 'Path · Internet-Register', 'Internet-Register', 'Tägliche ICANN-CZDS-Delegationen (NSDB) und 5-RIR-Allokationen (RIRDB) mit SHA-256-Nachweisen.', [['NSDB & RIRDB', '/projects/registries']]],
      ['asterisk', 'canonical', 'Asterisk · Lexik & Suche', 'Lexikalische Intelligenz', 'Inhaltsadressierte DNS/CT-Lexika, native C-Viterbi-Decoder und Bewertungs-Backtests.', [['TokenDB & Markt', '/projects/tokendb']]],
      ['cross', 'canonical', 'Cross · Sicherheit & Routing', 'Sicherheit, Zugang und Routing', 'Isoliertes Firefox-ESR-Gateway mit Ed25519-Prüfkette, FreeIPA und networks.solutions.', [['Browser Gateway', '/projects/browser-gateway'], ['FreeIPA', '/de/projects/freeipa/'], ['networks.solutions', '/identity/applications']]],
    ],
    panels: {
      'project-linux': ['triskelion', 'lattice', 'canonical', 'Triskelion · Lebenszyklus', 'Fähigkeitsidentität', 'Node Linux nutzt die Familie triskelion (3-zählige Symmetrie, 120°) mit lattice-Muster.', [['Zeichen', '/identity/marks'], ['Muster', '/identity/patterns']]],
      'project-freebsd': ['triskelion', 'lattice', 'experimental', 'Triskelion · Labor', 'Ausführungsisolation', 'FreeBSD Laboratory nutzt triskelion zur Darstellung von Jail- und bhyve-Vertrauensgrenzen.', [['Projekte', '/de/projects'], ['Zeichen', '/identity/marks']]],
      'project-registries': ['path', 'lattice', 'canonical', 'Path · Routing & Daten', 'Registerdaten-Identität', 'NSDB und RIRDB teilen die hexagonale Familie path (2-zählige Symmetrie, 180°).', [['Register', '/identity/applications']]],
      'project-tokendb': ['asterisk', 'rhythm', 'canonical', 'Asterisk · Intelligenz', 'Lexikalische Suchidentität', 'TokenDB nutzt das fünfeckige asterisk-Zeichen (72°-Schritt) mit rhythm-Geometrie.', [['Labor', '/identity/specimen']]],
      'project-browser-gateway': ['cross', 'architecture', 'canonical', 'Cross · Schutz & Zugang', 'Gateway-Schutzgrenze', 'SoftCloud Browser Gateway nutzt cross (4-zählig) auf architecture-Hintergrund.', [['Register', '/identity/applications']]],
      'project-freeipa': ['cross', 'lattice', 'canonical', 'Cross · Bedingtes Gateway', 'Identitäts- & Attestierungsgrenze', 'Upstream-FreeIPA behält seine eigene Projektidentität; SoftCloud-Gateways nutzen cross.', [['Register', '/identity/applications']]],
    },
  },
  es: {
    heading: 'Plataforma de referencia',
    enTitle: 'Documentación en inglés',
    cards: [
      ['triskelion', 'Sistemas y laboratorios', '/es/projects/#sistemas-y-laboratorios', 'Imágenes reproducibles de nodos Linux y laboratorios aislados de máquinas virtuales FreeBSD.', [['Node Linux', '/es/projects/linux/'], ['FreeBSD Lab', '/projects/freebsd-lab']]],
      ['path', 'Registros de Internet', '/projects/registries', 'Instantáneas diarias de delegaciones de dominios y registros globales de IP y enrutamiento.', [['NSDB y RIRDB', '/projects/registries']]],
      ['asterisk', 'Inteligencia léxica', '/projects/tokendb', 'Léxicos de segmentación de dominios, decodificadores rápidos en C y pruebas de evaluación.', [['TokenDB y mercado', '/projects/tokendb']]],
      ['cross', 'Seguridad y acceso', '/es/projects/#seguridad-acceso-y-enrutamiento', 'Pasarela de navegador aislada con registros firmados, identidad FreeIPA y enrutamiento.', [['Browser Gateway', '/projects/browser-gateway'], ['FreeIPA', '/es/projects/freeipa/']]],
    ],
    layersLabel: 'Base de la plataforma:',
    designFoundations: 'Fundamentos de diseño',
    layers: [
      ['asterisk', 'Identidad visual rc.4', '/identity'],
      ['cross', 'Laboratorio geométrico', '/identity/specimen'],
      ['junction', 'Sistema de diseño', '/design-system'],
      ['path', 'Prueba geométrica', '/identity-geometry'],
    ],
    projects: [
      ['triskelion', 'canonical', 'Triskelion · Sistemas', 'Sistemas y laboratorios', 'Compilaciones reproducibles Kubernetes y ejecución aislada en cárceles VNET / vm-bhyve.', [['Node Linux', '/es/projects/linux/'], ['FreeBSD Lab', '/projects/freebsd-lab']]],
      ['path', 'canonical', 'Path · Registros', 'Registros de Internet', 'Delegaciones DNS de ICANN CZDS (NSDB) y recursos de los 5 RIR (RIRDB) con SHA-256.', [['NSDB y RIRDB', '/projects/registries']]],
      ['asterisk', 'canonical', 'Asterisk · Léxicos', 'Inteligencia léxica', 'Léxicos CAS de segmentación, motores Viterbi nativos en C y backtesting de dominios.', [['TokenDB y mercado', '/projects/tokendb']]],
      ['cross', 'canonical', 'Cross · Seguridad', 'Seguridad, acceso y enrutamiento', 'Pasarela aislada Firefox ESR con auditoría Ed25519, directorio FreeIPA y networks.solutions.', [['Browser Gateway', '/projects/browser-gateway'], ['FreeIPA', '/es/projects/freeipa/'], ['networks.solutions', '/identity/applications']]],
    ],
    panels: {
      'project-linux': ['triskelion', 'lattice', 'canonical', 'Triskelion · Ciclo de vida', 'Identidad de capacidad', 'Node Linux usa triskelion (simetría de orden 3, paso de 120°) con patrón lattice.', [['Marcas', '/identity/marks'], ['Patrones', '/identity/patterns']]],
      'project-freebsd': ['triskelion', 'lattice', 'experimental', 'Triskelion · Laboratorio', 'Aislamiento de ejecución', 'FreeBSD Laboratory usa la gramática triskelion para delimitar VNET jails y bhyve.', [['Proyectos', '/es/projects']]],
      'project-registries': ['path', 'lattice', 'canonical', 'Path · Enrutamiento y datos', 'Identidad de registros', 'NSDB y RIRDB comparten la familia hexagonal path (simetría de orden 2, 180°).', [['Registro', '/identity/applications']]],
      'project-tokendb': ['asterisk', 'rhythm', 'canonical', 'Asterisk · Descubrimiento', 'Identidad léxica', 'TokenDB y Lexical Market emplean asterisk (simetría de orden 5, 72°) y ritmo.', [['Laboratorio', '/identity/specimen']]],
      'project-browser-gateway': ['cross', 'architecture', 'canonical', 'Cross · Protección', 'Frontera de acceso', 'SoftCloud Browser Gateway mapea a cross (4 ejes) con marco arquitectónico.', [['Registro', '/identity/applications']]],
      'project-freeipa': ['cross', 'lattice', 'canonical', 'Cross · Pasarela condicional', 'Límite de identidad', 'FreeIPA conserva su propia identidad; las pasarelas SoftCloud usan la familia cross.', [['Registro', '/identity/applications']]],
    },
  },
  fr: {
    heading: 'Plateforme de référence',
    enTitle: 'Documentation en anglais',
    cards: [
      ['triskelion', 'Systèmes et laboratoires', '/fr/projects/#systemes-et-laboratoires', 'Images reproductibles de nœuds Linux et laboratoires isolés de machines virtuelles FreeBSD.', [['Node Linux', '/fr/projects/linux/'], ['FreeBSD Lab', '/projects/freebsd-lab']]],
      ['path', 'Registres Internet', '/projects/registries', 'Captures quotidiennes de délégations de domaines et jeux de données IP et routage.', [['NSDB et RIRDB', '/projects/registries']]],
      ['asterisk', 'Intelligence lexicale', '/projects/tokendb', 'Lexiques de segmentation de domaines, décodeurs C rapides et bancs d’évaluation.', [['TokenDB et marché', '/projects/tokendb']]],
      ['cross', 'Sécurité et accès', '/fr/projects/#securite-acces-et-routage', 'Passerelle navigateur isolée avec journaux signés, identité FreeIPA et routage.', [['Browser Gateway', '/projects/browser-gateway'], ['FreeIPA', '/fr/projects/freeipa/']]],
    ],
    layersLabel: 'Socle de la plateforme :',
    designFoundations: 'Bases du design',
    layers: [
      ['asterisk', 'Identité visuelle rc.4', '/identity'],
      ['cross', 'Laboratoire géométrique', '/identity/specimen'],
      ['junction', 'Système de design', '/design-system'],
      ['path', 'Preuve géométrique', '/identity-geometry'],
    ],
    projects: [
      ['triskelion', 'canonical', 'Triskelion · Systèmes', 'Systèmes et laboratoires', 'Builds reproductibles Kubernetes et exécution isolée sous prisons VNET / vm-bhyve.', [['Node Linux', '/fr/projects/linux/'], ['FreeBSD Lab', '/projects/freebsd-lab']]],
      ['path', 'canonical', 'Path · Registres Internet', 'Registres Internet', 'Délégations DNS CZDS (NSDB) et allocations 5-RIR (RIRDB) accompagnées de preuves SHA-256.', [['NSDB et RIRDB', '/projects/registries']]],
      ['asterisk', 'canonical', 'Asterisk · Lexiques', 'Intelligence lexicale', 'Lexiques CAS de segmentation, moteurs Viterbi en C et évaluation temporelle de domaines.', [['TokenDB et marché', '/projects/tokendb']]],
      ['cross', 'canonical', 'Cross · Sécurité', 'Sécurité, accès et routage', 'Passerelle Firefox ESR isolée avec audit Ed25519, annuaire FreeIPA et networks.solutions.', [['Browser Gateway', '/projects/browser-gateway'], ['FreeIPA', '/fr/projects/freeipa/'], ['networks.solutions', '/identity/applications']]],
    ],
    panels: {
      'project-linux': ['triskelion', 'lattice', 'canonical', 'Triskelion · Cycle de vie', 'Identité de capacité', 'Node Linux relève de triskelion (symétrie d\'ordre 3, pas de 120°) avec motif lattice.', [['Marques', '/identity/marks'], ['Motifs', '/identity/patterns']]],
      'project-freebsd': ['triskelion', 'lattice', 'experimental', 'Triskelion · Laboratoire', 'Isolation d\'exécution', 'FreeBSD Laboratory utilise triskelion pour matérialiser les frontières VNET et bhyve.', [['Projets', '/fr/projects']]],
      'project-registries': ['path', 'lattice', 'canonical', 'Path · Transit et registres', 'Identité des jeux de données', 'NSDB et RIRDB partagent la famille hexagonale path (symétrie d\'ordre 2, 180°).', [['Registre', '/identity/applications']]],
      'project-tokendb': ['asterisk', 'rhythm', 'canonical', 'Asterisk · Découverte', 'Identité lexicale', 'TokenDB et Lexical Market s\'appuient sur asterisk (ordre 5, pas de 72°) et rhythm.', [['Laboratoire', '/identity/specimen']]],
      'project-browser-gateway': ['cross', 'architecture', 'canonical', 'Cross · Sécurité', 'Frontière d\'isolation', 'SoftCloud Browser Gateway relève de cross (ordre 4) sur fond architectural.', [['Registre', '/identity/applications']]],
      'project-freeipa': ['cross', 'lattice', 'canonical', 'Cross · Passerelle', 'Frontière d\'attestation', 'FreeIPA conserve son identité propre ; les passerelles SoftCloud utilisent cross.', [['Registre', '/identity/applications']]],
    },
  },
};

const SHOWCASE_CSS = `
:host { display: block; max-width: 100%; }
.sc-show-root {
  font-family: var(--sc-id-font-sans, 'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif);
  --s-surface: var(--myst-color-bg, #ffffff);
  --s-panel: var(--myst-color-surface, #f8f9fb);
  --s-ink: var(--myst-color-text, #090a0d);
  --s-muted: var(--myst-color-text-secondary, #40444e);
  --s-border: var(--myst-color-border, #ced4dd);
  --s-link: var(--myst-color-link, #b80017);
  --s-focus: var(--myst-color-focus-outline, #2a5db4);
  --s-lang-bg: #eef2f6;
  --s-lang-fg: #334155;
  --s-lang-border: #94a3b8;
}
.sc-show-root[data-dark="true"] {
  --s-surface: var(--myst-color-bg, #080d18);
  --s-panel: var(--myst-color-surface, #121b29);
  --s-ink: var(--myst-color-text, #f7f9ff);
  --s-muted: var(--myst-color-text-secondary, #bdcadd);
  --s-border: var(--myst-color-border, #334256);
  --s-link: var(--myst-color-link, #ff8592);
  --s-focus: var(--myst-color-focus-outline, #91cdff);
  --s-lang-bg: #162032;
  --s-lang-fg: #dbe4f3;
  --s-lang-border: #4c5a70;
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
  gap: 0.75rem 1.25rem;
}
.sc-show-eyebrow {
  display: block;
  margin-bottom: 0.28rem;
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
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.9rem 1rem;
  border: 1px solid var(--s-border);
  border-radius: 8px;
  background: var(--s-panel);
  color: var(--s-ink);
  min-width: 0;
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
.sc-show-card a:focus-visible, .sc-show-layers a:focus-visible { outline: 2px solid var(--s-focus); outline-offset: 2px; border-radius: 3px; }
.sc-show-card p, .sc-show-panel p {
  margin: 0;
  font-size: 0.84rem;
  line-height: 1.5;
  color: var(--s-muted);
}
.sc-show-sublinks {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.65rem;
  font-size: 0.78rem;
  margin-block-start: auto;
  padding-block-start: 0.25rem;
}
.sc-show-lang {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-inline-start: 0.36em;
  padding: 0.1em 0.36em;
  border-radius: 4px;
  border: 1px solid var(--s-lang-border);
  background: var(--s-lang-bg);
  color: var(--s-lang-fg);
  font: 650 max(11px, 0.68em)/1.2 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  text-decoration: none;
  vertical-align: middle;
  flex: none;
}
.sc-show-layers {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem 1.15rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--s-border);
  font-size: 0.82rem;
  color: var(--s-muted);
}
.sc-show-layer-link {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  color: var(--s-link);
  font-weight: 600;
  text-decoration: none;
}
.sc-show-layer-link:hover { text-decoration: underline; }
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

/* Audit fix: container-driven columns, Quick-links style, type floors (16px copy / 14px links). */
.sc-show-root{container-type:inline-size;container-name:showcase}
.sc-show-platform{padding:0;border:0;border-radius:0;background:none;overflow:visible;margin-top:1rem}
.sc-show-bg{display:none}
.sc-show-frame{background:none;border:0;border-radius:0;padding:0;gap:1rem}
.sc-show-eyebrow{font-size:max(13px,.78rem)}
.sc-show-title{font-size:clamp(1.45rem,1.08rem + 1.75cqi,2.05rem)}
.sc-show-grid{grid-template-columns:minmax(0,1fr);gap:0}
@container showcase (min-width:36rem){.sc-show-grid{grid-template-columns:repeat(2,minmax(0,1fr));column-gap:1.5rem}}
@container showcase (min-width:72rem){.sc-show-grid{grid-template-columns:repeat(4,minmax(0,1fr));column-gap:1.5rem}}
.sc-show-card{background:none;border:0;border-top:1px solid var(--s-border);border-radius:0;padding:1rem 0;gap:.5rem}
.sc-show-card:has(a.sc-show-card-link){cursor:pointer}
.sc-show-card a{font-size:max(16px,1.05rem)}
.sc-show-card p,.sc-show-panel p{font-size:max(16px,1rem);line-height:1.5}
.sc-show-sublinks{font-size:max(14px,.88rem);gap:0 .9rem}
.sc-show-sublinks a{font-size:max(14px,.88rem);white-space:nowrap}
.sc-show-sublinks a,.sc-show-layers a{display:inline-flex;align-items:center;min-height:44px}
.sc-show-layers{font-size:max(14px,.9rem)}
.sc-show-badge{font-size:max(12px,.75rem)}
`;

export default {
  render({ model, el: host }) {
    const mode = model.get('mode') || 'homepage';
    const lang = (document.documentElement.lang || 'en').slice(0, 2).toLowerCase();
    const t = COPY[lang] || COPY.en;
    const base = assetBase();
    // Reuse the server-rendered, locale-aware link on each theme change.
    const directoryLink = host.querySelector('a.project-directory');
    const ssrRoot = mode === 'homepage' ? host.querySelector('.sc-show-root[data-sc-ssr="1"]') : null;

    function markUrl(name, dark) {
      return `${base}svg/${name}${dark ? '-dark' : ''}.svg`;
    }
    function patternUrl(name, pattern, dark) {
      return `${base}graphics/${dark ? 'dark' : 'light'}/${name}/pattern/${pattern}.svg`;
    }

    if (ssrRoot) {
      const foundationsHost = document.getElementById('design-foundations-host');
      const foundationsRoot = foundationsHost?.querySelector('.sc-show-root') || null;
      for (const card of ssrRoot.querySelectorAll('.sc-show-card')) {
        if (card.dataset.scCardBound === '1') continue;
        card.dataset.scCardBound = '1';
        card.addEventListener('click', (ev) => {
          const targetEl = ev.target instanceof Element ? ev.target : ev.target?.parentElement;
          if (targetEl?.closest('a') || window.getSelection?.()?.toString()) return;
          card.querySelector('a.sc-show-card-link')?.click();
        });
      }
      const syncSsrTheme = () => {
        const dark = isDarkActive();
        for (const container of [ssrRoot, foundationsRoot]) {
          if (!container) continue;
          container.setAttribute('data-dark', String(dark));
          for (const img of container.querySelectorAll('img[data-sc-mark]')) {
            const name = img.getAttribute('data-sc-mark');
            if (name) {
              const nextSrc = markUrl(name, dark);
              if (img.getAttribute('src') !== nextSrc) {
                img.setAttribute('src', nextSrc);
              }
            }
          }
        }
      };
      const obs = new MutationObserver(() => syncSsrTheme());
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
      syncSsrTheme();
      return;
    }

    const styleNode = el('style', { textContent: SHOWCASE_CSS });
    const wrapper = el('div', { className: 'sc-show-root' });
    host.append(styleNode, wrapper);
    function resolveHref(href) {
      const clean = String(href || '');
      const prefix = rootBase();
      if (prefix && clean.startsWith('/') && !clean.startsWith('//') && !clean.startsWith(`${prefix}/`) && clean !== prefix) {
        return `${prefix}${clean}`;
      }
      return clean;
    }
    function isEnglishOnlyHref(href) {
      if (lang === 'en' || !href) return false;
      const clean = String(href);
      if (clean.startsWith('#')) return false;
      return !(clean === `/${lang}` || clean.startsWith(`/${lang}/`));
    }
    function buildLink(label, href, extraAttrs = {}, leadingChildren = []) {
      const enOnly = isEnglishOnlyHref(href);
      const attrs = { ...extraAttrs, href: resolveHref(href) };
      if (enOnly) {
        attrs.hreflang = 'en';
        attrs['data-sc-en-only'] = '1';
      }
      const children = [...leadingChildren, label];
      if (enOnly) {
        children.push(el('span', { className: 'sc-show-lang', title: t.enTitle, textContent: 'EN' }));
      }
      return el('a', attrs, children);
    }
    function renderLinkRow(linkPairs) {
      return el(
        'div',
        { className: 'sc-show-sublinks' },
        linkPairs.map(([label, href]) => buildLink(label, href))
      );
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
          t.cards.map(([mark, title, href, desc, sublinks], idx) => {
            const card = el('div', { className: 'sc-show-card' }, [
              el('div', { className: 'sc-show-card-head' }, [
                el('img', { src: markUrl(mark, dark), alt: '', width: 24, height: 24 }),
                buildLink(title, href, { className: 'sc-show-card-link' }),
              ]),
              el('p', { textContent: desc }),
              renderLinkRow(sublinks),
              buildPillarDiagram(idx),
            ]);
            card.addEventListener('click', (ev) => {
              const targetEl = ev.target instanceof Element ? ev.target : ev.target?.parentElement;
              if (targetEl?.closest('a') || window.getSelection?.()?.toString()) return;
              card.querySelector('a.sc-show-card-link')?.click();
            });
            return card;
          })
        );
        const layersStrip = el(
          'div',
          { className: 'sc-show-layers' },
          [
            el('strong', { textContent: t.designFoundations || t.layersLabel }),
            ...t.layers.map(([mark, label, href]) =>
              buildLink(
                label,
                href,
                { className: 'sc-show-layer-link' },
                [el('img', { src: markUrl(mark, dark), alt: '', width: 16, height: 16 })]
              )
            ),
          ]
        );
        const foundationsHost = document.getElementById('design-foundations-host');
        if (foundationsHost) {
          foundationsHost.replaceChildren(
            el('div', { className: 'sc-show-root', 'data-dark': String(dark) }, [layersStrip])
          );
        }

        const headingText =
          (typeof window !== 'undefined' && window.__SC_SHELL_DATA__?.strings?.referencePlatformHeading) ||
          t.heading;
        const frameChildren = [
          el('div', { className: 'sc-show-head' }, [
            el('h2', { id: 'sc-show-platform-heading', className: 'sc-show-title', textContent: headingText }),
            el('div', { className: 'sc-show-marks', 'aria-label': 'SoftCloud capability marks' }, marks),
            directoryLink,
          ]),
          grid,
        ];
        if (!foundationsHost) {
          frameChildren.push(layersStrip);
        }

        wrapper.append(
          el('section', { className: 'sc-show-platform', 'aria-labelledby': 'sc-show-platform-heading' }, [
            el('img', { className: 'sc-show-bg', src: patternUrl('asterisk', 'architecture', dark), alt: '' }),
            el('div', { className: 'sc-show-frame' }, frameChildren),
          ])
        );
      } else if (mode === 'projects') {
        const grid = el(
          'div',
          { className: 'sc-show-grid' },
          t.projects.map(([mark, badgeKind, badgeText, title, desc, linkPairs]) =>
            el('article', { className: 'sc-show-card' }, [
              el('span', { className: 'sc-show-badge', 'data-kind': badgeKind, textContent: badgeText }),
              el('div', { className: 'sc-show-card-head' }, [
                el('img', { src: markUrl(mark, dark), alt: `${mark} capability mark`, width: 28, height: 28 }),
                el('strong', { textContent: title }),
              ]),
              el('p', { textContent: desc }),
              renderLinkRow(linkPairs),
            ])
          )
        );
        wrapper.append(
          el('section', { className: 'sc-show-platform', 'aria-label': 'SoftCloud engineering pillars and capability marks' }, [
            el('img', { className: 'sc-show-bg', src: patternUrl('path', 'lattice', dark), alt: '' }),
            el('div', { className: 'sc-show-frame' }, [grid]),
          ])
        );
      } else if (t.panels && t.panels[mode]) {
        const [family, pattern, badgeKind, badgeText, titleText, bodyText, linkPairs] = t.panels[mode];
        const linkChildren = [];
        linkPairs.forEach(([label, href], idx) => {
          if (idx > 0) linkChildren.push(' · ');
          linkChildren.push(buildLink(label, href));
        });

        wrapper.append(
          el('section', { className: 'sc-show-panel', 'aria-label': titleText }, [
            el('img', { className: 'sc-show-bg', src: patternUrl(family, pattern, dark), alt: '' }),
            el('div', { className: 'sc-show-panel-card' }, [
              el('div', { className: 'sc-show-card-head' }, [
                el('img', { src: markUrl(family, dark), alt: `${family} capability mark`, width: 44, height: 44 }),
                el('div', {}, [
                  el('span', { className: 'sc-show-badge', 'data-kind': badgeKind, textContent: badgeText }),
                  el('h3', { textContent: titleText }),
                ]),
              ]),
              el('p', {}, [bodyText, ' ', ...linkChildren]),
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
