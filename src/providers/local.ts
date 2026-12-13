import { createGenericChatProvider } from "./generic.ts";
import type { AiClient } from "./generic.ts";
import type { Provider } from "../index.ts";

/**
 * Local model — any model running on the user's own machine (for example
 * an Ollama-style local server). Auth is local: no cloud login, no
 * subscription, no key in Paatam. The host injects a client that talks to
 * the local server.
 */
export function createLocalProvider({ client }: { client?: AiClient } = {}): Provider {
  return createGenericChatProvider({
    id: "local/model",
    displayName: "Local model",
    client,
    authKind: "local"
  });
}
