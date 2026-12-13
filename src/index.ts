import type { CloudConfigInput } from "./cloud.ts";
import type { BrowserbaseConfigInput } from "./browserbase.ts";
import type { LocalConfigInput } from "./local.ts";

const AUTH_KINDS = new Set<string>([
  "oauth-subscription",
  "api-key",
  "browser-session",
  "local",
  "none"
]);

export type AuthKind =
  | "oauth-subscription"
  | "api-key"
  | "browser-session"
  | "local"
  | "none";

export interface ProviderAuth {
  kind: AuthKind;
  userOwned?: boolean;
  login?: string;
  tokenStorage?: string;
  [key: string]: unknown;
}

export interface ChatMessage {
  role: string;
  content: string;
}

export interface ProviderInput {
  text: string;
  messages: ChatMessage[];
  model?: string;
  instructions?: string;
  route?: string;
  [key: string]: unknown;
}

export interface AskInputObject {
  text?: string;
  messages?: ChatMessage[];
  model?: string;
  instructions?: string;
  route?: string;
  [key: string]: unknown;
}

export type AskInput = string | AskInputObject;

export interface ProviderResult {
  text: string;
  model?: string;
  raw?: unknown;
  [key: string]: unknown;
}

export interface AskResult {
  provider: string;
  text: string;
  model?: string;
  [key: string]: unknown;
}

export interface ProviderSession {
  account?: unknown;
  send(input: ProviderInput): Promise<ProviderResult | string>;
  disconnect?: () => Promise<void>;
}

export interface CredentialStore {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface Logger {
  log(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
}

export interface ProviderSettings {
  source: string;
  auth?: string;
  [key: string]: unknown;
}

export interface ConnectContext {
  name: string;
  settings: ProviderSettings;
  credentialStore: CredentialStore;
  logger: Logger;
}

export interface ProviderDefinition {
  id: string;
  displayName?: string;
  auth: ProviderAuth;
  capabilities?: readonly string[];
  connect(context: ConnectContext): Promise<ProviderSession>;
}

export interface Provider {
  id: string;
  displayName: string;
  auth: ProviderAuth;
  capabilities: readonly string[];
  connect(context: ConnectContext): Promise<ProviderSession>;
}

export interface ProviderSummary {
  id: string;
  displayName: string;
  auth: ProviderAuth;
  capabilities: string[];
}

export interface VoiceConfig {
  input: string;
  output: string;
  wakeMode: string;
}

export interface PaatamConfigInput {
  defaultProvider?: string;
  providers: Record<string, ProviderSettings>;
  voice?: Partial<VoiceConfig>;
  routes?: Record<string, string>;
  cloud?: CloudConfigInput;
  browserbase?: BrowserbaseConfigInput;
  local?: LocalConfigInput;
  [key: string]: unknown;
}

export interface PaatamConfig {
  defaultProvider: string;
  providers: Record<string, ProviderSettings>;
  voice: VoiceConfig;
  routes: Record<string, string>;
  cloud?: CloudConfigInput;
  browserbase?: BrowserbaseConfigInput;
  local?: LocalConfigInput;
  [key: string]: unknown;
}

export interface PlanItem {
  name: string;
  source: string;
  registered: boolean;
  auth: ProviderAuth | { kind: "unknown" };
  capabilities: string[];
  action: "ready" | "install-provider";
}

export interface WrappedSession {
  provider: string;
  source: string;
  account: unknown;
  send(input: AskInput): Promise<ProviderResult | string>;
  disconnect(): Promise<void>;
}

export interface PaatamOptions {
  config?: PaatamConfigInput;
  registry?: ProviderRegistry;
  credentialStore?: CredentialStore;
  logger?: Logger;
}

export class PaatamError extends Error {
  code: string;
  stdout?: string;
  stderr?: string;

  constructor(message: string, code = "PAATAM_ERROR") {
    super(message);
    this.name = "PaatamError";
    this.code = code;
  }
}

export function defineProvider(provider: ProviderDefinition): Provider {
  if (!provider || typeof provider !== "object") {
    throw new PaatamError("Provider must be an object", "INVALID_PROVIDER");
  }
  if (!provider.id || typeof provider.id !== "string") {
    throw new PaatamError("Provider requires a string id", "INVALID_PROVIDER");
  }
  if (!AUTH_KINDS.has(provider.auth?.kind)) {
    throw new PaatamError(
      `Provider ${provider.id} has unsupported auth kind: ${provider.auth?.kind}`,
      "INVALID_PROVIDER"
    );
  }
  if (typeof provider.connect !== "function") {
    throw new PaatamError(`Provider ${provider.id} requires connect()`, "INVALID_PROVIDER");
  }
  return Object.freeze({
    displayName: provider.id,
    ...provider,
    capabilities: Object.freeze([...(provider.capabilities ?? [])])
  });
}

export class ProviderRegistry {
  #providers = new Map<string, Provider>();

  register(provider: ProviderDefinition): Provider {
    const normalized = defineProvider(provider);
    if (this.#providers.has(normalized.id)) {
      throw new PaatamError(`Provider already registered: ${normalized.id}`, "DUPLICATE_PROVIDER");
    }
    this.#providers.set(normalized.id, normalized);
    return normalized;
  }

  get(id: string): Provider {
    const provider = this.#providers.get(id);
    if (!provider) throw new PaatamError(`Unknown provider: ${id}`, "UNKNOWN_PROVIDER");
    return provider;
  }

  has(id: string): boolean {
    return this.#providers.has(id);
  }

  list(): ProviderSummary[] {
    return [...this.#providers.values()].map(({ id, displayName, auth, capabilities }) => ({
      id,
      displayName,
      auth,
      capabilities: [...capabilities]
    }));
  }
}

export class MemoryCredentialStore implements CredentialStore {
  #values = new Map<string, unknown>();

  async get(key: string): Promise<unknown> {
    return this.#values.get(key) ?? null;
  }

  async set(key: string, value: unknown): Promise<void> {
    this.#values.set(key, value);
  }

  async delete(key: string): Promise<void> {
    this.#values.delete(key);
  }
}

export function validateConfig(config: PaatamConfigInput): PaatamConfig {
  if (!config || typeof config !== "object") {
    throw new PaatamError("Config must be an object", "INVALID_CONFIG");
  }
  if (!config.providers || typeof config.providers !== "object") {
    throw new PaatamError("Config requires providers", "INVALID_CONFIG");
  }
  const entries = Object.entries(config.providers);
  if (entries.length === 0) {
    throw new PaatamError("Config requires at least one provider", "INVALID_CONFIG");
  }
  for (const [name, provider] of entries) {
    if (!provider?.source) {
      throw new PaatamError(`Provider ${name} requires source`, "INVALID_CONFIG");
    }
  }
  const defaultProvider = config.defaultProvider ?? entries[0][0];
  if (!config.providers[defaultProvider]) {
    throw new PaatamError(`Default provider is not configured: ${defaultProvider}`, "INVALID_CONFIG");
  }
  return {
    ...config,
    defaultProvider,
    voice: {
      input: "any-earphones",
      output: "any-speaker",
      wakeMode: "push-to-talk",
      ...(config.voice ?? {})
    },
    routes: config.routes ?? {}
  };
}

export class Paatam {
  config: PaatamConfig;
  registry: ProviderRegistry;
  credentialStore: CredentialStore;
  logger: Logger;
  #sessions = new Map<string, WrappedSession>();

  constructor({ config, registry, credentialStore = new MemoryCredentialStore(), logger = console }: PaatamOptions = {}) {
    this.config = validateConfig(config as PaatamConfigInput);
    this.registry = registry ?? new ProviderRegistry();
    this.credentialStore = credentialStore;
    this.logger = logger;
  }

  register(provider: ProviderDefinition): Provider {
    return this.registry.register(provider);
  }

  plan(): PlanItem[] {
    return Object.entries(this.config.providers).map(([name, settings]) => {
      const registered = this.registry.has(settings.source);
      const provider = registered ? this.registry.get(settings.source) : null;
      return {
        name,
        source: settings.source,
        registered,
        auth: provider?.auth ?? { kind: "unknown" as const },
        capabilities: provider ? [...provider.capabilities] : [],
        action: registered ? "ready" as const : "install-provider" as const
      };
    });
  }

  async connect(name: string = this.config.defaultProvider): Promise<WrappedSession> {
    const existing = this.#sessions.get(name);
    if (existing) return existing;
    const settings = this.config.providers[name];
    if (!settings) throw new PaatamError(`Provider is not configured: ${name}`, "UNKNOWN_PROVIDER");
    const provider = this.registry.get(settings.source);
    const session = await provider.connect({
      name,
      settings,
      credentialStore: this.credentialStore,
      logger: this.logger
    });
    if (!session || typeof session.send !== "function") {
      throw new PaatamError(`Provider ${name} returned an invalid session`, "INVALID_SESSION");
    }
    const wrapped: WrappedSession = Object.freeze({
      provider: name,
      source: settings.source,
      account: session.account ?? null,
      send: (input: AskInput) => session.send(normalizeInput(input)),
      disconnect: async () => {
        this.#sessions.delete(name);
        await session.disconnect?.();
      }
    });
    this.#sessions.set(name, wrapped);
    return wrapped;
  }

  async ask(input: AskInput, { provider }: { provider?: string } = {}): Promise<AskResult> {
    const route = typeof input === "object" ? input.route : undefined;
    const selected = provider ?? (route ? this.config.routes[route] : undefined) ?? this.config.defaultProvider;
    const session = await this.connect(selected);
    const result = await session.send(input);
    return normalizeResult(result, selected);
  }

  async disconnectAll(): Promise<void> {
    const sessions = [...this.#sessions.values()];
    await Promise.all(sessions.map((session) => session.disconnect()));
  }
}

export interface VoiceRunOptions {
  route?: string;
  provider?: string;
  [key: string]: unknown;
}

export interface SpeechToText {
  listen(options?: VoiceRunOptions): Promise<string | { text?: string }>;
}

export interface TextToSpeech {
  speak(text: string, options?: VoiceRunOptions): Promise<void>;
}

export interface VoicePipelineOptions {
  paatam: Paatam;
  speechToText: SpeechToText;
  textToSpeech: TextToSpeech;
}

export class VoicePipeline {
  paatam: Paatam;
  speechToText: SpeechToText;
  textToSpeech: TextToSpeech;

  constructor({ paatam, speechToText, textToSpeech }: VoicePipelineOptions) {
    if (!paatam) throw new PaatamError("VoicePipeline requires paatam", "INVALID_PIPELINE");
    if (typeof speechToText?.listen !== "function") {
      throw new PaatamError("Speech-to-text adapter requires listen()", "INVALID_PIPELINE");
    }
    if (typeof textToSpeech?.speak !== "function") {
      throw new PaatamError("Text-to-speech adapter requires speak()", "INVALID_PIPELINE");
    }
    this.paatam = paatam;
    this.speechToText = speechToText;
    this.textToSpeech = textToSpeech;
  }

  async runOnce(options: VoiceRunOptions = {}): Promise<{ heard: string } & AskResult> {
    const heard = await this.speechToText.listen(options);
    const text = typeof heard === "string" ? heard : heard?.text;
    if (!text?.trim()) throw new PaatamError("No speech recognized", "NO_SPEECH");
    const result = await this.paatam.ask({ text, route: options.route }, options);
    await this.textToSpeech.speak(result.text, options);
    return { heard: text, ...result };
  }
}

function normalizeInput(input: AskInput): ProviderInput {
  if (typeof input === "string") return { text: input, messages: [{ role: "user", content: input }] };
  if (!input?.text && !input?.messages?.length) {
    throw new PaatamError("Input requires text or messages", "INVALID_INPUT");
  }
  return {
    ...input,
    text: input.text ?? input.messages?.at(-1)?.content ?? "",
    messages: input.messages ?? [{ role: "user", content: input.text ?? "" }]
  };
}

function normalizeResult(result: ProviderResult | string, provider: string): AskResult {
  if (typeof result === "string") return { provider, text: result };
  if (!result?.text) throw new PaatamError(`Provider ${provider} returned no text`, "INVALID_RESULT");
  return { provider, ...result };
}
