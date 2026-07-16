// Eenvoudige in-memory rate limiter (fixed window) per sleutel (meestal IP).
// Geen externe infra nodig; voldoende als eerste verdedigingslinie tegen
// misbruik/DoS op de publieke API-routes. Achter een reverse proxy kun je
// dit aanvullen met bv. Nginx limit_req.

type Bucket = { count: number; reset: number };

const buckets = new Map<string, Bucket>();
let lastSweep = Date.now();

// Ruim af en toe verlopen buckets op zodat de Map niet onbeperkt groeit.
function sweep(now: number): void {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, b] of buckets) {
    if (b.reset < now) buckets.delete(key);
  }
}

export interface RateLimitResult {
  ok: boolean;
  /** Seconden tot het venster reset (voor de Retry-After header). */
  retryAfter: number;
}

export function rateLimit(key: string, limit = 30, windowMs = 60_000): RateLimitResult {
  const now = Date.now();
  sweep(now);

  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return { ok: true, retryAfter: 0 };
  }

  if (b.count >= limit) {
    return { ok: false, retryAfter: Math.ceil((b.reset - now) / 1000) };
  }

  b.count++;
  return { ok: true, retryAfter: 0 };
}

/** Haalt het client-IP uit de gangbare proxy-headers, met veilige fallback. */
export function clientIp(headers: Headers): string {
  const fwd = headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return headers.get("x-real-ip")?.trim() || "unknown";
}
