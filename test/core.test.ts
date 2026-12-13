import test from "node:test";
import assert from "node:assert/strict";
import { Paatam, VoicePipeline, defineProvider } from "../src/index.ts";
import type { ProviderDefinition } from "../src/index.ts";
import { echoProvider } from "../src/providers/echo.ts";
import { createChatGPTProvider } from "../src/providers/chatgpt.ts";
import type { ChatGPTClient } from "../src/providers/chatgpt.ts";

function demoPaatam(): Paatam {
  const paatam = new Paatam({
    config: {
      defaultProvider: "demo",
      providers: { demo: { source: "paatam/echo" } },
      routes: { anything: "demo" }
    }
  });
  paatam.register(echoProvider);
  return paatam;
}

test("plan shows provider bridge", () => {
  assert.deepEqual(demoPaatam().plan(), [{
    name: "demo",
    source: "paatam/echo",
    registered: true,
    auth: { kind: "none", userOwned: true },
    capabilities: ["chat", "voice", "demo"],
    action: "ready"
  }]);
});

test("ask routes through configured provider", async () => {
  const result = await demoPaatam().ask({ text: "hello", route: "anything" });
  assert.equal(result.provider, "demo");
  assert.equal(result.text, "Paatam received: hello");
});

test("voice pipeline is earphone and speaker agnostic", async () => {
  const spoken: string[] = [];
  const pipeline = new VoicePipeline({
    paatam: demoPaatam(),
    speechToText: { async listen() { return { text: "ship it" }; } },
    textToSpeech: { async speak(text) { spoken.push(text); } }
  });
  const result = await pipeline.runOnce();
  assert.equal(result.heard, "ship it");
  assert.deepEqual(spoken, ["Paatam received: ship it"]);
});

test("ChatGPT adapter uses injected user-login client", async () => {
  let signedIn = false;
  const client: ChatGPTClient = {
    async getSession() { return { sharing: false }; },
    async signIn() {
      signedIn = true;
      return { sharing: true, account: { label: "user@example.com" } };
    },
    async listModels() { return [{ slug: "test-model" }]; },
    async streamResponse({ input }) { return { text: `answer: ${input}` }; }
  };
  const paatam = new Paatam({
    config: {
      defaultProvider: "chatgpt",
      providers: { chatgpt: { source: "openai/chatgpt" } }
    }
  });
  paatam.register(createChatGPTProvider({ client }));
  const result = await paatam.ask("build Tetris");
  assert.equal(signedIn, true);
  assert.equal(result.text, "answer: build Tetris");
  assert.equal(result.model, "test-model");
});

test("provider contract rejects unknown auth", () => {
  assert.throws(() => defineProvider({
    id: "bad/provider",
    auth: { kind: "password-scraping" },
    async connect() {}
  } as unknown as ProviderDefinition), /unsupported auth kind/);
});
