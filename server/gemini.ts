import { GoogleGenAI } from '@google/genai';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function embedText(text: string): Promise<number[] | undefined> {
  const clean = text.trim().slice(0, 6000);
  if (!clean || !process.env.GEMINI_API_KEY?.trim()) {
    return undefined;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const ai = getClient();
    const result = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: clean,
      config: {
        abortSignal: controller.signal,
      },
    });
    const values = result.embeddings?.[0]?.values;
    if (Array.isArray(values) && values.length > 0) {
      return values;
    }
  } catch {
    // Gracefully fall back to lexical scoring if embedding quota, timeout, or network fails
  } finally {
    clearTimeout(timer);
  }
  return undefined;
}
