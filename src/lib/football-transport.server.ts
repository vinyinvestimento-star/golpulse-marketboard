import type { ApiHealth } from "./markets.functions";

export class ProviderError extends Error {
  constructor(public status: number, public retryAfterMs = 0, public safeDetail?: string) { super(`HTTP ${status}`); }
}

export class FootballTransport {
  readonly health: ApiHealth;
  private cache = new Map<string, { at: number; value: unknown }>();
  private inFlight = new Map<string, Promise<unknown>>();
  private calls: number[] = [];
  private cooldownUntil = 0;
  constructor(id: ApiHealth["id"], name: string, private maxPerMinute: number) {
    this.health = { id, name, state: "unconfigured", lastSuccess: null, latencyMs: null, requests: 0, retries: 0, failures: 0, cacheHits: 0, remaining: null, detail: "Não configurada" };
  }
  async read<T>(endpoint: string, request: () => Promise<T>, ttl = 60_000): Promise<{ value: T; at: number }> {
    const cached = this.cache.get(endpoint);
    if (cached && Date.now() - cached.at < ttl) { this.health.cacheHits++; return { value: cached.value as T, at: cached.at }; }
    const existing = this.inFlight.get(endpoint);
    if (existing) return existing as Promise<{ value: T; at: number }>;
    const run = async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        const now = Date.now();
        this.calls = this.calls.filter((at) => now - at < 60_000);
        if (now < this.cooldownUntil || this.calls.length >= this.maxPerMinute) {
          this.health.state = "limited"; this.health.detail = "Limite de chamadas; aguardando nova janela";
          throw new ProviderError(429);
        }
        this.calls.push(now); this.health.requests++;
        try {
          const value = await request();
          const at = Date.now();
          this.cache.set(endpoint, { value, at });
          this.health.state = "online"; this.health.lastSuccess = at;
          this.health.latencyMs = at - now; this.health.detail = "Conexão disponível";
          return { value, at };
        } catch (error) {
          this.health.failures++;
          const status = error instanceof ProviderError ? error.status : 503;
          this.health.state = status === 429 ? "limited" : "offline";
          this.health.detail = error instanceof ProviderError && error.safeDetail ? error.safeDetail : status === 429 ? "Cota ou limite do provedor atingido" : `Falha na consulta (HTTP ${status})`;
          // Never log URLs, headers, provider bodies or exceptions containing credentials.
          console.warn("football_provider", { provider: this.health.id, endpoint, status, attempt: attempt + 1 });
          if (status === 429) {
            this.cooldownUntil = Date.now() + Math.max(60_000, error instanceof ProviderError ? error.retryAfterMs : 0);
            throw error;
          }
          if (attempt === 2 || (status >= 400 && status < 500)) throw error;
          this.health.retries++;
          await new Promise((resolve) => setTimeout(resolve, 300 * 2 ** attempt + Math.floor(Math.random() * 100)));
        }
      }
      throw new Error("Consulta indisponível");
    };
    const promise = run();
    this.inFlight.set(endpoint, promise);
    try { return await promise; } finally { this.inFlight.delete(endpoint); }
  }
  async json(url: string, headers?: HeadersInit): Promise<unknown> {
    const response = await fetch(url, { ...(headers ? { headers } : {}), signal: AbortSignal.timeout(5000), redirect: "manual" });
    const remaining = response.headers.get("x-ratelimit-requests-remaining") ?? response.headers.get("x-ratelimit-remaining");
    if (remaining !== null && Number.isFinite(Number(remaining))) this.health.remaining = Number(remaining);
    if (!response.ok) {
      await response.body?.cancel();
      const retry = response.headers.get("retry-after");
      const retryMs = retry ? (/^\d+$/.test(retry) ? Number(retry) * 1000 : Math.max(0, Date.parse(retry) - Date.now())) : 0;
      throw new ProviderError(response.status, Number.isFinite(retryMs) ? retryMs : 0);
    }
    return response.json();
  }
}