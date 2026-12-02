import { beforeEach, describe, expect, it, vi } from "vitest";
import { RequestWork } from "@/lib/request-work.server";

const context = vi.hoisted(() => ({ getRequest: vi.fn<() => Request>() }));
vi.mock("@tanstack/react-start/server", () => context);

beforeEach(() => {
  context.getRequest.mockReset();
  context.getRequest.mockReturnValue(new Request("https://app.test/radar"));
});

describe("request-owned pending work", () => {
  it("deduplicates only within the same request", async () => {
    const work = new RequestWork<number>();
    const start = vi.fn().mockResolvedValue(42);
    const first = work.run("markets", start);
    expect(work.run("markets", start)).toBe(first);
    expect(await first).toBe(42);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("does not reuse an unresolved promise from an ended request", async () => {
    const work = new RequestWork<number>();
    const abandoned = work.run("markets", () => new Promise<number>(() => {}));
    context.getRequest.mockReturnValue(new Request("https://app.test/radar"));
    const current = work.run("markets", async () => 70);
    expect(current).not.toBe(abandoned);
    expect(await current).toBe(70);
  });

  it("clears failed work so the same request can retry", async () => {
    const work = new RequestWork<number>();
    await expect(work.run("live", async () => { throw new Error("offline"); })).rejects.toThrow("offline");
    expect(await work.run("live", async () => 8)).toBe(8);
  });

  it("does not share pending work without an HTTP context", async () => {
    context.getRequest.mockImplementation(() => { throw new Error("no request"); });
    const work = new RequestWork<number>();
    const first = work.run("live", async () => 1);
    const second = work.run("live", async () => 2);
    expect(first).not.toBe(second);
    expect(await Promise.all([first, second])).toEqual([1, 2]);
  });
});