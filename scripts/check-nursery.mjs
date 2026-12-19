import assert from 'node:assert/strict'
import { runnerImport } from 'vite'

const { ROAD_TOP, WALK_TOP, WALK_BOTTOM, BOOTH, FIELD_TRANSITION_START, FIELD_LEFT, FIELD_RIGHT, inField, groundLimit, atBooth, canPlant } =
  (await runnerImport('./src/nursery/fieldTypes.ts')).module
assert.ok(FIELD_TRANSITION_START >= 652, 'transition must clear Seed Hall & prologue doorway pier')
assert.equal(inField(546), false)
for (const x of [FIELD_LEFT, BOOTH, 989, FIELD_RIGHT]) {
  assert.equal(groundLimit(x), WALK_TOP)
  assert.ok(WALK_TOP > ROAD_TOP)
  assert.equal(canPlant(x, WALK_TOP), !atBooth(x))
  assert.equal(canPlant(x, WALK_TOP - 1), false)
  assert.equal(canPlant(x, WALK_BOTTOM + 1), false)
}
assert.equal(canPlant(BOOTH, ROAD_TOP), false)
assert.equal(canPlant(989, WALK_TOP), true)
assert.equal(groundLimit(1600), WALK_TOP)
assert.equal(groundLimit(FIELD_RIGHT+40), 280)
console.log('Verified road, planting and booth boundaries.')

const { trunkAt, resolveTreeMotion } = (await runnerImport('./src/nursery/treeCollision.ts')).module
const trunk = trunkAt(900, 305, .7)
const move = (x,y,nx,ny) => resolveTreeMotion(x,y,nx,ny,[trunk])
assert.deepEqual(move(860,305,940,305), [trunk.minX,305])
assert.deepEqual(move(940,305,860,305), [trunk.maxX,305])
assert.deepEqual(move(900,285,900,325), [900,trunk.minY])
assert.deepEqual(move(900,325,900,285), [900,trunk.maxY])
assert.deepEqual(move(trunk.minX,305,895,295), [trunk.minX,295])
assert.deepEqual(move(860,trunk.minY,940,trunk.minY), [940,trunk.minY])
assert.deepEqual(move(900,305,925,305), [925,305])
assert.deepEqual(resolveTreeMotion(860,305,940,305,[trunkAt(918,305,.8),trunk]), [trunk.minX,305])
console.log('Verified tree collision, sliding, high-speed movement and underfoot planting.')

const load = async path => (await runnerImport('./src/nursery/click/' + path + '.ts')).module
const { CAMPAIGN_LEVELS: levels } = await load('levels/campaignLevels')
const { solveBFS } = await load('solver/BFSSolver')
const { replayActions } = await load('core/Simulator')
const { encodeState } = await load('core/StateEncoder')

assert.equal(levels.length, 64)
assert.equal(new Set(levels.map(l => l.id)).size, levels.length)
const first = levels[0]
const loop = replayActions(first, first.initialState, ['L', 'R'])
assert.equal(encodeState(loop.states.at(-1)), encodeState(first.initialState))

const reasons = new Set()
for (const level of levels) {
  const result = solveBFS(level, {
    maxStates: 50000, maxTimeMs: 12000,
    onPrune(depth, reason) {
      assert.ok(depth > 0)
      reasons.add(reason)
    },
  })
  assert.equal(result.status, 'solved', level.id)
  assert.equal(result.depthHistogram.length, result.solution.length + 1, level.id)
  assert.ok(replayActions(level, level.initialState, result.solution).won, level.id)
  if (level.id === '01-01') assert.deepEqual(result.solution, ['F', 'F'])
  if (level.id === '03-08') assert.equal(result.solution.length, 21)
}
assert.deepEqual(reasons, new Set(['blocked', 'repeat', 'failed']))
console.log('Verified all ' + levels.length + ' campaign solutions and three pruning categories.')

const { grow, growthFor } = (await runnerImport('./src/nursery/seed.ts')).module
const { computeLevelFingerprint } = await load('levels/levelApi')
const boards = new Set(), variants = new Set()
const lengths = []
for (let i = 0; i < 512; i++) {
  const seed = 10000000 + (i * 15769817) % 90000000
  const old = growthFor({seed})
  assert.equal(old.level.width, 6)
  assert.ok(replayActions(old.level, old.level.initialState, old.solution).won)
  const { level, edges, solution } = grow(seed)
  const replay = replayActions(level, level.initialState, solution)
  assert.ok(replay.won, seed.toString())
  const events = replay.eventsPerStep.flat()
  for (const type of ['box_push','gate_change','plate_change']) {
    assert.ok(events.some(e=>e.type===type), seed+' missing '+type)
  }
  const cells = [...level.initialState.robots,...level.initialState.boxes,...level.goals,...level.mechanisms]
  assert.equal(new Set(cells.map(c=>c.x+','+c.y)).size,cells.length,seed+' overlapping tiles')
  for (const mech of level.mechanisms.filter(m=>m.type==='gate'||m.id==='pit'||m.id==='linked')) {
    assert.ok(replay.states.some(s=>s.robots.some(r=>r.x===mech.x && r.y===mech.y)),
      seed+' skipped '+mech.id)
    if (mech.id==='pit') assert.ok(events.some(e=>e.type==='trap_crush'))
  }
  assert.ok(level.mechanisms.some(m=>m.type==='spike_trap'))
  assert.ok(solution.length>=10)
  boards.add(computeLevelFingerprint(level))
  lengths.push(solution.length)
  variants.add(level.title)
  assert.ok(edges.some(e => e.child === -1))
  assert.equal(edges.filter(e => e.child >= 0).every((e,i) => e.child === i + 1 && e.parent <= i), true)
  if (i % 32 === 0) assert.deepEqual(grow(seed), { level, edges, solution })
}
assert.equal(variants.size,4)
assert.ok(boards.size>500)
console.log('Verified 512 legacy and 512 mechanism boards, trace ordering and deterministic replay.',
  boards.size,'distinct layouts;',Math.min(...lengths),'to',Math.max(...lengths),'steps.')
