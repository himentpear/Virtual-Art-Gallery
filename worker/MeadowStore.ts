import { canPlant, GENERATOR_VERSION, PAGE_SIZE, PRICE, type Plant, type Ticket, type RecordReceipt, type TreeRecord } from '../src/nursery/fieldTypes'

import { recordOutcome, verifyTreeRun } from '../src/nursery/treeRecords'

const plantsSql = `SELECT t.seed,t.name,t.issued,t.x,t.y,t.planted,t.version,r.name AS best_name,r.moves AS best_moves,r.at AS best_at
  FROM seed_tickets t LEFT JOIN tree_records r ON r.seed=t.seed AND r.version=t.version`
type PlantRow = Plant & { best_name:string|null; best_moves:number|null; best_at:number|null } & Record<string,SqlStorageValue>
const asPlant = ({best_name,best_moves,best_at,...plant}:PlantRow):Plant => ({
  ...plant, best:best_name === null ? null : {name:best_name,moves:best_moves!,at:best_at!},
})
type BestRow = TreeRecord & {owner:string} & Record<string,SqlStorageValue>
const publicBest = ({name,moves,at}:TreeRecord):TreeRecord => ({name,moves,at})

export class MeadowStore {
  constructor(private sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS seed_tickets (
      seed INTEGER PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL,
      issued INTEGER NOT NULL, planted INTEGER, x INTEGER, y INTEGER, version INTEGER NOT NULL DEFAULT 1
    )`)
    // Preserve planted levels when upgrading an existing forest. Pending tickets
    // take the current generator version only when their first planting succeeds.
    if (!sql.exec('PRAGMA table_info(seed_tickets)').toArray().some(c => c.name === 'version')) {
      sql.exec('ALTER TABLE seed_tickets ADD COLUMN version INTEGER NOT NULL DEFAULT 1')
    }
    sql.exec(`CREATE TABLE IF NOT EXISTS tree_records (
      seed INTEGER NOT NULL, version INTEGER NOT NULL, owner TEXT NOT NULL, name TEXT NOT NULL,
      moves INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (seed,version)
    )`)
    sql.exec(`CREATE TABLE IF NOT EXISTS tree_credit_awards (
      owner TEXT NOT NULL, attempt TEXT NOT NULL, seed INTEGER NOT NULL, version INTEGER NOT NULL,
      tape TEXT NOT NULL, amount INTEGER NOT NULL, PRIMARY KEY(owner,attempt)
    )`)
    sql.exec('CREATE UNIQUE INDEX IF NOT EXISTS one_pending ON seed_tickets(owner) WHERE planted IS NULL')
    sql.exec('CREATE INDEX IF NOT EXISTS forest_order ON seed_tickets(planted DESC)')
    sql.exec('CREATE INDEX IF NOT EXISTS seed_owner ON seed_tickets(owner, planted DESC)')
  }

  // A synchronous read-modify-write in the room serializes concurrent tabs and retries.
  visit(owner: string, page: number, action: string, name: string, seed: number, x: number, y: number, tape = '', attempt = '') {
    const rows = this.sql.exec<Ticket & Record<string, SqlStorageValue>>(
      'SELECT seed,name,issued FROM seed_tickets WHERE owner=? AND planted IS NULL', owner)
    let ticket: Ticket | null = rows.toArray()[0] ?? null
    const record = action === 'record' ? this.finish(owner,name,seed,tape,attempt) : undefined
    if (record && 'error' in record) return record
    const stubs = this.sql.exec<PlantRow>(
      plantsSql+' WHERE t.owner=? AND t.planted IS NOT NULL ORDER BY t.planted DESC', owner
    ).toArray().map(asPlant)
    const earned = Number(this.sql.exec('SELECT COALESCE(SUM(amount),0) AS n FROM tree_credit_awards WHERE owner=?',owner).one().n)
    let credits = 100 + earned - PRICE * Math.max(0, stubs.length + Number(!!ticket) - 1)
    if (action === 'claim' && !ticket) {
      const cost = stubs.length ? PRICE : 0
      if (credits < cost) return { error: '栽培值不足' }
      const issued = Date.now()
      let id: number
      do {
        id = 10000000 + crypto.getRandomValues(new Uint32Array(1))[0] % 90000000
      } while (this.sql.exec('SELECT 1 FROM seed_tickets WHERE seed=?', id).toArray().length)
      this.sql.exec('INSERT INTO seed_tickets(seed,owner,name,issued) VALUES(?,?,?,?)', id, owner, name, issued)
      credits -= cost
      ticket = { seed: id, name, issued }
    }
    if (action === 'plant') {
      if (!canPlant(x,y)) return { error: '请在售票亭外的田野播种' }
      if (ticket && ticket.seed === seed) {
        const planted = Date.now()
        this.sql.exec('UPDATE seed_tickets SET x=?,y=?,planted=?,version=? WHERE seed=? AND owner=?', x,y,planted,GENERATOR_VERSION,seed,owner)
        stubs.unshift({ ...ticket, x, y, planted, version:GENERATOR_VERSION, best:null })
        ticket = null
      } else if (!stubs.some(t => t.seed === seed)) return { error: '请先领取种子券' }
    }
    const trees = this.sql.exec<PlantRow>(
      plantsSql+' WHERE t.planted IS NOT NULL ORDER BY t.planted DESC,t.seed DESC LIMIT ? OFFSET ?', PAGE_SIZE,page*PAGE_SIZE
    ).toArray().map(asPlant)
    const total = Number(this.sql.exec('SELECT COUNT(*) AS n FROM seed_tickets WHERE planted IS NOT NULL').one().n)
    return { ticket, credits, trees, stubs, total, record }
  }

  private finish(owner:string, name:string, seed:number, tape:string, attempt:string):RecordReceipt|{error:string} {
    const tree = this.sql.exec('SELECT version FROM seed_tickets WHERE seed=? AND planted IS NOT NULL',seed).toArray()[0]
    if (!tree || (tree.version!==1 && tree.version!==2)) return {error:'这棵树还不能挑战'}
    const version = tree.version
    const current = this.sql.exec<BestRow>('SELECT owner,name,moves,at FROM tree_records WHERE seed=? AND version=?',seed,version).toArray()[0]
    const previous = this.sql.exec('SELECT seed,version,tape,amount FROM tree_credit_awards WHERE owner=? AND attempt=?',owner,attempt).toArray()[0]
    if (previous) {
      if (!current || previous.seed!==seed || previous.version!==version || previous.tape!==tape) return {error:'挑战编号已使用'}
      return {seed,best:publicBest(current),kind:'record',reward:Number(previous.amount)}
    }
    let moves:number|null
    try { moves=verifyTreeRun(seed,version,tape) } catch { moves=null }
    if (moves===null) return {error:'未能重放出有效通关，请重新挑战'}
    const outcome=recordOutcome(current??null,current?.owner===owner,moves)
    if (outcome.kind==='tie' || outcome.kind==='slower') return {seed,...outcome,best:publicBest(current!)}
    const best={name,moves,at:Date.now()}
    this.sql.exec(`INSERT INTO tree_records(seed,version,owner,name,moves,at) VALUES(?,?,?,?,?,?)
      ON CONFLICT(seed,version) DO UPDATE SET owner=excluded.owner,name=excluded.name,moves=excluded.moves,at=excluded.at`,
      seed,version,owner,best.name,best.moves,best.at)
    if (outcome.reward) this.sql.exec(
      'INSERT INTO tree_credit_awards(owner,attempt,seed,version,tape,amount) VALUES(?,?,?,?,?,?)',
      owner,attempt,seed,version,tape,outcome.reward)
    return {seed,best,...outcome}
  }
}
