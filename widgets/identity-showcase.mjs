/**
 * widgets/identity-showcase.mjs
 * Self-hosted MyST anywidget framing the SoftCloud World Model across the
 * homepage, projects directory, and individual capability pillar dossiers
 * using Visual Identity rc.4 marks and geometric grammar patterns.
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
    eyebrow: 'SOFTCLOUD REFERENCE PLATFORM · FOUR ENGINEERING PILLARS & IDENTITY RC.4',
    heading: 'One reproducible world across systems, registries, lexicons, and access.',
    cards: [
      [
        'triskelion',
        'Systems & Laboratories',
        '/projects/freebsd-lab',
        'SoftCloud Node Linux VMs and privilege-separated FreeBSD VNET jail / vm-bhyve notebooks.',
        [['Node Linux', '/linux'], ['FreeBSD Lab', '/projects/freebsd-lab']],
      ],
      [
        'path',
        'Internet Registries',
        '/projects/registries',
        'Verifiable daily DNS delegations (NSDB) and merged 5-RIR IPv4/IPv6/ASN datasets (RIRDB).',
        [['NSDB & RIRDB', '/projects/registries']],
      ],
      [
        'asterisk',
        'Lexical Intelligence',
        '/projects/tokendb',
        'CAS segmentation lexicons, CT Names Tiles, C Viterbi decoders, and holdout backtests (TokenDB).',
        [['TokenDB & Market', '/projects/tokendb']],
      ],
      [
        'cross',
        'Security, Access & Routing',
        '/projects/browser-gateway',
        'Isolated Firefox ESR MCP gateway with Ed25519 audit logs, FreeIPA, and networks.solutions.',
        [['Browser Gateway', '/projects/browser-gateway'], ['FreeIPA', '/freeipa']],
      ],
    ],
    layersLabel: 'Reference Platform foundation:',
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
        'Node Linux & FreeBSD Lab',
        'Reproducible Linux Kubernetes node builds and VNET jail / vm-bhyve JupyterLab execution.',
        [['Node Linux', '/linux'], ['FreeBSD Lab', '/projects/freebsd-lab']],
      ],
      [
        'path',
        'canonical',
        'Path · Internet Registries',
        'NSDB & RIRDB',
        'Daily ICANN CZDS DNS delegations and merged 5-RIR number allocations with SHA-256 provenance.',
        [['Registries dossier', '/projects/registries']],
      ],
      [
        'asterisk',
        'canonical',
        'Asterisk · Lexical Intelligence',
        'TokenDB & Lexical Market',
        'Content-addressed DNS/CT segmentation lexicons, Viterbi/compound engines, and appraisal backtests.',
        [['TokenDB dossier', '/projects/tokendb']],
      ],
      [
        'cross',
        'canonical',
        'Cross · Security & Access',
        'Browser Gateway & FreeIPA',
        'Isolated Firefox ESR MCP gateway with Ed25519 audit chain; FreeIPA keeps upstream identity.',
        [['Browser Gateway', '/projects/browser-gateway'], ['FreeIPA', '/freeipa']],
      ],
      [
        'junction',
        'experimental',
        'Junction · Conditional',
        'networks.solutions',
        'Network routing and classification workspace retaining crimson/coral junction architecture and HC.',
        [['Registry details', '/identity/applications']],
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
    eyebrow: 'PLATFORMA REFERENCYJNA SOFTCLOUD · CZTERY FILARY I SYSTEM TOŻSAMOŚCI RC.4',
    heading: 'Spójny ekosystem systemów, rejestrów danych, leksykonów i bramek dostępu.',
    cards: [
      ['triskelion', 'Systemy i laboratoria', '/projects/freebsd-lab', 'Obrazy węzłów Node Linux oraz izolowane jądra VNET jail / vm-bhyve w FreeBSD Lab.', [['Node Linux', '/pl/linux'], ['FreeBSD Lab', '/projects/freebsd-lab']]],
      ['path', 'Rejestry internetowe', '/projects/registries', 'Codzienne delegacje DNS (NSDB) oraz połączone zasoby 5 RIR IPv4/IPv6/ASN (RIRDB).', [['NSDB i RIRDB', '/projects/registries']]],
      ['asterisk', 'Inteligencja leksykalna', '/projects/tokendb', 'Leksykony segmentacji CAS, CT Names Tiles, dekodery Viterbiego i backtesty (TokenDB).', [['TokenDB i rynek', '/projects/tokendb']]],
      ['cross', 'Bezpieczeństwo i dostęp', '/projects/browser-gateway', 'Izolowana brama MCP Firefox ESR z łańcuchem Ed25519, FreeIPA i networks.solutions.', [['Browser Gateway', '/projects/browser-gateway'], ['FreeIPA', '/pl/freeipa']]],
    ],
    layersLabel: 'Fundamenty platformy:',
    layers: [
      ['asterisk', 'Identyfikacja wizualna rc.4', '/identity'],
      ['cross', 'Laboratorium geometrii', '/identity/specimen'],
      ['junction', 'System projektowy', '/design-system'],
      ['path', 'Dowód konstrukcji', '/identity-geometry'],
    ],
    projects: [
      ['triskelion', 'canonical', 'Triskelion · Systemy i laboratoria', 'Node Linux i FreeBSD Lab', 'Powtarzalne obrazy węzłów Kubernetes i wykonanie w jailach VNET / vm-bhyve.', [['Node Linux', '/pl/linux'], ['FreeBSD Lab', '/projects/freebsd-lab']]],
      ['path', 'canonical', 'Path · Rejestry danych', 'NSDB i RIRDB', 'Dzienne migawki delegacji DNS CZDS i alokacji RIR z sumami kontrolnymi SHA-256.', [['Dokumentacja rejestrów', '/projects/registries']]],
      ['asterisk', 'canonical', 'Asterisk · Analiza leksykalna', 'TokenDB i Lexical Market', 'Leksykony segmentacji CAS, indeksy złożeń w C oraz walidacja wycen domen.', [['Dokumentacja TokenDB', '/projects/tokendb']]],
      ['cross', 'canonical', 'Cross · Bezpieczeństwo i bramy', 'Browser Gateway i FreeIPA', 'Izolowana brama Firefox ESR z audytem Ed25519; FreeIPA zachowuje własną tożsamość.', [['Browser Gateway', '/projects/browser-gateway'], ['FreeIPA', '/pl/freeipa']]],
      ['junction', 'experimental', 'Junction · Warunkowy', 'networks.solutions', 'Logika trasowania i klasyfikacji zachowująca architekturę i wariant HC znaku junction.', [['Rejestr', '/identity/applications']]],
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
    eyebrow: 'SOFTCLOUD-REFERENZPLATTFORM · VIER SÄULEN & IDENTITÄTSSYSTEM RC.4',
    heading: 'Eine reproduzierbare Plattform für Systeme, Registerdaten, Lexika und Zugriff.',
    cards: [
      ['triskelion', 'Systeme & Labore', '/projects/freebsd-lab', 'Node-Linux-Images und privileggetrennte FreeBSD-VNET-Jail- / vm-bhyve-Notebooks.', [['Node Linux', '/de/linux'], ['FreeBSD Lab', '/projects/freebsd-lab']]],
      ['path', 'Internet-Register', '/projects/registries', 'Tägliche DNS-Delegationen (NSDB) und vereinte 5-RIR-IPv4/IPv6/ASN-Datensätze (RIRDB).', [['NSDB & RIRDB', '/projects/registries']]],
      ['asterisk', 'Lexikalische Intelligenz', '/projects/tokendb', 'CAS-Lexika, CT Names Tiles, C-Viterbi-Decoder und Backtests (TokenDB).', [['TokenDB & Markt', '/projects/tokendb']]],
      ['cross', 'Sicherheit & Zugang', '/projects/browser-gateway', 'Isoliertes Firefox-ESR-MCP-Gateway mit Ed25519-Audit, FreeIPA und networks.solutions.', [['Browser Gateway', '/projects/browser-gateway'], ['FreeIPA', '/de/freeipa']]],
    ],
    layersLabel: 'Plattform-Fundament:',
    layers: [
      ['asterisk', 'Visuelle Identität rc.4', '/identity'],
      ['cross', 'Geometrisches Labor', '/identity/specimen'],
      ['junction', 'Designsystem', '/design-system'],
      ['path', 'Konstruktionsbeweis', '/identity-geometry'],
    ],
    projects: [
      ['triskelion', 'canonical', 'Triskelion · Systeme & Labore', 'Node Linux & FreeBSD Lab', 'Reproduzierbare Kubernetes-Nodes und VNET-Jail- / vm-bhyve-Ausführung.', [['Node Linux', '/de/linux'], ['FreeBSD Lab', '/projects/freebsd-lab']]],
      ['path', 'canonical', 'Path · Internet-Register', 'NSDB & RIRDB', 'Tägliche ICANN-CZDS-Delegationen und 5-RIR-Allokationen mit SHA-256-Nachweisen.', [['Register-Dossier', '/projects/registries']]],
      ['asterisk', 'canonical', 'Asterisk · Lexik & Suche', 'TokenDB & Lexical Market', 'Inhaltsadressierte DNS/CT-Lexika, Viterbi-Dekomposition und Bewertungs-Backtests.', [['TokenDB-Dossier', '/projects/tokendb']]],
      ['cross', 'canonical', 'Cross · Sicherheit & Zugang', 'Browser Gateway & FreeIPA', 'Isoliertes Firefox-ESR-Gateway mit Ed25519-Prüfkette; FreeIPA behält eigene Marke.', [['Browser Gateway', '/projects/browser-gateway'], ['FreeIPA', '/de/freeipa']]],
      ['junction', 'experimental', 'Junction · Bedingt', 'networks.solutions', 'Routing- und Klassifizierungslogik mit karminroter junction-Architektur und HC.', [['Register', '/identity/applications']]],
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
    eyebrow: 'PLATAFORMA DE REFERENCIA SOFTCLOUD · CUATRO PILARES E IDENTIDAD RC.4',
    heading: 'Un entorno reproducible entre sistemas, registros, léxicos y acceso.',
    cards: [
      ['triskelion', 'Sistemas y laboratorios', '/projects/freebsd-lab', 'Imágenes Node Linux y ejecución aislada en cárceles VNET / vm-bhyve.', [['Node Linux', '/es/linux'], ['FreeBSD Lab', '/projects/freebsd-lab']]],
      ['path', 'Registros de Internet', '/projects/registries', 'Delegaciones DNS diarias (NSDB) y asignaciones IP/ASN de los 5 RIR (RIRDB).', [['NSDB y RIRDB', '/projects/registries']]],
      ['asterisk', 'Inteligencia léxica', '/projects/tokendb', 'Léxicos CAS, CT Names Tiles, decodificadores Viterbi y backtesting (TokenDB).', [['TokenDB y mercado', '/projects/tokendb']]],
      ['cross', 'Seguridad y acceso', '/projects/browser-gateway', 'Pasarela MCP aislada Firefox ESR con cadena Ed25519, FreeIPA y networks.solutions.', [['Browser Gateway', '/projects/browser-gateway'], ['FreeIPA', '/es/freeipa']]],
    ],
    layersLabel: 'Base de la plataforma:',
    layers: [
      ['asterisk', 'Identidad visual rc.4', '/identity'],
      ['cross', 'Laboratorio geométrico', '/identity/specimen'],
      ['junction', 'Sistema de diseño', '/design-system'],
      ['path', 'Prueba geométrica', '/identity-geometry'],
    ],
    projects: [
      ['triskelion', 'canonical', 'Triskelion · Sistemas', 'Node Linux y FreeBSD Lab', 'Compilaciones reproducibles Kubernetes y ejecución aislada VNET / vm-bhyve.', [['Node Linux', '/es/linux'], ['FreeBSD Lab', '/projects/freebsd-lab']]],
      ['path', 'canonical', 'Path · Registros', 'NSDB y RIRDB', 'Delegaciones DNS de ICANN CZDS y recursos RIR con verificación SHA-256.', [['Registros', '/projects/registries']]],
      ['asterisk', 'canonical', 'Asterisk · Léxicos', 'TokenDB y Lexical Market', 'Léxicos CAS de segmentación, motores Viterbi en C y backtesting de dominios.', [['TokenDB', '/projects/tokendb']]],
      ['cross', 'canonical', 'Cross · Seguridad', 'Browser Gateway y FreeIPA', 'Pasarela aislada Firefox ESR con auditoría Ed25519; FreeIPA mantiene su identidad.', [['Browser Gateway', '/projects/browser-gateway'], ['FreeIPA', '/es/freeipa']]],
      ['junction', 'experimental', 'Junction · Condicional', 'networks.solutions', 'Enrutamiento y clasificación con arquitectura junction y variante de alto contraste.', [['Registro', '/identity/applications']]],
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
    eyebrow: 'PLATEFORME DE RÉFÉRENCE SOFTCLOUD · QUATRE PILIERS ET IDENTITÉ RC.4',
    heading: 'Un univers reproductible : systèmes, registres Internet, lexiques et accès.',
    cards: [
      ['triskelion', 'Systèmes et laboratoires', '/projects/freebsd-lab', 'Nœuds Node Linux et carnets isolés sous cages VNET FreeBSD / vm-bhyve.', [['Node Linux', '/fr/linux'], ['FreeBSD Lab', '/projects/freebsd-lab']]],
      ['path', 'Registres Internet', '/projects/registries', 'Délégations DNS quotidiennes (NSDB) et allocations IP/ASN 5-RIR (RIRDB).', [['NSDB et RIRDB', '/projects/registries']]],
      ['asterisk', 'Intelligence lexicale', '/projects/tokendb', 'Lexiques CAS, CT Names Tiles, décodeurs Viterbi en C et backtests (TokenDB).', [['TokenDB et marché', '/projects/tokendb']]],
      ['cross', 'Sécurité et accès', '/projects/browser-gateway', 'Passerelle MCP Firefox ESR isolée avec chaîne Ed25519, FreeIPA et networks.solutions.', [['Browser Gateway', '/projects/browser-gateway'], ['FreeIPA', '/fr/freeipa']]],
    ],
    layersLabel: 'Socle de la plateforme :',
    layers: [
      ['asterisk', 'Identité visuelle rc.4', '/identity'],
      ['cross', 'Laboratoire géométrique', '/identity/specimen'],
      ['junction', 'Système de design', '/design-system'],
      ['path', 'Preuve géométrique', '/identity-geometry'],
    ],
    projects: [
      ['triskelion', 'canonical', 'Triskelion · Systèmes', 'Node Linux et FreeBSD Lab', 'Builds reproductibles Kubernetes et exécution isolée sous VNET / vm-bhyve.', [['Node Linux', '/fr/linux'], ['FreeBSD Lab', '/projects/freebsd-lab']]],
      ['path', 'canonical', 'Path · Registres Internet', 'NSDB et RIRDB', 'Délégations DNS CZDS et allocations 5-RIR accompagnées de preuves SHA-256.', [['Registres', '/projects/registries']]],
      ['asterisk', 'canonical', 'Asterisk · Lexiques', 'TokenDB et Lexical Market', 'Lexiques CAS de segmentation, moteurs Viterbi C et évaluation temporelle.', [['TokenDB', '/projects/tokendb']]],
      ['cross', 'canonical', 'Cross · Sécurité', 'Browser Gateway et FreeIPA', 'Passerelle Firefox ESR isolée avec audit Ed25519 ; FreeIPA garde son identité.', [['Browser Gateway', '/projects/browser-gateway'], ['FreeIPA', '/fr/freeipa']]],
      ['junction', 'experimental', 'Junction · Conditionnel', 'networks.solutions', 'Logique de routage et classification conservant junction et la variante HC.', [['Registre', '/identity/applications']]],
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
.sc-show-card a:focus-visible, .sc-show-layers a:focus-visible { outline: 2px solid #2458ae; outline-offset: 2px; border-radius: 3px; }
.sc-show-card p, .sc-show-panel p {
  margin: 0;
  font-size: 0.84rem;
  line-height: 1.5;
  color: var(--s-muted);
}
.sc-show-sublinks {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 0.75rem;
  font-size: 0.78rem;
  margin-top: 0.15rem;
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
.sc-show-eyebrow{font-size:max(14px,.8rem)}
.sc-show-title{font-size:clamp(1.5rem,1.1rem + 2cqi,2.2rem)}
.sc-show-grid{grid-template-columns:minmax(0,1fr);gap:0}
@container showcase (min-width:36rem){.sc-show-grid{grid-template-columns:repeat(2,minmax(0,1fr));column-gap:2rem}}
@container showcase (min-width:72rem){.sc-show-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
.sc-show-card{background:none;border:0;border-top:1px solid var(--s-border);border-radius:0;padding:1rem 0;gap:.5rem}
.sc-show-card a{font-size:max(16px,1.05rem)}
.sc-show-card p,.sc-show-panel p{font-size:max(16px,1rem);line-height:1.5}
.sc-show-sublinks{font-size:max(14px,.9rem);gap:.25rem 1rem}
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
    const directoryLink = host.querySelector(':scope > a.project-directory');

    const styleNode = el('style', { textContent: SHOWCASE_CSS });
    const wrapper = el('div', { className: 'sc-show-root' });
    host.append(styleNode, wrapper);

    function markUrl(name, dark) {
      return `${base}svg/${name}${dark ? '-dark' : ''}.svg`;
    }
    function patternUrl(name, pattern, dark) {
      return `${base}graphics/${dark ? 'dark' : 'light'}/${name}/pattern/${pattern}.svg`;
    }
    function renderLinkRow(linkPairs) {
      const children = [];
      linkPairs.forEach(([label, href], idx) => {
        if (idx > 0) children.push(' · ');
        children.push(el('a', { href, textContent: label }));
      });
      return el('div', { className: 'sc-show-sublinks' }, children);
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
          t.cards.map(([mark, title, href, desc, sublinks]) =>
            el('div', { className: 'sc-show-card' }, [
              el('div', { className: 'sc-show-card-head' }, [
                el('img', { src: markUrl(mark, dark), alt: '', width: 24, height: 24 }),
                el('a', { href, textContent: title }),
              ]),
              el('p', { textContent: desc }),
              renderLinkRow(sublinks),
            ])
          )
        );
        const layersStrip = el(
          'div',
          { className: 'sc-show-layers' },
          [
            el('strong', { textContent: t.layersLabel }),
            ...t.layers.map(([mark, label, href]) =>
              el('a', { className: 'sc-show-layer-link', href }, [
                el('img', { src: markUrl(mark, dark), alt: '', width: 16, height: 16 }),
                label,
              ])
            ),
          ]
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
                directoryLink,
              ]),
              grid,
              layersStrip,
            ]),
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
                el('img', { src: markUrl(mark, dark), alt: `${mark} capability mark`, width: 32, height: 32 }),
                el('strong', { textContent: title }),
              ]),
              el('p', { textContent: desc }),
              renderLinkRow(linkPairs),
            ])
          )
        );
        wrapper.append(
          el('section', { className: 'sc-show-panel', 'aria-label': 'SoftCloud engineering pillars and capability marks' }, [
            el('img', { className: 'sc-show-bg', src: patternUrl('path', 'lattice', dark), alt: '' }),
            el('div', { className: 'sc-show-frame' }, [grid]),
          ])
        );
      } else if (t.panels && t.panels[mode]) {
        const [family, pattern, badgeKind, badgeText, titleText, bodyText, linkPairs] = t.panels[mode];
        const linkChildren = [];
        linkPairs.forEach(([label, href], idx) => {
          if (idx > 0) linkChildren.push(' · ');
          linkChildren.push(el('a', { href, textContent: label }));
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
