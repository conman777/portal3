import type { Chamber } from '../levels/schema'
import { chambers } from '../levels/registry'
import { legendaryEnabled, legendarySolved, legendaryTime, type LegendaryState } from './legendary'
import { blueprint } from './blueprint'
import {
  getActiveQualityTier,
  getQualityPreference,
  setQualityPreference,
  subscribeQuality,
  type QualityPreference,
  type QualityTier,
} from '../scene/quality'

const aperture =
  '<svg class="logo" viewBox="0 0 40 40" aria-hidden="true">' +
  Array.from(
    { length: 8 },
    (_, i) => '<path transform="rotate(' + i * 45 + ' 20 20)" d="M19 2 28 4 19.5 14 11 14Z"/>',
  ).join('') +
  '</svg>'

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

export function makeUI(l: Chamber) {
  releaseQuality?.()
  releaseQuality = undefined
  const title = l.title.split(' '),
    lastWord = title.pop()
  const [width, height, depth] = l.room.max.map((v, i) => v - l.room.min[i])
  const index = chambers.indexOf(l) + 1,
    cycle = String(index).padStart(2, '0'),
    total = String(chambers.length).padStart(2, '0')
  // Longest headline line drives the fluid display size so long titles never clip the rail.
  const lineLength = Math.max(title.join(' ').length, lastWord?.length ?? 0, 7)
  const grade = gradeOf(l)
  const loggedCount = String(chambers.filter(solved).length).padStart(2, '0')
  const inTrack = (key: TrackKey) => chambers.filter((c) => trackOf(c) === key)
  const standard = inTrack('standard'),
    advanced = inTrack('advanced'),
    grandmaster = inTrack('grandmaster'),
    architect = inTrack('architect'),
    singularity = inTrack('singularity')
  const tracks = [
    { key: 'standard', name: 'Standard', note: 'Core course', list: standard },
    { key: 'advanced', name: 'Advanced', note: 'Enrichment', list: advanced },
    { key: 'grandmaster', name: 'Grandmaster', note: 'Elite tier', list: grandmaster },
    { key: 'architect', name: 'Architect', note: 'Sector B · Multi-room', list: architect },
    { key: 'singularity', name: 'Singularity', note: 'Sector C · 15/10', list: singularity },
  ].filter((t) => t.list.length)
  const tally = [
    [standard.length, 'standard'],
    [advanced.length, 'advanced'],
    [grandmaster.length, 'grandmaster'],
    [architect.length, 'architect'],
    [singularity.length, 'singularity'],
  ]
    .filter(([n]) => n)
    .map(([n, name]) => `${n} ${name}`)
  const card = (c: Chamber) => {
    const g = gradeOf(c),
      std = isStandard(c)
    return `<button type="button" data-chamber="${c.id}" data-grade="${g}" class="${solved(c) ? 'solved' : ''}" aria-label="Chamber ${c.number}: ${c.title}${std ? '' : ' — ' + gradeLabel[g]}" ${c.id === l.id ? 'aria-current="page"' : ''}><span class="card-num">${c.number}</span>${std ? '' : `<span class="card-grade">${pips(c)}<span class="card-grade-text">${gradeLabel[g]}</span></span>`}<span class="card-tag">${tagFor(c)}</span>${legendaryBadge(c.id)}${tick}</button>`
  }
  document.querySelector('#app')!.innerHTML = `
  <header class="mast">
    <div class="brand">${aperture} APERTURE<span>LABORATORIES</span></div>
    <div class="mast-rule"></div><span class="division">Spatial research division</span>
    <span class="mast-meta"><span class="mast-meta-text">Test cycle <b>${cycle}</b> / ${total}</span><span class="mast-meter" aria-hidden="true">${chambers
      .map(
        (c) =>
          `<i data-track="${trackOf(c)}"${c.id === l.id ? ' data-now' : ''}${solved(c) ? ' data-done' : ''}></i>`,
      )
      .join('')}</span></span>
    <span class="status"><i></i> System online</span>
  </header>
  <div id="viewport"></div>
  <section class="intro">
    <div class="intro-body">
      <div class="index-head"><span class="index-label">Chamber index</span><span class="index-rule"></span><button type="button" id="legendary-toggle" aria-pressed="${legendaryEnabled()}" title="Legendary Mode — 100 HP health bar + tight countdown timer">Legendary Mode</button><span class="index-count"><b>${loggedCount}</b> / ${total} logged</span></div>
      <nav class="selector" aria-label="Select chamber" style="--std:${standard.length};--adv:${advanced.length};--gm:${grandmaster.length}">${tracks
        .map(
          (t) =>
            `<div class="track track-${t.key}" role="group" aria-label="${t.name} track, chambers ${range(t.list)}"><div class="track-head" aria-hidden="true"><span class="track-name">${t.name}</span><i>·</i><span class="track-range">${range(t.list)}</span><span class="track-rule"></span><span class="track-note">${t.note}</span></div><div class="track-cards">${t.list.map(card).join('')}</div></div>`,
        )
        .join('')}</nav>
      <div class="kicker"><b></b> Test chamber <span class="grade" data-grade="${grade}">${pips(l)}${gradeLabel[grade]}</span><span class="kicker-count">${cycle} / ${total}</span></div>
      <h1 style="--len:${lineLength};--len-full:${Math.max(l.title.length, 4)}">${title.length ? title.join(' ') + '<br>' : ''}<em>${lastWord}</em><span>.</span></h1>
      <p class="brief">${l.brief ?? 'Reach the chamber exit.'}</p>
      <div class="actions"><button class="primary" id="enter">Enter chamber <span>↗</span></button><button class="secondary" id="plan"><span class="plan-label"><svg class="plan-glyph" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 1.5h13v13h-13zM1.5 6h13M6 6v8.5M10 1.5V6"/></svg>View blueprint</span><kbd>Tab</kbd></button></div>
    </div>
    <div class="chamber-stamp">
      <strong>${l.number}</strong>
      <dl class="telemetry">
        <div><dt>Mechanic</dt><dd>${tagFor(l)}</dd></div>
        <div><dt>Rating</dt><dd class="grade-text" data-grade="${grade}">${gradeLabel[grade]}</dd></div>
        <div><dt>Envelope</dt><dd>${width}×${depth}×${height} m</dd></div>
        <div><dt>Status</dt><dd><span class="state-open">Open</span><span class="state-solved">Solved</span></dd></div>
      </dl>
    </div>
  </section>
  <div class="figure" aria-hidden="true">
    <i class="ruler-y"></i><i class="corner tl"></i><i class="corner tr"></i><i class="corner bl"></i><i class="corner br"></i>
    <div class="figure-top"><span><b>FIG. ${l.number}</b><em>/</em>Chamber assembly<em>/</em><span class="figure-title">${l.title}</span></span><span class="figure-chip"><i></i>Ortho · Live</span></div>
    <div class="figure-foot"><i></i><span>Axonometric view</span><span class="figure-rule"></span><small>${width} × ${depth} × ${height} M</small></div>
  </div>
  <footer class="baseline"><span>Aperture Science <i>/</i> Enrichment Center</span><span class="baseline-mid">Chamber ${index} of ${chambers.length} <i>/</i> All results are logged</span>${qualityPicker()}<span>Chamber ${l.number}</span></footer>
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
        <span class="report-kicker"><b></b> APERTURE / BUG REPORT <span class="report-badge" id="report-badge" hidden></span></span>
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
      <div class="kicker"><b></b> APERTURE LABORATORIES / COURSE ${l.number}</div>
      <h2>Course<br>complete<span>.</span></h2>
      <p class="legendary-result" hidden></p><p class="dossier-note">All ${chambers.length} test protocols of the Enrichment Course have been logged${tally.length > 1 ? ` — ${tally.slice(0, -1).join(', ')} and ${tally[tally.length - 1]}` : ''}. Subject performance has been rated <b>satisfactory</b>.</p>
      <ol class="ledger">${chambers
        .map(
          (c) =>
            `<li data-dossier="${c.id}" data-grade="${gradeOf(c)}" data-track="${trackOf(c)}" class="${solved(c) ? 'solved' : ''}" ${c.id === l.id ? 'data-current' : ''}><span class="ledger-num">${c.number}</span><span class="ledger-body"><span class="ledger-title">${c.title}</span><span class="ledger-meta"><span class="ledger-tag">${tagFor(c)}</span>${legendaryBadge(c.id)}${isStandard(c) ? '' : `<span class="ledger-grade">${pips(c)}${gradeLabel[gradeOf(c)]}</span>`}</span></span><span class="ledger-state">${tick}</span></li>`,
        )
        .join('')}</ol>
      <div class="complete-actions"><button class="primary" id="replay">Replay chamber <kbd>R</kbd></button><button id="first-room" class="secondary">Return to Chamber 01</button></div>
    </div>
    <div class="seal" aria-hidden="true">${aperture}<span>Certificate no. AS-${l.number}-${String(width * depth * height).padStart(4, '0')}</span></div>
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
  return {
    app,
    drawPlan, drawLegendary, legendaryToggle,
    viewport: document.querySelector<HTMLElement>('#viewport')!,
    enter: document.querySelector<HTMLButtonElement>('#enter')!,
    close: sheet.querySelector<HTMLButtonElement>('.close')!,
    touchLayer: app.querySelector<HTMLElement>('.touch-layer')!,
  }
}
