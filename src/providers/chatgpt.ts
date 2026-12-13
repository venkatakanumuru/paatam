import { defineProvider, PaatamError } from "../index.ts";
import type { Provider } from "../index.ts";
import type { AiClientRequest, AiClientResponse, AiClientSession, AiModel } from "./generic.ts";

/**
 * Adapter contract for OpenAI's Sign in with ChatGPT local/open-source flow.
 *
 * The host app injects a client compatible with @siwc/local. Paatam never
 * receives the user's password and never sends credentials to a Paatam
 * server. The injected client owns browser sign-in, token refresh, protected
 * local storage, model discovery, and plan-usage permission checks.
 */
export interface ChatGPTClient {
  getSession?: () => Promise<AiClientSession | undefined>;
  signIn(): Promise<AiClientSession>;
  listModels?: () => Promise<AiModel[]>;
  streamResponse(request: AiClientRequest): Promise<AiClientResponse>;
  signOut?: () => Promise<void>;
}

export function createChatGPTProvider({ client }: { client?: ChatGPTClient } = {}): Provider {
  return defineProvider({
    id: "openai/chatgpt",
    displayName: "ChatGPT",
    auth: {
      kind: "oauth-subscription",
      userOwned: true,
      login: "user-signs-in-with-provider",
      tokenStorage: "provider-client-local"
    },
    capabilities: ["chat", "voice", "developer-tasks"],
    async connect() {
      if (!client) {
        throw new PaatamError(
          "ChatGPT provider requires an injected Sign in with ChatGPT client",
          "CHATGPT_CLIENT_REQUIRED"
        );
      }
      const session = await client.getSession?.();
      const connected = session?.sharing === true || session?.connected === true;
      const active = connected ? session : await client.signIn();
      if (!(active?.sharing === true || active?.connected === true)) {
        throw new PaatamError("ChatGPT plan usage was not granted", "CHATGPT_PLAN_NOT_GRANTED");
      }
      return {
        account: active.account ?? active.profile ?? null,
        async send(input) {
          const models = client.listModels ? await client.listModels() : [];
          const model = input.model ?? models[0]?.slug ?? models[0]?.id;
          if (!model) throw new PaatamError("No ChatGPT model is available", "NO_MODEL");
          const result = await client.streamResponse({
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
