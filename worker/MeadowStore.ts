import { canPlant, GENERATOR_VERSION, PAGE_SIZE, PRICE, type Plant, type Ticket } from '../src/nursery/fieldTypes'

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
    sql.exec('CREATE UNIQUE INDEX IF NOT EXISTS one_pending ON seed_tickets(owner) WHERE planted IS NULL')
    sql.exec('CREATE INDEX IF NOT EXISTS forest_order ON seed_tickets(planted DESC)')
    sql.exec('CREATE INDEX IF NOT EXISTS seed_owner ON seed_tickets(owner, planted DESC)')
  }

  // A synchronous read-modify-write in the room serializes concurrent tabs and retries.
  visit(owner: string, page: number, action: string, name: string, seed: number, x: number, y: number) {
    const rows = this.sql.exec<Ticket & Record<string, SqlStorageValue>>(
      'SELECT seed,name,issued FROM seed_tickets WHERE owner=? AND planted IS NULL', owner)
    let ticket: Ticket | null = rows.toArray()[0] ?? null
    const stubs = this.sql.exec<Plant & Record<string, SqlStorageValue>>(
      'SELECT seed,name,issued,x,y,planted,version FROM seed_tickets WHERE owner=? AND planted IS NOT NULL ORDER BY planted DESC', owner
    ).toArray()
    let credits = 100 - PRICE * Math.max(0, stubs.length + Number(!!ticket) - 1)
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
        stubs.unshift({ ...ticket, x, y, planted, version:GENERATOR_VERSION })
        ticket = null
      } else if (!stubs.some(t => t.seed === seed)) return { error: '请先领取种子券' }
    }
    const trees = this.sql.exec<Plant & Record<string, SqlStorageValue>>(
      'SELECT seed,name,issued,x,y,planted,version FROM seed_tickets WHERE planted IS NOT NULL ORDER BY planted DESC,seed DESC LIMIT ? OFFSET ?',
      PAGE_SIZE, page * PAGE_SIZE
    ).toArray()
    const total = Number(this.sql.exec('SELECT COUNT(*) AS n FROM seed_tickets WHERE planted IS NOT NULL').one().n)
    return { ticket, credits, trees, stubs, total }
  }
}
