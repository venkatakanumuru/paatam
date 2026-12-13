import { createGenericChatProvider } from "./generic.ts";
import type { AiClient } from "./generic.ts";
import type { Provider } from "../index.ts";

/**
 * Anthropic Claude — adapter contract, same shape as ChatGPT.
 * Status: open for Claude. Not bundled and not tested yet: it needs
 * Claude's own supported login flow, injected by the host app. Paatam
 * holds no Claude password, token, or API key.
 */
export function createClaudeProvider({ client }: { client?: AiClient } = {}): Provider {
  return createGenericChatProvider({ id: "anthropic/claude", displayName: "Claude", client });
}
