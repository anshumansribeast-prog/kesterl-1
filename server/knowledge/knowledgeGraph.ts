/**
 * Vesper Interconnected Knowledge Graph Engine
 *
 * Connects concepts across domains using deterministic concept chains and
 * relational edges persisted in SQLite (`knowledge_nodes` & `knowledge_edges`).
 *
 * Never mixes private user memories into the global public graph.
 */

import type { KnowledgeGraphEdge, KnowledgeGraphNode, VerifiedFact } from '../../src/types/assistant.ts';
import { upsertGraphEdge, upsertGraphNode } from '../sqliteDb.ts';
import {
  UNIVERSAL_TAXONOMY,
  classifyKnowledgeTaxonomy,
  type KnowledgeDomainId,
} from './universalTaxonomy.ts';

export interface ConceptChainDef {
  id: string;
  domainId: KnowledgeDomainId;
  relation: string;
  concepts: readonly string[];
}

export const CANONICAL_CONCEPT_CHAINS: readonly ConceptChainDef[] = [
  {
    id: 'chain-ai-llm',
    domainId: 'technology_cs',
    relation: 'leads_to',
    concepts: [
      'Artificial Intelligence',
      'Machine Learning',
      'Neural Networks',
      'Deep Learning',
      'Transformers',
      'Large Language Models',
      'Retrieval-Augmented Generation',
    ],
  },
  {
    id: 'chain-astronomy-stars',
    domainId: 'science_research',
    relation: 'evolves_into',
    concepts: [
      'Astronomy',
      'Stars',
      'Stellar Evolution',
      'Supernovae',
      'Neutron Stars',
      'Black Holes',
    ],
  },
  {
    id: 'chain-mathematics',
    domainId: 'science_research',
    relation: 'builds_into',
    concepts: [
      'Mathematics',
      'Algebra',
      'Geometry',
      'Calculus',
      'Linear Algebra',
      'Probability',
      'Statistics',
    ],
  },
  {
    id: 'chain-web-security',
    domainId: 'technology_cs',
    relation: 'secures',
    concepts: [
      'Cryptography',
      'Public Key Infrastructure',
      'X.509 Certificates',
      'TLS 1.3',
      'HTTPS',
      'OAuth 2.0',
      'OpenID Connect',
    ],
  },
  {
    id: 'chain-biology-genetics',
    domainId: 'science_research',
    relation: 'relates_to',
    concepts: [
      'Biology',
      'Cell Biology',
      'Microorganisms',
      'Genetics',
      'DNA',
      'Protein Synthesis',
    ],
  },
  {
    id: 'chain-cloud-infra',
    domainId: 'technology_cs',
    relation: 'powers',
    concepts: [
      'Linux Kernel',
      'Linux Control Groups',
      'Containers',
      'Docker',
      'Kubernetes',
      'Distributed Systems',
    ],
  },
  {
    id: 'chain-databases',
    domainId: 'technology_cs',
    relation: 'supports',
    concepts: [
      'Relational Databases',
      'SQL',
      'ACID Transactions',
      'Database Indexing',
      'PostgreSQL',
      'Vector Search',
    ],
  },
  {
    id: 'chain-economics',
    domainId: 'business_economics',
    relation: 'influences',
    concepts: [
      'Economics',
      'Supply and Demand',
      'GDP',
      'Inflation',
      'Monetary Policy',
      'Central Banking',
    ],
  },
];

function slugifyId(prefix: string, label: string): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return `${prefix}:${slug || 'unknown'}`;
}

export interface GraphExpansionResult {
  matchedConcepts: string[];
  relatedConcepts: string[];
  paths: string[];
}

/**
 * Traverses canonical concept chains (1-hop & 2-hop) to expand a user query
 * with tightly related conceptual terms for improved cross-domain recall.
 */
export function expandQueryWithConceptGraph(
  query: string,
  maxRelated = 6,
): GraphExpansionResult {
  const qLower = query.toLowerCase();
  const matchedSet = new Set<string>();
  const relatedSet = new Set<string>();
  const paths: string[] = [];

  for (const chain of CANONICAL_CONCEPT_CHAINS) {
    for (let i = 0; i < chain.concepts.length; i += 1) {
      const concept = chain.concepts[i];
      const conceptLower = concept.toLowerCase();
      const tokens = conceptLower.split(/\s+/).filter((t) => t.length >= 3);
      const isDirectHit =
        qLower.includes(conceptLower) ||
        (tokens.length >= 2 && tokens.every((t) => qLower.includes(t)));
      // Safe single-word hits only for distinctive domain nouns (avoid generic "stars")
      const isDistinctiveSingleHit =
        tokens.length === 1 &&
        conceptLower.length >= 5 &&
        new RegExp(`\\b${conceptLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(qLower);

      if (isDirectHit || isDistinctiveSingleHit) {
        matchedSet.add(concept);
        const neighbors: string[] = [];
        if (i > 0) neighbors.push(chain.concepts[i - 1]);
        if (i + 1 < chain.concepts.length) neighbors.push(chain.concepts[i + 1]);
        if (i + 2 < chain.concepts.length) neighbors.push(chain.concepts[i + 2]);
        for (const n of neighbors) {
          if (!matchedSet.has(n)) relatedSet.add(n);
        }
        const start = Math.max(0, i - 1);
        const end = Math.min(chain.concepts.length, i + 2);
        const pathLabel = chain.concepts.slice(start, end).join(' → ');
        if (!paths.includes(pathLabel)) {
          paths.push(pathLabel);
        }
      }
    }
  }

  // Ensure matched concepts don't duplicate inside relatedConcepts
  for (const m of matchedSet) {
    relatedSet.delete(m);
  }

  return {
    matchedConcepts: Array.from(matchedSet),
    relatedConcepts: Array.from(relatedSet).slice(0, maxRelated),
    paths: paths.slice(0, 4),
  };
}

/**
 * Formats matched concept graph paths for transparent LLM context framing.
 */
export function formatConceptGraphBlock(expansion: GraphExpansionResult): string {
  if (expansion.paths.length === 0) return '';
  return [
    '[CONCEPT GRAPH CONNECTIONS — structural relationships to aid reasoning]',
    ...expansion.paths.map((p) => `- ${p}`),
  ].join('\n');
}

/**
 * Builds normalized global graph nodes & edges from Vesper's universal taxonomy,
 * canonical concept chains, and public verified facts.
 */
export function buildKnowledgeGraphFromFacts(facts: VerifiedFact[]): {
  nodes: KnowledgeGraphNode[];
  edges: KnowledgeGraphEdge[];
} {
  const now = new Date().toISOString();
  const nodeMap = new Map<string, KnowledgeGraphNode>();
  const edgeMap = new Map<string, KnowledgeGraphEdge>();

  const addNode = (node: KnowledgeGraphNode) => {
    if (!nodeMap.has(node.id)) {
      nodeMap.set(node.id, node);
    }
  };
  const addEdge = (source: string, target: string, relation: string) => {
    const id = `edge:${source}->${relation}->${target}`;
    if (!edgeMap.has(id)) {
      edgeMap.set(id, { id, source, target, relation });
    }
  };

  // 1. Domain & Subcategory nodes
  for (const domain of UNIVERSAL_TAXONOMY) {
    const domainNodeId = slugifyId('domain', domain.id);
    addNode({
      id: domainNodeId,
      label: domain.label,
      nodeType: 'topic',
      category: domain.id,
      summary: `Top-level knowledge domain (${domain.subcategories.length} subcategories).`,
      createdAt: now,
    });
    for (const sub of domain.subcategories) {
      const subNodeId = slugifyId('subcat', sub.id);
      addNode({
        id: subNodeId,
        label: sub.label,
        nodeType: 'topic',
        category: domain.id,
        summary: `Subcategory of ${domain.label} (${sub.defaultLayer}).`,
        createdAt: now,
      });
      addEdge(domainNodeId, subNodeId, 'contains');
    }
  }

  // 2. Canonical concept chains
  for (const chain of CANONICAL_CONCEPT_CHAINS) {
    const domainNodeId = slugifyId('domain', chain.domainId);
    let prevId: string | null = null;
    for (const concept of chain.concepts) {
      const cId = slugifyId('concept', concept);
      addNode({
        id: cId,
        label: concept,
        nodeType: 'topic',
        category: chain.domainId,
        summary: `Canonical concept linked inside ${chain.id}.`,
        createdAt: now,
      });
      if (prevId) {
        addEdge(prevId, cId, chain.relation);
      } else {
        addEdge(domainNodeId, cId, 'includes_concept');
      }
      prevId = cId;
    }
  }

  // 3. Public verified facts linked to taxonomy & matching concepts
  for (const fact of facts) {
    const tax = classifyKnowledgeTaxonomy({
      title: fact.topic,
      summary: fact.summary,
      rawCategory: fact.category,
    });
    const factNodeId = `fact:${fact.id}`;
    addNode({
      id: factNodeId,
      label: fact.topic.slice(0, 120),
      nodeType: 'knowledge',
      category: `${tax.domainId}/${tax.subcategoryId}`,
      summary: fact.summary.slice(0, 260),
      createdAt: fact.verifiedAt || now,
    });
    addEdge(factNodeId, slugifyId('subcat', tax.subcategoryId), 'classified_in');

    const haystack = `${fact.topic} ${fact.summary}`.toLowerCase();
    for (const chain of CANONICAL_CONCEPT_CHAINS) {
      for (const concept of chain.concepts) {
        const cLower = concept.toLowerCase();
        if (haystack.includes(cLower)) {
          addEdge(factNodeId, slugifyId('concept', concept), 'references');
        }
      }
    }
  }

  return {
    nodes: Array.from(nodeMap.values()),
    edges: Array.from(edgeMap.values()),
  };
}

/**
 * Persists the normalized global knowledge graph to SQLite (`owner_scope = 'global'`).
 * Zero private user memories are ever included.
 */
export function syncKnowledgeGraphToSqlite(facts: VerifiedFact[]): {
  nodesSynced: number;
  edgesSynced: number;
} {
  const { nodes, edges } = buildKnowledgeGraphFromFacts(facts);
  for (const node of nodes) {
    upsertGraphNode({ ...node, ownerScope: 'global' });
  }
  for (const edge of edges) {
    upsertGraphEdge({ ...edge, ownerScope: 'global' });
  }
  return {
    nodesSynced: nodes.length,
    edgesSynced: edges.length,
  };
}
