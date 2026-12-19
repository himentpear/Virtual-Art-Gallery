import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runnerImport } from 'vite'

const load=async path=>(await runnerImport('./src/nursery/'+path+'.ts')).module
const {TOWER,TOWER_Y,TOWER_ENTRY_X,TOWER_ENTRY_HALF,TOWER_ENTRY_DEPTH,PATH_Y,WALK_TOP,atTower,canPlant}=await load('fieldTypes')
const {TowerRun,TOWER_STEP,decks,flightSeeds}=await load('TowerRun')
const {selectWindCourse,verifyWindCourse,replayWindCourse,windCandidate}=await load('WindCourse')

assert.equal(TOWER_Y,WALK_TOP)
assert.ok(atTower(TOWER_ENTRY_X,TOWER_Y))
assert.ok(decks[1].x+decks[1].w/2 < -54, "first shelf must not overlap the cabin eave")
assert.equal(atTower(TOWER_ENTRY_X,PATH_Y),false,'walking down the middle must not enter the tower')
assert.equal(atTower(TOWER_ENTRY_X,TOWER_Y-90),false,'no entrance from the roof')
assert.equal(atTower(TOWER_ENTRY_X,TOWER_Y+TOWER_ENTRY_DEPTH+1),false)
assert.equal(canPlant(TOWER_ENTRY_X,TOWER_Y),false)
assert.equal(canPlant(TOWER,PATH_Y+20),true)
assert.equal(canPlant(1660,PATH_Y),true,'old tower footprint is free')

const levels=new Set()
for(let i=0;i<64;i++){
  const seed=(i*2654435761+4242)>>>0
  const r=selectWindCourse(seed)
  assert.equal(r.source,'generated','fallback not expected in frozen test set')
  assert.equal(r.certificate.status,'solvable')
  assert.ok(replayWindCourse(r.course,r.certificate),'certificate must replay on runtime physics')
  assert.deepEqual(r.course.map(d=>d.kind),decks.map(d=>d.kind))
  assert.deepEqual(r.course.at(-1),decks.at(-1),'roof surface still matches artwork')
  levels.add(JSON.stringify(r.course))
}
assert.equal(levels.size,64)
assert.deepEqual(selectWindCourse(4242),selectWindCourse(4242))
assert.equal(verifyWindCourse(decks,0).reason,'budget')
const impossible=decks.map((d,i)=>i?{...d,h:d.h+950}:d)
assert.equal(verifyWindCourse(impossible).status,'unverified')

for(const x of [TOWER_ENTRY_X-TOWER_ENTRY_HALF,TOWER_ENTRY_X,TOWER_ENTRY_X+TOWER_ENTRY_HALF]) {
  for(const y of [TOWER_Y,TOWER_Y+TOWER_ENTRY_DEPTH]) {
    const run=new TowerRun(()=>{},windCandidate(4242))
    run.start(x,y)
    assert.equal(run.y,y)
    run.jump()
    run.tick(.92,0)
    assert.equal(run.stand,1,'shoulder entry must land first shelf')
    run.drop()
    run.tick(1.4,0)
    assert.equal(run.phase,'walk')
    assert.equal(run.y,y)
  }
}
const input=selectWindCourse(4242)
for(const step of [TOWER_STEP,2*TOWER_STEP,4*TOWER_STEP]){
  const events=[]
  const r=new TowerRun(e=>events.push(e),input.course)
  r.start()
  for(const op of input.certificate.tape){
    if(op.jump)r.jump()
    r.tick(TOWER_STEP,op.dir)
  }
  assert.equal(r.phase,'roof')
  assert.equal(events.filter(e=>e==='spring').length,2)
  r.jump()
  assert.equal(r.phase,'glide')
  for(let i=0;i<Math.ceil(13/step)&&r.active;i++){
    const seed=flightSeeds.find((s,j)=>!r.collected.has(j)&&s.h<r.h+18)
    r.tick(step,seed?Math.sign(seed.x-r.x-r.vx*.14):0)
  }
  assert.equal(r.phase,'walk')
  assert.equal(r.y,TOWER_Y)
  assert.ok(r.collected.size>=5,'the parachute pickup route must remain usable')
}
for(const source of ['src/nursery/Playground.ts','src/nursery/WindArt.ts','worker/GalleryRoomDO.ts']){
  assert.doesNotMatch(readFileSync(source,'utf8'),/合奏|wind-join|type:\s*['"]chord['"]|type:\s*['"]bell['"]/)
}
console.log('Passed: 64 distinct procedural layouts and exact BFS replays; shoulder entry, blocked roof entry, spring launches, parachute pickups, and removal of ensemble handlers.')
