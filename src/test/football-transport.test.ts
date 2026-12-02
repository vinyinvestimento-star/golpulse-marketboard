import { afterEach, describe, expect, it, vi } from "vitest";
import { FootballTransport, ProviderError } from "@/lib/football-transport.server";

vi.mock("@tanstack/react-start/server", () => {
  const request = new Request("https://app.test/radar");
  return { getRequest: () => request };
});

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
describe("per-instance provider transport", () => {
  it("shares cache and in-flight requests for 60 seconds", async () => {
    vi.useFakeTimers();
    const transport = new FootballTransport("isports", "iSports", 8);
    const request = vi.fn().mockResolvedValue([1]);
    const values = await Promise.all([transport.read("live", request), transport.read("live", request)]);
    expect(values[0]).toEqual(values[1]);
    await transport.read("live", request);
    expect(request).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    await transport.read("live", request);
    expect(request).toHaveBeenCalledTimes(2);
  });
  it("enforces the request budget independently per instance", async () => {
    const first = new FootballTransport("sportmonks", "Sportmonks", 1);
    const second = new FootballTransport("sportmonks", "Sportmonks", 1);
    const request = vi.fn().mockResolvedValue([]);
    await first.read("live", request);
    await expect(first.read("stats", request)).rejects.toMatchObject({ status: 429 });
    await second.read("live", request);
    expect(request).toHaveBeenCalledTimes(2);
    expect(first.health.state).toBe("limited");
  });
  it("retries transient failures with increasing backoff", async () => {
    vi.useFakeTimers();
    const request = vi.fn().mockRejectedValueOnce(new ProviderError(503)).mockRejectedValueOnce(new ProviderError(503)).mockResolvedValue([]);
    const transport = new FootballTransport("isports", "iSports", 8);
    const pending = transport.read("live", request);
    await vi.advanceTimersByTimeAsync(299);
    expect(request).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(101);
    expect(request).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(700);
    await pending;
    expect(request).toHaveBeenCalledTimes(3);
    expect(transport.health.retries).toBe(2);
  });
  it("respects 429 cooldown and does not retry authentication failures", async () => {
    const transport = new FootballTransport("isports", "iSports", 8);
    const request = vi.fn().mockRejectedValue(new ProviderError(429, 120_000));
    await expect(transport.read("live", request)).rejects.toMatchObject({ status: 429 });
    await expect(transport.read("stats", request)).rejects.toMatchObject({ status: 429 });
    expect(request).toHaveBeenCalledTimes(1);
    const other = new FootballTransport("sportmonks", "Sportmonks", 6);
    const unauthorized = vi.fn().mockRejectedValue(new ProviderError(401));
    await expect(other.read("live", unauthorized)).rejects.toMatchObject({ status: 401 });
    expect(unauthorized).toHaveBeenCalledTimes(1);
  });
});