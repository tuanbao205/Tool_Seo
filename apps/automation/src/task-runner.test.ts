import { describe, expect, it } from "vitest";
import { runAutomationTask } from "./task-runner";

describe("runAutomationTask", () => {
  it("retries transient errors up to maxRetries and succeeds", async () => {
    let calls = 0;
    const snap = await runAutomationTask(
      async () => {
        calls += 1;
        if (calls === 1) throw new Error("Temporary glitch");
        return "ok";
      },
      { maxRetries: 2, retryDelayMs: 5, timeoutMs: 1000 },
    );
    expect(snap.state).toBe("succeeded");
    expect(snap.attempts).toBe(2);
    expect(snap.result).toBe("ok");
  });

  it("handles timeout cleanly without hanging", async () => {
    const snap = await runAutomationTask(
      async () => new Promise<string>((resolve) => setTimeout(() => resolve("late"), 500)),
      { maxRetries: 0, timeoutMs: 60 },
    );
    expect(snap.state).toBe("failed");
    expect(snap.error).toContain("60ms");
  });

  it("stops immediately when cancelled via AbortSignal", async () => {
    const controller = new AbortController();
    controller.abort();
    const snap = await runAutomationTask(async () => "never", {
      maxRetries: 2,
      signal: controller.signal,
    });
    expect(snap.state).toBe("cancelled");
    expect(snap.attempts).toBe(0);
  });
});
