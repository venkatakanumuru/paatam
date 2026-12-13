import { defineProvider } from "../index.ts";
import type { Provider } from "../index.ts";

export const echoProvider: Provider = defineProvider({
  id: "paatam/echo",
  displayName: "Echo demo provider",
  auth: { kind: "none", userOwned: true },
  capabilities: ["chat", "voice", "demo"],
  async connect() {
    return {
      account: { label: "Local demo" },
      async send(input) {
        return {
          text: `Paatam received: ${input.text}`,
          model: "echo-1"
        };
      }
    };
  }
});
