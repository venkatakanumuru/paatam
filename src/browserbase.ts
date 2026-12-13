import { PaatamError } from "./index.ts";

/**
 * Browserbase — a cloud browser backend for Paatam.
 *
 * Browserbase runs a real headless Chromium in its cloud. Paatam does not
 * run the browser and does not click anything itself. It only:
 *   1. creates a session with the user's own Browserbase API key, and
 *   2. returns the session's CDP connect URL.
 *
 * The host app / AI then drives that browser with Playwright or Stagehand
 * over CDP, using the step instructions Paatam carries (see src/steps.ts).
 * The API key is never written into paatam.json — it comes from the
 * environment (BROWSERBASE_API_KEY by default). A config that contains a
 * raw apiKey is rejected.
 */

export const BROWSERBASE_API_BASE = "https://api.browserbase.com/v1";

export interface BrowserbaseConfigInput {
  projectId?: string;
  apiKeyEnv?: string;
  apiKey?: string;
  api_key?: string;
}

export interface BrowserbaseSettings {
  apiKey: string;
  projectId: string;
  apiKeyEnv: string;
}

export interface FetchInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}

export interface FetchResponse {
  ok: boolean;
  status?: number;
  json?: () => Promise<unknown>;
}

export type FetchLike = (url: string, init?: FetchInit) => Promise<FetchResponse>;

export interface BrowserbaseSession {
  id: string;
  connectUrl: string;
  debuggerUrl: string | null;
  projectId: string;
  provider: "browserbase";
}

export interface BrowserbaseClosedSession {
  id: string;
  closed: true;
  provider: "browserbase";
}

interface BrowserbaseSessionData {
  id?: string;
  sessionId?: string;
  connectUrl?: string;
  connect_url?: string;
  debuggerUrl?: string;
  debugger_url?: string;
}

export function loadBrowserbaseConfig(
  config?: { browserbase?: BrowserbaseConfigInput },
  env: Record<string, string | undefined> = process.env
): BrowserbaseSettings | null {
  const section = config?.browserbase;
  if (!section) return null;
  if (section.apiKey || section.api_key) {
    throw new PaatamError(
      "Do not put a Browserbase API key in paatam.json; set it in the environment instead",
      "INVALID_CONFIG"
    );
  }
  const apiKeyEnv = section.apiKeyEnv ?? "BROWSERBASE_API_KEY";
  const apiKey = env[apiKeyEnv];
  if (!apiKey) {
    throw new PaatamError(
      `Browserbase API key not found: set ${apiKeyEnv} in the environment`,
      "MISSING_CREDENTIAL"
    );
  }
  if (!section.projectId) {
    throw new PaatamError("browserbase.projectId is required in paatam.json", "INVALID_CONFIG");
  }
  return { apiKey, projectId: section.projectId, apiKeyEnv };
}

export async function createBrowserbaseSession(
  { apiKey, projectId, fetchImpl = fetch }: { apiKey?: string; projectId?: string; fetchImpl?: FetchLike } = {}
): Promise<BrowserbaseSession> {
  if (!apiKey) throw new PaatamError("Browserbase API key is required", "MISSING_CREDENTIAL");
  if (!projectId) throw new PaatamError("Browserbase projectId is required", "INVALID_CONFIG");
  const response = await fetchImpl(`${BROWSERBASE_API_BASE}/sessions`, {
    method: "POST",
    headers: { "X-BB-API-Key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({ projectId })
  });
  if (!response.ok) {
    throw new PaatamError(
      `Browserbase session creation failed: HTTP ${response.status}`,
      "BROWSERBASE_ERROR"
    );
  }
  const data = ((await response.json?.()) ?? {}) as BrowserbaseSessionData;
  const id = data.id ?? data.sessionId;
  const connectUrl = data.connectUrl ?? data.connect_url;
  if (!id || !connectUrl) {
    throw new PaatamError("Browserbase returned a session without id/connectUrl", "BROWSERBASE_ERROR");
  }
  return {
    id,
    connectUrl,
    debuggerUrl: data.debuggerUrl ?? data.debugger_url ?? null,
    projectId,
    provider: "browserbase"
  };
}

export async function closeBrowserbaseSession(
  { apiKey, sessionId, fetchImpl = fetch }: { apiKey?: string; sessionId?: string; fetchImpl?: FetchLike } = {}
): Promise<BrowserbaseClosedSession> {
  if (!apiKey || !sessionId) {
    throw new PaatamError("Browserbase API key and sessionId are required to close a session", "MISSING_CREDENTIAL");
  }
  const response = await fetchImpl(`${BROWSERBASE_API_BASE}/sessions/${sessionId}`, {
    method: "DELETE",
    headers: { "X-BB-API-Key": apiKey }
  });
  if (!response.ok) {
    throw new PaatamError(`Browserbase session close failed: HTTP ${response.status}`, "BROWSERBASE_ERROR");
  }
  return { id: sessionId, closed: true, provider: "browserbase" };
}

export class BrowserbaseManager {
  settings: BrowserbaseSettings | null;
  fetchImpl: FetchLike;

  constructor(
    { config, env = process.env, fetchImpl = fetch }:
    { config?: { browserbase?: BrowserbaseConfigInput }; env?: Record<string, string | undefined>; fetchImpl?: FetchLike } = {}
  ) {
    this.settings = loadBrowserbaseConfig(config, env);
    this.fetchImpl = fetchImpl;
  }

  get configured(): boolean {
    return this.settings !== null;
  }

  async create(projectId?: string): Promise<BrowserbaseSession> {
    if (!this.settings) {
      throw new PaatamError("No browserbase section in paatam.json", "INVALID_CONFIG");
    }
    return createBrowserbaseSession({
      apiKey: this.settings.apiKey,
      projectId: projectId ?? this.settings.projectId,
      fetchImpl: this.fetchImpl
    });
  }

  async close(sessionId: string): Promise<BrowserbaseClosedSession> {
    if (!this.settings) {
      throw new PaatamError("No browserbase section in paatam.json", "INVALID_CONFIG");
    }
    return closeBrowserbaseSession({
      apiKey: this.settings.apiKey,
      sessionId,
      fetchImpl: this.fetchImpl
    });
  }
}
