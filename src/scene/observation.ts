import type { Chamber } from '../levels/schema'

// Shared by Cycles and the runtime fittings, steam, and window shaft.
export function observationBay(level: Chamber) {
  const wall = level.walls.find(w => w.id === (level.observationWall ?? 'north-east'))!
  const heights: Record<string,number> = { chamber01:3.65, chamber02:8.1, chamber07:9 }
  // Keep the optical brake panel on solid masonry beside the atrium window.
  if (level.id === 'chamber14') return { x: 18, y: 7.5, width: 8 }
  // Keep the Sector B windows above the working decks and clear of the partition mullions.
  if (level.id === 'chamber18') return { x: 9, y: 6.8, width: 8 }
  if (level.id === 'chamber19') return { x: 19, y: 11.3, width: 10 }
  if (level.id === 'chamber20') return { x: 17, y: 8.2, width: 10 }
  if (level.id === 'chamber21') return { x: 20, y: 10.8, width: 10 }
  // Dead Drop's dividing bulkhead meets the window wall at x=11.6.
  const split = level.id === 'chamber09'
  return {
    x: split ? 7.8 : wall.center[0],
    y: heights[level.id] ?? 4.95,
    width: split ? 5.8 : wall.size[0]*.49,
  }
}
