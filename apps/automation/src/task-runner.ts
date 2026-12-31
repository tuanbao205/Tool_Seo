// Lightweight state machine with bounded retries, timeout, and cancellation for local automation tasks.

export type AutomationTaskState = "idle" | "running" | "succeeded" | "failed" | "cancelled";

export type TaskSnapshot<T> = {
  state: AutomationTaskState;
  attempts: number;
  result?: T;
  error?: string;
};

export type RunTaskOptions = {
  maxRetries?: number;
  retryDelayMs?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
};

export class TaskCancelledError extends Error {
  constructor(message = "Tác vụ đã bị hủy.") {
    super(message);
    this.name = "TaskCancelledError";
  }
}

export class TaskTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Tác vụ vượt quá thời gian cho phép (${timeoutMs}ms).`);
    this.name = "TaskTimeoutError";
  }
}

async function runWithTimeout<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  parentSignal?: AbortSignal,
): Promise<T> {
  const controller = new AbortController();
  const onParentAbort = () => controller.abort();
  if (parentSignal?.aborted) {
    throw new TaskCancelledError();
  }
  parentSignal?.addEventListener("abort", onParentAbort, { once: true });

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      fn(controller.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new TaskTimeoutError(timeoutMs));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
    parentSignal?.removeEventListener("abort", onParentAbort);
  }
}

/** Executes an automation task with explicit state transitions, bounded retries, timeout, and cancellation. */
export async function runAutomationTask<T>(
  work: (signal: AbortSignal, attempt: number) => Promise<T>,
  options: RunTaskOptions = {},
): Promise<TaskSnapshot<T>> {
  const maxRetries = Math.max(0, Math.min(3, options.maxRetries ?? 1));
  const retryDelayMs = Math.max(0, options.retryDelayMs ?? 300);
  const timeoutMs = Math.max(50, options.timeoutMs ?? 30_000);

  const snapshot: TaskSnapshot<T> = { state: "running", attempts: 0 };

  for (let attempt = 1; attempt <= maxRetries + 1; attempt += 1) {
    if (options.signal?.aborted) {
      snapshot.state = "cancelled";
      snapshot.error = "Tác vụ đã bị hủy.";
      return snapshot;
    }

    snapshot.attempts = attempt;
    try {
      const result = await runWithTimeout((sig) => work(sig, attempt), timeoutMs, options.signal);
      snapshot.state = "succeeded";
      snapshot.result = result;
      snapshot.error = undefined;
      return snapshot;
    } catch (err) {
      if (options.signal?.aborted || err instanceof TaskCancelledError) {
        snapshot.state = "cancelled";
        snapshot.error = err instanceof Error ? err.message : String(err);
        return snapshot;
      }
      snapshot.error = err instanceof Error ? err.message : String(err);
      if (attempt <= maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs * attempt));
        continue;
      }
      snapshot.state = "failed";
      return snapshot;
    }
  }

  snapshot.state = "failed";
  return snapshot;
}
