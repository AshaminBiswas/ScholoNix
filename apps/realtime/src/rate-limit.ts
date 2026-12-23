interface BucketState {
  count: number;
  resetAtMs: number;
}

/**
 * Lightweight sliding/fixed-window per-socket/user rate limiter to guard Socket.IO
 * against message spam, typing floods, and call-initiation abuse.
 */
export class SocketRateLimiter {
  private readonly buckets = new Map<string, BucketState>();
  private lastPruneMs = Date.now();

  allow(key: string, maxRequests: number, windowMs: number): boolean {
    const now = Date.now();
    if (now - this.lastPruneMs > 60_000) {
      this.prune(now);
    }
    const cur = this.buckets.get(key);
    if (!cur || cur.resetAtMs <= now) {
      this.buckets.set(key, { count: 1, resetAtMs: now + windowMs });
      return true;
    }
    if (cur.count >= maxRequests) {
      return false;
    }
    cur.count += 1;
    return true;
  }

  private prune(now: number): void {
    this.lastPruneMs = now;
    for (const [k, v] of this.buckets) {
      if (v.resetAtMs <= now) this.buckets.delete(k);
    }
  }

  clear(): void {
    this.buckets.clear();
  }
}
