import type { Chamber } from '../levels/schema'

// Shared by Cycles and the runtime fittings, steam, and window shaft.
export function observationBay(level: Chamber) {
  const wall = level.walls.find(w => w.id === (level.observationWall ?? 'north-east'))!
  const heights: Record<string,number> = { chamber01:3.65, chamber02:8.1, chamber07:9 }
  // Dead Drop's dividing bulkhead meets the window wall at x=11.6.
  const split = level.id === 'chamber09'
  return {
    x: split ? 7.8 : wall.center[0],
    y: heights[level.id] ?? 4.95,
    width: split ? 5.8 : wall.size[0]*.49,
  }
}
