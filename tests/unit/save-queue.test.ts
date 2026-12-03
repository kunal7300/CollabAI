import { describe, it, expect } from "vitest";
import { SaveQueue } from "../../frontend/lib/save-queue.js";
describe("serialized autosave", () => {
  it("keeps edits typed during an in-flight save", async () => {
    const writes: { name?: string; version: number }[] = [];
    let unblock: () => void = () => {};
    const stalled = new Promise<void>((resolve) => {
      unblock = resolve;
    });
    const q = new SaveQueue(
      1,
      async (changes, v) => {
        writes.push({ ...changes, version: v });
        if (v === 1) await stalled;
        return v + 1;
      },
      () => {},
      () => {},
    );
    q.change({ name: "One" });
    const first = q.flush();
    q.change({ name: "Two" });
    unblock();
    await first;
    expect(writes).toEqual([
      { name: "One", version: 1 },
      { name: "Two", version: 2 },
    ]);
    q.stop();
  });
  it("preserves a failed write and blocks overwriting a conflict", async () => {
    let stored: unknown;
    const states: string[] = [];
    const q = new SaveQueue(
      3,
      async () => {
        throw Object.assign(Error("conflict"), { code: "VERSION_CONFLICT" });
      },
      (v) => {
        stored = v;
      },
      (s) => states.push(s),
    );
    q.change({ name: "Local" });
    await expect(q.flush()).rejects.toThrow("conflict");
    expect(stored).toEqual({ version: 3, changes: { name: "Local" } });
    expect(states.at(-1)).toBe("Version conflict");
    await expect(q.flush()).rejects.toThrow("Resolve");
    q.stop();
  });
});
