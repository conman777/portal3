import { chamber01 } from './chamber01.ts'
import { chamber02 } from './chamber02.ts'
import { chamber03 } from './chamber03.ts'
import { chamber04 } from './chamber04.ts'
import { chamber05 } from './chamber05.ts'
import { chamber06 } from './chamber06.ts'
import { chamber07 } from './chamber07.ts'
import { chamber08 } from './chamber08.ts'
import { chamber09 } from './chamber09.ts'
import { chamber10 } from './chamber10.ts'
import { chamber11 } from './chamber11.ts'
import type { Chamber } from './schema'

export const chambers: Chamber[] = [chamber01, chamber02, chamber03, chamber04, chamber05, chamber06, chamber07, chamber08, chamber09, chamber10, chamber11]

export function nextChamber(level: Chamber) {
  return chambers[chambers.indexOf(level) + 1]
}

export function chamberShortcut(level: Chamber, code: string) {
  if (code === 'BracketLeft' || code === 'BracketRight') {
    const offset = code === 'BracketLeft' ? -1 : 1
    return chambers[(chambers.indexOf(level) + offset + chambers.length) % chambers.length]
  }
  if (code === 'Digit0') return chambers[9]
  if (/^Digit[1-9]$/.test(code)) return chambers[Number(code.slice(-1)) - 1]
}
