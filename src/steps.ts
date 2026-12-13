import { PaatamError } from "./index.ts";

/**
 * The instruction loop — the orchestration Paatam owns.
 *
 * Paatam's job is the loop, not the clicking:
 *   1. Carry one step instruction (plain words) to the executor — the
 *      host app / AI driving a cloud browser over CDP.
 *   2. The executor reports back only success or failure (plus the
 *      failure text, so the AI can change the step).
 *   3. On failure, ask the AI (revise) for a changed step and try again,
 *      up to maxAttempts.
 *   4. Report only success or failure per step back to the user.
 *
 * `execute` and `revise` are injected by the host, so Paatam never holds
 * browser credentials, never opens a page, and never clicks anything
 * itself. `execute(step, { attempt })` must return
 * `{ success: true, ... }` or `{ success: false, error: "..." }`.
 * `revise(step, failure)` returns a replacement step (string or object).
 */

export interface Step {
  id: string;
  instruction: string;
}

export type StepInput = string | { id?: string; instruction: string };

export interface StepResult {
  success: boolean;
  error?: string;
  [key: string]: unknown;
}

export type ExecuteStep = (step: Step, context: { attempt: number }) => Promise<StepResult>;

export type ReviseStep = (step: Step, failure: StepResult) => Promise<StepInput> | StepInput;

export interface StepAttempt {
  step: Step;
  attempt: number;
  result: StepResult;
}

export type OnStepAttempt = (attempt: StepAttempt) => void;

export interface StepLoopOptions {
  execute: ExecuteStep;
  revise?: ReviseStep;
  maxAttempts?: number;
  onAttempt?: OnStepAttempt;
}

export interface InstructionLoopOptions extends StepLoopOptions {
  steps: StepInput[];
}

export interface StepOutcome extends Step {
  status: "success" | "failure";
  attempts: number;
  result?: StepResult;
  error?: string;
  lastFailure?: StepResult | null;
}

export interface InstructionLoopResult {
  status: "success" | "failure";
  steps: StepOutcome[];
}

export function normalizeStep(step: StepInput, index = 0): Step {
  if (typeof step === "string") {
    if (!step.trim()) throw new PaatamError("Step instruction must not be empty", "INVALID_STEP");
    return { id: `step-${index + 1}`, instruction: step };
  }
  if (step && typeof step.instruction === "string" && step.instruction.trim()) {
    return { id: step.id ?? `step-${index + 1}`, instruction: step.instruction };
  }
  throw new PaatamError("Each step needs an instruction", "INVALID_STEP");
}

function validateLoopArgs({ steps, execute, revise, maxAttempts }: Required<Pick<InstructionLoopOptions, "steps" | "execute" | "maxAttempts">> & Pick<InstructionLoopOptions, "revise">): Step[] {
  if (!Array.isArray(steps) || steps.length === 0) {
    throw new PaatamError("Instruction loop requires a non-empty steps array", "INVALID_STEP");
  }
  if (typeof execute !== "function") {
    throw new PaatamError("Instruction loop requires an execute(step, { attempt }) function", "INVALID_STEP");
  }
  if (revise !== undefined && typeof revise !== "function") {
    throw new PaatamError("revise must be a function", "INVALID_STEP");
  }
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new PaatamError("maxAttempts must be an integer of at least 1", "INVALID_STEP");
  }
  return steps.map((step, index) => normalizeStep(step, index));
}

export async function runStep(step: StepInput, { execute, revise, maxAttempts = 3, onAttempt }: StepLoopOptions): Promise<StepOutcome> {
  const normalized = normalizeStep(step);
  let current = normalized;
  let lastFailure: StepResult | null = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const result = await execute(current, { attempt });
    onAttempt?.({ step: current, attempt, result });
    if (result?.success) {
      return { ...current, status: "success", attempts: attempt, result };
    }
    lastFailure = result ?? { success: false, error: "Executor returned no result" };
    if (attempt < maxAttempts && revise) {
      current = normalizeStep(await revise(current, lastFailure), 0);
    }
  }
  return { ...current, status: "failure", attempts: maxAttempts, error: lastFailure?.error ?? "Step failed", lastFailure };
}

export async function runInstructionLoop({ steps, execute, revise, maxAttempts = 3, onAttempt }: InstructionLoopOptions): Promise<InstructionLoopResult> {
  const normalized = validateLoopArgs({ steps, execute, revise, maxAttempts });
  const outcomes: StepOutcome[] = [];
  for (const step of normalized) {
    const outcome = await runStep(step, { execute, revise, maxAttempts, onAttempt });
    outcomes.push(outcome);
    if (outcome.status !== "success") break;
  }
  return {
    status: outcomes.every((outcome) => outcome.status === "success") ? "success" : "failure",
    steps: outcomes
  };
}
