import { pack } from './pack.mjs'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'

import { join } from 'node:path'
import { observationBay } from '../../src/scene/observation.ts'
import { chambers } from '../../src/levels/registry.ts'

const args = process.argv.slice(2)
const flag = args.indexOf('--chamber')
const id = flag < 0 ? undefined : args.splice(flag, 2)[1]
const selected = chambers.filter((level) => flag < 0 || level.id === id)
if (!selected.length) throw new Error('Unknown chamber: ' + id)
if (args.some((group) => !['heroes', 'avatar', 'shell', 'faith-plate', 'probes', 'materials', 'advanced', 'fixtures', 'fizzler-pylon', 'funnel-emitter'].includes(group))) throw new Error('Unknown bake group')
const dir = mkdtempSync(join('node_modules', '.glass-vault-'))
try {
  for (const [index, chamber] of selected.entries()) {
    const groups = index === 0 ? args : args.length ? args.filter((g) => g === 'shell' || g === 'probes') : ['shell', 'probes']
    if (index && !groups.length) continue
    const layout = join(dir, 'layout.json')
    writeFileSync(layout, JSON.stringify({...chamber, observationBay: observationBay(chamber)}))
    const run = spawnSync(
      process.env.BLENDER || '/Applications/Blender.app/Contents/MacOS/Blender',
      [
        '-b',
        '--factory-startup',
        '--python-exit-code',
        '1',
        '-P',
        'scripts/blender/bake.py',
        '--',
        layout,
        ...groups,
      ],
      { stdio: 'inherit' },
    )
    if (run.error) throw run.error
    process.exitCode = run.status ?? 1
    if (run.status !== 0) break
    await pack(groups, dir, chamber.id)
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
