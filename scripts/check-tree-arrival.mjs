import assert from 'node:assert/strict'
import { runnerImport } from 'vite'

const { FieldScene } = (await runnerImport('./src/nursery/FieldScene.ts')).module
// Exercise the real tree lifecycle without a WebGL renderer or a live seed wallet.
globalThis.document = { createElement: () => ({ getContext: () => ({}) }) }
globalThis.window = { matchMedia: () => ({ matches:false }) }
const field = () => Object.assign(Object.create(FieldScene.prototype),{ trees:[],firstForest:true })
const plant = seed => ({ seed, version:2, x:960, y:300, name:'Test', issued:1, planted:1 })
const plants = [17000001,17000002,17000003].map(plant)
const scene = field()
scene.setTrees([])
scene.setTrees(plants)
const [a,b,c] = scene.trees
const now = performance.now()/1000
assert.equal(a.ageAt(now,false),0)
assert.equal(a.ageAt(now+20,true),0)
assert.equal(b.ageAt(now+20,true),0)
const age = a.ageAt(now+21,true)
assert.ok(age>0 && age<5)
assert.notEqual(age,b.ageAt(now+21,true))
scene.setTrees(plants.map(p=>({...p})))
assert.equal(scene.trees[0],a)
assert.equal(a.ageAt(now+21,true),age)
assert.ok(a.ageAt(now+23,true)>=5)
assert.equal(c.ageAt(now+25,true),0)
scene.setTrees([])
scene.setTrees(plants)
assert.ok(scene.trees[0].ageAt(now+26,true)>=5)
const fresh = plant(17000004)
scene.setTrees([fresh,...plants],fresh.seed)
const planted=scene.trees[0]
const start=performance.now()/1000
assert.ok(planted.ageAt(start+3,true)<5)
assert.ok(planted.ageAt(start+5,true)>=5)
window.matchMedia=()=>({matches:true})
const reduced = field()
reduced.setTrees(plants)
assert.ok(reduced.trees.every(t=>t.ageAt(now,true)>=5))
console.log('Verified first arrival, offscreen preload, stagger, refresh, paging, planting and reduced motion.')
