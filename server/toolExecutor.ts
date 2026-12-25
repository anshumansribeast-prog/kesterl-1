import crypto from 'node:crypto';
import { sql } from 'drizzle-orm';
import { db, isPostgresConfigured } from '../src/db/index.ts';
import {
  pgListMemories,
  pgSaveKnowledgeDocument,
  pgSaveToolAuditLog,
} from '../src/db/postgresRepo.ts';
import { observability } from './core/observability.ts';
import { listUserFiles, readUserFileContent } from './fileStorage.ts';
import { fetchWikipediaAndGoogleEvidence } from './newsSync.ts';
import { listSqlProjects, saveToolAuditLog } from './sqliteDb.ts';

export type ToolPermission = 'READ' | 'WRITE' | 'EXECUTE' | 'ADMIN';

export interface BackendToolSchema {
  id: string;
  name: string;
  description: string;
  permissionLevel: ToolPermission;
  timeoutMs: number;
  requiredArgs: string[];
  inputSchema: Record<string, string>;
  outputType: 'json' | 'file_artifact' | 'text';
}

export interface BackendToolExecutionInput {
  ownerId: string;
  orgId?: string;
  actorEmail?: string;
  conversationId: string;
  agentInstanceId?: string;
  toolId: string;
  args: Record<string, unknown>;
  isAdmin?: boolean;
}

export interface BackendToolExecutionResult {
  ok: boolean;
  toolId: string;
  summary: string;
  data?: unknown;
  error?: string;
  durationMs: number;
}

export const BACKEND_TOOL_SCHEMAS: Record<string, BackendToolSchema> = {
  db_inspect: {
    id: 'db_inspect',
    name: 'PostgreSQL Schema Inspector',
    description: 'Inspects PostgreSQL public schema tables and column counts (admin only).',
    permissionLevel: 'ADMIN',
    timeoutMs: 8000,
    requiredArgs: [],
    inputSchema: {},
    outputType: 'json',
  },
  code_sandbox: {
    id: 'code_sandbox',
    name: 'Isolated JS Code Sandbox',
    description: 'Executes constrained JavaScript expressions in a Node VM sandbox with timeout.',
    permissionLevel: 'EXECUTE',
    timeoutMs: 1500,
    requiredArgs: ['code'],
    inputSchema: { code: 'string' },
    outputType: 'json',
  },
  file_doc_extractor: {
    id: 'file_doc_extractor',
    name: 'Document Content Extractor',
    description: 'Lists uploaded user files or extracts text from a specific user-owned file.',
    permissionLevel: 'READ',
    timeoutMs: 8000,
    requiredArgs: [],
    inputSchema: { fileId: 'string?' },
    outputType: 'json',
  },
  project_analyzer: {
    id: 'project_analyzer',
    name: 'Workspace Project Analyzer',
    description: 'Inspects user projects, uploaded files, and project-scoped memories.',
    permissionLevel: 'READ',
    timeoutMs: 8000,
    requiredArgs: [],
    inputSchema: {},
    outputType: 'json',
  },
  document_generator: {
    id: 'document_generator',
    name: 'Knowledge Document Generator',
    description: 'Creates and persists a structured document into PostgreSQL knowledge store.',
    permissionLevel: 'WRITE',
    timeoutMs: 10000,
    requiredArgs: ['title', 'content'],
    inputSchema: { title: 'string', content: 'string', category: 'string?' },
    outputType: 'json',
  },
  web_search: {
    id: 'web_search',
    name: 'Authoritative Web Search',
    description: 'Retrieves external factual evidence with source citations.',
    permissionLevel: 'READ',
    timeoutMs: 12000,
    requiredArgs: ['query'],
    inputSchema: { query: 'string' },
    outputType: 'json',
  },
  github_ops: {
    id: 'github_ops',
    name: 'GitHub Repository Inspector',
    description: 'Reads repository metadata via GitHub API when GITHUB_TOKEN is configured.',
    permissionLevel: 'READ',
    timeoutMs: 10000,
    requiredArgs: ['repo'],
    inputSchema: { repo: 'owner/repo' },
    outputType: 'json',
  },
  memory_retrieve: {
    id: 'memory_retrieve',
    name: 'Persistent Memory Retriever',
    description: 'Reads tenant-isolated long-term and project memory entries from PostgreSQL.',
    permissionLevel: 'READ',
    timeoutMs: 6000,
    requiredArgs: [],
    inputSchema: { memoryType: 'string?' },
    outputType: 'json',
  },
};

export const SUPPORTED_BACKEND_TOOLS = Object.keys(BACKEND_TOOL_SCHEMAS);

export function listBackendToolSchemas(): BackendToolSchema[] {
  return Object.values(BACKEND_TOOL_SCHEMAS);
}

export function getBackendToolSchema(toolId: string): BackendToolSchema | undefined {
  return BACKEND_TOOL_SCHEMAS[toolId];
}

function isPrivateIpv4(host: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  if (a > 255 || b > 255 || Number(m[3]) > 255 || Number(m[4]) > 255) return true;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

export function isPrivateOrUnsafeHost(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return true;
    const rawHost = u.hostname.toLowerCase();
    const host = rawHost.startsWith('[') && rawHost.endsWith(']') ? rawHost.slice(1, -1) : rawHost;
    if (
      host === 'localhost' ||
      host === '::1' ||
      host === '::' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === 'metadata.google.internal' ||
      host === '169.254.169.254'
    ) {
      return true;
    }
    if (isPrivateIpv4(host)) return true;
    if (host.includes(':')) {
      if (host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) {
        return true;
      }
      const mapped = /^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(host);
      if (mapped && isPrivateIpv4(mapped[1])) return true;
    }
    return false;
  } catch {
    return true;
  }
}

async function runDbInspect(): Promise<{ summary: string; data: unknown }> {
  if (!isPostgresConfigured()) {
    throw new Error('PostgreSQL database is not configured in this environment.');
  }
  const tablesRes = await db.execute(sql`
    SELECT table_name,
           (SELECT COUNT(*)::int FROM information_schema.columns c WHERE c.table_schema = 'public' AND c.table_name = t.table_name) AS column_count
    FROM information_schema.tables t
    WHERE t.table_schema = 'public'
    ORDER BY t.table_name
  `);
  const tables = (tablesRes.rows ?? []) as Array<{ table_name: string; column_count: number }>;
  return {
    summary: `Inspected ${tables.length} PostgreSQL tables in public schema.`,
    data: { engine: 'postgresql', tables },
  };
}

function runCodeSandbox(code: string): { summary: string; data: unknown } {
  const clean = code.trim();
  if (!clean) throw new Error('Code snippet cannot be empty.');
  if (clean.length > 4000) throw new Error('Code snippet exceeds 4000-character limit.');
  // Fail closed: Node.js vm is not a security boundary for untrusted code.
  throw new Error(
    'code_sandbox is disabled until an OS-isolated runtime is configured (in-process vm execution is disabled for security).',
  );
}

async function runFileDocExtractor(ownerId: string, args: Record<string, unknown>) {
  const fileId = typeof args.fileId === 'string' ? args.fileId.trim() : '';
  if (!fileId) {
    const files = await listUserFiles(ownerId);
    return {
      summary: `Listed ${files.length} uploaded file(s) for current user.`,
      data: {
        files: files.map((f) => ({
          id: f.id,
          originalName: f.originalName,
          mimeType: f.mimeType,
          sizeBytes: f.sizeBytes,
          hasExtractedText: f.extractedText.length > 0,
        })),
      },
    };
  }
  const found = await readUserFileContent(ownerId, fileId);
  if (!found) {
    throw new Error('File not found or access denied.');
  }
  return {
    summary: `Extracted content from "${found.meta.originalName}" (${found.meta.sizeBytes} bytes).`,
    data: {
      id: found.meta.id,
      originalName: found.meta.originalName,
      mimeType: found.meta.mimeType,
      sizeBytes: found.meta.sizeBytes,
      extractedText: found.meta.extractedText.slice(0, 8000),
    },
  };
}

async function runProjectAnalyzer(ownerId: string) {
  const projects = listSqlProjects(ownerId);
  const files = await listUserFiles(ownerId);
  const memories = await pgListMemories(ownerId, 'project', 25);
  return {
    summary: `Analyzed ${projects.length} project(s), ${files.length} uploaded file(s), and ${memories.length} project memory record(s).`,
    data: {
      projects: projects.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description.slice(0, 240),
        hasTechSpecs: p.techSpecs.length > 0,
      })),
      fileCount: files.length,
      projectMemoryCount: memories.length,
    },
  };
}

async function runDocumentGenerator(ownerId: string, args: Record<string, unknown>) {
  const title = typeof args.title === 'string' ? args.title.trim().slice(0, 160) : '';
  const content = typeof args.content === 'string' ? args.content.trim().slice(0, 30_000) : '';
  const category = typeof args.category === 'string' ? args.category.trim().slice(0, 60) : 'generated';
  if (!title || !content) {
    throw new Error('Document generator requires both non-empty "title" and "content".');
  }
  const id = `doc-${crypto.randomUUID().slice(0, 10)}`;
  const saved = await pgSaveKnowledgeDocument({
    id,
    ownerId,
    title,
    sourceType: 'generated_document',
    category,
    content,
    chunksCount: Math.max(1, Math.ceil(content.length / 1200)),
  });
  return {
    summary: `Generated and persisted document "${title}" (${content.length} chars).`,
    data: { id, title, category, persistedToPostgres: Boolean(saved) },
  };
}

async function runGithubOps(args: Record<string, unknown>) {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    throw new Error('GITHUB_TOKEN is not configured on the server.');
  }
  const repo = typeof args.repo === 'string' ? args.repo.trim() : '';
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
    throw new Error('Provide a valid GitHub repository in "owner/repo" format.');
  }
  const res = await fetch(`https://api.github.com/repos/${repo}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Kestrel-Backend',
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    throw new Error(`GitHub API request failed with status ${res.status}.`);
  }
  const data = (await res.json()) as {
    full_name: string;
    description?: string;
    stargazers_count?: number;
    open_issues_count?: number;
    default_branch?: string;
    html_url?: string;
  };
  return {
    summary: `Fetched GitHub repository metadata for ${data.full_name} (branch: ${data.default_branch}).`,
    data: {
      fullName: data.full_name,
      description: data.description,
      stars: data.stargazers_count,
      openIssues: data.open_issues_count,
      defaultBranch: data.default_branch,
      url: data.html_url,
    },
  };
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms.`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function executeBackendTool(
  input: BackendToolExecutionInput,
): Promise<BackendToolExecutionResult> {
  const started = Date.now();
  const schemaDef = BACKEND_TOOL_SCHEMAS[input.toolId];
  const permissionLevel: ToolPermission = schemaDef?.permissionLevel ?? 'READ';
  const safeInputJson = JSON.stringify(input.args ?? {}).slice(0, 2000);

  const finalize = async (
    ok: boolean,
    summary: string,
    extra: { data?: unknown; error?: string },
  ): Promise<BackendToolExecutionResult> => {
    const durationMs = Math.max(1, Date.now() - started);
    observability.recordToolExecution(input.toolId, ok, extra.error);
    saveToolAuditLog({
      ownerId: input.ownerId,
      conversationId: input.conversationId,
      agentInstanceId: input.agentInstanceId,
      toolId: input.toolId,
      permissionLevel,
      actionSummary: summary,
      status: ok ? 'executed' : 'failed',
      durationMs,
    });
    void pgSaveToolAuditLog({
      ownerId: input.ownerId,
      conversationId: input.conversationId,
      agentInstanceId: input.agentInstanceId,
      toolId: input.toolId,
      permissionLevel,
      actionSummary: summary,
      status: ok ? 'executed' : 'failed',
      inputJson: safeInputJson,
      outputSummary: ok ? summary : undefined,
      errorText: extra.error,
      durationMs,
    });
    return {
      ok,
      toolId: input.toolId,
      summary,
      data: extra.data,
      error: extra.error,
      durationMs,
    };
  };

  if (!schemaDef) {
    return finalize(false, `Unknown backend tool "${input.toolId}".`, {
      error: `Tool "${input.toolId}" has no registered backend implementation.`,
    });
  }

  for (const reqKey of schemaDef.requiredArgs) {
    if (input.args[reqKey] === undefined || input.args[reqKey] === null || input.args[reqKey] === '') {
      return finalize(false, `Missing required argument "${reqKey}" for tool ${input.toolId}.`, {
        error: `Missing required argument "${reqKey}".`,
      });
    }
  }

  const timeoutMs = schemaDef.timeoutMs;

  try {
    const run = async (): Promise<{
      summary: string;
      data?: unknown;
      ok?: boolean;
      error?: string;
    }> => {
      switch (input.toolId) {
        case 'db_inspect': {
          if (!input.isAdmin) {
            return {
              ok: false,
              summary: 'Denied db_inspect (admin required).',
              error: 'Admin role is required to inspect database schema.',
            };
          }
          return runDbInspect();
        }
        case 'code_sandbox':
          return runCodeSandbox(String(input.args.code ?? ''));
        case 'file_doc_extractor':
          return runFileDocExtractor(input.ownerId, input.args);
        case 'project_analyzer':
          return runProjectAnalyzer(input.ownerId);
        case 'document_generator':
          return runDocumentGenerator(input.ownerId, input.args);
        case 'web_search': {
          const query = String(input.args.query ?? '').trim();
          const evidence = await fetchWikipediaAndGoogleEvidence(query);
          if (evidence.sources.length === 0) {
            return {
              ok: false,
              summary: `Web search returned no sources for "${query.slice(0, 80)}".`,
              error: 'No verifiable web sources returned.',
            };
          }
          return {
            summary: `Retrieved ${evidence.sources.length} web source(s) for "${query.slice(0, 80)}".`,
            data: { sources: evidence.sources, excerpt: evidence.contextText.slice(0, 2000) },
          };
        }
        case 'github_ops':
          return runGithubOps(input.args);
        case 'memory_retrieve': {
          const memoryType = typeof input.args.memoryType === 'string' ? input.args.memoryType : undefined;
          const rows = await pgListMemories(input.ownerId, memoryType, 25);
          return {
            summary: `Retrieved ${rows.length} persistent memory record(s).`,
            data: rows.map((r) => ({
              id: r.id,
              memoryType: r.memoryType,
              content: r.content,
              updatedAt: r.updatedAt.toISOString(),
            })),
          };
        }
        default:
          return {
            ok: false,
            summary: `Unknown backend tool "${input.toolId}".`,
            error: `Tool "${input.toolId}" has no registered backend implementation.`,
          };
      }
    };

    const outcome = await withTimeout(run(), timeoutMs, input.toolId);
    if (outcome.ok === false) {
      return finalize(false, outcome.summary, { error: outcome.error, data: outcome.data });
    }
    return finalize(true, outcome.summary, { data: outcome.data });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Tool execution failed.';
    return finalize(false, `Tool ${input.toolId} failed: ${message}`, { error: message });
  }
}
