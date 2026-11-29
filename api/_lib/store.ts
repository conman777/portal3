/** Minimal storage contract the API handlers need. Implemented by Vercel Blob, a dev file store, and an in-memory test store. */
export interface DataStore {
  getJson<T = unknown>(pathname: string): Promise<T | null>
  putJson(pathname: string, data: unknown): Promise<void>
  putBinary(pathname: string, bytes: Uint8Array, contentType: string): Promise<void>
  /** Pathnames under prefix. With folded, only direct children (no nested folders). */
  list(prefix: string, opts?: { folded?: boolean }): Promise<string[]>
  move(from: string, to: string): Promise<void>
  del(pathnames: string[]): Promise<void>
}

export class MemoryStore implements DataStore {
  readonly files = new Map<string, { body: string | Uint8Array; contentType: string }>()
  async getJson<T>(p: string) {
    const f = this.files.get(p)
    return f && typeof f.body === 'string' ? (JSON.parse(f.body) as T) : null
  }
  async putJson(p: string, data: unknown) {
    this.files.set(p, { body: JSON.stringify(data), contentType: 'application/json' })
  }
  async putBinary(p: string, bytes: Uint8Array, contentType: string) {
    this.files.set(p, { body: bytes, contentType })
  }
  async list(prefix: string, opts?: { folded?: boolean }) {
    return [...this.files.keys()].filter((k) => k.startsWith(prefix) && (!opts?.folded || !k.slice(prefix.length).includes('/')))
  }
  async move(from: string, to: string) {
    const f = this.files.get(from)
    if (!f) return
    this.files.set(to, f)
    this.files.delete(from)
  }
  async del(paths: string[]) {
    for (const p of paths) this.files.delete(p)
  }
}

/** Run async work over items with bounded concurrency, preserving order. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      out[i] = await fn(items[i])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}
