import { pgInsertSystemLog } from '../src/db/postgresRepo.ts';

export type LogLevel = 'info' | 'warn' | 'error';

export interface StructuredLogEntry {
  timestamp: string;
  level: LogLevel;
  source: string;
  message: string;
  metadata?: Record<string, unknown>;
}

const recentMemoryLogs: StructuredLogEntry[] = [];
const MAX_MEMORY_LOGS = 200;

function writeLog(
  level: LogLevel,
  source: string,
  message: string,
  metadata?: Record<string, unknown>,
): void {
  const entry: StructuredLogEntry = {
    timestamp: new Date().toISOString(),
    level,
    source,
    message: message.slice(0, 1500),
    ...(metadata ? { metadata } : {}),
  };

  recentMemoryLogs.unshift(entry);
  if (recentMemoryLogs.length > MAX_MEMORY_LOGS) {
    recentMemoryLogs.length = MAX_MEMORY_LOGS;
  }

  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }

  // Persist asynchronously to PostgreSQL (fire-and-forget, never throws)
  void pgInsertSystemLog({
    level,
    source,
    message: entry.message,
    metadata,
  });
}

export const logger = {
  info: (source: string, message: string, metadata?: Record<string, unknown>) =>
    writeLog('info', source, message, metadata),
  warn: (source: string, message: string, metadata?: Record<string, unknown>) =>
    writeLog('warn', source, message, metadata),
  error: (source: string, message: string, metadata?: Record<string, unknown>) =>
    writeLog('error', source, message, metadata),
  getRecent: (level?: LogLevel, limit = 50) =>
    recentMemoryLogs
      .filter((e) => !level || e.level === level)
      .slice(0, Math.max(1, Math.min(limit, MAX_MEMORY_LOGS))),
};
