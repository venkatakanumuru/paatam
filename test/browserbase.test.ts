import test from "node:test";
import assert from "node:assert/strict";
import { BrowserbaseManager, createBrowserbaseSession, loadBrowserbaseConfig } from "../src/browserbase.ts";
import type { FetchLike } from "../src/browserbase.ts";

const fakeFetch: FetchLike = async (url, options) => {
  assert.equal(url, "https://api.browserbase.com/v1/sessions");
  assert.equal(options?.method, "POST");
  assert.equal(options?.headers?.["X-BB-API-Key"], "bb-test-key");
  assert.equal(JSON.parse(options?.body ?? "{}").projectId, "proj-123");
  return {
    ok: true,
    json: async () => ({ id: "sess-1", connectUrl: "wss://connect.browserbase.com/sess-1" })
  };
};

test("Browserbase session is created from env key, never from config", () => {
  const settings = loadBrowserbaseConfig(
    { browserbase: { projectId: "proj-123" } },
    { BROWSERBASE_API_KEY: "bb-test-key" }
  );
  assert.ok(settings);
  assert.equal(settings.apiKey, "bb-test-key");
  assert.equal(settings.projectId, "proj-123");
  assert.throws(
    () => loadBrowserbaseConfig({ browserbase: { projectId: "p", apiKey: "secret" } }, {}),
    /never written into paatam\.json|Do not put a Browserbase API key/
  );
  assert.throws(
    () => loadBrowserbaseConfig({ browserbase: { projectId: "p" } }, {}),
    /BROWSERBASE_API_KEY/
  );
});

test("Browserbase manager creates a session and returns its connect URL", async () => {
  const manager = new BrowserbaseManager({
    config: { browserbase: { projectId: "proj-123" } },
    env: { BROWSERBASE_API_KEY: "bb-test-key" },
    fetchImpl: fakeFetch
  });
  const session = await manager.create();
  assert.equal(session.id, "sess-1");
  assert.equal(session.connectUrl, "wss://connect.browserbase.com/sess-1");
  assert.equal(session.provider, "browserbase");
});

test("Browserbase session creation surfaces HTTP failure", async () => {
  await assert.rejects(
    () => createBrowserbaseSession({
      apiKey: "bb-test-key",
      projectId: "proj-123",
      fetchImpl: async () => ({ ok: false, status: 401 })
    }),
    /HTTP 401/
  );
});
