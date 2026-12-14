export interface Trunk {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

// Expand the trunk at ground level by the visitor's foot clearance. The
// branches and wind animation have no effect on the walkable area.
export function trunkAt(x: number, y: number, size: number): Trunk {
  const width = Math.round(6 + size * 6)
  const depth = Math.round(2 + size * 5)
  return { minX: x-width, maxX: x+width, minY: y-depth, maxY: y+depth }
}

// Sweep one axis at a time so diagonal motion slides along the trunk and even
// a dash cannot cross it. A tree planted or loaded underfoot may be exited
// freely: only crossings from outside into the footprint are blocked.
export function resolveTreeMotion(
  x: number, y: number, nextX: number, nextY: number, trunks: readonly Trunk[],
): [number, number] {
  for (const box of trunks) {
    if (y <= box.minY || y >= box.maxY) continue
    if (x <= box.minX && nextX > box.minX) nextX = box.minX
    if (x >= box.maxX && nextX < box.maxX) nextX = box.maxX
  }
  for (const box of trunks) {
    if (nextX <= box.minX || nextX >= box.maxX) continue
    if (y <= box.minY && nextY > box.minY) nextY = box.minY
    if (y >= box.maxY && nextY < box.maxY) nextY = box.maxY
  }
  return [nextX,nextY]
}
