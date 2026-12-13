import test from "node:test";
import assert from "node:assert/strict";
import { LocalServerManager, getLocalServerConnection } from "../src/local.ts";

const config = {
  local: {
    servers: [
      { name: "mac-mini", host: "mac-mini", via: "tailscale", port: 3000, browserPort: 9222 },
      { name: "home-pc", host: "192.168.1.10", via: "lan" }
    ]
  }
};

test("local server connect needs no cloud and returns the user's own address", () => {
  const connection = getLocalServerConnection(config.local.servers[0]);
  assert.equal(connection.requiresCloud, false);
  assert.equal(connection.url, "http://mac-mini:3000");
  assert.equal(connection.browserUrl, "http://mac-mini:9222");
  assert.match(connection.signIn, /your own mac-mini/);
});

test("local manager lists and connects the user's own PCs", () => {
  const manager = new LocalServerManager({ config });
  assert.deepEqual(manager.list().map((s) => s.name), ["mac-mini", "home-pc"]);
  assert.equal(manager.connect("home-pc").url, "http://192.168.1.10:3000");
  assert.throws(() => manager.connect("missing"), /Unknown local server/);
});

test("local server spec rejects credentials", () => {
  assert.throws(
    () => getLocalServerConnection({ name: "x", host: "h", password: "nope" }),
    /must not contain credentials/
  );
});
