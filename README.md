# Paatam

[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)](tsconfig.json)
[![Version](https://img.shields.io/badge/version-0.5.0-blueviolet)](package.json)
[![Tests](https://img.shields.io/badge/tests-19%20passing-brightgreen)](#quickstart)

**Voice first — anyone builds anything by talking.** (పాఠం)

Paatam is an open-source provider bridge for hands-free AI: speak, and any AI does the work — on any device with a mic and speaker, through any backend you choose, with your own login.

- **Voice first:** anyone builds anything by talking. There is no difference between typing and speaking; the AI does the rest.
- **Flexible like water:** one shape, any AI — ChatGPT, Claude, Gemini, Muse, or a local model on your own machine. Switch with one word.
- **Any backend:** Browserbase for a cloud browser, a direct cloud desktop you already have (AWS / Azure / GCP / OCI), or your own PC as the server.
- **Your login, your keys:** you sign in with your own AI account and your own cloud account. Paatam holds no passwords, keys, or tokens.
- **Type safe:** written in strict TypeScript, no build step — Node runs the `.ts` sources directly.
- **Open source:** MIT licensed; the plumbing is shared, providers plug into it.

## Quickstart

```bash
git clone https://github.com/venkatakanumuru/paatam.git
cd paatam
npm install
npm test
node src/cli.ts ask --provider demo "Build anything by talking"
```

Requires Node 22.6 or newer. That is the whole hello world — speak one task, get the answer back.

```text
Speak → build → GitHub → GitHub Actions iOS build → App Store → users
```

A Tetris iOS app built this way — spoken into existence, pushed to GitHub, built on GitHub Actions' iOS runners, ready for the App Store — is the proof of the workflow. The same loop covers all developer tasks, not just shipping apps: fixing bugs, writing tests, reviewing code, updating docs, deploying.

## How it works

```text
Any earphones / microphone / collar mic / glasses
            ↓ speech-to-text
        Paatam
   ┌────────┼────────┐
Provider   Provider   Local
 adapter    adapter   adapter
   └────────┼────────┘
            ↓ text-to-speech
       Any speaker
```

Paatam carries your words to the AI you chose, through the backend you chose, and brings back only success or failure. The AI answers the words; Paatam owns the plumbing. Nothing changes unless you say so.

## The name

In a Telugu classroom, the teacher picks a student to read a part of the textbook aloud — a paatam — to the whole class. One voice carries the words from the page to everyone listening.

Paatam (పాఠం) is named for that moment. Say it briefly, once: *pā-ṭham*.

## Documentation

- [Any AI](#any-ai--flexible-like-water) — switch providers with one word
- [Backends](#backends--pick-one-per-desktop) — Browserbase, direct, or your own PC
- [Configuration](#configuration) — `paatam.json`
- [Build a provider](#build-a-provider) — add a new AI in one shape
- [ChatGPT adapter](#chatgpt-adapter) — the first real bridge
- [Roadmap](#roadmap) — what is built, what is next

## Any AI — flexible like water

One provider shape, any AI. Testing today with OpenAI/ChatGPT, because Sign in with ChatGPT is open. Open for all the rest: the user signs in with their own account, the host app injects that provider's client, Paatam only carries the words.

| AI | Provider id | Status |
| --- | --- | --- |
| ChatGPT (OpenAI) | `openai/chatgpt` | **Testing now** — Sign in with ChatGPT is open |
| Claude (Anthropic) | `anthropic/claude` | Open — needs Claude's own supported login flow |
| Gemini (Google) | `google/gemini` | Open — needs Gemini's own supported login flow |
| Muse (Meta) | `meta/muse` | Open — needs Muse's own supported login flow |
| Local model | `local/model` | Open — runs on the user's own machine, no cloud login |

**Local AI:** you can also run the AI itself on your own machine — no cloud account, no subscription, no words leaving your computer. Pick it the same way, with `--provider local`. It needs a model that runs locally (for example through Ollama or llama.cpp — the host app wires the client in), and everything else — voice, steps, backends — stays the same.

```bash
node src/cli.ts ask --provider chatgpt "Build a Tetris game"
node src/cli.ts ask --provider claude "Build a Tetris game"
node src/cli.ts ask --provider gemini "Build a Tetris game"
node src/cli.ts ask --provider muse "Build a Tetris game"
node src/cli.ts ask --provider local "Build a Tetris game"
node src/cli.ts providers --config examples/all-providers/paatam.json
```

A new AI needs no Paatam change: implement the same tiny client interface (`getSession` / `signIn`, `listModels`, `streamResponse` or `send`) and register it with `createGenericChatProvider({ id, displayName, client })`.

Provider subscription adapters must use each provider's supported login flow. Paatam does not scrape passwords, copy browser cookies, or disguise one client as another.

## Backends — pick one per desktop

```bash
node src/cli.ts backends --config examples/all-providers/paatam.json
```

| Backend | Use it when | Needs |
| --- | --- | --- |
| **Browserbase** (cloud browser) | A browser in the cloud, no desktop to manage | Your Browserbase API key (env) + project id |
| **Direct** (AWS / Azure / GCP / OCI) | The desktop already exists | Your cloud login |
| **Local** (your own PC) | Your own PC / Mac mini as the server | Your machine, your login — no cloud at all |

All of them use your own login/key. Paatam never holds them. Browserbase is only an option in the list — nothing connects to it until you choose it and add your own key.

### Your own PC as a server

No cloud needed. Run Paatam's server on your own machine — a Mac mini, a home PC, any box — and reach it over your own network (Tailscale or LAN). You sign in on that machine yourself; Paatam only remembers where it lives.

```json
{
  "local": {
    "servers": [
      { "name": "mac-mini", "host": "mac-mini", "via": "tailscale", "port": 3000, "browserPort": 9222 },
      { "name": "home-pc", "host": "192.168.1.10", "via": "lan", "port": 3000 }
    ]
  }
}
```

```bash
node src/cli.ts local list --config examples/local-server/paatam.json
node src/cli.ts local connect --config examples/local-server/paatam.json --server mac-mini
```

`connect` returns your machine's own address (`http://mac-mini:3000`) and, if your browser there exposes CDP (`browserPort`, e.g. Chrome `--remote-debugging-port=9222`), that browser address too. Paatam does not log into the machine or open anything on it — the host app drives it, with your login.

### Browserbase

```bash
export BROWSERBASE_API_KEY=your-key
node src/cli.ts browser create --config examples/browserbase/paatam.json
node src/cli.ts browser close --session <id> --config examples/browserbase/paatam.json
```

The session returns a CDP connect URL. The host app / AI drives that browser with Playwright or Stagehand, one step at a time, through the instruction loop (`src/steps.ts`): a step runs, reports success or failure, the AI revises a failed step and tries again (up to `maxAttempts`), and only success or failure comes back to the user.

```js
import { runInstructionLoop } from "paatam/steps";

const result = await runInstructionLoop({
  steps: ["Go to example.com", 'Click "Sign in"'],
  execute: driveBrowserStep,   // injected by the host — Paatam never clicks
  revise: askAIForNewStep,     // injected by the host
  maxAttempts: 3
});
console.log(result.status); // "success" or "failure"
```

## Configuration

```json
{
  "defaultProvider": "demo",
  "voice": {
    "input": "any-earphones",
    "output": "any-speaker",
    "wakeMode": "push-to-talk"
  },
  "providers": {
    "demo": { "source": "paatam/echo" },
    "chatgpt": { "source": "openai/chatgpt", "auth": "user-login" }
  },
  "routes": {
    "coding": "chatgpt",
    "demo": "demo"
  }
}
```

```bash
node src/cli.ts init
node src/cli.ts plan
node src/cli.ts ask --provider demo "Build anything by talking"
```

## Build a provider

```js
import { defineProvider } from "paatam";

export const myProvider = defineProvider({
  id: "example/assistant",
  displayName: "Example Assistant",
  auth: {
    kind: "oauth-subscription",
    userOwned: true,
    login: "user-signs-in-with-provider"
  },
  capabilities: ["chat", "voice", "developer-tasks"],
  async connect({ credentialStore }) {
    // Open the provider's supported sign-in flow.
    // Keep tokens local and user-owned.
    return {
      account: { label: "Connected account" },
      async send(input) {
        return { text: `Answer to: ${input.text}` };
      },
      async disconnect() {}
    };
  }
});
```

Supported auth kinds:

- `oauth-subscription`
- `api-key`
- `browser-session`
- `local`
- `none`

## ChatGPT adapter

The first real bridge target is a Sign in with ChatGPT client injected by a host app. Paatam does not bundle that SDK or any provider login: the host app supplies a compatible local client, and that client owns browser sign-in, protected token storage, refresh, model discovery, and plan-usage permission — under whatever terms the provider offers the host app. The user always signs in themselves, with their own account.

```js
import { Paatam } from "paatam";
import { createChatGPTProvider } from "paatam/providers/chatgpt";

const paatam = new Paatam({
  config: {
    defaultProvider: "chatgpt",
    providers: { chatgpt: { source: "openai/chatgpt" } }
  }
});

paatam.register(createChatGPTProvider({ client: chatgptClient }));
const result = await paatam.ask("Build a Tetris game");
console.log(result.text);
```

## Direct cloud connect

For a desktop that already exists, Paatam just returns the provider's own sign-in / web-client link — the user signs in themselves.

```json
{
  "cloud": {
    "desktops": [
      { "name": "my-workspace", "cloud": "aws", "type": "workspaces", "region": "us-east-1" },
      { "name": "my-avd", "cloud": "azure", "type": "avd", "region": "eastus", "workspaceId": "ws-...", "resourceId": "res-..." }
    ]
  }
}
```

```bash
node src/cli.ts cloud list --config examples/cloud/paatam.json
node src/cli.ts cloud connect --config examples/cloud/paatam.json --desktop my-workspace
```

What each gets you:

- **AWS WorkSpaces:** WorkSpaces web client
- **AWS EC2:** NICE DCV web URL (if you give an address) or the EC2 console
- **Azure AVD / Windows 365:** Windows App web client, or a direct launch URL if you give `workspaceId` + `resourceId`
- **GCP Compute:** Compute console, or IAP SSH link if you give an address
- **OCI Compute:** OCI console

Library use:

```js
import { DirectCloudManager, getDirectConnection } from "paatam/cloud";
```

## Status

v0.5.0 — flexible like water: any AI, any backend, your own PC too. Written in strict TypeScript (ESM, no build step; `npm run typecheck` verifies the types).

Built: provider contract and registry, declarative `paatam.json`, `plan` / `providers` / `init` / `ask` CLI, provider routing, speech-to-text → provider → text-to-speech pipeline, echo demo provider, ChatGPT adapter contract, browser voice demo, direct cloud connect, Browserbase cloud browser, instruction loop, any-AI one shape, local server backend, tests.

Not built yet: bundled Sign in with ChatGPT SDK (the host app injects the client), native iOS/Android earphone app, wake word and always-on background listening.

## Roadmap

1. **v0.1 — Plumbing:** provider contract, CLI, voice pipeline. Done.
2. **v0.3 — Direct cloud connect:** connect to an existing cloud desktop. Done.
3. **v0.4 — Flexible like water:** Browserbase cloud browser + instruction loop + any AI, one shape (ChatGPT testing now, Claude/Gemini/Muse/local open). Done.
4. **v0.5 — TypeScript:** full conversion to strict TypeScript, same behavior, no build step. Done.
5. **v0.6 — First real bridge:** Sign in with ChatGPT in a desktop/mobile host.
6. **v0.7 — Earphones:** push-to-talk, streaming speech, interruption/barge-in.
7. **v0.8 — Actions:** GitHub, files, browser, builds, deployment tools.
8. **v1.0 — Paatam registry:** community provider adapters with conformance tests.

## Contributing

Contributions are welcome. Clone the repo, keep changes small and typed, and run the checks before opening a pull request:

```bash
npm test
npm run typecheck
```

## License

MIT
