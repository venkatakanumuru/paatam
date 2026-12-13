import { createGenericChatProvider } from "./generic.ts";
import type { AiClient } from "./generic.ts";
import type { Provider } from "../index.ts";

/**
 * Meta Muse — adapter contract, same shape as ChatGPT.
 * Status: open for Muse. Not bundled and not tested yet: it needs
 * Muse's own supported login flow, injected by the host app. Paatam
 * holds no Meta password, token, or API key.
 */
export function createMuseProvider({ client }: { client?: AiClient } = {}): Provider {
  return createGenericChatProvider({ id: "meta/muse", displayName: "Muse", client });
}
