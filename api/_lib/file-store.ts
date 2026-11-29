import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import type { DataStore } from './store.js'

/** Local JSON/binary store for Vite dev when the real Blob store should not be touched. */
export class FileStore implements DataStore {
  constructor(private readonly root: string) {}
  private abs(p: string) {
    const full = join(this.root, p)
    if (relative(this.root, full).startsWith('..')) throw new Error('Path escapes store root')
    return full
  }
  async getJson<T>(p: string) {
    const f = this.abs(p)
    return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as T) : null
  }
  async putJson(p: string, data: unknown) {
    const f = this.abs(p)
    mkdirSync(dirname(f), { recursive: true })
    writeFileSync(f, JSON.stringify(data, null, 2))
  }
  async putBinary(p: string, bytes: Uint8Array) {
    const f = this.abs(p)
    mkdirSync(dirname(f), { recursive: true })
    writeFileSync(f, bytes)
  }
  async list(prefix: string, opts?: { folded?: boolean }) {
    const out: string[] = []
    const walk = (dir: string) => {
      if (!existsSync(dir)) return
      for (const name of readdirSync(dir)) {
        const full = join(dir, name)
        if (statSync(full).isDirectory()) walk(full)
        else out.push(relative(this.root, full).split(sep).join('/'))
      }
    }
    walk(this.root)
    return out.filter((k) => k.startsWith(prefix) && (!opts?.folded || !k.slice(prefix.length).includes('/')))
  }
  async move(from: string, to: string) {
    const a = this.abs(from), b = this.abs(to)
    if (!existsSync(a)) return
    mkdirSync(dirname(b), { recursive: true })
    renameSync(a, b)
  }
  async del(paths: string[]) {
    for (const p of paths) {
      const f = this.abs(p)
      if (existsSync(f)) unlinkSync(f)
    }
  }
}
