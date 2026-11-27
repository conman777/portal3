import { circuitPowered } from '../physics/circuits'
import type { Chamber } from '../levels/schema'
import { leafPosition, type ChamberPhysics } from '../physics/chamber'
import { Quaternion, Vector3 } from 'three'
import { panelFrame, RX, RY } from '../portal/math'

export function blueprint(host: HTMLElement, l: Chamber) {
  const [w0, h0, d0] = l.room.max.map((v, i) => v - l.room.min[i])
  const legend = [
    ['player', 'Test subject'],
    ['cube', 'Weighted cube'],
    ['panel', 'Portable surface'],
    ['glass', 'Glass / field'],
    ['portals', 'Portals'],
    ['button', 'Floor button'],
    ['circuit', 'Circuit'],
  ]
  host.innerHTML = `<header class="sheet-head">
      <div class="sheet-title"><div class="kicker"><b></b> CHAMBER ${l.number} / TECHNICAL DRAWING</div><h2>Chamber blueprint</h2></div>
      <dl class="title-block">
        <div><dt>Project</dt><dd>Enrichment Course</dd></div>
        <div><dt>Drawing no.</dt><dd>APX-TC-${l.number}</dd></div>
        <div class="wide"><dt>Chamber</dt><dd>${l.title}</dd></div>
        <div><dt>Envelope</dt><dd>${w0} × ${d0} × ${h0} M</dd></div>
        <div><dt>Scale</dt><dd>NTS</dd></div>
      </dl>
      <button class="close">Close <kbd>Tab</kbd></button>
    </header>
    <div class="drawing-grid"></div>
    <footer class="sheet-foot"><label class="overlay-toggle"><input type="checkbox"><span class="toggle-track" aria-hidden="true"></span> Designer overlay</label><div class="legend">${legend
      .map(([key, label]) => `<span><i class="lg lg-${key}" aria-hidden="true"></i>${label}</span>`)
      .join('')}</div></footer>`
  host.classList.add('hide-notes')
  const grid = host.querySelector('.drawing-grid')!,
    toggle = host.querySelector('input')!
  const charts = [false, true].map((side) => {
    const bounds = l.room.max,
      [w, h, depth] = bounds
    const project = (p: ArrayLike<number>) => [p[0], side ? h - p[1] : p[2]]
    const coords = (p: ArrayLike<number>) => project(p).join(',')
    const line = (points: number[][], css: string) =>
      `<polyline class="${css}" points="${points.map(coords).join(' ')}"/>`
    const rect = (x: number, y: number, width: number, height: number, css: string) =>
      `<rect class="${css}" x="${x}" y="${y}" width="${width}" height="${height}"/>`
    let fixed = ''
    if (side) fixed += rect(l.room.min[0], 0, w - l.room.min[0], h - l.room.min[1], 'envelope')
    for (const s of [...l.walls, ...l.glass, ...l.fizzlers]) {
      const deck = s.id.endsWith('-floor') && s.id !== 'alcove-floor'
      const css = deck && !side ? 'deck-outline' : l.walls.includes(s) ? 'structure' : 'glass'
      if (side && !s.rotation && s.size[2] < 0.3 && s.size[0] > s.size[2]) continue
      if (
        side &&
        l.id === 'chamber01' &&
        css === 'structure' &&
        !['floor', 'ceiling', 'left', 'right'].includes(s.id)
      )
        continue
      if (
        !side &&
        (s.id === 'floor' ||
          s.id === 'alcove-floor' ||
          s.id.includes('roof') ||
          s.id === 'ceiling' ||
          s.id === 'lintel')
      )
        continue
      const [x, y, z] = s.center,
        [a, b, c] = s.size
      if (s.rotation) {
        const q = new Quaternion(...s.rotation),
          center = new Vector3(x, y, z)
        // Project each box face so angled structural solids share the physics transform.
        for (let axis = 0; axis < 3; axis++)
          for (const sign of [-1, 1]) {
            const points = [
              [-1, -1],
              [1, -1],
              [1, 1],
              [-1, 1],
            ].map(([u, v]) => {
              const point = new Vector3()
              point.setComponent(axis, (sign * s.size[axis]) / 2)
              point.setComponent((axis + 1) % 3, (u * s.size[(axis + 1) % 3]) / 2)
              point.setComponent((axis + 2) % 3, (v * s.size[(axis + 2) % 3]) / 2)
              return coords(point.applyQuaternion(q).add(center).toArray())
            })
            fixed += '<polygon class="' + css + '" points="' + points.join(' ') + '"/>'
          }
      } else fixed += rect(x - a / 2, side ? h - y - b / 2 : z - c / 2, a, side ? b : c, css)
    }
    for (const plate of l.faithPlates ?? []) {
      const [x,y,z] = plate.center
      fixed += rect(x-plate.size[0]/2,side ? h-y-plate.size[1] : z-plate.size[2]/2,
        plate.size[0],side ? plate.size[1] : plate.size[2],'faith-plate')
      const arc: number[][] = []
      for (let i=0;i<=160;i++) {
        const t=i/60, [vx,vy,vz]=plate.launchVelocity
        const point=[x+vx*t,y+plate.size[1]+0.9+vy*t-9*t*t,z+vz*t]
        if (point.some((v,j)=> v < l.room.min[j] || v > l.room.max[j])) break
        arc.push(point)
      }
      fixed += line(arc,'flight-arc')
    }
    for (const p of l.panels)
      fixed += line(
        [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
          [-1, -1],
        ].map(([x, y]) =>
          new Vector3(x * p.halfWidth, y * p.halfHeight, 0).applyMatrix4(panelFrame(p)).toArray(),
        ),
        'panel',
      )
    for (const b of l.buttons)
      fixed += side
        ? rect(b.center[0] - b.radius, h - b.center[1] - 0.109, b.radius * 2, 0.08, 'switch')
        : `<circle class="switch" cx="${b.center[0]}" cy="${b.center[2]}" r="${b.radius}"/>`
    const wires = [...l.doors, ...l.fizzlers, ...(l.bridges ?? []), ...(l.funnels ?? [])].flatMap(d =>
      (d.wires ?? []).map(wire => ({ ...wire, inverter: 'inverted' in d && d.inverted ? d : undefined })))
    for (const wire of wires) fixed += line(wire.points, 'wire')
    for (const d of l.doors) {
      const q = new Quaternion(...(d.rotation ?? [0, 0, 0, 1]))
      fixed += line(
        [
          [-1, 0],
          [1, 0],
          [1, 1],
          [-1, 1],
          [-1, 0],
        ].map(([x, y]) =>
          new Vector3((x * d.width) / 2, y * d.height, 0)
            .applyQuaternion(q)
            .add(new Vector3(...d.center))
            .toArray(),
        ),
        'door-outline',
      )
    }
    const notes = l.annotations
      .map(
        (a, i) =>
          a.paths.map((path) => line(path, 'annotation')).join('') +
          `<text class="note" x="${project(a.paths[0][0])[0] - 0.15}" y="${project(a.paths[0][0])[1] - 0.33}">${i + 1}</text>`,
      )
      .join('')
    const min = side ? 0 : Math.min(l.room.min[2], l.exitTrigger.min[2]),
      max = side ? h - l.room.min[1] : Math.max(depth, l.exitTrigger.max[2])
    const section = document.createElement('section')
    section.innerHTML = `<h3><span class="view-tag">${side ? 'B' : 'A'}</span>${side ? 'Side elevation' : 'Top-down floor plan'}<small>${side ? 'X / Y' : 'X / Z'} · METRES</small></h3><svg viewBox="${l.room.min[0] - 1} ${min - 1} ${Math.max(w, l.exitTrigger.max[0]) - l.room.min[0] + 2} ${max - min + 2}" role="img" aria-label="${side ? 'Elevation' : 'Floor plan'}">${fixed}<g class="notes">${notes}</g><g class="live"></g></svg>`
    grid.append(section)
    return (p: ChamberPhysics) => {
      const pos = p.player.translation()
      const [px, py] = project([pos.x, pos.y, pos.z])
      let live = `<circle class="player" cx="${px}" cy="${py}" r=".22"/>`
      for (const segment of p.bridges.segments)
        live += line([segment.start.toArray(),segment.end.toArray()],'bridge-span')
      for (const s of p.funnels.segments) {
        const color = s.reversed ? '#ff6824' : '#22d4ff'
        const [x,y] = project(s.start.toArray()), [endX,endY] = project(s.end.toArray())
        live += Math.hypot(endX-x,endY-y) < .001
          ? `<circle class="funnel" cx="${x}" cy="${y}" r="${s.emitter.radius}" style="fill:${color};opacity:.45"/>`
          : `<polyline class="funnel" style="fill:none;stroke:${color};stroke-width:${2*s.emitter.radius};opacity:.45" points="${x},${y} ${endX},${endY}"/>`
      }
      for (const segment of p.laserSegments)
        live += line([segment.start.toArray(), segment.end.toArray()], 'thermal-beam')
      for (const socket of l.receptacles ?? []) {
        const [x, y] = project(socket.center)
        live += `<circle class="socket ${p.buttons.get(socket.id) ? 'powered' : ''}" cx="${x}" cy="${y}" r="${socket.radius}"/>`
      }
      for (const relay of l.relays ?? []) {
        const [x,y] = project(relay.center), r = relay.radius, height = relay.height ?? 1
        const css = 'socket' + (p.buttons.get(relay.id) ? ' powered' : '')
        live += '<g><title>Inline laser relay · ' + relay.id + '</title>' + (side
          ? rect(x-r, y-height, 2*r, height, css)
          : `<polygon class="${css}" points="${x-r},${y} ${x},${y-r} ${x+r},${y} ${x},${y+r}"/>`) + '</g>'
      }
      for (const pedestal of l.pedestals ?? []) {
        const [x,y] = project(pedestal.center)
        const seconds = Math.ceil(p.pedestalTimers.get(pedestal.id) ?? 0)
        const label = pedestal.duration === undefined ? 'Polarity switch · ' + pedestal.id : 'Timed switch · ' + seconds + ' s'
        live += '<g><title>' + label + '</title>' +
          rect(x-.25,y-.25,.5,.5,'socket' + (p.buttons.get(pedestal.id) ? ' powered' : '')) + '</g>'
      }
      for (const door of l.doors) {
        const rotation = new Quaternion(...(door.rotation ?? [0, 0, 0, 1]))
        for (const index of [0, 1]) {
          const center = leafPosition(door, index, p.doors.get(door.id) ?? 0)
          live += line(
            [
              [-1, -1],
              [1, -1],
              [1, 1],
              [-1, 1],
              [-1, -1],
            ].map(([x, y]) =>
              new Vector3((x * door.width) / 4, (y * door.height) / 2, 0)
                .applyQuaternion(rotation)
                .add(center)
                .toArray(),
            ),
            'leaf',
          )
        }
      }
      for (const wire of wires) {
        if (p.buttons.get(wire.buttonId)) live += line(wire.points, 'wire active')
        const end = wire.points.at(-1)
        if (wire.inverter && end) {
          const [x, y] = project(end)
          const powered = circuitPowered(wire.inverter, p.buttons)
          live += `<circle class="socket${powered ? ' powered' : ''}" cx="${x}" cy="${y}" r=".15"><title>Inverter · output ${powered ? 'on' : 'off'}</title></circle>`
        }
      }
      for (const c of p.cubes) {
        const at = c.body.translation(),
          [x, y] = project([at.x, at.y, at.z]),
          s = c.spec.size
        live += rect(x - s / 2, y - s / 2, s, s, 'crate')
      }
      for (const key of ['blue', 'red'] as const) {
        const g = p.gates[key]
        if (!g) continue
        const basis = panelFrame(g.panel).setPosition(g.center)
        live += line(
          Array.from({ length: 33 }, (_, i) => {
            const angle = (i * Math.PI) / 16
            return new Vector3(RX * Math.cos(angle), RY * Math.sin(angle), 0).applyMatrix4(basis).toArray()
          }),
          key,
        )
      }
      section.querySelector('.live')!.innerHTML = live
    }
  })
  const notes = document.createElement('ol')
  notes.className = 'note-key'
  notes.innerHTML = l.annotations.map((a) => `<li>${a.label}</li>`).join('')
  grid.after(notes)
  toggle.onchange = () => {
    host.classList.toggle('hide-notes', !toggle.checked)
  }
  return (physics: ChamberPhysics) => charts.forEach((draw) => draw(physics))
}
