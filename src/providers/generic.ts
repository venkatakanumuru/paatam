import { defineProvider, PaatamError } from "../index.ts";
import type { AuthKind, Provider } from "../index.ts";

/**
 * The generic AI adapter — Paatam stays flexible like water.
 *
 * Any AI plugs in the same way: the host app injects a client, the user
 * signs in with their own account/subscription, Paatam only carries the
 * words. The client owns sign-in, token storage, refresh, model list, and
 * whatever plan-usage permission its provider requires.
 *
 * A client needs only:
 *   - getSession?() / signIn() — returns { sharing/connected: true, account? }
 *   - listModels?() — returns [{ slug/id }]
 *   - streamResponse({ model, input, instructions }) or send({ model, input, instructions })
 *     — returns { text }
 *
 * Paatam bundles no provider login, no password handling, and no API key.
 * OpenAI/ChatGPT is the one tested today because Sign in with ChatGPT is
 * open. Claude, Gemini, and Muse use this same contract and wait only for
 * their provider's own supported login flow.
 */

export interface AiClientSession {
  sharing?: boolean;
  connected?: boolean;
  account?: unknown;
  profile?: unknown;
}

export interface AiModel {
  slug?: string;
  id?: string;
}

export interface AiClientRequest {
  model: string;
  input: string;
  instructions?: string;
}

export interface AiClientResponse {
  text: string;
}

export interface AiClient {
  getSession?: () => Promise<AiClientSession | undefined>;
  signIn?: () => Promise<AiClientSession>;
  listModels?: () => Promise<AiModel[]>;
  streamResponse?: (request: AiClientRequest) => Promise<AiClientResponse>;
  send?: (request: AiClientRequest) => Promise<AiClientResponse>;
  signOut?: () => Promise<void>;
}

export interface GenericProviderOptions {
  id: string;
  displayName?: string;
  client?: AiClient;
  authKind?: AuthKind;
  capabilities?: readonly string[];
}

export function createGenericChatProvider({ id, displayName, client, authKind = "oauth-subscription", capabilities = ["chat", "voice", "developer-tasks"] }: GenericProviderOptions): Provider {
  if (!id || typeof id !== "string") {
    throw new PaatamError("Generic AI provider requires an id", "INVALID_PROVIDER");
  }
  return defineProvider({
    id,
    displayName: displayName ?? id,
    auth: {
      kind: authKind,
      userOwned: true,
      login: "user-signs-in-with-provider",
      tokenStorage: "provider-client-local"
    },
    capabilities,
    async connect() {
      if (!client) {
        throw new PaatamError(
          `${displayName ?? id} provider requires an injected client — the user signs in with their own account`,
          "CLIENT_REQUIRED"
        );
      }
      const session = await client.getSession?.();
      const connected = session?.sharing === true || session?.connected === true;
      const active = connected ? session : await client.signIn?.();
      if (active && !(active.sharing === true || active.connected === true) && client.signIn) {
        throw new PaatamError(`${displayName ?? id} plan usage was not granted`, "PLAN_NOT_GRANTED");
      }
      return {
        account: active?.account ?? active?.profile ?? null,
        async send(input) {
          const models = client.listModels ? await client.listModels() : [];
          const model = input.model ?? models[0]?.slug ?? models[0]?.id;
          if (!model) throw new PaatamError(`No ${displayName ?? id} model is available`, "NO_MODEL");
          const send = client.streamResponse ?? client.send;
          if (typeof send !== "function") {
            throw new PaatamError(`${displayName ?? id} client needs streamResponse() or send()`, "INVALID_CLIENT");
          }
          const result = await send.call(client, {
            model,
            input: input.text,
            instructions: input.instructions
          });
          return { text: result.text, model, raw: result };
        },
        async disconnect() {
          await client.signOut?.();
        }
      };
    }
  });
}
