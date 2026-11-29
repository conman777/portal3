/**
 * FOLDLINE Institute mark: a square creased along its diagonal into two planes.
 * The outlined front plane and the solid folded-back plane straddle a central
 * crease node. Filled shapes only (drawn with the even-odd rule) so it renders
 * through `fill` in CSS and on canvas. 40 × 40 design box.
 */
export const FOLDLINE_MARK_PATH =
  'M4 4H28L4 28Z M7.5 7.5V19.5L19.5 7.5Z M36 12V36H12Z M20 16L24 20 20 24 16 20Z'

export const foldlineMark =
  `<svg class="logo" viewBox="0 0 40 40" aria-hidden="true"><path fill-rule="evenodd" d="${FOLDLINE_MARK_PATH}"/></svg>`

/** The same mark as convex filled polygons (the outlined plane split into three trapezoids). */
export const FOLDLINE_MARK_POLYGONS: number[][][] = [
  [[4, 4], [28, 4], [19.5, 7.5], [7.5, 7.5]],
  [[28, 4], [4, 28], [7.5, 19.5], [19.5, 7.5]],
  [[4, 28], [4, 4], [7.5, 7.5], [7.5, 19.5]],
  [[36, 12], [36, 36], [12, 36]],
  [[20, 16], [24, 20], [20, 24], [16, 20]],
]
