import { del, get, list, put, rename } from '@vercel/blob'
import type { DataStore } from './store.js'

/** Private Vercel Blob store. Auth comes from BLOB_READ_WRITE_TOKEN (set by the linked store). */
export class BlobStore implements DataStore {
  constructor(private readonly token = process.env.BLOB_READ_WRITE_TOKEN) {}

  async getJson<T>(pathname: string): Promise<T | null> {
    const res = await get(pathname, { access: 'private', useCache: false, token: this.token })
    if (!res || res.statusCode !== 200) return null
    return JSON.parse(await new Response(res.stream).text()) as T
  }

  async putJson(pathname: string, data: unknown) {
    await put(pathname, JSON.stringify(data), {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
      cacheControlMaxAge: 60,
      token: this.token,
    })
  }

  async putBinary(pathname: string, bytes: Uint8Array, contentType: string) {
    await put(pathname, Buffer.from(bytes), {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType,
      token: this.token,
    })
  }

  async list(prefix: string, opts?: { folded?: boolean }) {
    const out: string[] = []
    let cursor: string | undefined
    do {
      const page = await list({ prefix, cursor, limit: 1000, token: this.token, ...(opts?.folded ? { mode: 'folded' as const } : {}) })
      for (const b of page.blobs) out.push(b.pathname)
      cursor = page.hasMore ? page.cursor : undefined
    } while (cursor)
    return opts?.folded ? out.filter((p) => !p.slice(prefix.length).includes('/')) : out
  }

  async move(from: string, to: string) {
    await rename(from, to, { access: 'private', addRandomSuffix: false, allowOverwrite: true, token: this.token })
  }

  async del(pathnames: string[]) {
    if (pathnames.length) await del(pathnames, { token: this.token })
  }
}

export const hasBlobToken = () => !!process.env.BLOB_READ_WRITE_TOKEN
