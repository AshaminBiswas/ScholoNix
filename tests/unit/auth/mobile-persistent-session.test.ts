import { describe, expect, it, vi } from "vitest";
import { ScholoNixMobileClient } from "@scholonix/mobile-shared";

describe("Mobile persistent session protections", () => {
  it("skips onUnauthorized callback when skipOnUnauthorized is true", async () => {
    const onUnauthorized = vi.fn();
    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response(JSON.stringify({ error: { code: "UNAUTHORIZED", message: "Expired" } }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        }),
    );

    const client = new ScholoNixMobileClient({
      baseUrl: "https://example.test",
      getToken: () => "tok-123",
      onUnauthorized,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    await expect(client.me({ skipOnUnauthorized: true })).rejects.toThrow("Expired");
    expect(onUnauthorized).not.toHaveBeenCalled();

    await expect(client.me()).rejects.toThrow("Expired");
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it("never triggers onUnauthorized on 5xx, 429, or network failures", async () => {
    const onUnauthorized = vi.fn();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("Server error", { status: 503 }))
      .mockResolvedValueOnce(new Response("Rate limited", { status: 429 }))
      .mockRejectedValueOnce(new Error("Network offline"));

    const client = new ScholoNixMobileClient({
      baseUrl: "https://example.test",
      getToken: () => "tok-123",
      onUnauthorized,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    await expect(client.me()).rejects.toThrow();
    await expect(client.me()).rejects.toThrow();
    await expect(client.me()).rejects.toThrow("Network offline");
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});
