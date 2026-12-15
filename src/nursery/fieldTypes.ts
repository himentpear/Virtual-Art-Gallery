export interface Ticket { seed: number; name: string; issued: number }
export const GENERATOR_VERSION = 2
export interface Plant extends Ticket { x: number; y: number; planted: number; version?: 1|2 }
export interface Meadow {
  credits: number
  ticket: Ticket | null
  trees: Plant[]
  stubs: Plant[]
  total: number
}
export const PRICE = 10
export const BOOTH = 880
// World-space floor anchors shared by the gallery, field artwork and walkable area.
export const ROAD_TOP = 272
export const GRASS_EDGE = ROAD_TOP + 60
export const PATH_Y = (ROAD_TOP + GRASS_EDGE) / 2
export const WALK_BOTTOM = GRASS_EDGE + 12
export const BOOTH_WIDTH = 104
export const FIELD_PAD = 16
export const FIELD_TRANSITION_START = 680
export const FIELD_LEFT = 804
export const FIELD_RIGHT = 1276
export const FIELD_EXIT_END = 1390
export const inField = (x: number) => x >= FIELD_LEFT && x <= FIELD_RIGHT
export function groundLimit(x:number) {
  // Blend back into the gallery's eight-pixel wall clearance at either exit.
  const outside=Math.max(0,FIELD_LEFT-x,x-FIELD_RIGHT)
  return ROAD_TOP + Math.min(8,outside/4)
}
export const atBooth = (x: number) => Math.abs(Math.round(x) - BOOTH) <= BOOTH_WIDTH/2
export const canPlant = (x:number,y:number) =>
  inField(x) && !atBooth(x) && y >= ROAD_TOP && y <= WALK_BOTTOM
export const PAGE_SIZE = 12
