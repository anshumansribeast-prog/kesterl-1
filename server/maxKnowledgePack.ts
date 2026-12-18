import type { VerifiedFact } from '../src/types/assistant.ts';

export interface MaxKnowledgeSeedEntry {
  id: string;
  topic: string;
  category: string;
  summary: string;
  sourceUrls: string[];
  sourceTitles: string[];
  confidence: number;
  keywords: string[];
  summaryHi?: string;
  detailsHi?: string;
}

const VERIFIED_DATE = '2026-12-17T00:00:00.000Z';

export const MAX_KNOWLEDGE_FOUNDATION_PACK: MaxKnowledgeSeedEntry[] = [
  {
    id: 'fact-max-transformers-llm',
    topic: 'Transformer Architecture and Self-Attention in Large Language Models',
    category: 'AI & ML',
    keywords: ['transformer', 'attention', 'self-attention', 'llm', 'token', 'context window', 'neural network'],
    summary:
      'Transformers (Vaswani et al., 2017) replace recurrence with multi-head scaled dot-product self-attention, computing Query, Key, and Value projections in parallel across tokens. Positional encodings preserve sequence order, while pre-training on next-token prediction followed by instruction tuning and preference alignment produces general-purpose reasoning and coding capabilities.',
    summaryHi:
      'ट्रांसफ़ॉर्मर आर्किटेक्चर (2017) में Multi-Head Self-Attention तकनीक प्रत्येक शब्द/टोकन के बीच संबंध एक साथ समझती है। यही आधुनिक Large Language Models (LLMs) को कोडिंग, अनुवाद और गहन रीज़निंग की क्षमता देता है।',
    sourceUrls: ['https://arxiv.org/abs/1706.03762'],
    sourceTitles: ['Vaswani et al. — Attention Is All You Need (arXiv)'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-rag-vectors',
    topic: 'Retrieval-Augmented Generation (RAG) and Hybrid Vector Search',
    category: 'AI & ML',
    keywords: ['rag', 'retrieval augmented', 'vector database', 'embeddings', 'bm25', 'hybrid search', 'chunking'],
    summary:
      'Retrieval-Augmented Generation grounds language model answers in external verified documents before generation. Production RAG pipelines combine structure-aware document chunking, dense vector cosine similarity, sparse lexical BM25 matching, metadata/tenant filtering, and strict citation checks to minimize hallucinations.',
    summaryHi:
      'RAG (Retrieval-Augmented Generation) उत्तर देने से पहले सत्यापित डेटाबेस और वेक्टर इंडेक्स से सटीक जानकारी निकालता है, जिससे मनगढ़ंत उत्तर (hallucinations) कम होते हैं।',
    sourceUrls: ['https://arxiv.org/abs/2005.11401'],
    sourceTitles: ['Lewis et al. — Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-prompt-eval',
    topic: 'Structured Outputs, Function Calling, and AI Evaluation Benchmarks',
    category: 'AI & ML',
    keywords: ['structured output', 'function calling', 'tool use', 'benchmark', 'evaluation', 'json schema'],
    summary:
      'Reliable agentic AI systems constrain model outputs via JSON Schema validation, execute deterministic external tools (arithmetic, database lookups, code sandboxes) rather than guessing calculations, and regress changes continuously against versioned golden evaluation suites.',
    sourceUrls: ['https://ai.google.dev/gemini-api/docs/structured-output'],
    sourceTitles: ['Google AI for Developers — Structured Output & Tool Calling'],
    confidence: 0.98,
  },
  {
    id: 'fact-max-postgres-internals',
    topic: 'PostgreSQL B-Tree, GIN, MVCC, and Query Execution Plans',
    category: 'Databases',
    keywords: ['postgres', 'postgresql', 'mvcc', 'b-tree', 'gin', 'explain analyze', 'acid', 'sql transaction'],
    summary:
      'PostgreSQL guarantees ACID transactions using Multi-Version Concurrency Control (MVCC), allowing non-blocking concurrent reads alongside row-level writes. Composite B-Tree indexes speed equality and range scans, GIN indexes accelerate JSONB and full-text search, and EXPLAIN (ANALYZE, BUFFERS) reveals actual execution costs.',
    summaryHi:
      'PostgreSQL में MVCC के कारण रीड और राइट क्वेरी एक-दूसरे को ब्लॉक नहीं करतीं, जबकि B-Tree और GIN इंडेक्स डेटा खोज को कई गुना तेज़ बनाते हैं।',
    sourceUrls: ['https://www.postgresql.org/docs/current/mvcc-intro.html'],
    sourceTitles: ['PostgreSQL Official Documentation — MVCC & Concurrency Control'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-sqlite-wal',
    topic: 'SQLite Write-Ahead Logging (WAL), Indexes, and Embedded Durability',
    category: 'Databases',
    keywords: ['sqlite', 'wal', 'write-ahead log', 'embedded database', 'pragma', 'foreign keys'],
    summary:
      'SQLite is a serverless, transactional SQL engine storing an entire relational database in a single cross-platform file. Enabling PRAGMA journal_mode = WAL allows concurrent readers during writes, while PRAGMA foreign_keys = ON enforces referential integrity across normalized tables.',
    sourceUrls: ['https://www.sqlite.org/wal.html'],
    sourceTitles: ['SQLite Official Documentation — Write-Ahead Logging'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-distributed-raft',
    topic: 'Distributed Consensus Algorithms: Raft and Paxos',
    category: 'Distributed Systems',
    keywords: ['raft', 'paxos', 'consensus', 'distributed systems', 'cap theorem', 'leader election', 'quorum'],
    summary:
      'Consensus protocols like Raft and Multi-Paxos enable replicated state machines to agree on an ordered log despite node crashes and network partitions. Raft decomposes consensus into randomized-timeout leader election, log replication across a strict majority quorum (N/2 + 1), and safety invariants ensuring committed entries never vanish.',
    sourceUrls: ['https://raft.github.io/raft.pdf'],
    sourceTitles: ['Ongaro & Ousterhout — In Search of an Understandable Consensus Algorithm (Raft)'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-oauth-pkce',
    topic: 'OAuth 2.0, OpenID Connect (OIDC), PKCE, and JWT Security',
    category: 'Cybersecurity',
    keywords: ['oauth', 'oidc', 'pkce', 'jwt', 'csrf', 'state parameter', 'refresh token'],
    summary:
      'OAuth 2.0 delegates API authorization while OpenID Connect adds an ID token for user identity. Modern browser and mobile clients must use Authorization Code flow with PKCE (Proof Key for Code Exchange), bind CSRF state to the session, store sensitive tokens in HttpOnly SameSite cookies, and never embed client secrets in frontend bundles.',
    sourceUrls: ['https://datatracker.ietf.org/doc/html/rfc7636'],
    sourceTitles: ['IETF RFC 7636 — Proof Key for Code Exchange (PKCE)'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-owasp-top10',
    topic: 'OWASP Top 10 Web Application Security Risks and Mitigations',
    category: 'Cybersecurity',
    keywords: ['owasp', 'sql injection', 'xss', 'ssrf', 'broken access control', 'csrf', 'idor'],
    summary:
      'The OWASP Top 10 highlights Broken Access Control (prevented via server-side RBAC/ownership checks on every request), Cryptographic Failures (Argon2/scrypt passwords + TLS 1.3), Injection (parameterized prepared statements), Insecure Design, and Server-Side Request Forgery (SSRF — blocked via private/link-local IP allowlist & DNS checks).',
    summaryHi:
      'OWASP Top 10 वेब सुरक्षा के प्रमुख ख़तरों—जैसे Broken Access Control, SQL Injection, XSS और SSRF—से बचने के लिए सर्वर-साइड वैलिडेशन और पैरामीटराइज़्ड क्वेरी अनिवार्य हैं।',
    sourceUrls: ['https://owasp.org/www-project-top-ten/'],
    sourceTitles: ['OWASP Foundation — OWASP Top 10 Web Application Security Risks'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-cryptography',
    topic: 'Modern Cryptography: AES-GCM, ChaCha20-Poly1305, Ed25519, and Argon2',
    category: 'Cybersecurity',
    keywords: ['cryptography', 'aes-gcm', 'chacha20', 'ed25519', 'argon2', 'sha-256', 'hmac'],
    summary:
      'Modern authenticated encryption relies on AEAD ciphers such as AES-256-GCM or ChaCha20-Poly1305 with unique nonces to guarantee both confidentiality and integrity. Digital signatures favor Ed25519 or ECDSA P-256, while password hashing requires memory-hard functions like Argon2id or scrypt rather than fast SHA-256.',
    sourceUrls: ['https://csrc.nist.gov/projects/block-cipher-techniques'],
    sourceTitles: ['NIST Computer Security Resource Center — Authenticated Encryption'],
    confidence: 0.98,
  },
  {
    id: 'fact-max-http3-quic',
    topic: 'HTTP/2 vs HTTP/3 (QUIC) Multiplexing and Transport Latency',
    category: 'Networking',
    keywords: ['http/3', 'http3', 'quic', 'http/2', 'head of line blocking', 'tcp', 'udp'],
    summary:
      'HTTP/2 introduced stream multiplexing over a single TCP connection, which still suffers TCP-level head-of-line blocking under packet loss. HTTP/3 runs over QUIC (UDP-based with built-in TLS 1.3 encryption), enabling independent stream recovery, faster 0-RTT/1-RTT connection establishment, and connection migration across mobile networks.',
    sourceUrls: ['https://datatracker.ietf.org/doc/html/rfc9114'],
    sourceTitles: ['IETF RFC 9114 — HTTP/3 Specification'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-tcp-dns',
    topic: 'TCP Congestion Control, DNS Resolution, and Anycast Routing',
    category: 'Networking',
    keywords: ['tcp', 'dns', 'anycast', 'congestion control', 'bbr', 'bgp', 'latency'],
    summary:
      'DNS translates human hostnames to IP addresses hierarchically via recursive resolvers, root servers, TLDs, and authoritative records cached by TTL. TCP governs reliable transport via sliding windows and congestion control algorithms (CUBIC, BBR), while Anycast BGP announces one IP from multiple global edge POPs to route users to the nearest server.',
    sourceUrls: ['https://datatracker.ietf.org/doc/html/rfc1035'],
    sourceTitles: ['IETF RFC 1035 — Domain Names Implementation and Specification'],
    confidence: 0.98,
  },
  {
    id: 'fact-max-linux-kernel',
    topic: 'Linux Process Scheduling, Virtual Memory, and systemd Services',
    category: 'Systems & Cloud',
    keywords: ['linux', 'systemd', 'virtual memory', 'cfs', 'eevdf', 'process', 'page cache', 'cgroups'],
    summary:
      'The Linux kernel manages CPU fairness via EEVDF/CFS schedulers, maps isolated process address spaces through multi-level page tables and copy-on-write fork semantics, and accelerates disk I/O with unified page cache. On modern servers, systemd supervises service lifecycles, socket activation, resource limits, and structured journald logs.',
    sourceUrls: ['https://www.kernel.org/doc/html/latest/scheduler/index.html'],
    sourceTitles: ['The Linux Kernel Documentation — Process Scheduler & Memory'],
    confidence: 0.98,
  },
  {
    id: 'fact-max-docker-k8s',
    topic: 'Docker Containers, Linux Namespaces, cgroups, and Kubernetes Orchestration',
    category: 'DevOps',
    keywords: ['docker', 'kubernetes', 'namespaces', 'cgroups', 'container', 'pod', 'multi-stage build'],
    summary:
      'Containers isolate processes cleanly on a shared host kernel using Linux namespaces (PID, NET, MNT, UTS, IPC) and enforce CPU/memory quotas through cgroups v2. Multi-stage Docker builds strip compilers from production images, while Kubernetes schedules pods declaratively with readiness probes, rolling updates, and horizontal autoscaling.',
    sourceUrls: ['https://kubernetes.io/docs/concepts/overview/what-is-kubernetes/'],
    sourceTitles: ['Kubernetes Official Documentation — Cluster Architecture'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-opentelemetry',
    topic: 'Microservices Observability: OpenTelemetry Traces, Metrics, and Structured Logs',
    category: 'Systems & Cloud',
    keywords: ['opentelemetry', 'observability', 'distributed tracing', 'metrics', 'structured logs', 'prometheus'],
    summary:
      'Production observability correlates three telemetry pillars: structured JSON logs, time-series metrics (latency histograms p50/p95/p99, error rates, saturation), and distributed traces propagating W3C TraceContext spans across async queues and microservices via OpenTelemetry.',
    sourceUrls: ['https://opentelemetry.io/docs/concepts/what-is-opentelemetry/'],
    sourceTitles: ['OpenTelemetry Documentation — Traces, Metrics, and Logs'],
    confidence: 0.98,
  },
  {
    id: 'fact-max-pwa-offline',
    topic: 'Progressive Web Apps (PWAs), Service Workers, and IndexedDB Storage',
    category: 'Web Engineering',
    keywords: ['pwa', 'service worker', 'indexeddb', 'offline first', 'manifest', 'cache api'],
    summary:
      'Progressive Web Apps combine a Web App Manifest with an HTTPS-registered Service Worker proxy that intercepts network requests for instant app-shell caching and offline resilience. Pair Cache Storage for static assets with IndexedDB for structured local records and background sync once connectivity returns.',
    sourceUrls: ['https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps'],
    sourceTitles: ['MDN Web Docs — Progressive Web Apps (PWAs)'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-wasm',
    topic: 'WebAssembly (WASM) Binary Format, Sandboxing, and Browser Runtime',
    category: 'Web Engineering',
    keywords: ['webassembly', 'wasm', 'sandbox', 'linear memory', 'wasi', 'emscripten', 'rust wasm'],
    summary:
      'WebAssembly is a portable, compact binary instruction format executing at near-native speed inside a memory-safe browser or WASI sandbox. Languages like Rust, C/C++, and Go compile to WASM for client-side image/video editing, CAD engines, cryptography, and embedded database runtimes.',
    sourceUrls: ['https://webassembly.org/docs/high-level-goals/'],
    sourceTitles: ['WebAssembly Specification — High-Level Goals & Architecture'],
    confidence: 0.98,
  },
  {
    id: 'fact-max-python-asyncio',
    topic: 'Modern Python Type Hints, Asyncio Event Loop, and FastAPI',
    category: 'Software Engineering',
    keywords: ['python', 'asyncio', 'fastapi', 'pydantic', 'type hints', 'gil', 'coroutine'],
    summary:
      'Modern Python combines static PEP 484/585/604 type annotations checked by mypy/pyright with asyncio coroutines (async/await) for high-concurrency network I/O. Frameworks like FastAPI pair Pydantic v2 validation with OpenAPI schema generation for clean, strongly typed backend APIs.',
    summaryHi:
      'आधुनिक Python में Type Hints, Asyncio (async/await) और FastAPI/Pydantic की मदद से तेज़, टाइप-सुरक्षित और स्केलेबल बैकएंड API बनाए जाते हैं।',
    sourceUrls: ['https://docs.python.org/3/library/asyncio.html'],
    sourceTitles: ['Python Official Documentation — asyncio Asynchronous I/O'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-algorithms-dsa',
    topic: 'Algorithms, Data Structures, Graph Traversal, and Big-O Complexity',
    category: 'Software Engineering',
    keywords: ['big o', 'data structure', 'binary tree', 'hash map', 'dijkstra', 'dynamic programming', 'quicksort'],
    summary:
      'Core algorithmic efficiency depends on choosing the right structure: O(1) average lookup in hash tables, O(log n) search and balanced order in B-Trees/binary search, O((V+E) log V) shortest paths via Dijkstra, and overlapping-subproblem memoization in dynamic programming.',
    sourceUrls: ['https://en.wikipedia.org/wiki/Analysis_of_algorithms'],
    sourceTitles: ['Wikipedia — Analysis of Algorithms & Big-O Complexity'],
    confidence: 0.98,
  },
  {
    id: 'fact-max-astronomy-solar-exoplanets',
    topic: 'Solar System Dynamics, Exoplanets, and Observational Astrophysics',
    category: 'Astronomy & Space',
    keywords: ['solar system', 'planet', 'exoplanet', 'jwst', 'kepler', 'black hole', 'galaxy', 'redshift', 'stars'],
    summary:
      'Kepler’s laws describe elliptical planetary orbits governed by Newtonian and relativistic gravity. Beyond the Solar System, space observatories like Kepler, TESS, Hubble, and JWST detect thousands of exoplanets via transit photometry and radial velocity, and analyze atmospheric biosignature spectra plus high-redshift early galaxies.',
    summaryHi:
      'सौरमंडल में ग्रह केप्लर के नियमों के अनुसार सूर्य की परिक्रमा करते हैं, जबकि JWST और Hubble जैसे स्पेस टेलीस्कोप एक्सोप्लैनेट्स, ब्लैक होल और सुदूर आकाशगंगाओं का अध्ययन करते हैं।',
    sourceUrls: ['https://science.nasa.gov/astrophysics/'],
    sourceTitles: ['NASA Science — Astrophysics & Exoplanet Exploration'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-stellar-black-holes',
    topic: 'Stellar Evolution, Supernovae, Neutron Stars, and Black Holes',
    category: 'Astronomy & Space',
    keywords: ['stellar evolution', 'supernova', 'neutron star', 'schwarzschild', 'event horizon', 'hertzsprung'],
    summary:
      'Stars fuse hydrogen into helium along the main sequence of the Hertzsprung-Russell diagram. Low-mass stars become white dwarfs, whereas massive stars (>8 solar masses) end in core-collapse supernovae leaving dense neutron stars or stellar-mass black holes bounded by an event horizon at the Schwarzschild radius.',
    sourceUrls: ['https://science.nasa.gov/universe/stars/'],
    sourceTitles: ['NASA Universe — Stars, Supernovae, and Black Holes'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-quantum-computing',
    topic: 'Quantum Computing: Qubits, Superposition, Entanglement, and Error Correction',
    category: 'Science & Tech',
    keywords: ['quantum', 'qubit', 'superposition', 'entanglement', 'shor', 'quantum error correction'],
    summary:
      'Unlike classical bits (0 or 1), a qubit exists in coherent complex linear superposition manipulated by unitary quantum gates and multi-qubit entanglement. Fault-tolerant quantum computing requires surface codes and logical qubits to suppress decoherence noise before running algorithms like Shor’s factoring or quantum chemistry simulation.',
    summaryHi:
      'क्वांटम कंप्यूटर Qubits के Superposition और Entanglement सिद्धांतों पर काम करते हैं, जो रसायन सिमुलेशन और जटिल ऑप्टिमाइज़ेशन समस्याओं को तेज़ी से हल करने में सक्षम हैं।',
    sourceUrls: ['https://en.wikipedia.org/wiki/Quantum_computing'],
    sourceTitles: ['Wikipedia — Quantum Computing Principles & Error Correction'],
    confidence: 0.98,
  },
  {
    id: 'fact-max-relativity-physics',
    topic: 'Special and General Relativity, Electromagnetism, and Thermodynamics',
    category: 'Physics',
    keywords: ['relativity', 'einstein', 'thermodynamics', 'entropy', 'maxwell', 'spacetime', 'speed of light'],
    summary:
      'Einstein’s Special Relativity establishes the invariant speed of light in vacuum (c) and mass-energy equivalence (E = mc^2), while General Relativity models gravity as spacetime curvature verified by gravitational lensing and LIGO gravitational waves. Classical thermodynamics links conservation of energy (First Law) with irreversible entropy growth (Second Law).',
    sourceUrls: ['https://en.wikipedia.org/wiki/General_relativity'],
    sourceTitles: ['Wikipedia — General Relativity & Spacetime Physics'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-crispr-genetics',
    topic: 'CRISPR-Cas9 Gene Editing, mRNA Therapeutics, and Molecular Biology',
    category: 'Science & Medicine',
    keywords: ['crispr', 'cas9', 'dna', 'rna', 'mrna', 'genetics', 'genome', 'gene editing'],
    summary:
      'CRISPR-Cas9 uses a programmable guide RNA to direct the Cas9 endonuclease to an exact target DNA sequence adjacent to a PAM motif, enabling precise double-strand cleavage, base editing, or prime editing for inherited blood disorders and functional genomics.',
    sourceUrls: ['https://www.genome.gov/genetics-glossary/CRISPR'],
    sourceTitles: ['National Human Genome Research Institute — CRISPR Overview'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-healthcare-clinical',
    topic: 'Preventive Healthcare, Cardiovascular Screening, and Evidence-Based Medicine',
    category: 'Healthcare',
    keywords: ['healthcare', 'cardiovascular', 'blood pressure', 'diabetes', 'screening', 'preventive medicine', 'triage'],
    summary:
      'Evidence-based clinical care pairs early screening (blood pressure, fasting HbA1c/glucose, lipid panels, age-appropriate cancer screenings) with nutrition, regular aerobic and resistance exercise, vaccination, and timely emergency triage for acute chest pain, stroke signs (FAST), or respiratory distress.',
    summaryHi:
      'निवारक स्वास्थ्य देखभाल (Preventive Healthcare) में नियमित ब्लड प्रेशर, शुगर (HbA1c) और कोलेस्ट्रॉल जाँच, संतुलित आहार, व्यायाम और आपातकालीन लक्षणों की समय पर पहचान शामिल है।',
    sourceUrls: ['https://www.who.int/health-topics/primary-health-care'],
    sourceTitles: ['World Health Organization (WHO) — Primary Health Care & Prevention'],
    confidence: 0.98,
  },
  {
    id: 'fact-max-solar-battery-energy',
    topic: 'Solar Photovoltaics, Lithium-Ion / LFP Batteries, and Grid Storage',
    category: 'Science & Energy',
    keywords: ['solar', 'photovoltaic', 'battery', 'lfp', 'lithium ion', 'energy density', 'grid storage', 'renewable'],
    summary:
      'Monocrystalline silicon solar cells convert sunlight directly into DC electricity via the photovoltaic effect with commercial module efficiencies above 22%. Utility-scale lithium iron phosphate (LFP) batteries offer high thermal stability and 4,000+ cycle lifetimes to balance intermittent wind and solar power on electrical grids.',
    sourceUrls: ['https://www.nrel.gov/research/re-photovoltaics.html'],
    sourceTitles: ['National Renewable Energy Laboratory (NREL) — Photovoltaics & Grid Storage'],
    confidence: 0.98,
  },
  {
    id: 'fact-max-autonomous-ev',
    topic: 'Autonomous Vehicles, Sensor Fusion (LiDAR, Radar, Vision), and EV Powertrains',
    category: 'Automotive & Mobility',
    keywords: ['autonomous vehicle', 'lidar', 'radar', 'sensor fusion', 'adas', 'sae level', 'electric vehicle'],
    summary:
      'SAE Level 2–4 autonomous driving architectures fuse high-dynamic-range cameras, millimeter-wave radar (all-weather velocity), and 3D point-cloud LiDAR to build 360-degree occupancy maps. Downstream prediction and trajectory planners send redundant ISO 26262 ASIL-D commands over steer-by-wire and brake-by-wire buses.',
    sourceUrls: ['https://www.sae.org/standards/content/j3016_202104/'],
    sourceTitles: ['SAE International J3016 — Levels of Driving Automation'],
    confidence: 0.98,
  },
  {
    id: 'fact-max-linear-algebra-ml',
    topic: 'Linear Algebra Foundations for Machine Learning: Matrices, Eigenvalues, and SVD',
    category: 'Mathematics',
    keywords: ['linear algebra', 'matrix', 'eigenvalue', 'eigenvector', 'svd', 'singular value', 'dot product', 'gradient'],
    summary:
      'Neural networks and embeddings represent features as high-dimensional vectors and layers as matrix multiplications. Eigenvalue decomposition and Singular Value Decomposition (SVD) power dimensionality reduction (PCA), low-rank matrix factorization (LoRA), and numerical stability analysis.',
    sourceUrls: ['https://en.wikipedia.org/wiki/Singular_value_decomposition'],
    sourceTitles: ['Wikipedia — Singular Value Decomposition & Matrix Factorization'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-bayesian-statistics',
    topic: 'Bayesian Inference, Probability Theory, and Hypothesis Testing',
    category: 'Mathematics',
    keywords: ['bayes', 'bayesian', 'probability', 'p-value', 'confidence interval', 'standard deviation', 'posterior'],
    summary:
      'Bayes’ theorem updates prior probability P(H) given new observed evidence E via P(H|E) = P(E|H)P(H) / P(E). Paired with frequentist confidence intervals and controlled A/B hypothesis testing, probability theory quantifies uncertainty rigorously across science, finance, and AI.',
    sourceUrls: ['https://en.wikipedia.org/wiki/Bayes%27_theorem'],
    sourceTitles: ['Wikipedia — Bayes Theorem & Statistical Inference'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-calculus-optimization',
    topic: 'Multivariable Calculus, Gradient Descent, and Convex Optimization',
    category: 'Mathematics',
    keywords: ['calculus', 'derivative', 'integral', 'gradient descent', 'adam optimizer', 'convex', 'chain rule'],
    summary:
      'Differential calculus measures instantaneous rates of change while integral calculus accumulates continuous quantities. In machine learning and engineering, the multivariable chain rule computes backpropagation gradients so optimizers like SGD and Adam minimize loss surfaces iteratively.',
    sourceUrls: ['https://en.wikipedia.org/wiki/Gradient_descent'],
    sourceTitles: ['Wikipedia — Gradient Descent & Optimization Theory'],
    confidence: 0.98,
  },
  {
    id: 'fact-max-economics-finance',
    topic: 'Macroeconomics, Compound Interest, Monetary Policy, and Portfolio Diversification',
    category: 'Economics & Finance',
    keywords: ['macroeconomics', 'inflation', 'central bank', 'compound interest', 'diversification', 'etf', 'gdp'],
    summary:
      'Central banks regulate inflation and employment using policy interest rates and liquidity operations. For long-term personal wealth, compounding returns (A = P(1 + r/n)^(nt)) combined with low-cost broad asset diversification balances risk-adjusted yield against inflation erosion.',
    summaryHi:
      'चक्रवृद्धि ब्याज (Compound Interest) और विविधीकृत निवेश (Diversification) दीर्घकालिक संपत्ति निर्माण के मुख्य आधार हैं, जबकि केंद्रीय बैंक ब्याज दरों से मुद्रास्फीति नियंत्रित करते हैं।',
    sourceUrls: ['https://www.imf.org/en/About/Factsheets/Sheets/2023/monetary-policy-and-central-banking'],
    sourceTitles: ['International Monetary Fund (IMF) — Monetary Policy & Macroeconomics'],
    confidence: 0.98,
  },
  {
    id: 'fact-max-semiconductors-euv',
    topic: 'Semiconductor Fabrication, EUV Lithography, FinFET/GAA, and Chip Packaging',
    category: 'Hardware & Tech',
    keywords: ['semiconductor', 'euv', 'lithography', 'transistor', 'finfet', 'gaa', 'chiplet', 'silicon'],
    summary:
      'Leading-edge logic chips pattern nanoscale Gate-All-Around (GAA) nanosheet transistors on silicon wafers using 13.5 nm Extreme Ultraviolet (EUV) lithography. Modern high-performance AI accelerators pair chiplets over high-density silicon interposers alongside HBM (High Bandwidth Memory) stacks.',
    sourceUrls: ['https://en.wikipedia.org/wiki/Extreme_ultraviolet_lithography'],
    sourceTitles: ['Wikipedia — EUV Lithography & Modern Semiconductor Nodes'],
    confidence: 0.98,
  },
  {
    id: 'fact-max-indian-space-isro',
    topic: 'ISRO Space Milestones: Chandrayaan-3, Aditya-L1, and Gaganyaan',
    category: 'Science & Space',
    keywords: ['isro', 'chandrayaan', 'aditya', 'gaganyaan', 'mangalyaan', 'pslv', 'lvm3', 'इसरो', 'चंद्रयान'],
    summary:
      'India’s space agency ISRO achieved the first soft landing near the Moon’s south polar region with Chandrayaan-3 (2023), placed Aditya-L1 at the Sun-Earth L1 Lagrange point for solar corona observations, and operates reliable PSLV and LVM3 orbital launch vehicles alongside the upcoming Gaganyaan crewed mission.',
    summaryHi:
      'इसरो (ISRO) ने चंद्रयान-3 के माध्यम से चंद्रमा के दक्षिणी ध्रुव के पास ऐतिहासिक सॉफ्ट लैंडिंग की और आदित्य-L1 मिशन को सूर्य-पृथ्वी L1 बिंदु पर स्थापित किया।',
    sourceUrls: ['https://www.isro.gov.in/Chandrayaan3.html'],
    sourceTitles: ['ISRO Official Portal — Chandrayaan-3 & Solar Missions'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-indian-constitution-civics',
    topic: 'Constitution of India: Fundamental Rights, Federal Structure, and Governance',
    category: 'History & Civics',
    keywords: ['constitution of india', 'fundamental rights', 'parliament', 'supreme court', 'preamble', 'संविधान'],
    summary:
      'Adopted on November 26, 1949 and enforced on January 26, 1950, the Constitution of India establishes a sovereign, secular, democratic republic with parliamentary governance, an independent judiciary, separation of Union and State powers, and six enforceable Fundamental Rights (Articles 12–35).',
    summaryHi:
      'भारतीय संविधान 26 जनवरी 1950 को लागू हुआ, जो नागरिकों को छह मौलिक अधिकार, स्वतंत्र न्यायपालिका और संघीय लोकतांत्रिक शासन प्रणाली प्रदान करता है।',
    sourceUrls: ['https://legislative.gov.in/constitution-of-india/'],
    sourceTitles: ['Legislative Department, Ministry of Law and Justice — Constitution of India'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-hindi-literature-language',
    topic: 'Hindi Language, Devanagari Script, and Classical/Modern Hindi Literature',
    category: 'Language & Culture',
    keywords: ['hindi', 'devanagari', 'premchand', 'kabir', 'tulsidas', 'grammar', 'हिंदी', 'देवनागरी', 'साहित्य'],
    summary:
      'Written in the phonetic Devanagari abugida script, Hindi descends from Indo-Aryan Sanskrit and Prakrit roots. Its rich literary tradition spans Bhakti poets (Kabir, Tulsidas, Surdas, Mirabai), modern social realism led by Munshi Premchand, and the Chhayavad movement (Jaishankar Prasad, Nirala, Mahadevi Verma).',
    summaryHi:
      'हिंदी भाषा देवनागरी लिपि में लिखी जाती है। इसका साहित्य भक्तिकाल (कबीर, तुलसीदास, सूरदास, मीराबाई) से लेकर मुंशी प्रेमचंद और छायावाद (जयशंकर प्रसाद, निराला, महादेवी वर्मा) तक अत्यंत समृद्ध है।',
    sourceUrls: ['https://en.wikipedia.org/wiki/Hindi_literature'],
    sourceTitles: ['Wikipedia — Hindi Language & Literary Heritage'],
    confidence: 0.98,
  },
  {
    id: 'fact-max-world-history-science',
    topic: 'Industrial Revolutions, Scientific Method, and Modern Computing History',
    category: 'History & Civics',
    keywords: ['industrial revolution', 'scientific method', 'alan turing', 'world wide web', 'tim berners-lee', 'history'],
    summary:
      'Modern technological civilization evolved through the Scientific Revolution (Galileo, Newton), steam and electrical mechanization, Alan Turing’s formalization of computation (1936), the transistor (1947), ARPANET/TCP-IP networking, and Tim Berners-Lee’s invention of the World Wide Web at CERN in 1989.',
    sourceUrls: ['https://home.cern/science/computing/birth-web'],
    sourceTitles: ['CERN — The Birth of the World Wide Web & Computing Milestones'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-education-pedagogy',
    topic: 'Evidence-Based Learning: Active Recall, Spaced Repetition, and Mastery',
    category: 'Education',
    keywords: ['active recall', 'spaced repetition', 'feynman technique', 'learning', 'study', 'pedagogy', 'curriculum'],
    summary:
      'Cognitive science shows active recall (self-testing from memory) combined with spaced repetition intervals and interleaved problem solving produces dramatically stronger long-term retention than passive re-reading. The Feynman Technique builds deep conceptual clarity by explaining complex ideas in plain everyday language.',
    summaryHi:
      'सक्रिय स्मरण (Active Recall), अंतराल दोहराव (Spaced Repetition) और Feynman Technique पढ़ाई की सबसे प्रभावी वैज्ञानिक विधियाँ हैं।',
    sourceUrls: ['https://en.wikipedia.org/wiki/Spaced_repetition'],
    sourceTitles: ['Wikipedia — Spaced Repetition & Cognitive Memory Science'],
    confidence: 0.98,
  },
  {
    id: 'fact-max-communication-writing',
    topic: 'Technical Documentation, System Design Interviews, and Clear Communication',
    category: 'Productivity & Craft',
    keywords: ['system design', 'documentation', 'adr', 'rfc', 'architecture decision', 'scalability', 'caching'],
    summary:
      'High-leverage engineering communication relies on Architecture Decision Records (ADRs) capturing context, trade-offs, and consequences, clear API contracts, and system design primitives such as read-through caching, sharding keys, idempotent message queues, and backpressure.',
    sourceUrls: ['https://adr.github.io/'],
    sourceTitles: ['Architectural Decision Records (ADR) — Engineering Documentation Standards'],
    confidence: 0.98,
  },
  {
    id: 'fact-max-chemistry-materials',
    topic: 'Periodic Table, Chemical Bonding, Catalysis, and Sustainable Materials',
    category: 'Chemistry & Materials',
    keywords: ['chemistry', 'periodic table', 'covalent', 'ionic', 'catalyst', 'polymer', 'electrochemistry', 'रसायन विज्ञान', 'आवर्त सारणी'],
    summary:
      'Chemical behavior arises from valence electron shells: ionic bonds transfer electrons between metals and non-metals, covalent bonds share electron pairs, and metallic lattices delocalize electrons for conductivity. Catalysts lower activation energy barriers without being consumed, enabling green ammonia and carbon-capture synthesis.',
    summaryHi:
      'रसायन विज्ञान में तत्वों के गुण उनके बाहरी इलेक्ट्रॉनों से तय होते हैं — आयनिक, सहसंयोजक (Covalent) और धात्विक बंध पदार्थ की संरचना बनाते हैं, जबकि उत्प्रेरक (Catalysts) अभिक्रिया की गति बढ़ाते हैं।',
    sourceUrls: ['https://en.wikipedia.org/wiki/Chemical_bond'],
    sourceTitles: ['Wikipedia — Chemical Bonding & Reaction Catalysis'],
    confidence: 0.98,
  },
  {
    id: 'fact-max-computer-science',
    topic: 'Computer Science: Computation, Algorithms, Architecture, Systems, and Software',
    category: 'Computer Science',
    keywords: [
      'computer science',
      'computer',
      'computing',
      'computation',
      'informatics',
      'turing machine',
      'software engineering',
      'कंप्यूटर साइंस',
      'कंप्यूटर विज्ञान',
      'कंप्यूटर क्या है',
    ],
    summary:
      'Computer Science is the study of computation, information, algorithms, and automated problem solving — spanning both theoretical foundations (computability, Turing machines, complexity classes P vs NP, formal logic) and practical engineering (computer architecture, operating systems, databases, computer networks, programming languages, cybersecurity, graphics, and artificial intelligence).',
    summaryHi:
      'कंप्यूटर साइंस (Computer Science / कंप्यूटर विज्ञान) वह विषय है जो गणना (Computation), सूचना, एल्गोरिदम और डेटा के वैज्ञानिक सिद्धांतों तथा सॉफ्टवेयर-हार्डवेयर प्रणालियों के निर्माण का अध्ययन करता है। इसमें प्रोग्रामिंग भाषाएँ, डेटा स्ट्रक्चर और एल्गोरिदम, ऑपरेटिंग सिस्टम, डेटाबेस, कंप्यूटर नेटवर्क, साइबर सुरक्षा और आर्टिफिशियल इंटेलिजेंस (AI) जैसे प्रमुख क्षेत्र शामिल हैं।',
    detailsHi:
      'उदाहरण के लिए, जब आप सर्च इंजन का उपयोग करते हैं, मोबाइल ऐप चलाते हैं या AI से बात करते हैं, तो उसके पीछे कंप्यूटर साइंस के डेटा स्ट्रक्चर, नेटवर्किंग प्रोटोकॉल और मशीन लर्निंग एल्गोरिदम एक साथ काम करते हैं।',
    sourceUrls: ['https://en.wikipedia.org/wiki/Computer_science'],
    sourceTitles: ['Wikipedia — Computer Science Foundations & Core Branches'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-ai-foundations',
    topic: 'Artificial Intelligence, Machine Learning, Deep Learning, and Generative AI',
    category: 'AI & ML',
    keywords: [
      'artificial intelligence',
      'machine learning',
      'deep learning',
      'generative ai',
      'neural network',
      'reinforcement learning',
      'आर्टिफिशियल इंटेलिजेंस',
      'मशीन लर्निंग',
    ],
    summary:
      'Artificial Intelligence (AI) builds software capable of perception, reasoning, learning, and decision making. Machine Learning (ML) trains statistical models from data using supervised, unsupervised, or reinforcement learning, while Deep Learning stacks multi-layer neural networks (CNNs for vision, Transformers for language & multimodal generative AI) to solve complex real-world tasks.',
    summaryHi:
      'आर्टिफिशियल इंटेलिजेंस (AI) कंप्यूटर सिस्टम को सीखने, तर्क करने, भाषा समझने और निर्णय लेने की क्षमता देता है। मशीन लर्निंग डेटा से पैटर्न सीखती है, जबकि डीप लर्निंग (Neural Networks & Transformers) आज के आधुनिक जेनरेटिव AI मॉडल चलाती है।',
    sourceUrls: ['https://en.wikipedia.org/wiki/Artificial_intelligence'],
    sourceTitles: ['Wikipedia — Artificial Intelligence & Machine Learning'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-operating-systems',
    topic: 'Operating Systems: Kernel, Process Scheduling, Virtual Memory, and File Systems',
    category: 'Computer Science',
    keywords: [
      'operating system',
      'kernel',
      'cpu scheduling',
      'threads',
      'deadlock',
      'file system',
      'windows',
      'macos',
      'android',
      'ऑपरेटिंग सिस्टम',
    ],
    summary:
      'An Operating System (OS) bridges hardware and user applications by managing CPU scheduling, process and thread concurrency, virtual memory paging, device drivers, permissions, and persistent file systems (ext4, APFS, NTFS). Widely used OS families include Linux/Android, Windows, and macOS/iOS.',
    summaryHi:
      'ऑपरेटिंग सिस्टम (OS) कंप्यूटर या मोबाइल के हार्डवेयर और ऐप्स के बीच मुख्य नियंत्रक होता है — यह CPU शेड्यूलिंग, RAM मेमोरी प्रबंधन, फाइल सिस्टम और सुरक्षा संभालता है (जैसे Linux, Windows, Android, macOS)।',
    sourceUrls: ['https://en.wikipedia.org/wiki/Operating_system'],
    sourceTitles: ['Wikipedia — Operating System Architecture & Kernel'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-programming-concepts',
    topic: 'Programming Languages, OOP, Recursion, Concurrency, and Compilers',
    category: 'Software Engineering',
    keywords: [
      'programming',
      'coding',
      'compiler',
      'interpreter',
      'object oriented',
      'oop',
      'recursion',
      'java',
      'javascript',
      'c++',
      'प्रोग्रामिंग',
      'कोडिंग',
    ],
    summary:
      'Programming expresses logic through compiled languages (C, C++, Rust, Go — translating directly to machine code for speed) and interpreted/JIT languages (Python, JavaScript/TypeScript, Java — prioritizing developer productivity and portability). Core paradigms include Object-Oriented Programming (encapsulation, inheritance, polymorphism), functional composition, recursion, and asynchronous concurrency.',
    summaryHi:
      'प्रोग्रामिंग या कोडिंग के ज़रिए हम कंप्यूटर को चरण-दर-चरण निर्देश देते हैं। C++, Rust, Go तेज़ सिस्टम सॉफ्टवेयर बनाते हैं, जबकि Python और JavaScript/TypeScript वेब, बैकएंड और AI में लोकप्रिय हैं।',
    sourceUrls: ['https://en.wikipedia.org/wiki/Computer_programming'],
    sourceTitles: ['Wikipedia — Computer Programming Paradigms & Compilers'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-biology-cells',
    topic: 'Biology: Cellular Structure, DNA, Photosynthesis, and Human Physiology',
    category: 'Science & Biology',
    keywords: [
      'biology',
      'cell',
      'photosynthesis',
      'mitochondria',
      'evolution',
      'ecosystem',
      'human body',
      'heart',
      'brain',
      'जीव विज्ञान',
      'कोशिका',
      'प्रकाश संश्लेषण',
    ],
    summary:
      'The cell is the fundamental structural unit of life: mitochondria generate ATP energy, ribosomes synthesize proteins from mRNA encoded in DNA, and plant chloroplasts run photosynthesis (6 CO2 + 6 H2O + light -> C6H12O6 + 6 O2). Multicellular organisms coordinate organ systems — nervous, circulatory, respiratory, and immune — to maintain homeostasis.',
    summaryHi:
      'जीव विज्ञान में कोशिका (Cell) जीवन की मूल इकाई है। माइटोकॉन्ड्रिया ऊर्जा (ATP) बनाता है, DNA आनुवंशिक जानकारी रखता है, और पौधे प्रकाश संश्लेषण (Photosynthesis) से सूर्य के प्रकाश द्वारा भोजन और ऑक्सीजन बनाते हैं।',
    sourceUrls: ['https://en.wikipedia.org/wiki/Cell_(biology)'],
    sourceTitles: ['Wikipedia — Cellular Biology & Photosynthesis'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-classical-physics',
    topic: 'Classical Physics: Newton’s Laws of Motion, Gravity, Work, and Energy',
    category: 'Physics',
    keywords: [
      'physics',
      'newton',
      'gravity',
      'force',
      'energy',
      'momentum',
      'electricity',
      'magnetism',
      'light',
      'भौतिक विज्ञान',
      'गुरुत्वाकर्षण',
      'न्यूटन',
    ],
    summary:
      'Newton’s three laws govern classical mechanics: inertia (objects maintain velocity without net force), F = ma (acceleration proportional to force), and equal-and-opposite action-reaction pairs. Universal gravitation attracts masses inversely with distance squared (F = G m1 m2 / r^2), while energy conservation links kinetic, potential, thermal, and electromagnetic work.',
    summaryHi:
      'न्यूटन के गति के तीन नियम जड़त्व (Inertia), बल (F = ma) और क्रिया-प्रतिक्रिया को समझाते हैं। गुरुत्वाकर्षण नियम ग्रहों की कक्षाओं से लेकर पृथ्वी पर वस्तुओं के गिरने तक हर गति का आधार है।',
    sourceUrls: ['https://en.wikipedia.org/wiki/Newton%27s_laws_of_motion'],
    sourceTitles: ['Wikipedia — Newton’s Laws & Classical Mechanics'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-mathematics-core',
    topic: 'Core Mathematics: Number Theory, Algebra, Geometry, and Trigonometry',
    category: 'Mathematics',
    keywords: [
      'mathematics',
      'maths',
      'math',
      'algebra',
      'geometry',
      'trigonometry',
      'prime number',
      'pythagoras',
      'गणित',
      'बीजगणित',
      'ज्यामिति',
    ],
    summary:
      'Mathematics studies numbers, patterns, structures, and space through rigorous proof. Algebra generalizes arithmetic with equations and functions; Geometry measures shapes, angles, and spaces (e.g., Pythagoras’ theorem a^2 + b^2 = c^2); Trigonometry connects angles to circular waves (sin, cos, tan); and Number Theory explores primes powering modern encryption.',
    summaryHi:
      'गणित संख्याओं, पैटर्न, आकार और तर्क का विज्ञान है — जिसमें अंकगणित, बीजगणित (Algebra), ज्यामिति (Geometry — जैसे पाइथागोरस प्रमेय), त्रिकोणमिति और कैलकुलस शामिल हैं।',
    sourceUrls: ['https://en.wikipedia.org/wiki/Mathematics'],
    sourceTitles: ['Wikipedia — Foundations of Mathematics'],
    confidence: 0.99,
  },
  {
    id: 'fact-max-world-geography',
    topic: 'World Geography: Earth Structure, Atmosphere, Continents, Oceans, and India',
    category: 'Geography & Earth',
    keywords: [
      'geography',
      'earth',
      'continent',
      'ocean',
      'atmosphere',
      'plate tectonics',
      'climate',
      'himalayas',
      'भूगोल',
      'पृथ्वी',
      'भारत',
    ],
    summary:
      'Earth’s lithosphere moves via plate tectonics across seven continents and five oceans (Pacific, Atlantic, Indian, Southern, Arctic), wrapped in a nitrogen-oxygen atmosphere protecting life via the stratospheric ozone layer. India, the world’s seventh-largest country by area and most populous nation, spans the Himalayan mountains, Indo-Gangetic plains, Deccan plateau, and rich monsoon ecosystems.',
    summaryHi:
      'पृथ्वी सात महाद्वीपों और पाँच महासागरों में बँटी है और इसके चारों ओर नाइट्रोजन-ऑक्सीजन युक्त वायुमंडल है। भारत भौगोलिक रूप से हिमालय पर्वत, गंगा-सिंधु के मैदान, दक्कन के पठार और समृद्ध मानसूनी जलवायु के लिए जाना जाता है।',
    sourceUrls: ['https://en.wikipedia.org/wiki/Geography'],
    sourceTitles: ['Wikipedia — Physical & World Geography'],
    confidence: 0.98,
  },
  {
    id: 'fact-max-indian-history',
    topic: 'History of India: Indus Valley Civilization, Classical Empires, and Independence',
    category: 'History & Civics',
    keywords: [
      'indian history',
      'indus valley',
      'maurya',
      'ashoka',
      'gupta',
      'independence',
      '1947',
      'mahatma gandhi',
      'भारतीय इतिहास',
      'सिंधु घाटी',
      'आज़ादी',
    ],
    summary:
      'Indian civilization spans over 4,500 years from urban Indus Valley cities (Harappa, Mohenjo-daro) to Vedic philosophy, the Maurya Empire under Ashoka, classical science and mathematics (Aryabhata’s zero and decimal place-value system during the Gupta era), medieval synthesis, and the modern non-violent freedom movement culminating in independence on August 15, 1947.',
    summaryHi:
      'भारतीय इतिहास 4,500+ वर्षों से अधिक प्राचीन है — सिंधु घाटी सभ्यता, मौर्य और गुप्त काल (आर्यभट्ट का शून्य व दशमलव सिद्धांत) से लेकर 15 अगस्त 1947 को प्राप्त स्वतंत्रता संग्राम तक इसका गौरवशाली क्रम रहा है।',
    sourceUrls: ['https://en.wikipedia.org/wiki/History_of_India'],
    sourceTitles: ['Wikipedia — Comprehensive History of India'],
    confidence: 0.99,
  },
];

export function toVerifiedFactsFromMaxPack(): Omit<VerifiedFact, 'embedding'>[] {
  return MAX_KNOWLEDGE_FOUNDATION_PACK.map((entry) => ({
    id: entry.id,
    topic: entry.topic,
    summary: entry.summary,
    category: entry.category,
    sourceUrls: entry.sourceUrls,
    sourceTitles: entry.sourceTitles,
    confidence: entry.confidence,
    verifiedAt: VERIFIED_DATE,
    updatedAt: VERIFIED_DATE,
  }));
}
