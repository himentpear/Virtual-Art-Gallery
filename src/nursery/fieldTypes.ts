export interface Ticket { seed: number; name: string; issued: number }
export const GENERATOR_VERSION = 2
export interface TreeRecord { name: string; moves: number; at: number }
export interface RecordReceipt { seed:number; kind:'record'|'improved'|'tie'|'slower'; reward:number; best:TreeRecord }
export interface Plant extends Ticket { x: number; y: number; planted: number; version?: 1|2; best?: TreeRecord | null }
export interface Meadow {
  credits: number
  ticket: Ticket | null
  trees: Plant[]
  stubs: Plant[]
  total: number
  record?: RecordReceipt
}
export const PRICE = 10
export const BOOTH = 880
// World-space floor anchors shared by the gallery, field artwork and walkable area.
export const ROAD_TOP = 272
// Keep the feet on dirt, clear of the ditch, fence posts and the booth apron.
export const WALK_TOP = ROAD_TOP + 14
export const GRASS_EDGE = ROAD_TOP + 60
export const PATH_Y = (ROAD_TOP + GRASS_EDGE) / 2
export const WALK_BOTTOM = GRASS_EDGE + 12
export const BOOTH_WIDTH = 104
export const FIELD_PAD = 16
export const FIELD_TRANSITION_START = 680
export const FIELD_LEFT = 804
export const FIELD_RIGHT = 1830
export const FIELD_EXIT_END = 2110
// The windmill stands beside the far road shoulder, not in the main walking lane.
export const TOWER = 1480
export const TOWER_Y = WALK_TOP
export const TOWER_ENTRY_X = TOWER - 44
export const TOWER_ENTRY_HALF = 26
export const TOWER_ENTRY_DEPTH = 12
export const LANTERN = 2400
// An explicit ground-level entrance; crossing the middle of the road never enters.
export const atTower = (x:number,y:number) =>
  Math.abs(x-TOWER_ENTRY_X)<=TOWER_ENTRY_HALF && y>=TOWER_Y && y<=TOWER_Y+TOWER_ENTRY_DEPTH
export const inField = (x: number) => x >= FIELD_LEFT && x <= FIELD_RIGHT
export function groundLimit(x:number) {
  const outside=Math.max(0,FIELD_LEFT-x,x-FIELD_RIGHT)
  return WALK_TOP - Math.min(WALK_TOP-(ROAD_TOP+8),outside/4)
}
export const atBooth = (x: number) => Math.abs(Math.round(x) - BOOTH) <= BOOTH_WIDTH/2
export const canPlant = (x:number,y:number) =>
  inField(x) && !atBooth(x) && !atTower(x,y) && y >= WALK_TOP && y <= WALK_BOTTOM
export const PAGE_SIZE = 12
