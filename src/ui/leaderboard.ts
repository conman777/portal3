/**
 * Leaderboard & Profile modal. Built with DOM APIs (never innerHTML for player-supplied text):
 * display names and handles come from other players and are rendered with textContent only.
 */
import {
  aggregate,
  assignRanks,
  CHAMBER_COUNT,
  DISPLAY_NAME_MAX,
  formatTotalTime,
  sanitizeDisplayName,
  sanitizeXHandle,
  type BoardKind,
  type Boards,
  type PublicEntry,
} from '../shared/leaderboard-core'
import { fetchBoards, getJoinedProfile, getProfile, joinLeaderboard, leaveLeaderboard, loadProgress, progressTotals, PROFILE_EVENT } from './progress'

const SVG_NS = 'http://www.w3.org/2000/svg'
const X_PATH =
  'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z'
export const PODIUM_ICON =
  '<svg class="m-lb-glyph" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 14.5h13M2 14.5V9.5h4v5M6 14.5V5.5h4v9M10 14.5V8h4v6.5"/></svg>'

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (cls) node.className = cls
  if (text !== undefined) node.textContent = text
  return node
}

function xIcon() {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.classList.add('lb-x-icon')
  const path = document.createElementNS(SVG_NS, 'path')
  path.setAttribute('d', X_PATH)
  svg.append(path)
  return svg
}

/** Only ever built from a handle that passed sanitizeXHandle. */
export function xLink(handle: string) {
  const safe = sanitizeXHandle(handle)
  const a = el('a', 'lb-handle')
  if (!safe) return a
  a.href = `https://x.com/${safe}`
  a.target = '_blank'
  a.rel = 'noopener noreferrer'
  a.title = `@${safe} on X`
  a.append(xIcon(), document.createTextNode(`@${safe}`))
  return a
}

let modal: HTMLElement | null = null
let openState = false
let boards: Boards | null = null
let tab: BoardKind = 'standard'
let restoreFocus: HTMLElement | null = null

export const isLeaderboardOpen = () => openState

export function closeLeaderboard() {
  if (!modal || !openState) return
  openState = false
  modal.hidden = true
  restoreFocus?.focus?.()
}

/** Called from makeUI after every menu rebuild. */
export function mountLeaderboard(app: HTMLElement) {
  const button = app.querySelector<HTMLButtonElement>('#lb-open')
  if (!button) return
  openState = false
  modal = buildModal()
  app.append(modal)
  const badge = button.querySelector<HTMLElement>('.m-lb-badge')!
  const syncBadge = () => {
    const p = getJoinedProfile()
    badge.hidden = !p
    button.toggleAttribute('data-joined', !!p)
    if (p) {
      badge.textContent = p.displayName
      const t = progressTotals().standard
      button.title = `Leaderboard · ${p.displayName} · ${t.clearedCount}/${CHAMBER_COUNT}`
    } else button.title = 'Leaderboard & profile (optional)'
    button.setAttribute('aria-label', p ? `Leaderboard — joined as ${p.displayName}` : 'Leaderboard and profile')
  }
  syncBadge()
  window.removeEventListener(PROFILE_EVENT, badgeListener)
  badgeListener = syncBadge
  window.addEventListener(PROFILE_EVENT, badgeListener)
  button.onclick = () => openLeaderboard(button)
}
let badgeListener: () => void = () => undefined

function q<T extends HTMLElement>(sel: string) {
  return modal!.querySelector<T>(sel)!
}

function buildModal() {
  const root = el('div', 'lb-modal')
  root.id = 'lb-modal'
  root.hidden = true
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-modal', 'true')
  root.setAttribute('aria-labelledby', 'lb-title')
  // Static chrome only (no player data) — safe as a template.
  root.innerHTML = `
  <div class="lb-card">
    <header class="lb-head">
      <span class="lb-kicker"><b></b>Foldline Institute<i>/</i>Subject standings</span>
      <h2 id="lb-title">Leader<em>board</em><span>.</span></h2>
      <button type="button" class="lb-close" aria-label="Close leaderboard">×</button>
    </header>
    <div class="lb-body">
      <section class="lb-profile" aria-labelledby="lb-profile-title">
        <h3 id="lb-profile-title" class="lb-section">Your profile <span class="lb-opt">Optional</span></h3>
        <dl class="lb-me">
          <div data-board="standard"><dt>Standard</dt><dd><b class="lb-me-count"></b><span class="lb-me-of">/ ${CHAMBER_COUNT}</span></dd><dd class="lb-me-time"></dd></div>
          <div data-board="legendary"><dt>◆ Legendary</dt><dd><b class="lb-me-count"></b><span class="lb-me-of">/ ${CHAMBER_COUNT}</span></dd><dd class="lb-me-time"></dd></div>
        </dl>
        <form class="lb-form" novalidate>
          <label class="lb-field"><span>Display name</span><input id="lb-name" name="displayName" maxlength="${DISPLAY_NAME_MAX}" autocomplete="nickname" spellcheck="false" placeholder="Required to appear on the board" /></label>
          <label class="lb-field"><span>X handle <em>optional</em></span><span class="lb-at"><i aria-hidden="true">@</i><input id="lb-x" name="xHandle" maxlength="64" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="username" /></span></label>
          <div class="lb-form-actions">
            <button type="submit" class="primary lb-save">Join leaderboard</button>
            <button type="button" class="secondary lb-leave" hidden>Leave leaderboard</button>
          </div>
          <p class="lb-status" role="status" hidden></p>
          <p class="lb-fine">Play anonymously forever — joining is opt-in. Only your name, optional handle and chamber clear times are shared. Leave anytime to delete your entry.</p>
        </form>
      </section>
      <section class="lb-board" aria-label="Rankings">
        <div class="lb-tabs" role="tablist" aria-label="Leaderboard mode">
          <button type="button" role="tab" class="lb-tab" data-tab="standard" aria-selected="true">Standard</button>
          <button type="button" role="tab" class="lb-tab" data-tab="legendary" aria-selected="false"><i aria-hidden="true">◆</i> Legendary</button>
          <span class="lb-count" aria-live="polite"></span>
        </div>
        <div class="lb-scroll">
          <table class="lb-table">
            <thead><tr><th scope="col" class="lb-rank">#</th><th scope="col">Player</th><th scope="col" class="lb-prog">Progress</th><th scope="col" class="lb-time">Total time</th></tr></thead>
            <tbody></tbody>
          </table>
          <p class="lb-empty" hidden></p>
        </div>
      </section>
    </div>
  </div>`
  root.addEventListener('mousedown', (e) => e.stopPropagation())
  root.addEventListener('click', (e) => {
    if (e.target === root) closeLeaderboard()
  })
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      closeLeaderboard()
    }
  })
  root.querySelector<HTMLButtonElement>('.lb-close')!.onclick = closeLeaderboard
  for (const t of Array.from(root.querySelectorAll<HTMLButtonElement>('.lb-tab')))
    t.onclick = () => {
      tab = t.dataset.tab as BoardKind
      renderBoard()
    }
  root.querySelector<HTMLFormElement>('.lb-form')!.onsubmit = (e) => {
    e.preventDefault()
    void save()
  }
  root.querySelector<HTMLButtonElement>('.lb-leave')!.onclick = () => void leave()
  return root
}

function openLeaderboard(from: HTMLElement) {
  if (!modal) return
  restoreFocus = from
  openState = true
  modal.hidden = false
  const p = getProfile()
  q<HTMLInputElement>('#lb-name').value = p?.displayName ?? ''
  q<HTMLInputElement>('#lb-x').value = p?.xHandle ?? ''
  setStatus('')
  renderProfile()
  renderBoard()
  void refresh()
  setTimeout(() => q<HTMLInputElement>('#lb-name').focus({ preventScroll: true }), 30)
}

async function refresh() {
  const res = await fetchBoards()
  if (!openState) return
  if (res) boards = res
  else if (!boards) boards = null
  renderBoard(res ? undefined : 'Leaderboard is offline right now — your progress is still saved on this device.')
}

function setStatus(text: string, kind: 'ok' | 'err' | '' = '') {
  const s = q<HTMLElement>('.lb-status')
  s.textContent = text
  s.dataset.kind = kind
  s.hidden = !text
}

function renderProfile() {
  const totals = progressTotals()
  for (const board of ['standard', 'legendary'] as const) {
    const box = q<HTMLElement>(`.lb-me [data-board="${board}"]`)
    const t = totals[board]
    box.querySelector('.lb-me-count')!.textContent = String(t.clearedCount).padStart(2, '0')
    box.querySelector('.lb-me-time')!.textContent = t.totalTimeMs === null ? '—' : formatTotalTime(t.totalTimeMs)
    box.toggleAttribute('data-complete', t.clearedCount >= CHAMBER_COUNT)
  }
  const joined = !!getJoinedProfile()
  q<HTMLButtonElement>('.lb-save').textContent = joined ? 'Save profile' : 'Join leaderboard'
  q<HTMLButtonElement>('.lb-leave').hidden = !joined
  modal!.dataset.joined = joined ? '1' : '0'
}

/** Board rows, with the player's own entry overlaid from local progress so it is fresh even before the server catches up. */
function rowsFor(board: BoardKind): PublicEntry[] {
  const list = [...(boards?.[board] ?? [])]
  const me = getJoinedProfile()
  if (!me) return list
  const mine = aggregate(loadProgress()[board])
  const idx = list.findIndex((r) => r.playerId === me.playerId)
  const prev = idx >= 0 ? list[idx] : null
  if (idx >= 0) list.splice(idx, 1)
  if (board === 'legendary' && !mine.clearedCount) return assignRanks(list)
  const fresh =
    prev && prev.clearedCount === mine.clearedCount && prev.totalTimeMs === mine.totalTimeMs ? prev.updatedAt : new Date().toISOString()
  list.push({ ...mine, rank: 0, playerId: me.playerId, displayName: me.displayName, xHandle: me.xHandle, complete: mine.clearedCount >= CHAMBER_COUNT, updatedAt: fresh })
  return assignRanks(list)
}

function renderBoard(offlineMessage?: string) {
  if (!modal) return
  for (const t of Array.from(modal.querySelectorAll<HTMLButtonElement>('.lb-tab'))) t.setAttribute('aria-selected', String(t.dataset.tab === tab))
  modal.dataset.tab = tab
  const rows = rowsFor(tab)
  const me = getJoinedProfile()?.playerId
  const body = q<HTMLElement>('.lb-table tbody')
  body.replaceChildren(
    ...rows.map((r) => {
      const tr = el('tr')
      if (r.playerId === me) tr.className = 'lb-mine'
      if (r.rank <= 3) tr.dataset.podium = String(r.rank)
      const rank = el('td', 'lb-rank', String(r.rank).padStart(2, '0'))
      const who = el('td', 'lb-player')
      const name = el('span', 'lb-name', r.displayName)
      name.title = r.displayName
      who.append(name)
      if (r.playerId === me) who.append(el('span', 'lb-you', 'You'))
      if (r.xHandle) who.append(xLink(r.xHandle))
      const prog = el('td', 'lb-prog')
      prog.append(el('b', '', String(r.clearedCount).padStart(2, '0')), el('span', 'lb-of', ` / ${CHAMBER_COUNT}`))
      if (r.complete) prog.append(el('span', 'lb-complete', 'Complete'))
      const time = el('td', 'lb-time', formatTotalTime(r.totalTimeMs))
      if (r.totalTimeMs !== null && r.timedCount < r.clearedCount) time.title = `${r.timedCount} of ${r.clearedCount} clears timed`
      tr.append(rank, who, prog, time)
      return tr
    }),
  )
  const empty = q<HTMLElement>('.lb-empty')
  const message =
    offlineMessage && !rows.length
      ? offlineMessage
      : !boards && !rows.length
        ? 'Loading standings…'
        : !rows.length
          ? tab === 'legendary'
            ? 'No Legendary clears on the board yet. Arm Legendary mode and be the first.'
            : 'No subjects on the board yet. Join with a display name to claim rank 01.'
          : ''
  empty.textContent = message
  empty.hidden = !message
  q<HTMLElement>('.lb-count').textContent = rows.length ? `${rows.length} ${rows.length === 1 ? 'subject' : 'subjects'}` : ''
}

async function save() {
  const nameInput = q<HTMLInputElement>('#lb-name'),
    xInput = q<HTMLInputElement>('#lb-x')
  const name = sanitizeDisplayName(nameInput.value)
  if (!name) {
    setStatus(`Enter a display name (1–${DISPLAY_NAME_MAX} characters).`, 'err')
    nameInput.focus()
    return
  }
  const handle = sanitizeXHandle(xInput.value)
  if (handle === undefined) {
    setStatus('X handle can only use letters, numbers and _ (max 15).', 'err')
    xInput.focus()
    return
  }
  const button = q<HTMLButtonElement>('.lb-save')
  button.disabled = true
  const wasJoined = !!getJoinedProfile()
  button.textContent = wasJoined ? 'Saving…' : 'Joining…'
  const res = await joinLeaderboard(name, handle)
  button.disabled = false
  if (!openState) return
  if (res.ok) {
    nameInput.value = res.player.displayName
    xInput.value = res.player.xHandle ?? ''
    setStatus(wasJoined ? '✓ Profile saved.' : '✓ You are on the board. New clears sync automatically.', 'ok')
  } else setStatus(res.error, 'err')
  renderProfile()
  renderBoard()
  if (res.ok) void refresh()
}

async function leave() {
  const button = q<HTMLButtonElement>('.lb-leave')
  button.disabled = true
  button.textContent = 'Leaving…'
  const id = getProfile()?.playerId
  const res = await leaveLeaderboard()
  button.disabled = false
  button.textContent = 'Leave leaderboard'
  if (!openState) return
  if (res.ok && boards) {
    boards = { standard: boards.standard.filter((r) => r.playerId !== id), legendary: boards.legendary.filter((r) => r.playerId !== id) }
  }
  setStatus(res.ok ? 'You left the leaderboard. Your entry was deleted; progress stays on this device.' : (res.error ?? 'Could not leave.'), res.ok ? 'ok' : 'err')
  renderProfile()
  renderBoard()
}
