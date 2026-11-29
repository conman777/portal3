import type { Chamber } from '../levels/schema'
import { chambers } from '../levels/registry'
import { getLegendaryTimeLimit, legendaryEnabled, legendarySolved, legendaryTime, type LegendaryState } from './legendary'
import { blueprint } from './blueprint'
import {
  getActiveQualityTier,
  getQualityPreference,
  setQualityPreference,
  subscribeQuality,
  type QualityPreference,
  type QualityTier,
} from '../scene/quality'
import { foldlineMark } from './mark'
import { mountLeaderboard, PODIUM_ICON } from './leaderboard'

/** Short mechanic tag shown on chamber cards and the completion ledger. */
const mechanic: Record<string, string> = {
  chamber01: 'Vault',
  chamber02: 'Momentum',
  chamber03: 'Laser',
  chamber04: 'Bridge',
  chamber05: 'Faith plate',
  chamber06: 'Crossfire',
  chamber07: 'Velocity',
  chamber08: 'Paradox',
  chamber09: 'Dead drop',
  chamber10: 'Shutter',
  chamber11: 'Undertow',
  chamber12: 'Relay cascade',
  chamber13: 'Circuit handoff',
  chamber14: 'Funnel brake',
  chamber15: 'Timed relay',
  chamber16: 'Cube inspection',
  chamber17: 'Chained inversion',
  chamber18: 'Clockwise relay bus',
  chamber19: 'Remote dead drop',
  chamber20: 'Reactor ascent',
  chamber21: 'Apex relay',
  chamber22: 'Escrow',
  chamber23: 'Negative space',
  chamber24: 'Dead letter',
  chamber25: 'Common ground',
  chamber26: 'Counterweight',
  chamber27: 'Blind carbon',
  chamber28: 'Reciprocity',
  chamber29: 'Cold start',
  chamber30: 'Long way down',
  chamber31: 'Singularity',
}
const tagFor = (c: Chamber) => mechanic[c.id] ?? c.title.split(' ').pop() ?? ''
type Grade = NonNullable<Chamber['difficulty']>
const gradeOf = (c: Chamber): Grade => c.difficulty ?? 'standard'
const gradeLabel: Record<Grade, string> = {
  standard: 'Standard',
  hard: 'Hard',
  'very-hard': 'Very hard',
  master: 'Master',
  grandmaster: 'Grandmaster',
  architect: 'Architect',
  singularity: 'Singularity',
}
/** Rating pips: one bar per step above standard; Grandmaster adds 1 diamond; Architect 2; Singularity 3. */
const gradeRank: Record<Grade, number> = { standard: 0, hard: 1, 'very-hard': 2, master: 3, grandmaster: 4, architect: 5, singularity: 6 }
const pips = (c: Chamber) => {
  const rank = gradeRank[gradeOf(c)]
  return `<i class="pips" data-rank="${rank}" aria-hidden="true">${'<b></b>'.repeat(rank > 5 ? 6 : rank > 4 ? 5 : rank > 3 ? 4 : 3)}</i>`
}
const isStandard = (c: Chamber) => !c.difficulty || c.difficulty === 'standard'
const isGrandmaster = (c: Chamber) => c.difficulty === 'grandmaster'
const isArchitect = (c: Chamber) => c.difficulty === 'architect'
const isSingularity = (c: Chamber) => c.difficulty === 'singularity'
type TrackKey = 'standard' | 'advanced' | 'grandmaster' | 'architect' | 'singularity'
const trackOf = (c: Chamber): TrackKey =>
  isStandard(c) ? 'standard' : isSingularity(c) ? 'singularity' : isArchitect(c) ? 'architect' : isGrandmaster(c) ? 'grandmaster' : 'advanced'
const range = (list: Chamber[]) =>
  list.length > 1 ? `${list[0].number}–${list[list.length - 1].number}` : (list[0]?.number ?? '')
const solved = (c: Chamber) => !!sessionStorage.getItem('aperture.solved.' + c.id)
const legendaryBadge = (id: string) =>
  `<i class="legendary-badge" title="Legendary clear" aria-label="Legendary clear" ${legendarySolved(id) ? '' : 'hidden'}>◆</i>`
const tick =
  '<i class="tick" aria-hidden="true"><svg viewBox="0 0 12 12"><path d="M2.5 6.3 5 8.6 9.6 3.6"/></svg></i>'

/** Graphics presets in console order: short segment label plus the full tooltip copy. */
const qualityPresets: { pref: QualityPreference; short: string; name: string; note: string }[] = [
  { pref: 'auto', short: 'Auto', name: 'Auto', note: 'adapts to frame rate' },
  { pref: 'low', short: 'Low', name: 'Low', note: 'fastest, reduced effects' },
  { pref: 'medium', short: 'Med', name: 'Medium', note: 'balanced' },
  { pref: 'high', short: 'High', name: 'High', note: 'mirrors and light shafts' },
  { pref: 'ultra', short: 'Ultra', name: 'Ultra', note: 'full resolution and bloom' },
]
const tierShort: Record<QualityTier, string> = { low: 'Low', medium: 'Med', high: 'High', ultra: 'Ultra' }
const tierName: Record<QualityTier, string> = { low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' }
const qualityPicker = () =>
  `<div class="quality" role="group" aria-label="Graphics quality"><span class="quality-label" aria-hidden="true"><span class="quality-word">Graphics</span><span class="quality-abbr">Gfx</span></span><span class="quality-tier" aria-live="polite"></span><span class="quality-set">${qualityPresets
    .map(
      (q) =>
        `<button type="button" data-quality="${q.pref}" aria-pressed="false" aria-label="Graphics quality: ${q.name}" title="Graphics · ${q.name} — ${q.note}">${q.short}</button>`,
    )
    .join('')}</span></div>`
/** Live quality subscription of the current menu; released before each rebuild so chamber switches never leak. */
let releaseQuality: (() => void) | undefined

function bindQuality(root: HTMLElement) {
  const picker = root.querySelector<HTMLElement>('.quality')
  if (!picker) return
  const badge = picker.querySelector<HTMLElement>('.quality-tier')!,
    buttons = Array.from(picker.querySelectorAll<HTMLButtonElement>('[data-quality]'))
  const sync = (tier: QualityTier, pref: QualityPreference) => {
    picker.dataset.pref = pref
    picker.dataset.tier = tier
    for (const button of buttons) {
      const own = button.dataset.quality
      button.setAttribute('aria-pressed', String(own === pref))
      button.toggleAttribute('data-resolved', pref === 'auto' && own === tier)
    }
    badge.textContent = pref === 'auto' ? tierShort[tier] : 'Manual'
    badge.title = pref === 'auto' ? `Auto is rendering at ${tierName[tier]}` : `Fixed at ${tierName[tier]}`
    picker.title = `Graphics · ${pref === 'auto' ? `Auto (${tierName[tier]})` : tierName[tier]}`
  }
  for (const button of buttons)
    button.onclick = () => {
      const pref = button.dataset.quality as QualityPreference
      if (pref !== getQualityPreference()) setQualityPreference(pref)
    }
  sync(getActiveQualityTier(), getQualityPreference())
  releaseQuality = subscribeQuality(sync)
}

/** Sector metadata: the five tracks of the course, in console order. */
const sectors: { key: TrackKey; code: string; name: string; note: string }[] = [
  { key: 'standard', code: 'A·1', name: 'Standard', note: 'Core course · single-room fundamentals' },
  { key: 'advanced', code: 'A·2', name: 'Advanced', note: 'Expanded · momentum and beam control' },
  { key: 'grandmaster', code: 'A·3', name: 'Grandmaster', note: 'Elite tier · chained mechanics' },
  { key: 'architect', code: 'B', name: 'Architect', note: 'Multi-room relay assemblies' },
  { key: 'singularity', code: 'C', name: 'Singularity', note: '15/10 difficulty · final sector' },
]
const pad = (n: number) => String(n).padStart(2, '0')
const clockLabel = (seconds: number) => `${pad(Math.floor(seconds / 60))}:${pad(Math.round(seconds % 60))}`

/** Sector tabs: roving focus, arrow keys, one visible panel. Panels stay in the DOM so every [data-chamber] binds. */
function bindSectors(root: HTMLElement) {
  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('.m-tab'))
  const show = (tab: HTMLButtonElement, focus = false) => {
    for (const t of tabs) {
      const on = t === tab
      t.setAttribute('aria-selected', String(on))
      t.tabIndex = on ? 0 : -1
      root.querySelector<HTMLElement>('#' + t.getAttribute('aria-controls'))!.hidden = !on
    }
    root.querySelector<HTMLElement>('.m-deck')!.dataset.track = tab.dataset.track
    if (focus) tab.focus()
  }
  for (const tab of tabs) {
    tab.onclick = () => show(tab)
    tab.onkeydown = (e) => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
      if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault()
        show(tabs[e.key === 'Home' ? 0 : tabs.length - 1], true)
      } else if (step) {
        e.preventDefault()
        show(tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length], true)
      }
    }
  }
}

export function makeUI(l: Chamber) {
  releaseQuality?.()
  releaseQuality = undefined
  const title = l.title.split(' '),
    lastWord = title.pop()
  const [width, height, depth] = l.room.max.map((v, i) => v - l.room.min[i])
  const index = chambers.indexOf(l) + 1,
    cycle = pad(index),
    total = pad(chambers.length)
  // Longest headline line drives the fluid display size so long titles never clip the dossier.
  const lineLength = Math.max(title.join(' ').length, lastWord?.length ?? 0, 6)
  const grade = gradeOf(l),
    track = trackOf(l)
  const loggedCount = pad(chambers.filter(solved).length)
  const par = clockLabel(getLegendaryTimeLimit(l))
  const legendaryNote = `Legendary Mode — 100 HP health bar + ${par} par timer for Chamber ${l.number}`
  const groups = sectors
    .map((s) => ({ ...s, list: chambers.filter((c) => trackOf(c) === s.key) }))
    .filter((s) => s.list.length)
  const sector = groups.find((s) => s.key === track) ?? groups[0]
  // The largest sector fills the card grid; shorter sectors get an info plate in the spare columns.
  const columns = Math.max(...groups.map((s) => s.list.length))
  const tally = groups.map((s) => `${s.list.length} ${s.name.toLowerCase()}`)
  const card = (c: Chamber) => {
    const g = gradeOf(c)
    return `<button type="button" class="m-card${solved(c) ? ' solved' : ''}" data-chamber="${c.id}" data-grade="${g}" aria-label="Chamber ${c.number}: ${c.title} — ${gradeLabel[g]}" ${c.id === l.id ? 'aria-current="page"' : ''}><span class="m-card-num">${c.number}</span><span class="m-card-title">${c.title}</span><span class="m-card-tag">${tagFor(c)}</span><span class="m-card-grade">${pips(c)}<span>${gradeLabel[g]}</span></span>${legendaryBadge(c.id)}${tick}</button>`
  }
  document.querySelector('#app')!.innerHTML = `
  <header class="m-bar">
    <div class="m-brand">${foldlineMark}<span class="m-brand-name">FOLDLINE<span>INSTITUTE</span></span><i class="m-brand-rule"></i><span class="m-division">Spatial Research Division</span></div>
    <div class="m-progress" title="${loggedCount} of ${total} chambers logged this session"><span class="m-progress-text"><b>${loggedCount}</b> / ${total} <span>logged</span></span><span class="m-meter" aria-hidden="true">${chambers
      .map((c) => `<i data-track="${trackOf(c)}"${c.id === l.id ? ' data-now' : ''}${solved(c) ? ' data-done' : ''}></i>`)
      .join('')}</span></div>
    <div class="m-tools">
      <button type="button" id="lb-open" class="m-lb" aria-haspopup="dialog" aria-controls="lb-modal" title="Leaderboard &amp; profile (optional)">${PODIUM_ICON}<span class="m-lb-name">Leaderboard</span><span class="m-lb-badge" hidden></span></button>
      <div class="m-legend">
        <button type="button" id="legendary-toggle" aria-pressed="${legendaryEnabled()}" aria-describedby="m-legend-tip" title="${legendaryNote}"><span class="m-legend-gem" aria-hidden="true"></span><span class="m-legend-name">Legendary<span> mode</span></span><span class="m-legend-state" aria-hidden="true"><span class="m-on">On</span><span class="m-off">Off</span></span></button>
        <div class="m-legend-tip" id="m-legend-tip" role="tooltip"><strong>◆ Legendary mode</strong><span><b>100</b> HP health bar</span><span><b>${par}</b> par timer · Chamber ${l.number}</span><em>Lasers, grills and hard landings cost health. Clear before the clock runs out.</em></div>
      </div>
      ${qualityPicker()}
    </div>
  </header>
  <div id="viewport"></div>
  <div class="m-frame" aria-hidden="true">
    <i class="m-corner tl"></i><i class="m-corner tr"></i><i class="m-corner bl"></i><i class="m-corner br"></i><i class="m-ruler"></i>
    <div class="m-frame-top"><span class="m-frame-id"><b>FIG. ${l.number}</b><em>/</em>Chamber assembly<em>/</em><span>${l.title}</span></span><span class="m-frame-live"><i></i>Ortho · Live</span></div>
    <div class="m-frame-foot"><span class="m-frame-view"><i></i>Axonometric view</span><span class="m-frame-scale"></span><span class="m-frame-env">${width} × ${depth} × ${height} M</span></div>
  </div>
  <div class="m-console">
    <section class="m-dossier" data-grade="${grade}" data-track="${track}" aria-label="Selected chamber">
      <div class="m-kicker"><b></b><span>Test chamber</span><span class="m-count"><strong>${cycle}</strong> / ${total}</span></div>
      <span class="m-grade" data-grade="${grade}">${pips(l)}${gradeLabel[grade]}</span>
      <h1 style="--len:${lineLength};--len-flat:${l.title.length + 1}">${title.length ? title.join(' ') + '<br>' : ''}<em>${lastWord}</em><span>.</span></h1>
      <p class="m-armed"><span>◆ Legendary run armed</span><b>100 HP</b><b>${par} par</b></p>
      <p class="brief">${l.brief ?? 'Reach the chamber exit.'}</p>
      <dl class="m-specs">
        <div><dt>Mechanic</dt><dd>${tagFor(l)}</dd></div>
        <div><dt>Sector</dt><dd class="m-spec-sector">${sector.name}</dd></div>
        <div><dt>Envelope</dt><dd>${width}×${depth}×${height} m</dd></div>
        <div><dt>Status</dt><dd><span class="m-state-open">Open</span><span class="m-state-solved">Solved</span><span class="m-state-legend">◆ Legendary</span></dd></div>
      </dl>
      <div class="m-actions"><button class="primary" id="enter">Enter chamber <span>↗</span></button><button class="secondary" id="plan"><span class="m-plan-label"><svg class="m-plan-glyph" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 1.5h13v13h-13zM1.5 6h13M6 6v8.5M10 1.5V6"/></svg>View blueprint</span><kbd>Tab</kbd></button></div>
    </section>
    <section class="m-deck" data-track="${sector.key}" aria-label="Chamber index" style="--cols:${columns}">
      <div class="m-tabs" role="tablist" aria-label="Sectors">${groups
        .map((s) => {
          const done = s.list.filter(solved).length,
            on = s === sector
          return `<button type="button" role="tab" class="m-tab" id="m-tab-${s.key}" data-track="${s.key}" aria-controls="m-sector-${s.key}" aria-selected="${on}" tabindex="${on ? 0 : -1}" style="--done:${(100 * done) / s.list.length}%" aria-label="${s.name} sector, chambers ${range(s.list)}, ${done} of ${s.list.length} solved"><span class="m-tab-code">${s.code}</span><span class="m-tab-name">${s.name}</span><span class="m-tab-range">${range(s.list)}</span><span class="m-tab-count"><b>${done}</b>/${s.list.length}</span><i class="m-tab-bar"></i></button>`
        })
        .join('')}</div>
      ${groups
        .map(
          (s) =>
            `<div class="m-sector" role="tabpanel" id="m-sector-${s.key}" data-track="${s.key}" aria-labelledby="m-tab-${s.key}"${s === sector ? '' : ' hidden'}><nav class="m-cards" aria-label="${s.name} chambers">${s.list.map(card).join('')}${s.list.length < columns ? `<div class="m-plate" aria-hidden="true" style="--span:${columns - s.list.length}"><span class="m-plate-code">Sector ${s.code}</span><strong>${s.name}</strong><span class="m-plate-note">${s.note}</span><span class="m-plate-stats"><b>${s.list.filter(solved).length}</b> / ${s.list.length} solved<i>/</i>Chambers ${range(s.list)}</span></div>` : ''}</nav></div>`,
        )
        .join('')}
    </section>
  </div>
  <footer class="m-foot"><span class="m-foot-org">Foldline Institute <i>/</i> Spatial Division</span><span class="m-foot-pos">Chamber ${index} of ${chambers.length} <i>/</i> ${sector.name} sector</span><span class="m-foot-keys"><span><kbd>[</kbd><kbd>]</kbd> Prev / next</span><span><kbd>1–0</kbd> Chambers 01–10</span><span><kbd>B</kbd> Bug report</span></span><span class="m-foot-status"><i></i>System online</span></footer>
  <div class="hud"><div class="damage-edge" hidden></div>
    <aside class="legendary-hud" aria-label="Legendary run" hidden>
      <strong>◆ Legendary</strong>
      <div class="run-health"><span>HP</span><b></b><i></i></div>
      <div class="run-clock"><span>Time</span><b></b><i></i></div>
    </aside><div class="sight"><b></b><i></i><b></b></div><div class="hud-id" data-grade="${grade}">CHAMBER ${l.number} <span class="hud-sep">/</span><span class="hud-title">${l.title}</span>${isStandard(l) ? '' : `<span class="hud-grade">${pips(l)}${gradeLabel[grade]}</span>`}</div><div class="controls"><kbd>WASD</kbd> Move <kbd>Space</kbd> Jump <kbd>C / Ctrl</kbd> Crouch <kbd>L / R</kbd> Portals <kbd>X</kbd> Clear <kbd>E</kbd> Grab <kbd>Tab</kbd> Plan <kbd>R</kbd> Reset <kbd>B</kbd> Report <kbd>[ / ]</kbd> Rooms</div><div id="feedback" role="status"></div><div class="touch-layer"></div></div>
  <section class="sheet"></section>
  <div class="report-modal" id="report-modal" role="dialog" aria-modal="true" aria-label="Diagnostic bug report" hidden>
    <div class="report-card">
      <div class="report-head">
        <span class="report-kicker"><b></b> FOLDLINE / BUG REPORT <span class="report-badge" id="report-badge" hidden></span></span>
        <button type="button" id="report-x" class="report-x" aria-label="Close report">×</button>
      </div>
      <div class="report-preview-row">
        <img id="report-thumb" class="report-thumb" alt="Captured frame preview" hidden />
        <p class="report-summary" id="report-summary"></p>
      </div>
      <label class="report-field">
        <span>What happened? (optional — press Enter to send)</span>
        <input type="text" id="report-note" maxlength="240" placeholder="e.g. texture glitch on pedestal, clipped through wall..." autocomplete="off" />
      </label>
      <div class="report-actions">
        <button type="button" id="report-submit" class="primary">Send report</button>
        <button type="button" id="report-copy" class="secondary">Copy code</button>
        <button type="button" id="report-close" class="secondary">Resume <kbd>Esc</kbd></button>
      </div>
      <p class="report-status" id="report-status" role="status" hidden></p>
      <div class="report-queue" id="report-queue" hidden>
        <div class="report-queue-head">Open reports in queue</div>
        <ul id="report-list"></ul>
      </div>
      <details class="report-offline">
        <summary>Offline code fallback</summary>
        <textarea id="report-code" rows="2" readonly spellcheck="false"></textarea>
      </details>
    </div>
  </div>
  <section class="complete" aria-label="Course complete">
    <div class="dossier">
      <div class="kicker"><b></b> FOLDLINE INSTITUTE / COURSE ${l.number}</div>
      <h2>Course<br>complete<span>.</span></h2>
      <p class="legendary-result" hidden></p><p class="dossier-note">All ${chambers.length} test protocols of the Foldline Course have been logged${tally.length > 1 ? ` — ${tally.slice(0, -1).join(', ')} and ${tally[tally.length - 1]}` : ''}. Subject performance has been rated <b>satisfactory</b>.</p>
      <ol class="ledger">${chambers
        .map(
          (c) =>
            `<li data-dossier="${c.id}" data-grade="${gradeOf(c)}" data-track="${trackOf(c)}" class="${solved(c) ? 'solved' : ''}" ${c.id === l.id ? 'data-current' : ''}><span class="ledger-num">${c.number}</span><span class="ledger-body"><span class="ledger-title">${c.title}</span><span class="ledger-meta"><span class="ledger-tag">${tagFor(c)}</span>${legendaryBadge(c.id)}${isStandard(c) ? '' : `<span class="ledger-grade">${pips(c)}${gradeLabel[gradeOf(c)]}</span>`}</span></span><span class="ledger-state">${tick}</span></li>`,
        )
        .join('')}</ol>
      <div class="complete-actions"><button class="primary" id="replay">Replay chamber <kbd>R</kbd></button><button id="first-room" class="secondary">Return to Chamber 01</button></div>
    </div>
    <div class="seal" aria-hidden="true">${foldlineMark}<span>Certificate no. FL-${l.number}-${String(width * depth * height).padStart(4, '0')}</span></div>
  </section>`
  const app = document.querySelector<HTMLElement>('#app')!,
    sheet = document.querySelector<HTMLElement>('.sheet')!
  const drawPlan = blueprint(sheet, l)
  const legendaryToggle = app.querySelector<HTMLButtonElement>('#legendary-toggle')!
  const panel = app.querySelector<HTMLElement>('.legendary-hud')!
  const edge = app.querySelector<HTMLElement>('.damage-edge')!
  const health = panel.querySelector<HTMLElement>('.run-health')!, clock = panel.querySelector<HTMLElement>('.run-clock')!
  const hp = health.querySelector('b')!, time = clock.querySelector('b')!
  function drawLegendary(run?: LegendaryState) {
    panel.hidden = edge.hidden = !run
    legendaryToggle.setAttribute('aria-pressed', String(!!run))
    if (!run) return
    hp.textContent = String(Math.ceil(run.hp))
    time.textContent = legendaryTime(run.remaining)
    health.style.setProperty('--fill', run.hp + '%')
    clock.style.setProperty('--fill', 100 * run.remaining / run.total + '%')
    health.dataset.alert = run.hp < 30 ? 'critical' : run.hp <= 55 ? 'warning' : ''
    clock.dataset.alert = run.remaining < 10 ? 'critical' : run.remaining < .35 * run.total ? 'warning' : ''
    edge.style.opacity = String(run.damageFlash)
  }
  bindQuality(app)
  bindSectors(app)
  mountLeaderboard(app)
  return {
    app,
    drawPlan, drawLegendary, legendaryToggle,
    viewport: document.querySelector<HTMLElement>('#viewport')!,
    enter: document.querySelector<HTMLButtonElement>('#enter')!,
    close: sheet.querySelector<HTMLButtonElement>('.close')!,
    touchLayer: app.querySelector<HTMLElement>('.touch-layer')!,
  }
}
