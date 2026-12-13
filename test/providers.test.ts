import test from "node:test";
import assert from "node:assert/strict";
import { Paatam } from "../src/index.ts";
import { createClaudeProvider } from "../src/providers/claude.ts";
import { createGeminiProvider } from "../src/providers/gemini.ts";
import { createMuseProvider } from "../src/providers/muse.ts";
import { createLocalProvider } from "../src/providers/local.ts";
import type { AiClient } from "../src/providers/generic.ts";

function fakeClient(name: string): AiClient {
  return {
    getSession: async () => ({ sharing: true, account: { label: `${name} user` } }),
    listModels: async () => [{ slug: `${name}-model-1` }],
    streamResponse: async ({ model, input }) => ({ text: `[${name}] ${model}: ${input}` })
  };
}

const config = {
  defaultProvider: "chatgpt",
  providers: {
    chatgpt: { source: "openai/chatgpt" },
    claude: { source: "anthropic/claude" },
    gemini: { source: "google/gemini" },
    muse: { source: "meta/muse" },
    local: { source: "local/model" }
  }
};

test("every AI uses the same provider shape — voice in, words out", async () => {
  const paatam = new Paatam({ config });
  paatam.register(createClaudeProvider({ client: fakeClient("claude") }));
  paatam.register(createGeminiProvider({ client: fakeClient("gemini") }));
  paatam.register(createMuseProvider({ client: fakeClient("muse") }));
  paatam.register(createLocalProvider({ client: fakeClient("local") }));

  for (const [provider, label] of [["claude", "claude"], ["gemini", "gemini"], ["muse", "muse"], ["local", "local"]]) {
    const result = await paatam.ask("hello", { provider });
    assert.match(result.text, new RegExp(`\\[${label}\\]`));
  }
  await paatam.disconnectAll();
});

test("an AI without an injected client fails cleanly, with no login attempted", async () => {
  const paatam = new Paatam({ config });
  paatam.register(createClaudeProvider());
  await assert.rejects(() => paatam.ask("hello", { provider: "claude" }), /requires an injected client/);
});
