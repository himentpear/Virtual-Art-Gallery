import { TOWER, TOWER_ENTRY_X, TOWER_Y } from './fieldTypes'
import { decks, TOWER_STEP, TowerRun, type Deck } from './TowerRun'

type Input = { dir:number; jump:boolean }
type Node = { run:TowerRun; segment:Input[]; prev:Node|null }
export type Certificate = { status:'solvable'; tape:Input[]; landings:number[] }
type Unverified = { status:'unverified'; reason:'budget'|'no-route' }
export type TowerCertificate = Certificate|Unverified
export type WindCourse = { seed:number; course:readonly Deck[]; certificate:TowerCertificate; source:'generated'|'original' }

function random(seed:number) {
  let a=seed>>>0
  return ()=> {
    a=(a+0x6d2b79f5)>>>0
    let x=Math.imul(a^(a>>>15),a|1)
    x^=x+Math.imul(x^(x>>>7),x|61)
    return ((x^(x>>>14))>>>0)/4294967296
  }
}

export function windCandidate(seed:number,attempt=0):Deck[]{
  const rand=random(seed ^ Math.imul(attempt+1,0x9e3779b9))
  const spread=(span:number)=>Math.floor(rand()*(span*2+1))-span
  // Preserve the road approach, the roof art and every existing mechanism.
  // Only the middle shelves move, inside the width of the existing tower art.
  return decks.map((d,i)=>i<2||d.kind==='roof'?{...d}:{
    ...d,x:d.x+spread(10),h:d.h+spread(5),w:d.w+spread(4),
  })
}

/** BFS over reachable landings, using exactly the controls and fixed step of the game. */
export function verifyWindCourse(course:readonly Deck[],nodeBudget=320):TowerCertificate {
  const r=new TowerRun(()=>{},course)
  r.start(TOWER_ENTRY_X,TOWER_Y)
  const root:Node={run:r,segment:[],prev:null}
  const queue=[root]
  const visited=new Set<string>(['0'])
  const buckets=new Map<number,number>()
  for(let front=0;front<queue.length;front++) {
    if(front>=nodeBudget)return {status:'unverified',reason:'budget'}
    const node=queue[front], from=node.run.stand
    if(node.run.phase==='roof'){
      const segments:Input[][]=[]
      const landings:number[]=[]
      for(let cur:Node|null=node;cur?.prev;cur=cur.prev){
        segments.push(cur.segment)
        landings.push(cur.run.stand)
      }
      return { status:'solvable',tape:segments.reverse().flat(),landings:landings.reverse() }
    }
    for(const target of [from+1,from+2]){
      if(!course[target])continue
      for(const wait of [0,12,27]){
        for(const offset of [0,-9,9]){
          const child=node.run.fork()
          const segment:Input[]=[]
          for(let frame=0;frame<210 && child.active;frame++){
            const jump=frame===wait
            const dx=child.deckX(target)+offset-child.x
            const dir=frame<wait || Math.abs(dx)<=1.45?0:Math.sign(dx)
            if(jump)child.jump()
            child.tick(TOWER_STEP,dir)
            segment.push({dir,jump})
            if(child.phase==='roof'||child.stand>from){
              const tick=Math.round(child.time/TOWER_STEP)
              const key=[child.stand,Math.round((child.x-TOWER)/6),Math.floor((tick%419)/17)].join(':')
              const count=buckets.get(child.stand)??0
              if(!visited.has(key) && (child.phase==='roof'||count<16)){
                visited.add(key)
                buckets.set(child.stand,count+1)
                queue.push({run:child,segment,prev:node})
              }
              break
            }
            if(!child.active || child.grounded&&child.stand<from)break
          }
        }
      }
    }
  }
  return {status:'unverified',reason:'no-route'}
}

export function replayWindCourse(course:readonly Deck[],certificate:Certificate){
  const r=new TowerRun(()=>{},course)
  r.start(TOWER_ENTRY_X,TOWER_Y)
  for(const input of certificate.tape){
    if(input.jump)r.jump()
    r.tick(TOWER_STEP,input.dir)
  }
  return r.phase==='roof'
}

export function selectWindCourse(seed:number):WindCourse{
  for(let attempt=0;attempt<3;attempt++){
    const course=windCandidate(seed,attempt)
    const certificate=verifyWindCourse(course)
    if(certificate.status==='solvable'&&replayWindCourse(course,certificate))
      return {seed,course,certificate,source:'generated'}
  }
  const certificate=verifyWindCourse(decks)
  return {seed,course:decks,certificate,source:'original'}
}
