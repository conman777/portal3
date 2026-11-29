import type { QualityPreference, QualityTier } from '../scene/quality'
import { getJoinedProfile } from './progress'

export type Vec3Tuple = [number, number, number]

export interface PortalReport {
  panel: string
  wall: string
  pos: Vec3Tuple
}

export interface CubeReport {
  id: string
  kind: 'standard' | 'weighted' | 'prism'
  pos: Vec3Tuple
}

export interface BugReportSnapshot {
  v: 1
  ch: string
  num: string
  mode: 'menu' | 'play' | 'plan' | 'complete'
  pos: Vec3Tuple
  vel: Vec3Tuple
  look: Vec3Tuple
  flags: {
    grounded: boolean
    crouch: boolean
    held: string | null
    burn: number
  }
  portals: {
    blue: PortalReport | null
    red: PortalReport | null
  }
  cubes: CubeReport[]
  circuits: {
    on: string[]
    doors: Record<string, number>
  }
  gfx: {
    pref: QualityPreference
    tier: QualityTier
    dpr: number
    w: number
    h: number
    touch: boolean
    fps: number
  }
  errs: string[]
  note?: string
}

const PREFIX = 'P3BUG-1:'
const recentErrors: string[] = []
let trackerInstalled = false

export function installErrorTracker() {
  if (trackerInstalled || typeof window === 'undefined') return
  trackerInstalled = true
  const push = (msg: string) => {
    const clean = msg.replace(/\s+/g, ' ').trim().slice(0, 140)
    if (!clean) return
    if (recentErrors[recentErrors.length - 1] === clean) return
    recentErrors.push(clean)
    if (recentErrors.length > 5) recentErrors.shift()
  }
  window.addEventListener('error', (e) => {
    push(e.message || String(e.error ?? 'Error'))
  })
  window.addEventListener('unhandledrejection', (e) => {
    push(`Rejection: ${e.reason instanceof Error ? e.reason.message : String(e.reason)}`)
  })
}

export function getRecentErrors(): string[] {
  return [...recentErrors]
}

export const round = (n: number, digits = 3) => {
  const f = 10 ** digits
  return Math.round(n * f) / f
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str)
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function fromBase64Url(b64: string): string {
  const normalized = b64.replace(/-/g, '+').replace(/_/g, '/')
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4))
  const binary = atob(normalized + pad)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

export function encodeBugReport(snapshot: BugReportSnapshot): string {
  const payload: BugReportSnapshot = snapshot.note?.trim()
    ? { ...snapshot, note: snapshot.note.trim().slice(0, 240) }
    : { ...snapshot, note: undefined }
  return PREFIX + toBase64Url(JSON.stringify(payload))
}

export function decodeBugReport(input: string): BugReportSnapshot | null {
  const match = input.match(/P3BUG-1:([A-Za-z0-9_-]+)/)
  if (!match) return null
  try {
    const parsed = JSON.parse(fromBase64Url(match[1])) as Partial<BugReportSnapshot>
    if (parsed.v !== 1 || typeof parsed.ch !== 'string' || !Array.isArray(parsed.pos) || parsed.pos.length !== 3)
      return null
    return parsed as BugReportSnapshot
  } catch {
    return null
  }
}

export function formatReportSummary(s: BugReportSnapshot): string {
  const p = s.pos.map((v) => v.toFixed(1)).join(', ')
  const portals = [s.portals.blue ? 'B' : '-', s.portals.red ? 'O' : '-'].join('/')
  return `CH ${s.num} · POS (${p}) · PORTALS ${portals} · ${s.gfx.tier.toUpperCase()} · ${s.gfx.fps} FPS`
}

export interface TrailSample {
  t: number
  pos: Vec3Tuple
  vel: Vec3Tuple
  look: [number, number]
  grounded: boolean
}

export interface TrailEvent {
  t: number
  kind: string
  detail?: string
}

export interface ReportTrail {
  samples: TrailSample[]
  events: TrailEvent[]
}

export interface SavedReportItem {
  id: string
  status: string
  createdAt: string
  summary: string
  note: string
  chamber: string
}

/** Credit the report to the player's leaderboard profile, only if they opted in. */
function reporter(): { reporterName?: string; xHandle?: string } {
  const p = getJoinedProfile()
  if (!p) return {}
  return p.xHandle ? { reporterName: p.displayName, xHandle: p.xHandle } : { reporterName: p.displayName }
}

/**
 * Downscale (max 1440px wide) and JPEG-encode a frame so ultrawide / high-DPI captures stay far below
 * Vercel's 4.5 MB request limit. The WebGL canvas is transparent in the menu, so composite onto an opaque fill.
 */
export function compressScreenshot(src: HTMLCanvasElement, maxWidth = 1440, quality = 0.82, fill = '#0a0c0d'): string | null {
  if (!src.width || !src.height) return null
  const scale = Math.min(1, maxWidth / src.width)
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(src.width * scale))
  c.height = Math.max(1, Math.round(src.height * scale))
  const ctx = c.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = fill
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(src, 0, 0, c.width, c.height)
  const out = c.toDataURL('image/jpeg', quality)
  return out.startsWith('data:image/jpeg') ? out : c.toDataURL('image/png')
}

export async function submitBugReport(
  snapshot: BugReportSnapshot,
  screenshot: string | null,
  trail: ReportTrail,
): Promise<{ ok: true; id: string; openCount: number } | { ok: false }> {
  try {
    const res = await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        summary: formatReportSummary(snapshot),
        replayCode: encodeBugReport(snapshot),
        screenshot,
        snapshot,
        trail,
        ...reporter(),
      }),
    })
    if (!res.ok) return { ok: false }
    const data = (await res.json()) as { ok?: boolean; id?: string; openCount?: number }
    if (data.ok && data.id) return { ok: true, id: data.id, openCount: data.openCount ?? 1 }
    return { ok: false }
  } catch {
    return { ok: false }
  }
}

export async function fetchOpenReports(): Promise<{ openCount: number; reports: SavedReportItem[] } | null> {
  try {
    const res = await fetch('/api/reports')
    if (!res.ok) return null
    const data = (await res.json()) as { ok?: boolean; openCount?: number; reports?: SavedReportItem[] }
    if (!data.ok) return null
    return { openCount: data.openCount ?? 0, reports: data.reports ?? [] }
  } catch {
    return null
  }
}

export async function deleteBugReport(id: string): Promise<{ ok: boolean; openCount: number }> {
  try {
    const res = await fetch(`/api/reports/${encodeURIComponent(id)}`, { method: 'DELETE' })
    if (!res.ok) return { ok: false, openCount: 0 }
    const data = (await res.json()) as { ok?: boolean; openCount?: number }
    return { ok: !!data.ok, openCount: data.openCount ?? 0 }
  } catch {
    return { ok: false, openCount: 0 }
  }
}

export const GITHUB_ISSUES_REPO = 'conman777/portal3'

export function buildGitHubIssueUrl(snapshot: BugReportSnapshot, pageHref?: string): string {
  const code = encodeBugReport(snapshot)
  const summary = formatReportSummary(snapshot)
  const note = snapshot.note?.trim() ?? ''
  const titleText = note ? note.slice(0, 72) : `Bug in Chamber ${snapshot.num}`
  const title = `[CH ${snapshot.num}] ${titleText}`

  let replayUrl = ''
  if (pageHref) {
    try {
      const u = new URL(pageHref)
      u.searchParams.set('report', code)
      replayUrl = u.toString()
    } catch {
      // Ignore invalid pageHref
    }
  }

  const lines: string[] = [
    note ? `### Player Note\n${note}` : '### Player Note\n_(no note entered)_',
    '',
    `### Snapshot`,
    `- **Summary:** \`${summary}\``,
    `- **Chamber:** \`${snapshot.ch}\` (mode: \`${snapshot.mode}\`)`,
    `- **Position:** \`[${snapshot.pos.join(', ')}]\` · **Look:** \`[${snapshot.look.join(', ')}]\``,
    `- **Flags:** grounded=${snapshot.flags.grounded}, crouch=${snapshot.flags.crouch}, held=${snapshot.flags.held ?? 'none'}`,
    `- **Portals:** blue=${snapshot.portals.blue ? `${snapshot.portals.blue.panel}` : 'none'}, orange=${snapshot.portals.red ? `${snapshot.portals.red.panel}` : 'none'}`,
    `- **Graphics:** ${snapshot.gfx.tier} (pref=${snapshot.gfx.pref}), ${snapshot.gfx.w}x${snapshot.gfx.h} @${snapshot.gfx.dpr}x, touch=${snapshot.gfx.touch}, ${snapshot.gfx.fps} FPS`,
  ]
  if (snapshot.errs.length > 0) {
    lines.push(`- **Errors:** ${snapshot.errs.map((e) => `\`${e}\``).join('; ')}`)
  }
  if (replayUrl) {
    lines.push('', `### Instant Replay Link`, `[Jump straight to this spot in Foldline](${replayUrl})`)
  }
  lines.push(
    '',
    '### Replay Code',
    '```',
    code,
    '```',
    '',
    `> _Tip: Click "Download screenshot" in the game and drag & drop it here if helpful._`,
  )

  const params = new URLSearchParams({
    labels: 'bug,player-report',
    title,
    body: lines.join('\n'),
  })
  return `https://github.com/${GITHUB_ISSUES_REPO}/issues/new?${params.toString()}`
}

export function downloadScreenshot(dataUrl: string, chamberNum: string) {
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = `foldline-ch${chamberNum}-bug.${dataUrl.startsWith('data:image/jpeg') ? 'jpg' : 'png'}`
  document.body.appendChild(a)
  a.click()
  a.remove()
}

export async function copyTextReliable(text: string, fallbackEl?: HTMLTextAreaElement | null): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Non-HTTPS origins (e.g. Tailscale HTTP) block navigator.clipboard; fall through.
    }
  }
  if (fallbackEl) {
    try {
      fallbackEl.focus()
      fallbackEl.select()
      fallbackEl.setSelectionRange(0, text.length)
      if (document.execCommand?.('copy')) return true
    } catch {
      // Ignore execCommand failure; text remains selected for manual copy.
    }
  }
  return false
}
