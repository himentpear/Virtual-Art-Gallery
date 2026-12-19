import { defineLevel } from './click/levels/levelApi'
import { solveBFS } from './click/solver/BFSSolver'
import { replayActions } from './click/core/Simulator'
import type { Action, Direction, Level, MechanismConfig } from './click/core/types'
import { GENERATOR_VERSION, type Plant } from './fieldTypes'

export interface Edge {
  parent: number
  child: number
  action: Action
  depth: number
}


// V1 seeds are replayable without clocks, locale, frame rate or server-side randomness.
function legacyLevel(seed: number) {
  let s = seed >>> 0
  const rand = (n: number) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return Math.floor(s / 4294967296 * n)
  }
  const turn = rand(4)
  const flip = rand(2)
  const pos = (x: number, y: number) => {
    if (flip) y = 5 - y
    for (let i = 0; i < turn; i++) [x, y] = [5 - y, x]
    return { x, y }
  }
  // Two separate L-shaped tracks give a constructive solution even before search.
  // Nearer robot may need to wait against a wall while the other one advances.
  const blocked = new Set<number>()
  const robots = ['alpha', 'beta'].map((appearanceId, i) => {
    const row = i * 3
    const a = rand(2)
    const b = 3 + rand(3)
    const c = row + 1 + rand(2)
    for (let x = a; x <= b; x++) blocked.add(row * 6 + x)
    for (let y = row; y <= c; y++) blocked.add(y * 6 + b)
    if (b < 5) blocked.add(row * 6 + b + 1)
    const goal = pos(b, c)
    return { id: String(i), ...pos(a, row), dir: ((turn + 1) % 4) as Direction,
      goalX: goal.x, goalY: goal.y, appearanceId, stop: b < 5 ? pos(b + 1, row) : null }
  })
  const grid = Array.from({ length: 6 }, () => Array<string>(6).fill('.'))
  for (const r of robots) if (r.stop) grid[r.stop.y][r.stop.x] = '#'
  for (let i = 0; i < 36; i++) {
    if (blocked.has(i) || rand(100) > 23) continue
    const { x, y } = pos(i % 6, Math.floor(i / 6))
    grid[y][x] = '#'
  }
  return defineLevel({
    id: 'field-v1-' + seed, title: '风中的种子', rows: grid.map(r => r.join('')), robots,
  }, { autoSolve: false })
}

// Each room occupies a three-cell band. One robot operates the switch,
// the other must cross its gate. The divider prevents bypassing either device.
function mechanismLevel(seed: number): Level {
  let s = seed >>> 0
  const rand = (n: number) => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t)
    return Math.floor(((t ^ (t >>> 14)) >>> 0) / 4294967296 * n)
  }
  const variant = rand(4)
  const toggle = variant === 1
  const double = variant === 2
  const relay = variant === 3
  const fillFirst = toggle || relay
  const transpose = rand(2)
  const first = rand(2)
  const grid = Array.from({length:7}, () => Array<string>(7).fill('#'))
  const mechanisms: MechanismConfig[] = []
  const robots = []
  const boxes = []
  const targets = double || relay ? ['gate'] : ['gate','linked']
  for (const side of [0,1]) {
    const control = side === 0
    const flipX = rand(2), flipY = rand(2)
    const pos = (u:number, v:number) => {
      const x = flipX ? 6-u : u
      const y = (side ^ first)*4 + (flipY ? 2-v : v)
      grid[transpose ? x : y][transpose ? y : x] = '.'
      return transpose ? {x:y,y:x} : {x,y}
    }
    const start = rand(2)
    const bend = control && !fillFirst ? 3+rand(3) : 4+rand(3)
    // Vary the final leg between a dogleg and a switchback.
    const end = bend < 6 && rand(2) ? bend+1+rand(6-bend) : rand(bend-1)
    const path = []
    for (let x=start; x<=bend; x++) path.push(pos(x,0))
    path.push(pos(bend,1),pos(bend,2))
    for (let x=bend; x!==end;) {
      x += Math.sign(end-bend)
      path.push(pos(x,2))
    }
    const goal = path.at(-1)!
    robots.push({id:String(side), ...path[0], dir:rand(4) as Direction,
      goalX:goal.x, goalY:goal.y, appearanceId:control?'alpha':'beta'})
    if (control) {
      // Hold: park the crate in a blind pocket. Toggle: sacrifice it on spikes
      // before stepping on the switch. The side spike punishes an early turn.
      const button = fillFirst ? bend : bend+1
      const target = fillFirst ? start+2+rand(bend-start-2) : button
      boxes.push(pos(start+1+rand(target-start-1),0))
      if (fillFirst) mechanisms.push({id:'pit',type:'spike_trap',...pos(target,0)})
      mechanisms.push({id:'button',type:'pressure_plate',...pos(button,0),
        mode:toggle?'toggle':'hold',targetGateIds:targets})
      mechanisms.push({id:'thorns',type:'spike_trap',...pos(start+rand(bend-start),1)})
    } else {
      const length = bend-start
      if (relay) {
        // The robot itself must hold the button. The gate stays open while
        // occupied, so both robots can move off their waiting cells together.
        mechanisms.push({id:'gate',type:'gate',...path[1]})
      } else if (double) {
        // The second crate must fill a pit on a straight section. The gate
        // can be either before the push or around the next corner.
        const beyond = rand(2)
        const pit = 3+rand(length-2)
        const box = 2+rand(pit-2)
        boxes.push(path[box])
        mechanisms.push({id:'pit',type:'spike_trap',...path[pit]})
        const gate = beyond ? length+1+rand(path.length-length-2) : 1+rand(box-1)
        mechanisms.push({id:'gate',type:'gate',...path[gate]})
      } else {
        const gate = 1+rand(length)
        const spike = gate+1+rand(path.length-gate-2)
        mechanisms.push({id:'gate',type:'gate',...path[gate]},
          {id:'linked',type:'spike_trap',...path[spike]})
      }
    }
  }
  return defineLevel({
    id:'field-v2-'+seed, title:['压住春天','踏过荆棘','双箱接力','轮流守门'][variant],
    hintText:[
      '推箱压住圆钮，开门并收起门后尖刺',
      '用箱子填刺坑，再踩圆钮切换闸门',
      '一箱压住圆钮开门，另一箱填刺坑',
      '推箱填坑，红机踩钮时让绿机进门',
    ][variant],
    rows:grid.map(row=>row.join('')), robots, boxes, mechanisms,
  }, {autoSolve:false})
}

export function grow(seed: number, version: 1|2 = GENERATOR_VERSION) {
  const level = version === 1 ? legacyLevel(seed) : mechanismLevel(seed)
  const edges: Edge[] = []
  const result = solveBFS(level, {
    maxTimeMs: Infinity, maxStates: 12000, maxDepth: 64, countAllShortest: false,
    onEdge: (parent, child, action, depth) => edges.push({ parent, child, action, depth }),
  })
  if (result.status !== 'solved') throw Error('种子校验失败')
  const steps = result.solution.length
  level.metadata.optimalSteps = steps
  level.metadata.starThresholds = [steps, steps+2, steps+5]
  level.metadata.difficulty = steps >= 20 ? 5 : steps >= 14 ? 4 : steps >= 9 ? 3 : 2
  level.metadata.difficultyLabel = steps >= 20 ? 'MASTER' : steps >= 14 ? 'HARD' : steps >= 9 ? 'TRICKY' : 'NORMAL'
  return { level, edges, solution: result.solution }
}
export type Growth = ReturnType<typeof grow>

// Share the same verified search between the tree, archive and projection.
const cache = new Map<string,Growth>()
export function growthFor({seed,version=1}: Pick<Plant,'seed'|'version'>): Growth {
  const key = version+'-'+seed
  let growth = cache.get(key)
  if (!growth) {
    growth = grow(seed,version)
    if (cache.size >= 36) cache.delete(cache.keys().next().value!)
    cache.set(key,growth)
  }
  return growth
}

// Accept any shortest solution, including paths different from the BFS example.
export function isOptimalRun(plant: Pick<Plant,'seed'|'version'>, moves:string) {
  if (!/^[FLR]{1,64}$/.test(moves)) return false
  const {level,solution} = growthFor(plant)
  if (moves.length !== solution.length) return false
  const replay = replayActions(level,level.initialState,[...moves] as Action[])
  return replay.valid && replay.won
}
