import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { runnerImport } from 'vite'
const { grow }=(await runnerImport('./src/nursery/seed.ts')).module
const { verifyTreeRun }=(await runnerImport('./src/nursery/treeRecords.ts')).module
const base=process.argv[2]??'http://127.0.0.1:8791'
const a=randomUUID(), b=randomUUID(), c=randomUUID()
const post=async(owner,action,name,data={},expected=200)=>{
  const r=await fetch(base+'/api/field',{method:'POST',headers:{'Content-Type':'application/json','X-Seed-Wallet':owner},body:JSON.stringify({action,name,page:0,...data})})
  const json=await r.json()
  assert.equal(r.status,expected,JSON.stringify(json))
  return json
}
const add=async(x)=>{
  const pending=await post(a,'claim','小林')
  return post(a,'plant','小林',{seed:pending.ticket.seed,x,y:303})
}
assert.equal((await add(1075)).credits,100)
const planted=await add(1200)
assert.equal(planted.credits,90)
const seed=planted.stubs[0].seed
const emptySeed=planted.stubs[1].seed
assert.ok(planted.stubs.every(t=>t.best===null))
const tape=grow(seed,2).solution.join('')
const loop='LR'
for(let n=0;n<3;n++)assert.equal(verifyTreeRun(seed,2,loop.repeat(n)+tape),tape.length+n*2)
const legacy=grow(10000017,1).solution.join('')
assert.equal(verifyTreeRun(10000017,1,legacy),legacy.length)
assert.equal(verifyTreeRun(seed,2,tape+'L'),null)
const submit=(owner,name,trace,attempt=randomUUID(),expected=200)=>
  post(owner,'record',name,{seed,tape:trace,attempt},expected)
await submit(a,'小林',tape.slice(0,-1),randomUUID(),409)
await submit(a,'小林',tape+'L',randomUUID(),409)
await submit(a,'小林','F'.repeat(257),randomUUID(),400)
const key=randomUUID()
let result=await submit(a,'小林',loop.repeat(3)+tape,key)
assert.deepEqual([result.credits,result.record.kind,result.record.reward],[93,'record',3])
result=await submit(a,'小林',loop.repeat(3)+tape,key)
assert.equal(result.credits,93)
await submit(a,'小林',loop+tape,key,409)
result=await submit(a,'小林',loop.repeat(2)+tape)
assert.deepEqual([result.credits,result.record.kind,result.record.reward],[93,'improved',0])
result=await submit(b,'阿禾',loop.repeat(2)+tape)
assert.equal(result.record.kind,'tie')
assert.equal(result.record.best.name,'小林')
assert.equal(result.credits,100)
result=await submit(b,'阿禾',loop+tape)
assert.deepEqual([result.credits,result.record.kind,result.record.reward],[103,'record',3])
result=await submit(a,'小林',tape)
assert.deepEqual([result.credits,result.record.kind,result.record.reward],[96,'record',3])
assert.equal(result.record.best.moves,tape.length)
const view=await post(c,'view','访客')
const row=view.trees.find(t=>t.seed===seed)
assert.equal(row.name,'小林')
assert.equal(row.best.name,'小林')
assert.ok(!('owner' in row.best))
assert.equal(view.trees.find(t=>t.seed===emptySeed).best,null)
const raceTape=grow(emptySeed,2).solution.join('')
const race=await Promise.all([b,c].map((owner,i)=>post(owner,'record',i?'访客':'阿禾',{seed:emptySeed,tape:raceTape,attempt:randomUUID()})))
assert.deepEqual(race.map(x=>x.record.kind).sort(),['record','tie'])
assert.equal(race.reduce((sum,x)=>sum+x.record.reward,0),3)
const next=await post(a,'claim','小林')
assert.equal(next.credits,86)
console.log('Pass: old wallet and trees, seed v1/v2 replay, incomplete/long/extra inputs, first+3, retry, self improvement, tie, takeover, reclaim, two-client concurrency, spent reward.')
console.log(JSON.stringify({forBrowser:{seed,emptySeed,tape:raceTape,owner:b}}))
