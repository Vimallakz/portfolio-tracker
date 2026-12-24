/**
 * Decides which requests may reach a rate-limited provider. A key answered
 * within `freshMs` is served from the fetch cache, so it costs nothing.
 * In memory, so it is per server instance; a 429 from the provider pauses it.
 */
export function createRequestBudget({ limit, windowMs, freshMs }: { limit: number; windowMs: number; freshMs: number }) {
  const freshUntil = new Map<string, number>();
  let sent: number[] = [];
  let pausedUntil = 0;

  return {
    /** Whether to make this request now. Counts it unless the answer is cached. */
    take(key: string, now = Date.now()): boolean {
      if ((freshUntil.get(key) ?? 0) > now) return true;
      if (now < pausedUntil) return false;

      sent = sent.filter((time) => now - time < windowMs);
      if (sent.length >= limit) return false;

      sent.push(now);
      return true;
    },
    /** The provider answered, so repeats are cached for a while. */
    answered(key: string, now = Date.now()) {
      if ((freshUntil.get(key) ?? 0) > now) return;
      if (freshUntil.size > 5_000) freshUntil.clear();
      freshUntil.set(key, now + freshMs);
    },
    /** The provider said it is over its limit: hold new requests for one window. */
    pause(now = Date.now()) {
      pausedUntil = now + windowMs;
    },
  };
}
