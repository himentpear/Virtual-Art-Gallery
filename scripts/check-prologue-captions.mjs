import assert from 'node:assert/strict'
import { createServer } from 'vite'

const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, watch: null },
})
try {
  const { hallFrame, HALL_DOOR, REVEAL_AT, TOUR_DURATION, PROLOGUE_CAPTIONS } =
    await vite.ssrLoadModule('/src/nursery/prologueCaption.ts')
  const { WestHallTour } = await vite.ssrLoadModule('/src/nursery/WestHallTour.ts')
  const { labyrinth } = await vite.ssrLoadModule('/src/scene/WestPaintings.ts')
  const { FIELD_LEFT } = await vite.ssrLoadModule('/src/nursery/fieldTypes.ts')

  for(const seed of [17,22,83]){
    const {parent, distance, path} = labyrinth(seed)
    assert.equal(path[0],188)
    assert.equal(path.at(-1),6)
    assert.equal(path.length, distance[6]+1)
    for(const [cell,p] of parent.entries()){
      assert.ok(p>=0)
      if(cell===p)continue
      assert.equal(Math.abs(cell%13-p%13)+Math.abs(Math.floor(cell/13)-Math.floor(p/13)),1)
      assert.equal(distance[cell],distance[p]+1)
    }
  }
  assert.equal(hallFrame(REVEAL_AT).fade,0)
  assert.equal(hallFrame(TOUR_DURATION).fade,1)
  assert.equal(PROLOGUE_CAPTIONS.length,4)

  globalThis.document = {
    hidden:false, createElement:()=>({style:{},append(){},setAttribute(){},focus(){}}),
  }
  for(const hz of [20,30,60,120]){
    const gallery = {stopPatrol(){},resetManualPan(){}}
    const hero = {
      x:HALL_DOOR-2, floorY:282, clearInputs(){},playPreviewClip(){},
      sitAt(x,y){this.x=x;this.floorY=y},
    }
    const tour = new WestHallTour(gallery,hero)
    tour.update(1/hz,true)
    hero.x+=10
    tour.update(1/hz,true)
    assert.ok(tour.active && hero.controlsLocked)
    const still=gallery.hall
    tour.key({code:'Space',preventDefault(){}})
    tour.update(1/hz,true)
    assert.equal(gallery.hall,still)
    tour.key({code:'Space',preventDefault(){}})
    const shown = new Set(), readable = [0,0,0,0]
    let priorFade=0
    for(let i=0;i<=Math.ceil(TOUR_DURATION*hz) && tour.active;i++){
      const f=gallery.hall
      if(f.opacity>0.9){
        shown.add(f.beat)
        readable[f.beat]+=1/hz
        assert.equal(tour.line.textContent.replaceAll('\n',''),PROLOGUE_CAPTIONS[f.beat].line)
      }
      if(f.time<REVEAL_AT)assert.equal(f.fade,0)
      if(f.fade>0){
        assert.equal(f.visitorAlpha,1)
        assert.equal(shown.size,4)
        assert.equal(f.opacity,0)
        assert.ok(f.fade>=priorFade)
        priorFade=f.fade
      }
      tour.update(1/hz,true)
    }
    assert.deepEqual([...shown],[0,1,2,3])
    assert.ok(readable.every(t=>t>4))
    assert.ok(priorFade>.99)
    assert.equal(tour.active,false)
    assert.equal(hero.controlsLocked,false)
    assert.equal(hero.x,FIELD_LEFT)
    assert.equal(tour.start(),false)
    assert.ok(tour.start(true))
    tour.key({code:'Escape',preventDefault(){}})
    assert.ok(!tour.active && hero.x<HALL_DOOR && !hero.controlsLocked)
  }
  console.log('Verified all three BFS maze variants, four timed captions, pause, replay, return, and delayed field fade at 20/30/60/120 fps.')
} finally {
  await vite.close()
}
