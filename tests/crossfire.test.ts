import R from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest'
import { chamber06 as level } from '../src/levels/chamber06'
import { ChamberPhysics, STEP } from '../src/physics/chamber'

const v = (x=0,y=0,z=0) => new Vector3(x,y,z)
const north = v(0,0,-1), south = v(0,0,1)
let sim: ChamberPhysics
beforeAll(async () => { await R.init() })
beforeEach(() => { sim = new ChamberPhysics(level) })
afterEach(() => sim.world.free())
function tick(move = v(), look = south, jump = false) {
  sim.step({move,look,jump})
  expect(sim.laserFatality).toBe(false)
}
function settle(look = south, time = 1) {
  for (let i=0; i<Math.round(time/STEP); i++) tick(v(), look)
}
function walk(x: number, z: number, look = south) {
  for (let i=0; i<1200; i++) {
    const p = sim.player.translation(), d = v(x-p.x,0,z-p.z)
    if (d.length()<.055) { settle(look,.22); return }
    tick(d.multiplyScalar(Math.max(1.8, Math.min(3.8,d.length()*7))/d.length()),look)
  }
  throw Error('Blocked walking to '+[x,z]+' at '+JSON.stringify(sim.player.translation()))
}
function shot(key: 'blue'|'red', id: string, jitter = 0) {
  const panel = level.panels.find(p=>p.id===id)!
  const target = v(...panel.origin)
    .addScaledVector(v(...panel.up), jitter)
    .addScaledVector(v(...panel.right), -jitter)
  expect(sim.shoot(key,target.sub(sim.eye()).normalize()), id+' hit '+sim.shotPoint.toArray()).toBe(true)
  expect(sim.gates[key]?.panel.id).toBe(id)
}
function grab(index: number) {
  sim.interact(v().copy(sim.cubes[index].body.translation()).sub(sim.eye()).normalize())
  expect(sim.heldCube?.spec.id).toBe(level.cubes[index].id)
}
function drop(look = south) {
  settle(look,.75)
  sim.interact(look)
  settle()
}
it.each([0, -.4, .4])('solves Crossfire through the vault and dual lock with %s m aim jitter', (jitter) => {
  settle()
  walk(6,1.15)
  shot('blue','P_BRIDGE_SRC',jitter)
  walk(5.5,1.3)
  grab(0)
  walk(5.5,.5)
  walk(3.55,.55)
  walk(3.55,9.8)
  shot('red','P_HIGH_SHELF',-jitter)
  expect(sim.bridges.segments).toHaveLength(2)
  walk(3.55,11.05)
  walk(5.8,12.95)
  walk(5.8,13.26,north)
  drop(north)
  expect(sim.buttons.get('R_FIZZ'),JSON.stringify(sim.cubes[0].body.translation())).toBe(true)
  expect(sim.doors.get('vault')).toBe(1)
  walk(7.4,13)
  walk(7.4,4)
  walk(22.45,4)
  grab(1)
  walk(22.45,5.6)
  walk(20.3,4)
  walk(7,4)
  walk(7,4.77)
  drop()
  expect(sim.buttons.get('B_WEST')).toBe(true)
  walk(5.6,3.8)
  walk(5.6,.5)
  walk(3.55,.55)
  walk(3.55,11.1)
  walk(4.9,12.9)
  grab(0)
  walk(8.5,13)
  walk(8.5,4)
  expect(sim.buttons.get('R_FIZZ')).toBe(false)
  expect(sim.fieldActive(level.fizzlers[0])).toBe(false)
  walk(17,4)
  drop()
  walk(7.6,4)
  shot('blue','P_LASER_CATCH',jitter)
  shot('red','P_EAST_LASER',-jitter)
  walk(17,4)
  grab(0)
  walk(18.5,4.29)
  drop()
  expect(sim.buttons.get('R_EAST'),JSON.stringify(sim.cubes[0].body.translation())).toBe(true)
  expect(sim.buttons.get('R_EXIT')).toBe(true)
  expect(sim.doors.get('exit')).toBe(1)
  walk(20.5,4.2)
  walk(21.2,10.8)
  walk(26,10.8)
  expect(sim.complete).toBe(true)
})

function configure(overrides: Partial<typeof level>) {
  sim.world.free()
  sim = new ChamberPhysics({...level,...overrides})
}

it('blocks a running jump over the trench and recycles the subject at the waterline', () => {
  sim.player.setTranslation(v(6,.91,8),true)
  const east = v(5.1,0,0)
  settle()
  for (let i=0; i<200 && sim.player.translation().x < 9.27; i++) tick(east)
  expect(sim.player.translation().x).toBeGreaterThanOrEqual(9.27)
  tick(east,south,true)
  let furthest = 0, reset = false
  for (let i=0; i<200 && !reset; i++) {
    tick(east)
    reset = sim.playerReset
    furthest = Math.max(furthest,sim.player.translation().x)
  }
  expect(furthest).toBeLessThan(15.3)
  expect(reset).toBe(true)
})

it('wipes both portals and a carried prism when crossing the live field', () => {
  settle()
  walk(6,1.15)
  shot('blue','P_BRIDGE_SRC')
  walk(5.5,1.3)
  grab(0)
  walk(7,4)
  walk(15.9,4,v(1,0,0))
  expect(sim.held).toBe(false)
  expect(sim.cubes[0].body.translation().x).toBeCloseTo(level.cubes[0].spawn[0])
  expect(sim.gates.blue).toBeNull()
})

it('locks the cube inside its vault even with the west plate occupied', () => {
  sim.player.setTranslation(v(22.5,.91,4.2),true)
  sim.cubes[0].body.setTranslation(v(7,.57,6.5),true)
  settle()
  expect(sim.buttons.get('B_WEST')).toBe(true)
  expect(sim.fieldActive(level.fizzlers[0])).toBe(false)
  expect(sim.doors.get('vault')).toBe(0)
  for (let i=0;i<120;i++) tick(v(0,0,-4))
  expect(sim.player.translation().z).toBeGreaterThan(3.22)
  sim.interact(v().copy(sim.cubes[1].body.translation()).sub(sim.eye()).normalize())
  expect(sim.held).toBe(false)
})

it('requires all listed sources when the grill uses all mode', () => {
  const grill = {...level.fizzlers[0], disableMode: 'all' as const}
  for (const [a,b,active] of [[false,false,true],[false,true,true],[true,false,true],[true,true,false]]) {
    sim.buttons.set('R_FIZZ',a)
    sim.buttons.set('B_WEST',b)
    expect(sim.fieldActive(grill)).toBe(active)
    expect(sim.fieldActive(level.fizzlers[0])).toBe(!(a||b))
  }
})

it('keeps both end circuits dark with only the west-to-east portal beam', () => {
  sim.cubes[1].body.setTranslation(v(7,.58,6.5),true)
  settle()
  walk(7.6,4)
  shot('blue','P_LASER_CATCH')
  shot('red','P_EAST_LASER')
  settle()
  expect(sim.laserSegments).toHaveLength(2)
  expect(sim.laserSegments[1].start.y).toBeCloseTo(.62,2)
  expect(sim.laserSegments[1].end.x).toBeCloseTo(0)
  expect(sim.buttons.get('R_EAST')).toBe(false)
  expect(sim.buttons.get('R_EXIT')).toBe(false)
  expect(sim.doors.get('exit')).toBe(0)
})

it.each([
  { origin: [17,.45,9.7], direction: [1,0,0], relay: true, socket: false },
  { origin: [18.5,.45,11], direction: [0,0,1], relay: false, socket: true },
])('holds the exit shut with relay=$relay and receptacle=$socket', ({origin,direction,relay,socket}) => {
  configure({lasers: [{id:'test',origin:v(...origin).toArray(),direction:v(...direction).toArray()}]})
  settle()
  expect(sim.buttons.get('R_EAST')).toBe(relay)
  expect(sim.buttons.get('R_EXIT')).toBe(socket)
  expect(sim.doors.get('exit')).toBe(0)
})

it('passes one uninterrupted beam through glass, bridge and inline relay into its socket', () => {
  configure({
    lasers: [{ id:'beam', origin:[1.59,1.45,4.1], direction:[0,0,-1] }],
    glass: [{id:'optics',center:[1.59,1.45,2.3],size:[2,2,.1]}],
    relays: [{id:'relay',center:[1.59,1,1],radius:.2,height:.9}],
    receptacles: [{id:'socket',center:[1.59,1.45,.15],normal:[0,0,1],radius:.3}],
  })
  settle()
  expect(sim.bridges.segments).toHaveLength(1)
  expect(sim.laserSegments).toHaveLength(1)
  expect(sim.laserSegments[0].end.z).toBeCloseTo(.15)
  expect(sim.buttons.get('relay')).toBe(true)
  expect(sim.buttons.get('socket')).toBe(true)
  sim.cubes[1].body.setGravityScale(0,true)
  sim.cubes[1].body.setTranslation(v(1.59,1.45,2.8),true)
  tick()
  expect(sim.buttons.get('relay')).toBe(false)
  expect(sim.buttons.get('socket')).toBe(false)
})

it('times a pedestal press, accepts a re-press, and drops a supported cube when projection stops', () => {
  const pedestal = {id:'timer',center: [7.8,0,3.2] as [number,number,number],duration: 2.5}
  configure({pedestals:[pedestal], bridges: [{...level.bridges![0],requiredButtons:['timer']}]})
  settle()
  const aim = v(7.8,.9,3.2).sub(sim.eye()).normalize()
  expect(sim.interact(aim.clone().negate())).toBeUndefined()
  expect(sim.bridges.segments).toHaveLength(0)
  expect(sim.interact(aim)).toBe('timer')
  tick()
  expect(sim.bridges.segments).toHaveLength(1)
  sim.cubes[1].body.setTranslation(v(1.6,2,2),true)
  settle()
  expect(sim.cubes[1].body.translation().y).toBeCloseTo(1.45+.06+.425,1)
  expect(sim.pedestalTimers.get('timer')).toBeCloseTo(1.5,1)
  expect(sim.interact(aim)).toBe('timer')
  let ticks = 0
  for (let i=0; i<300; i++) {
    tick()
    ticks += sim.pedestalTicks.length
    if (i<299) expect(sim.buttons.get('timer')).toBe(true)
  }
  expect(ticks).toBe(2)
  expect(sim.pedestalTimers.get('timer')).toBe(0)
  expect(sim.buttons.get('timer')).toBe(false)
  expect(sim.bridges.segments).toHaveLength(0)
  settle()
  expect(sim.cubes[1].body.translation().y).toBeCloseTo(.425,1)
})

it('blocks a previously established east portal beam if the ballast leaves the west plate', () => {
  sim.cubes[1].body.setTranslation(v(7,.58,6.5),true)
  settle()
  walk(7.6,4)
  shot('blue','P_LASER_CATCH')
  shot('red','P_EAST_LASER')
  sim.cubes[0].body.setTranslation(v(18.5,.43,6),true)
  settle()
  expect(sim.doors.get('exit')).toBe(1)
  sim.cubes[1].body.setTranslation(v(7,.45,8.2),true)
  settle()
  expect(sim.doors.get('receiver-cover')).toBe(0)
  expect(sim.buttons.get('R_EAST')).toBe(false)
  expect(sim.doors.get('exit')).toBe(0)
})

it('requires clear sight and proximity to operate the timed pedestal', () => {
  const p = {id:'timer',center:[22.5,0,2.45] as [number,number,number],duration:3}
  configure({pedestals:[p]})
  const aim = () => v(22.5,.9,2.45).sub(sim.eye()).normalize()
  sim.player.setTranslation(v(22.5,.91,4),true)
  settle()
  expect(sim.interact(aim())).toBeUndefined()
  sim.player.setTranslation(v(18,.91,2.45),true)
  settle()
  expect(sim.interact(aim())).toBeUndefined()
  expect(sim.buttons.get('timer')).toBe(false)
})

it('opens an OR shutter with either source and powers an AND bridge only with both', () => {
  configure({
    relays: [{id:'a',center:[4,0,2],height:1,radius:.25},{id:'b',center:[4,0,7],height:1,radius:.25}],
    lasers: [{id:'first',origin:[4,.5,.2],direction:[0,0,1]}],
    doors: [{...level.doors[0],requiredButtons:['a','b'],orButtons:true}],
    bridges: [{...level.bridges![0],requiredButtons:['a','b']}],
    walls: level.walls.filter(w => w.id !== 'incline'),
  })
  settle()
  expect(sim.bridges.segments).toHaveLength(1)
  sim.cubes[1].body.setTranslation(v(4,.43,5.5),true)
  settle()
  expect(sim.buttons.get('a')).toBe(true)
  expect(sim.buttons.get('b')).toBe(false)
  expect(sim.doors.get('exit')).toBe(1)
  expect(sim.bridges.segments).toHaveLength(0)
})

it('recycles a prism dropped into the coolant to its west deck spawn', () => {
  sim.cubes[0].body.setTranslation(v(11, 1, 8), true)
  settle()
  expect(v().copy(sim.cubes[0].body.translation()).distanceTo(v(...level.cubes[0].spawn))).toBeLessThan(.04)
})

it('live-steers the held prism into the grill socket while crossing the overhead beam', () => {
  settle()
  walk(6,1.15)
  shot('blue','P_BRIDGE_SRC')
  walk(5.5,1.3)
  grab(0)
  walk(5.5,.5)
  walk(3.55,.55)
  walk(3.55,9.8)
  shot('red','P_HIGH_SHELF')
  walk(3.55,11.05)
  walk(5.8,13.25,north)
  const socket = v(...level.receptacles![0].center)
  for (const offset of [1.4, 0, -1.4, 0]) {
    for (let i=0; i<100; i++) {
      const look = socket.clone().addScaledVector(v(1,0,0), offset).sub(sim.eye()).normalize()
      sim.step({ move:v(), jump:false, crouch:true, look })
    }
    expect(sim.held).toBe(true)
    expect(sim.laserSegments).toHaveLength(2)
    expect(sim.buttons.get('R_FIZZ')).toBe(offset === 0)
    const target = socket.clone().addScaledVector(v(1,0,0), offset)
    const {start, end} = sim.laserSegments[1]
    const atSocket = start.clone().lerp(end, (target.z - start.z) / (end.z - start.z))
    expect(atSocket.distanceTo(target)).toBeLessThan(.025)
  }
})

it('lets a held prism intercept an incoming beam behind its carrier', () => {
  const socket = v(7.6, 1.25, 7)
  configure({
    lasers: [{id:'thermal', origin:[7,1.1,.3], direction:[0,0,1]}],
    receptacles: [{id:'socket', center:socket.toArray(), normal:[0,0,-1], radius:.3}],
  })
  sim.player.setTranslation(v(7,.91,2), true)
  sim.cubes[0].body.setTranslation(v(7,.44,3.5), true)
  settle()
  expect(sim.laserBurn).toBeGreaterThan(0)
  grab(0)
  const aim = socket.clone().sub(sim.eye()).normalize()
  settle(aim,1)
  expect(sim.held).toBe(true)
  expect(sim.buttons.get('socket')).toBe(true)
  expect(sim.laserBurn).toBe(0)
  const raised = v(0,.65,1).normalize()
  settle(raised, .5)
  expect(sim.laserSegments).toHaveLength(2)
  const reflected = sim.laserSegments[1]
  expect(reflected.end.clone().sub(reflected.start).normalize().y).toBeGreaterThan(.45)
  settle(v(1,0,0), .5)
  expect(sim.buttons.get('socket')).toBe(false)
  expect(sim.laserBurn).toBeGreaterThan(0)
})
