import { describe, expect, it, vi } from "vitest";
import { optionalAuthHeaders } from "@/lib/optional-auth";

describe("optional browser authentication for public RPCs", () => {
  it.each([[undefined, "public-key"], ["https://auth.test", undefined]])(
    "does not initialize the auth client when browser configuration is incomplete",
    async (url, key) => {
      const getToken = vi.fn(async () => "test-token");
      expect(await optionalAuthHeaders(url, key, getToken)).toEqual({});
      expect(getToken).not.toHaveBeenCalled();
    },
  );

  it("preserves the bearer token when authentication is configured", async () => {
    expect(await optionalAuthHeaders("https://auth.test", "public-key", async () => "test-token"))
      .toEqual({ Authorization: "Bearer test-token" });
  });

  it("does not invent credentials for a signed-out visitor", async () => {
    expect(await optionalAuthHeaders("https://auth.test", "public-key", async () => undefined)).toEqual({});
  });

  it("does not hide session failures when authentication is configured", async () => {
    await expect(optionalAuthHeaders("https://auth.test", "public-key", async () => {
      throw new Error("session unavailable");
    })).rejects.toThrow("session unavailable");
  });
});