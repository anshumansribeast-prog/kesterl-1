import fs from 'node:fs';
import path from 'node:path';
import type { PromptMessage } from './systemPrompt.ts';

const LOG_DIR = path.resolve(process.cwd(), 'data');
export const CHAT_LOG_FILE = path.join(LOG_DIR, 'chat-logs.jsonl');

export interface ChatTurnLogEntry {
  timestamp: string;
  userId: string;
  conversationId: string;
  userMessage: string;
  assistantReply: string;
  historyMessagesIncluded: number;
  memoryNotesCount: number;
  contextChunksUsed: { title: string; score: number }[];
  extractedMemories: string[];
  messagesSent: PromptMessage[];
  verificationStatus: string;
  latencyMs: number;
}

export function logChatTurnToFile(
  entry: ChatTurnLogEntry,
  logFilePath = CHAT_LOG_FILE,
): void {
  try {
    const dir = path.dirname(logFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.appendFileSync(logFilePath, `${JSON.stringify(entry)}\n`, 'utf8');
  } catch {
    // Logging should never crash chat responses
  }
}
