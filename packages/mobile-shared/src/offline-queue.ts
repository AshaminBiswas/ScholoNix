export interface QueueStorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export class MemoryQueueStorage implements QueueStorageAdapter {
  private readonly store = new Map<string, string>();

  async getItem(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }
}

export interface OfflineQueuedItem<TPayload = unknown> {
  id: string;
  kind: string;
  payload: TPayload;
  createdAt: string;
  attempts: number;
  lastError?: string;
}

export interface OfflineFlushSummary {
  processed: number;
  dropped: number;
  remaining: number;
}

export interface FlushOutcome {
  ok: boolean;
  /** True when the failure is terminal (e.g. HTTP 4xx validation/permission denial) and retrying would never succeed. */
  drop?: boolean;
  error?: string;
}

const DEFAULT_MAX_QUEUE_ITEMS = 250;

/**
 * Resilient FIFO queue for unreliable campus/school-bus cellular connectivity.
 * Retries transient failures and prunes terminal client errors or overflows cleanly.
 */
export class OfflineActionQueue<TPayload = unknown> {
  private readonly storageKey: string;
  private readonly storage: QueueStorageAdapter;
  private readonly maxItems: number;
  private items: Array<OfflineQueuedItem<TPayload>> = [];
  private loaded = false;

  constructor(options: {
    storageKey: string;
    storage?: QueueStorageAdapter;
    maxItems?: number;
  }) {
    this.storageKey = options.storageKey;
    this.storage = options.storage ?? new MemoryQueueStorage();
    this.maxItems = options.maxItems ?? DEFAULT_MAX_QUEUE_ITEMS;
  }

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    try {
      const raw = await this.storage.getItem(this.storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          this.items = parsed.filter(
            (entry): entry is OfflineQueuedItem<TPayload> =>
              Boolean(entry && typeof entry === "object" && "id" in entry && "kind" in entry),
          );
        }
      }
    } catch {
      this.items = [];
    }
    this.loaded = true;
  }

  private async persist(): Promise<void> {
    await this.storage.setItem(this.storageKey, JSON.stringify(this.items));
  }

  async list(): Promise<ReadonlyArray<OfflineQueuedItem<TPayload>>> {
    await this.ensureLoaded();
    return [...this.items];
  }

  async size(): Promise<number> {
    await this.ensureLoaded();
    return this.items.length;
  }

  async enqueue(kind: string, payload: TPayload, id?: string): Promise<OfflineQueuedItem<TPayload>> {
    await this.ensureLoaded();
    const record: OfflineQueuedItem<TPayload> = {
      id: id || `${kind}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      kind,
      payload,
      createdAt: new Date().toISOString(),
      attempts: 0,
    };
    this.items.push(record);
    if (this.items.length > this.maxItems) {
      this.items.splice(0, this.items.length - this.maxItems);
    }
    await this.persist();
    return record;
  }

  async clear(): Promise<void> {
    this.items = [];
    this.loaded = true;
    await this.persist();
  }

  async flush(
    handler: (item: OfflineQueuedItem<TPayload>) => Promise<FlushOutcome>,
    maxAttempts = 8,
  ): Promise<OfflineFlushSummary> {
    await this.ensureLoaded();
    let processed = 0;
    let dropped = 0;
    const retained: Array<OfflineQueuedItem<TPayload>> = [];

    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];
      if (!item) continue;

      let outcome: FlushOutcome;
      try {
        outcome = await handler(item);
      } catch (err) {
        outcome = {
          ok: false,
          error: err instanceof Error ? err.message : "Network error during sync",
        };
      }

      if (outcome.ok) {
        processed += 1;
        continue;
      }

      const nextAttempts = item.attempts + 1;
      if (outcome.drop || nextAttempts >= maxAttempts) {
        dropped += 1;
        continue;
      }

      retained.push({
        ...item,
        attempts: nextAttempts,
        lastError: outcome.error,
      });

      // Preserve chronological order if offline/transient error happened: stop flushing subsequent dependent actions.
      for (let j = i + 1; j < this.items.length; j++) {
        const tail = this.items[j];
        if (tail) retained.push(tail);
      }
      break;
    }

    this.items = retained;
    await this.persist();
    return {
      processed,
      dropped,
      remaining: this.items.length,
    };
  }
}
