import { PaatamError } from "./index.ts";

/**
 * Local server backend — the user's own PC as a server.
 *
 * No cloud needed. The user runs the server on their own machine — a PC,
 * a Mac mini, any box at home — and reaches it over their own network
 * (Tailscale, LAN, or SSH). Paatam only records where it lives and hands
 * back that address. Paatam never logs into the machine, never stores its
 * password, and never opens a browser on it itself. The user signs in on
 * their own machine, with their own login.
 *
 * A server entry is just:
 *   { name, host, port?, via?, browserPort? }
 * - host: Tailscale hostname/IP (e.g. "mac-mini" or "100.x.y.z") or LAN
 *   address. Never a public address Paatam was asked to expose.
 * - via: "tailscale" (default), "lan", or "ssh".
 * - browserPort: if the user's own browser on that machine exposes CDP
 *   (e.g. Chrome --remote-debugging-port=9222), Paatam returns that
 *   address too — the host app drives it, Paatam does not.
 */

const SECRET_KEYS = ["password", "secret", "access_key", "accessKey", "token", "private_key"];

export interface LocalServerSpecInput {
  name: string;
  host: string;
  via?: string;
  port?: number;
  browserPort?: number;
  [key: string]: unknown;
}

export interface LocalServerSpec {
  name: string;
  host: string;
  via: string;
  port: number;
  browserPort?: number;
  [key: string]: unknown;
}

export interface LocalConfigInput {
  servers?: LocalServerSpecInput[];
}

export interface LocalConfig {
  servers: LocalServerSpec[];
}

export interface LocalServerConnection {
  server: string;
  host: string;
  via: string;
  requiresCloud: false;
  url: string;
  browserUrl: string | null;
  signIn: string;
}

export interface LocalServerSummary {
  name: string;
  host: string;
  via: string;
  port: number;
  backend: "local";
  requiresCloud: false;
}

export function validateLocalServerSpec(spec: LocalServerSpecInput): LocalServerSpec {
  if (!spec || typeof spec !== "object") {
    throw new PaatamError("Local server spec must be an object", "INVALID_SERVER");
  }
  for (const field of ["name", "host"] as const) {
    if (!spec[field] || typeof spec[field] !== "string") {
      throw new PaatamError(`Local server spec requires ${field}`, "INVALID_SERVER");
    }
  }
  if (!/^[a-z0-9][a-z0-9-]*$/.test(spec.name)) {
    throw new PaatamError("Local server name must be lowercase letters, numbers, and hyphens", "INVALID_SERVER");
  }
  for (const key of Object.keys(spec)) {
    if (SECRET_KEYS.some((secret) => key.toLowerCase().includes(secret))) {
      throw new PaatamError(`Local server spec must not contain credentials (${key}); sign in on your own machine instead`, "INVALID_SERVER");
    }
  }
  return {
    ...spec,
    via: spec.via ?? "tailscale",
    port: spec.port ?? 3000
  };
}

export function loadLocalConfig(config?: { local?: LocalConfigInput }): LocalConfig {
  const local = config?.local;
  if (!local) return { servers: [] };
  if (!Array.isArray(local.servers)) {
    throw new PaatamError("paatam.json local.servers must be an array", "INVALID_CONFIG");
  }
  return { servers: local.servers.map(validateLocalServerSpec) };
}

export function getLocalServerConnection(server: LocalServerSpecInput): LocalServerConnection {
  const spec = validateLocalServerSpec(server);
  const base = `http://${spec.host}:${spec.port}`;
  return {
    server: spec.name,
    host: spec.host,
    via: spec.via,
    requiresCloud: false,
    url: base,
    browserUrl: spec.browserPort ? `http://${spec.host}:${spec.browserPort}` : null,
    signIn: `Sign in on your own ${spec.name} (${spec.host}) over ${spec.via} — your login, your keys.`
  };
}

export class LocalServerManager {
  local: LocalConfig;

  constructor({ config }: { config?: { local?: LocalConfigInput } } = {}) {
    this.local = loadLocalConfig(config);
  }

  list(): LocalServerSummary[] {
    return this.local.servers.map(({ name, host, via, port }) => ({
      name, host, via, port, backend: "local" as const, requiresCloud: false as const
    }));
  }

  get(name: string): LocalServerSpec {
    const server = this.local.servers.find((item) => item.name === name);
    if (!server) throw new PaatamError(`Unknown local server: ${name}`, "UNKNOWN_SERVER");
    return server;
  }

  connect(name: string): LocalServerConnection {
    return getLocalServerConnection(this.get(name));
  }
}
