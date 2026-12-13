import test from "node:test";
import assert from "node:assert/strict";
import { DirectCloudManager, getDirectConnection } from "../src/cloud.ts";

const config = {
  cloud: {
    desktops: [
      { name: "my-workspace", cloud: "aws", type: "workspaces", region: "us-east-1" },
      { name: "my-avd", cloud: "azure", type: "avd", region: "eastus", workspaceId: "ws-1", resourceId: "res-1" },
      { name: "my-gcp", cloud: "gcp", type: "compute", region: "us-central1" }
    ]
  }
};

test("direct connect needs no credentials", () => {
  const aws = getDirectConnection(config.cloud.desktops[0]);
  assert.equal(aws.provisioned, true);
  assert.equal(aws.connectionUrl, "https://clients.amazonworkspaces.com/webclient/");
  assert.equal(aws.method, "web-client");

  const avd = getDirectConnection(config.cloud.desktops[1]);
  assert.equal(avd.connectionUrl, "https://windows.cloud.microsoft/webclient/avd/ws-1/res-1");

  const gcp = getDirectConnection(config.cloud.desktops[2]);
  assert.equal(gcp.connectionUrl, "https://console.cloud.google.com/compute/instances");
});

test("direct manager lists and connects existing desktops", () => {
  const manager = new DirectCloudManager({ config });
  assert.deepEqual(manager.list().map((d) => d.name), ["my-workspace", "my-avd", "my-gcp"]);
  assert.equal(manager.connect("my-workspace").desktop, "my-workspace");
  assert.throws(() => manager.connect("missing"), /Unknown cloud desktop/);
});

test("direct spec rejects secrets", () => {
  assert.throws(
    () => getDirectConnection({ name: "x", cloud: "aws", type: "workspaces", region: "us-east-1", password: "nope" }),
    /must not contain credentials/
  );
});
