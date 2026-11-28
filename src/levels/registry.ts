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
import { chamber12 } from './chamber12.ts'
import { chamber13 } from './chamber13.ts'
import { chamber14 } from './chamber14.ts'
import { chamber15 } from './chamber15.ts'
import { chamber16 } from './chamber16.ts'
import { chamber17 } from './chamber17.ts'
import { chamber18 } from './chamber18.ts'
import { chamber19 } from './chamber19.ts'
import { chamber20 } from './chamber20.ts'
import { chamber21 } from './chamber21.ts'
import { chamber22 } from './chamber22.ts'
import { chamber23 } from './chamber23.ts'
import { chamber24 } from './chamber24.ts'
import { chamber25 } from './chamber25.ts'
import { chamber26 } from './chamber26.ts'
import { chamber27 } from './chamber27.ts'
import { chamber28 } from './chamber28.ts'
import { chamber29 } from './chamber29.ts'
import { chamber30 } from './chamber30.ts'
import { chamber31 } from './chamber31.ts'
import type { Chamber } from './schema'

export const chambers: Chamber[] = [chamber01, chamber02, chamber03, chamber04, chamber05, chamber06, chamber07, chamber08, chamber09, chamber10, chamber11, chamber12, chamber13, chamber14, chamber15, chamber16, chamber17, chamber18, chamber19, chamber20, chamber21, chamber22, chamber23, chamber24, chamber25, chamber26, chamber27, chamber28, chamber29, chamber30, chamber31]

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
