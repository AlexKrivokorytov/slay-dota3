export class AsyncTtlCache<T> {
  private entry: { value: T; expiresAt: number } | undefined;
  private pending: Promise<T> | undefined;
  private generation = 0;

  async get(loader: () => Promise<T>, ttlMs: number, now = Date.now()): Promise<T> {
    if (this.entry && now < this.entry.expiresAt) return this.entry.value;
    if (this.pending) return this.pending;
    const generation = this.generation;
    this.pending = (async () => {
      try {
        const loaded = await Promise.resolve().then(loader);
        if (generation === this.generation) this.entry = { value: loaded, expiresAt: now + ttlMs };
        return loaded;
      } catch (error) {
        if (generation === this.generation && this.entry && now < this.entry.expiresAt + ttlMs) return this.entry.value;
        throw error;
      } finally {
        if (generation === this.generation) this.pending = undefined;
      }
    })();
    return this.pending;
  }

  invalidate() {
    this.generation += 1;
    this.entry = undefined;
    this.pending = undefined;
  }
}
