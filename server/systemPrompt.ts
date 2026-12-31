import fs from 'node:fs';
import path from 'node:path';
import type { ChatMessage } from '../src/types/assistant.ts';
import {
  buildConversationMessagesArray as buildPureConversationMessagesArray,
  DEFAULT_KESTREL_SYSTEM_PROMPT,
  trimConversationHistory,
  type PromptMessage,
} from '../src/utils/promptBuilder.ts';

export {
  DEFAULT_KESTREL_SYSTEM_PROMPT,
  trimConversationHistory,
  type PromptMessage,
};

export const DEFAULT_SYSTEM_PROMPT_PATH = path.resolve(
  process.cwd(),
  'data',
  'system-prompt.txt',
);

export function loadSystemPrompt(promptPath = DEFAULT_SYSTEM_PROMPT_PATH): string {
  try {
    if (fs.existsSync(promptPath)) {
      const content = fs.readFileSync(promptPath, 'utf8').trim();
      if (content.length > 0) {
        const isLegacyUnmodifiedDefault =
          content.startsWith('You are Vesper, an extraordinarily knowledgeable') &&
          !content.includes('PROJECT VESPER INTELLIGENCE PHILOSOPHY');
        if (isLegacyUnmodifiedDefault) {
          fs.writeFileSync(promptPath, `${DEFAULT_KESTREL_SYSTEM_PROMPT}\n`, 'utf8');
          return DEFAULT_KESTREL_SYSTEM_PROMPT;
        }
        return content;
      }
    } else {
      const dir = path.dirname(promptPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(promptPath, `${DEFAULT_KESTREL_SYSTEM_PROMPT}\n`, 'utf8');
    }
  } catch {
    // Fall back to default prompt if filesystem read fails
  }
  return DEFAULT_KESTREL_SYSTEM_PROMPT;
}

export function buildConversationMessagesArray(input: {
  systemPrompt?: string;
  memoryNotesBlock?: string;
  contextBlock?: string;
  history: ChatMessage[];
  userText: string;
  maxHistoryMessages?: number;
}): PromptMessage[] {
  return buildPureConversationMessagesArray({
    ...input,
    systemPrompt: (input.systemPrompt || loadSystemPrompt()).trim(),
  });
}
