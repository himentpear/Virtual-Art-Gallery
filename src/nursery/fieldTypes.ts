export interface Ticket { seed: number; name: string; issued: number }
export const GENERATOR_VERSION = 2
export interface Plant extends Ticket { x: number; y: number; planted: number; version?: 1|2 }
export interface CreditEntry { name: string; credits: number }
export interface Meadow {
  credits: number
  leaders: CreditEntry[]
  rank: number
  awarded?: number
  ticket: Ticket | null
  trees: Plant[]
  stubs: Plant[]
  total: number
}
export const PRICE = 10
export const START_CREDITS = 100
export const OPTIMAL_REWARD = 10
export const CREDIT_BOARD = 1120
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
export const FIELD_RIGHT = 1830
export const FIELD_EXIT_END = 2110
export const TOWER = 1660
export const BELLS = [1420,1510] as const
export const LANTERN = 2400
// Reserve the approaches along the far shoulder only. The near lane is still soil.
export const atBoard = (x:number,y:number) => Math.abs(x-CREDIT_BOARD)<=74 && y<=PATH_Y+12
export const atTower = (x:number,y:number) => Math.abs(x-TOWER)<=55 && y<=PATH_Y+12
export const bellAt = (x:number,y:number) =>
  y<=PATH_Y+12 ? BELLS.findIndex(b=>Math.abs(x-b)<=30) : -1
export const inField = (x: number) => x >= FIELD_LEFT && x <= FIELD_RIGHT
export function groundLimit(x:number) {
  // Blend back into the gallery's eight-pixel wall clearance at either exit.
  const outside=Math.max(0,FIELD_LEFT-x,x-FIELD_RIGHT)
  return ROAD_TOP + Math.min(8,outside/4)
}
export const atBooth = (x: number) => Math.abs(Math.round(x) - BOOTH) <= BOOTH_WIDTH/2
export const canPlant = (x:number,y:number) =>
  inField(x) && !atBooth(x) && !atBoard(x,y) && !atTower(x,y) && bellAt(x,y)<0 && y >= ROAD_TOP && y <= WALK_BOTTOM
export const PAGE_SIZE = 12
