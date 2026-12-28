/**
 * Vesper Core — Coding Intelligence Module (Phase 4)
 *
 * Pure static analysis & structured edit-workflow helpers:
 *   - Task classification (generate, explain, debug, review, refactor, test, docs, repo_analysis)
 *   - Import / dependency graph builder + circular dependency detection
 *   - Security & quality smell scanner
 *   - 8-step safe code modification plan generator
 */

import type { VesperCoreModule } from './contracts.ts';

export type CodingTaskKind =
  | 'generate'
  | 'explain'
  | 'debug'
  | 'review'
  | 'refactor'
  | 'test'
  | 'docs'
  | 'repo_analysis';

export interface CodeSmellFinding {
  severity: 'high' | 'medium' | 'low';
  rule: string;
  line: number;
  snippet: string;
  recommendation: string;
}

export interface DependencyGraphReport {
  nodes: string[];
  edges: Array<{ from: string; to: string }>;
  circularDependencies: string[][];
}

export interface SafeEditStep {
  step: number;
  phase:
    | 'inspect'
    | 'dependencies'
    | 'impact'
    | 'propose'
    | 'apply'
    | 'test'
    | 'inspect_errors'
    | 'verify';
  action: string;
}

export function classifyCodingTask(prompt: string): CodingTaskKind {
  const text = prompt.toLowerCase();
  if (/\b(debug|fix bug|stack trace|exception|traceback|crash|not working|typeerror|syntaxerror)\b/.test(text)) {
    return 'debug';
  }
  if (/\b(code review|review this|audit this code|security review|check for bugs)\b/.test(text)) {
    return 'review';
  }
  if (/\b(refactor|clean up|simplify|decouple|extract function|deduplicate)\b/.test(text)) {
    return 'refactor';
  }
  if (/\b(unit test|write tests|test suite|jest|vitest|node:test|regression test)\b/.test(text)) {
    return 'test';
  }
  if (/\b(document|docstring|jsdoc|readme|api docs|comment this)\b/.test(text)) {
    return 'docs';
  }
  if (/\b(explain|walk through|how does this code|what does this)\b/.test(text)) {
    return 'explain';
  }
  if (/\b(repo|repository|codebase|architecture|dependencies|circular import|project structure)\b/.test(text)) {
    return 'repo_analysis';
  }
  return 'generate';
}

export function extractLocalImports(source: string): string[] {
  const imports = new Set<string>();
  const patterns = [
    /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g,
    /require\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  for (const re of patterns) {
    let match: RegExpExecArray | null;
    while ((match = re.exec(source)) !== null) {
      if (match[1]) imports.add(match[1]);
    }
  }
  return Array.from(imports);
}

function normalizeRelativeModule(fromFile: string, specifier: string): string {
  if (!specifier.startsWith('.')) return specifier;
  const fromParts = fromFile.replace(/\\/g, '/').split('/');
  fromParts.pop();
  for (const seg of specifier.split('/')) {
    if (seg === '.' || !seg) continue;
    if (seg === '..') fromParts.pop();
    else fromParts.push(seg);
  }
  return fromParts.join('/').replace(/\.(ts|tsx|js|jsx|mjs|cjs)$/, '');
}

export function analyzeDependencyGraph(files: Record<string, string>): DependencyGraphReport {
  const rawNames = Object.keys(files);
  const canonicalByFile = new Map<string, string>();
  const fileByCanonical = new Map<string, string>();

  for (const f of rawNames) {
    const clean = f.replace(/\\/g, '/').replace(/\.(ts|tsx|js|jsx|mjs|cjs)$/, '');
    canonicalByFile.set(f, clean);
    fileByCanonical.set(clean, f);
  }

  const adj = new Map<string, string[]>();
  const edges: Array<{ from: string; to: string }> = [];

  for (const file of rawNames) {
    const specifiers = extractLocalImports(files[file] ?? '');
    const targets: string[] = [];
    for (const spec of specifiers) {
      if (!spec.startsWith('.')) continue;
      const resolvedCanon = normalizeRelativeModule(file, spec);
      const targetFile = fileByCanonical.get(resolvedCanon);
      if (targetFile) {
        targets.push(targetFile);
        edges.push({ from: file, to: targetFile });
      }
    }
    adj.set(file, Array.from(new Set(targets)));
  }

  // DFS cycle detection
  const visited = new Set<string>();
  const onStack = new Set<string>();
  const path: string[] = [];
  const cycles: string[][] = [];
  const seenCycleKeys = new Set<string>();

  const dfs = (node: string) => {
    visited.add(node);
    onStack.add(node);
    path.push(node);

    for (const next of adj.get(node) ?? []) {
      if (!visited.has(next)) {
        dfs(next);
      } else if (onStack.has(next)) {
        const startIdx = path.indexOf(next);
        if (startIdx >= 0) {
          const cycle = [...path.slice(startIdx), next];
          const key = [...path.slice(startIdx)].sort().join('->');
          if (!seenCycleKeys.has(key)) {
            seenCycleKeys.add(key);
            cycles.push(cycle);
          }
        }
      }
    }

    path.pop();
    onStack.delete(node);
  };

  for (const node of rawNames) {
    if (!visited.has(node)) dfs(node);
  }

  return {
    nodes: rawNames,
    edges,
    circularDependencies: cycles,
  };
}

interface SmellRule {
  rule: string;
  severity: CodeSmellFinding['severity'];
  regex: RegExp;
  recommendation: string;
}

const SMELL_RULES: readonly SmellRule[] = [
  {
    rule: 'dynamic_eval',
    severity: 'high',
    regex: /\b(?:eval|new\s+Function)\s*\(/,
    recommendation: 'Avoid dynamic code evaluation; use declarative parsers or strict allow-listed logic.',
  },
  {
    rule: 'unsafe_html_sink',
    severity: 'high',
    regex: /\b(?:innerHTML|outerHTML|document\.write)\b|dangerouslySetInnerHTML/,
    recommendation: 'Use safe DOM text APIs or sanitized template rendering instead of raw HTML injection.',
  },
  {
    rule: 'possible_hardcoded_secret',
    severity: 'high',
    regex: /(?:sk-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,}|-----BEGIN (?:RSA )?PRIVATE KEY-----)/,
    recommendation: 'Move secrets into server-side environment variables immediately.',
  },
  {
    rule: 'raw_sql_interpolation',
    severity: 'high',
    regex: /(?:SELECT|INSERT|UPDATE|DELETE)[\s\S]{0,80}\$\{/i,
    recommendation: 'Use parameterized queries / prepared statements instead of string interpolation.',
  },
  {
    rule: 'silent_catch',
    severity: 'low',
    regex: /catch\s*(?:\([^)]*\))?\s*\{\s*\}/,
    recommendation: 'Log or explicitly handle caught errors rather than swallowing them silently.',
  },
  {
    rule: 'prototype_escape_token',
    severity: 'medium',
    regex: /\b(?:__proto__|constructor\.prototype)\b/,
    recommendation: 'Validate object keys and avoid mutating prototype chains.',
  },
];

export function scanCodeSmells(source: string): CodeSmellFinding[] {
  const findings: CodeSmellFinding[] = [];
  const lines = source.split('\n');
  lines.forEach((lineText, idx) => {
    for (const rule of SMELL_RULES) {
      if (rule.regex.test(lineText)) {
        findings.push({
          severity: rule.severity,
          rule: rule.rule,
          line: idx + 1,
          snippet: lineText.trim().slice(0, 140),
          recommendation: rule.recommendation,
        });
      }
    }
  });
  return findings;
}

export function buildSafeEditWorkflow(targetSummary: string, affectedFiles: string[] = []): SafeEditStep[] {
  const filesLabel = affectedFiles.length > 0 ? affectedFiles.join(', ') : 'target module(s)';
  return [
    { step: 1, phase: 'inspect', action: `Inspect existing implementation of ${filesLabel}.` },
    { step: 2, phase: 'dependencies', action: 'Map imports, shared types, and downstream callers.' },
    { step: 3, phase: 'impact', action: `Identify all components impacted by: ${targetSummary}.` },
    { step: 4, phase: 'propose', action: 'Draft minimal, surgical diff preserving existing contracts.' },
    { step: 5, phase: 'apply', action: 'Apply changes cleanly without unrelated refactors.' },
    { step: 6, phase: 'test', action: 'Run relevant unit tests and type/lint checks.' },
    { step: 7, phase: 'inspect_errors', action: 'Read compiler/test diagnostics and fix root causes.' },
    { step: 8, phase: 'verify', action: 'Report pass/fail backed only by executed command evidence.' },
  ];
}

export const codingIntelligenceModule: VesperCoreModule = {
  id: 'vesper-coding-intelligence',
  name: 'Vesper Coding Intelligence',
  version: '2.0.0',
  category: 'coding',
  capabilities: [
    'task_classification',
    'dependency_graph_analysis',
    'circular_dependency_detection',
    'static_security_smell_scan',
    'safe_edit_workflow',
  ],
  getHealth: () => ({
    ok: true,
    status: 'healthy',
    detail: `Static analyzer ready with ${SMELL_RULES.length} security/quality rules and cycle detection.`,
    checkedAt: new Date().toISOString(),
  }),
};

export { CODING_AGENT_SYSTEM_PROMPT } from '../../src/utils/codingAgentPrompt.ts';
