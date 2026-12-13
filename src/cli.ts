#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Paatam } from "./index.ts";
import type { PaatamConfigInput } from "./index.ts";
import { echoProvider } from "./providers/echo.ts";
import { createChatGPTProvider } from "./providers/chatgpt.ts";
import { createClaudeProvider } from "./providers/claude.ts";
import { createGeminiProvider } from "./providers/gemini.ts";
import { createMuseProvider } from "./providers/muse.ts";
import { createLocalProvider } from "./providers/local.ts";
import { DirectCloudManager } from "./cloud.ts";
import { BrowserbaseManager } from "./browserbase.ts";
import { LocalServerManager } from "./local.ts";

const args = process.argv.slice(2);
const command = args[0] ?? "help";

function option(name: string, fallback: string): string;
function option(name: string): string | undefined;
function option(name: string, fallback?: string): string | undefined {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
}

async function loadPaatam(): Promise<Paatam> {
  const configPath = resolve(option("--config", "paatam.json"));
  const config = JSON.parse(await readFile(configPath, "utf8")) as PaatamConfigInput;
  const paatam = new Paatam({ config });
  paatam.register(echoProvider);
  paatam.register(createChatGPTProvider());
  // All AIs share one provider shape. ChatGPT is the tested one (Sign in
  // with ChatGPT is open); the rest are contracts waiting for their own
  // supported login flow, injected by the host app. No client, no login.
  paatam.register(createClaudeProvider());
  paatam.register(createGeminiProvider());
  paatam.register(createMuseProvider());
  paatam.register(createLocalProvider());
  return paatam;
}

function printPlan(paatam: Paatam): void {
  console.log("Paatam plan");
  console.log(`Voice input:  ${paatam.config.voice.input}`);
  console.log(`Voice output: ${paatam.config.voice.output}`);
  console.log("");
  for (const item of paatam.plan()) {
    console.log(`${item.action === "ready" ? "✓" : "!"} ${item.name}`);
    console.log(`  source: ${item.source}`);
    console.log(`  auth:   ${item.auth.kind}`);
    console.log(`  action: ${item.action}`);
  }
}

try {
  if (command === "cloud") {
    const subcommand = args[1] ?? "list";
    const desktop = option("--desktop");
    const paatam = await loadPaatam();
    const manager = new DirectCloudManager({ config: paatam.config });
    if (subcommand === "list") {
      console.table(manager.list());
    } else if (subcommand === "connect") {
      if (!desktop) throw new Error("Usage: paatam cloud connect --desktop <name>");
      console.log(JSON.stringify(manager.connect(desktop), null, 2));
    } else {
      throw new Error(`Unknown cloud command: ${subcommand}`);
    }
  } else if (command === "browser") {
    const subcommand = args[1] ?? "create";
    const paatam = await loadPaatam();
    const manager = new BrowserbaseManager({ config: paatam.config });
    if (subcommand === "create") {
      console.log(JSON.stringify(await manager.create(option("--project")), null, 2));
    } else if (subcommand === "close") {
      const session = option("--session");
      if (!session) throw new Error("Usage: paatam browser close --session <id>");
      console.log(JSON.stringify(await manager.close(session), null, 2));
    } else {
      throw new Error(`Unknown browser command: ${subcommand}`);
    }
  } else if (command === "local") {
    const subcommand = args[1] ?? "list";
    const server = option("--server");
    const paatam = await loadPaatam();
    const manager = new LocalServerManager({ config: paatam.config });
    if (subcommand === "list") {
      console.table(manager.list());
    } else if (subcommand === "connect") {
      if (!server) throw new Error("Usage: paatam local connect --server <name>");
      console.log(JSON.stringify(manager.connect(server), null, 2));
    } else {
      throw new Error(`Unknown local command: ${subcommand}`);
    }
  } else if (command === "backends") {
    const paatam = await loadPaatam();
    const direct = new DirectCloudManager({ config: paatam.config }).list();
    const local = new LocalServerManager({ config: paatam.config }).list();
    const browserbase = paatam.config.browserbase
      ? [{ provider: "browserbase", projectId: paatam.config.browserbase.projectId, apiKeyIn: paatam.config.browserbase.apiKeyEnv ?? "BROWSERBASE_API_KEY (env)" }]
      : [];
    console.log("Paatam backends — pick one, all use your own login/key:");
    console.table([
      ...browserbase.map((b) => ({ backend: "browserbase (cloud browser)", detail: `project ${b.projectId}`, needs: "your Browserbase API key (env)" })),
      ...direct.map((d) => ({ backend: `direct ${d.cloud}/${d.type}`, detail: d.name, needs: "your cloud login, desktop already exists" })),
      ...local.map((s) => ({ backend: "local (your own PC)", detail: `${s.name} @ ${s.host} via ${s.via}`, needs: "your own machine, your login — no cloud" }))
    ]);
    if (!browserbase.length && !direct.length && !local.length) {
      console.log("No backends configured yet. See paatam.json examples in examples/.");
    }
  } else if (command === "init") {
    const target = resolve(option("--config", "paatam.json"));
    const starter: PaatamConfigInput = {
      defaultProvider: "demo",
      voice: { input: "any-earphones", output: "any-speaker", wakeMode: "push-to-talk" },
      providers: {
        demo: { source: "paatam/echo" },
        chatgpt: { source: "openai/chatgpt", auth: "user-login" },
        claude: { source: "anthropic/claude", auth: "user-login" },
        gemini: { source: "google/gemini", auth: "user-login" },
        muse: { source: "meta/muse", auth: "user-login" },
        local: { source: "local/model", auth: "local" }
      },
      routes: { coding: "chatgpt", demo: "demo" },
      cloud: { desktops: [] },
      browserbase: { projectId: "REPLACE-WITH-YOUR-PROJECT-ID", apiKeyEnv: "BROWSERBASE_API_KEY" },
      local: { servers: [] }
    };
    await writeFile(target, `${JSON.stringify(starter, null, 2)}\n`, { flag: "wx" });
    console.log(`Created ${target}`);
  } else if (command === "plan" || command === "doctor") {
    printPlan(await loadPaatam());
  } else if (command === "providers") {
    const paatam = await loadPaatam();
    console.table(paatam.registry.list().map((provider) => ({
      id: provider.id,
      name: provider.displayName,
      auth: provider.auth.kind,
      capabilities: provider.capabilities.join(", ")
    })));
  } else if (command === "ask") {
    const paatam = await loadPaatam();
    const provider = option("--provider", paatam.config.defaultProvider);
    const configIndex = args.indexOf("--config");
    const providerIndex = args.indexOf("--provider");
    const text = args.slice(1).filter((arg, index) => {
      const absolute = index + 1;
      return absolute !== configIndex && absolute !== configIndex + 1 &&
        absolute !== providerIndex && absolute !== providerIndex + 1;
    }).join(" ");
    if (!text) throw new Error("Usage: paatam ask [--provider demo] \"your words\"");
    const result = await paatam.ask(text, { provider });
    console.log(result.text);
    await paatam.disconnectAll();
  } else {
    console.log(`Paatam — voice first\n\nCommands:\n  paatam init [--config paatam.json]\n  paatam plan [--config paatam.json]\n  paatam providers [--config paatam.json]\n  paatam ask [--config paatam.json] [--provider demo] "Build anything by talking"\n  paatam cloud list|connect [--config paatam.json] [--desktop <name>]\n  paatam browser create|close [--config paatam.json] [--project <id>] [--session <id>]\n  paatam local list|connect [--config paatam.json] [--server <name>]\n  paatam backends [--config paatam.json]`);
  }
} catch (error) {
  console.error(`Paatam error: ${(error as Error).message}`);
  process.exitCode = 1;
}
