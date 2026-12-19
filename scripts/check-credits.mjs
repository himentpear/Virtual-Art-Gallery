import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { runnerImport } from 'vite'

const { MeadowStore } = (await runnerImport('./worker/MeadowStore.ts')).module
const { grow } = (await runnerImport('./src/nursery/seed.ts')).module
const { CREDIT_BOARD, PATH_Y, canPlant } = (await runnerImport('./src/nursery/fieldTypes.ts')).module
assert.equal(canPlant(CREDIT_BOARD,PATH_Y),false)
assert.equal(canPlant(CREDIT_BOARD,PATH_Y+20),true)

// Use SQLite in memory, adapting just the cursor methods used by the room.
const db=new DatabaseSync(':memory:')
const sql={
  exec(query,...args){
    const stmt=db.prepare(query)
    if(!stmt.columns().length)return {rowsWritten:stmt.run(...args).changes}
    const rows=stmt.all(...args)
    return {toArray:()=>rows,one:()=>{assert.equal(rows.length,1);return rows[0]}}
  },
}
db.exec(`CREATE TABLE seed_tickets (
  seed INTEGER PRIMARY KEY,owner TEXT,name TEXT,issued INTEGER,planted INTEGER,x INTEGER,y INTEGER
);
INSERT INTO seed_tickets VALUES
  (10000001,'old','老玩家',1,2,990,300),
  (10000002,'old','未公开',3,NULL,NULL,NULL),
  (10000003,'pending','未播种',4,NULL,NULL,NULL);`)
let room=new MeadowStore(sql)
const visit=(owner,action='view',seed=0,moves='',name=owner)=>room.visit(owner,0,action,name,seed,980,300,moves)
const first=visit('a')
assert.equal(first.credits,100)
assert.equal(first.leaders.length,2)
assert.equal(first.leaders[1].credits,90)
assert.equal(first.leaders[1].name,'老玩家')
assert.deepEqual(Object.keys(first.leaders[0]).sort(),['credits','name'])
assert.equal(visit('old','claim').credits,90)
const v1=grow(10000001,1).solution.join('')
assert.equal(visit('old','optimal',10000001,v1).credits,100)
assert.equal(visit('a','claim').credits,100)
const seed=visit('a').ticket.seed
const path=grow(seed).solution.join('')
assert.ok(visit('a','optimal',seed,path).error)
assert.ok(visit('a','optimal',0,path).error)
assert.equal(visit('a','plant',seed).credits,100)
for(const invalid of ['','F'.repeat(65),'X','LR'+path,'R'.repeat(path.length)]){
  assert.ok(visit('a','optimal',seed,invalid).error)
}
assert.equal(visit('a').credits,100)
assert.equal(visit('a','optimal',seed,path).awarded,10)
assert.equal(visit('b','optimal',seed,path).awarded,10)
assert.equal(visit('b').rank,2)
room=new MeadowStore(sql)
const again=visit('a','optimal',seed,path,'改名')
assert.equal(again.awarded,0)
assert.equal(again.credits,110)
assert.equal(again.leaders[0].name,'改名')
assert.equal(visit('a','claim').credits,100)
assert.equal(visit('a','claim').credits,100)
assert.equal(visit('b').rank,1)
assert.ok(visit('a').rank>1)
assert.equal(visit('a','optimal',10000001,v1).credits,110)
for(let i=0;i<12;i++)visit('new'+i)
const last=visit('new11')
assert.equal(last.leaders.length,10)
assert.equal(last.rank,15)
db.close()
console.log('Verified wallet migration, shortest paths, replay rejection, independent rewards, stable ties, spending and top ten.')
