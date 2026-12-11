import {
  runKestrelNativeEngine as runPureKestrelNativeEngine,
  type KestrelNativeResult,
} from '../src/utils/kestrelEngineCore.ts';
import { loadSystemPrompt } from './systemPrompt.ts';

export type { KestrelNativeResult };

export function runKestrelNativeEngine(
  input: Parameters<typeof runPureKestrelNativeEngine>[0],
): KestrelNativeResult {
  return runPureKestrelNativeEngine({
    ...input,
    systemPrompt: input.systemPrompt ?? loadSystemPrompt(),
  });
}
