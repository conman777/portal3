#!/usr/bin/env node
/**
 * Pull live Vercel bug reports (private Blob store) into ./reports so they can be read like local R-xxx reports.
 *
 *   npm run reports:pull                 download new open + player-dismissed reports, print a summary
 *   npm run reports:pull -- --all        also include resolved reports
 *   npm run reports:pull -- --force      re-download files that already exist locally
 *   npm run reports:resolve -- <id> [<id> …]   mark remote report(s) resolved (moves to reports/resolved/)
 *
 * Only ever writes V-*.json / V-*.jpg / V-*.png files — never touches local R-xxx reports.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { del, get, list, put, rename } from '@vercel/blob'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'reports')
const ID_RE = /^V-\d{8}-\d{6}-[a-z0-9]{4}$/

function loadEnvLocal() {
  const file = join(root, '.env.local')
  if (!existsSync(file)) return
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (!m || process.env[m[1]]) continue
    process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
  }
}

async function listAll(prefix, folded = false) {
  const out = []
  let cursor
  do {
    const page = await list({ prefix, cursor, limit: 1000, ...(folded ? { mode: 'folded' } : {}) })
    out.push(...page.blobs.map((b) => b.pathname))
    cursor = page.hasMore ? page.cursor : undefined
  } while (cursor)
  return folded ? out.filter((p) => !p.slice(prefix.length).includes('/')) : out
}

async function readBlob(pathname) {
  const res = await get(pathname, { access: 'private', useCache: false })
  if (!res || res.statusCode !== 200) return null
  return Buffer.from(await new Response(res.stream).arrayBuffer())
}

const pad = (s, n) => {
  s = String(s ?? '')
  return s.length > n ? s.slice(0, n - 1) + '…' : s.padEnd(n)
}

async function pull(args) {
  const all = args.includes('--all'),
    force = args.includes('--force')
  const folders = [
    ['reports/', true],
    ['reports/dismissed/', true],
    ...(all ? [['reports/resolved/', true]] : []),
  ]
  const jsonPaths = []
  for (const [prefix, folded] of folders)
    for (const p of await listAll(prefix, folded)) if (/\/V-[^/]+\.json$/.test(p)) jsonPaths.push(p)

  mkdirSync(outDir, { recursive: true })
  const rows = []
  let downloaded = 0
  for (const p of jsonPaths) {
    const id = p.split('/').pop().replace(/\.json$/, '')
    if (!ID_RE.test(id)) continue
    const localJson = join(outDir, `${id}.json`)
    let record = null
    const local = existsSync(localJson) ? JSON.parse(readFileSync(localJson, 'utf8')) : null
    const remoteStatus = p.startsWith('reports/resolved/') ? 'resolved' : p.startsWith('reports/dismissed/') ? 'dismissed' : 'open'
    if (!local || force || local.status !== remoteStatus) {
      const buf = await readBlob(p)
      if (!buf) continue
      record = JSON.parse(buf.toString('utf8'))
      if (record.screenshotBlob) {
        const ext = record.screenshotBlob.split('.').pop()
        const localShot = join(outDir, `${id}.${ext}`)
        if (!existsSync(localShot) || force) {
          const img = await readBlob(record.screenshotBlob)
          if (img) writeFileSync(localShot, img)
        }
        record.screenshotFile = `reports/${id}.${ext}`
      }
      writeFileSync(localJson, JSON.stringify(record, null, 2))
      downloaded++
    } else record = local
    rows.push({ ...record, isNew: !local })
  }

  rows.sort((a, b) => String(b.id).localeCompare(String(a.id)))
  const open = rows.filter((r) => r.status === 'open').length
  console.log(`\nFOLDLINE · Vercel bug reports — ${open} open, ${rows.length} listed, ${downloaded} downloaded → reports/\n`)
  if (!rows.length) return console.log('  (no reports)\n')
  console.log(`  ${pad('ID', 23)} ${pad('STATUS', 10)} ${pad('CREATED (UTC)', 17)} ${pad('CH', 10)} ${pad('REPORTER', 18)} NOTE`)
  for (const r of rows) {
    const who = r.reporterName ? `${r.reporterName}${r.xHandle ? ` @${r.xHandle}` : ''}` : '—'
    const created = String(r.createdAt ?? '').replace('T', ' ').slice(0, 16)
    console.log(
      `${r.isNew ? '*' : ' '} ${pad(r.id, 23)} ${pad(r.status, 10)} ${pad(created, 17)} ${pad(r.chamber ?? r.snapshot?.ch, 10)} ${pad(who, 18)} ${r.note || r.summary || ''}`,
    )
  }
  console.log(`\n  * = new since last pull. Files: reports/<id>.json (+ .jpg/.png). Resolve: npm run reports:resolve -- <id>\n`)
}

async function resolveReports(ids) {
  if (!ids.length) {
    console.error('Usage: npm run reports:resolve -- <V-id> [<V-id> …]')
    process.exit(1)
  }
  let failed = 0
  for (const id of ids) {
    if (!ID_RE.test(id)) {
      console.error(`✗ ${id}: not a Vercel report id (expected V-YYYYMMDD-HHMMSS-xxxx)`)
      failed++
      continue
    }
    let src = `reports/${id}.json`
    let buf = await readBlob(src)
    if (!buf) {
      src = `reports/dismissed/${id}.json`
      buf = await readBlob(src)
    }
    if (!buf) {
      console.error(`✗ ${id}: not found among open or dismissed reports`)
      failed++
      continue
    }
    const record = JSON.parse(buf.toString('utf8'))
    if (record.screenshotBlob) {
      const to = `reports/resolved/${id}.${record.screenshotBlob.split('.').pop()}`
      try {
        await rename(record.screenshotBlob, to, { access: 'private', addRandomSuffix: false, allowOverwrite: true })
        record.screenshotBlob = to
      } catch (err) {
        console.warn(`  (screenshot move skipped: ${err.message})`)
      }
    }
    record.status = 'resolved'
    record.resolvedAt = new Date().toISOString()
    await put(`reports/resolved/${id}.json`, JSON.stringify(record), {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
    })
    await del(src)
    const localJson = join(outDir, `${id}.json`)
    if (existsSync(localJson)) {
      const local = JSON.parse(readFileSync(localJson, 'utf8'))
      writeFileSync(localJson, JSON.stringify({ ...local, status: 'resolved', resolvedAt: record.resolvedAt }, null, 2))
    }
    console.log(`✓ ${id} resolved`)
  }
  if (failed) process.exit(1)
}

loadEnvLocal()
if (!process.env.BLOB_READ_WRITE_TOKEN) {
  console.error('BLOB_READ_WRITE_TOKEN missing — run `vercel env pull .env.local` first.')
  process.exit(1)
}
const [cmd = 'pull', ...rest] = process.argv.slice(2)
if (cmd === 'pull') await pull(rest)
else if (cmd === 'resolve') await resolveReports(rest.filter((a) => !a.startsWith('--')))
else {
  console.error(`Unknown command "${cmd}". Use pull or resolve.`)
  process.exit(1)
}
