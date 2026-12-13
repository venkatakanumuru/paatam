import test from "node:test";
import assert from "node:assert/strict";
import { runInstructionLoop, runStep } from "../src/steps.ts";

test("instruction loop retries a failed step with a revised step, then succeeds", async () => {
  let calls = 0;
  const outcome = await runInstructionLoop({
    steps: ["Go to example.com and click Sign in"],
    maxAttempts: 3,
    execute: async () => {
      calls++;
      return calls === 1
        ? { success: false, error: "Sign in button not found" }
        : { success: true, url: "https://example.com/signin" };
    },
    revise: async (step, failure) => `${step.instruction} — button label is "Log in", not "Sign in" (${failure.error})`
  });
  assert.equal(outcome.status, "success");
  assert.equal(outcome.steps[0].attempts, 2);
  assert.match(outcome.steps[0].instruction, /Log in/);
});

test("instruction loop reports failure after max attempts, and stops there", async () => {
  const outcome = await runInstructionLoop({
    steps: ["Do the impossible thing", "This step never runs"],
    maxAttempts: 2,
    execute: async () => ({ success: false, error: "no such element" })
  });
  assert.equal(outcome.status, "failure");
  assert.equal(outcome.steps.length, 1);
  assert.equal(outcome.steps[0].attempts, 2);
  assert.equal(outcome.steps[0].error, "no such element");
});

test("single step reports success on first try", async () => {
  const outcome = await runStep("Open the page", {
    execute: async () => ({ success: true })
  });
  assert.equal(outcome.status, "success");
  assert.equal(outcome.attempts, 1);
});
