import assert from 'node:assert/strict'
import { runnerImport } from 'vite'
const load=async path=>(await runnerImport('./src/nursery/'+path+'.ts')).module
const {TOWER,ROAD_TOP,PATH_Y,BELLS,canPlant}=await load('fieldTypes')
const {TowerRun,decks,flightSeeds}=await load('TowerRun')
const {ring,quiet}=await load('BellScore')
for(const x of [TOWER,...BELLS]){
  assert.equal(canPlant(x,ROAD_TOP),false)
  assert.equal(canPlant(x,PATH_Y+20),true)
}
for(const x of [960,1280,1360,1570,1810])assert.equal(canPlant(x,PATH_Y),true)
const score=quiet()
assert.ok(ring(score,'a',0,1000))
assert.ok(!ring(score,'a',0,1100))
ring(score,'a',1,2000)
assert.equal(score.windUntil,0)
ring(score,'b',0,8100)
assert.equal(score.windUntil,0)
ring(score,'a',1,9000)
assert.equal(score.windUntil,33000)

function climb(dt,delay,wind=false) {
  const events=[],r=new TowerRun(e=>events.push(e))
  const tick=(dir=0)=>r.tick(dt,dir)
  r.start(wind)
  if(wind){
    for(let t=0;t<2;t+=dt)tick()
    assert.equal(r.stand,3)
  }
  for(let t=0;t<delay;t+=dt)tick()
  while(r.phase==='climb'){
    let dest=r.stand+1
    const source=r.stand
    r.jump()
    // Only directional input and jumps. No direct changes to height, speed or flags.
    for(let t=0;t<2.6;t+=dt){
      const dx=r.deckX(dest)-r.x
      tick(Math.abs(dx)>dt*168?Math.sign(dx):0)
      if(r.grounded){
        assert.equal(r.stand,dest,'missed jump '+source+' -> '+dest+' at '+dt+' with delay '+delay)
        if(decks[dest].kind==='spring'){
          dest++
          for(let f=0;f<1.3;f+=dt)tick()
          assert.equal(r.stand,dest,'spring assist missed flag')
        }
        break
      }
    }
    assert.equal(r.stand,dest)
  }
  assert.equal(r.phase,'roof')
  assert.equal(events.filter(e=>e==='spring').length,wind?1:2)
  assert.equal(events.filter(e=>e==='flag').length,3)
  for(let t=0;t<1;t+=dt)tick(1)
  assert.equal(r.phase,'roof')
  r.jump()
  for(let t=0;t<10 && r.active;t+=dt){
    const seed=flightSeeds.find((s,i)=>!r.collected.has(i)&&s.h<r.h+18)
    tick(seed?Math.sign(seed.x-r.x-r.vx*.14):0)
  }
  assert.equal(r.phase,'walk')
  assert.equal(r.scroll,0)
  assert.ok(r.collected.size>=5,'missed seeds '+r.collected.size)
  assert.equal(events.filter(e=>e==='land').length,1)
}
for(const dt of [1/120,1/60,1/30,.05])for(let i=0;i<12;i++)climb(dt,i*.3)
climb(1/60,0,true)
const events=[],r=new TowerRun(e=>events.push(e))
r.start(true)
for(let t=0;t<2;t+=.02)r.tick(.02,0)
r.tick(.25,1)
assert.equal(r.grounded,false)
r.jump()
r.tick(.02,1)
assert.ok(r.vy>0,'coyote time')
for(let t=0;t<1.7;t+=.02)r.tick(.02,0)
assert.ok(events.includes('recover'))
assert.equal(r.stand,3)
r.exit()
r.start()
r.jump()
r.tick(.52,-1)
r.jump()
r.tick(.16,0)
assert.ok(r.vy>0,'buffered jump')
console.log('Verified planting lanes, two-person timing, 49 complete tower runs, flags, glide, coyote time and buffered input.')
