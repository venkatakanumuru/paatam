import { createGenericChatProvider } from "./generic.ts";
import type { AiClient } from "./generic.ts";
import type { Provider } from "../index.ts";

/**
 * Google Gemini — adapter contract, same shape as ChatGPT.
 * Status: open for Gemini. Not bundled and not tested yet: it needs
 * Gemini's own supported login flow, injected by the host app. Paatam
 * holds no Google password, token, or API key.
 */
export function createGeminiProvider({ client }: { client?: AiClient } = {}): Provider {
  return createGenericChatProvider({ id: "google/gemini", displayName: "Gemini", client });
}
