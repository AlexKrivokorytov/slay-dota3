export class AsyncTtlCache<T> {
  private value: T | undefined;
  private hasValue = false;
  private expiresAt = 0;
  private pending: Promise<T> | undefined;

  async get(loader: () => Promise<T>, ttlMs: number, now = Date.now()): Promise<T> {
    if (this.hasValue && now < this.expiresAt) return this.value as T;
    if (this.pending) return this.pending;
    this.pending = (async () => {
      try {
        const loaded = await loader();
        this.value = loaded;
        this.hasValue = true;
        this.expiresAt = now + ttlMs;
        return loaded;
      } catch (error) {
        if (this.hasValue && now < this.expiresAt + ttlMs) return this.value as T;
        throw error;
      } finally {
        this.pending = undefined;
      }
    })();
    return this.pending;
  }

  invalidate() {
    this.expiresAt = 0;
  }
}
