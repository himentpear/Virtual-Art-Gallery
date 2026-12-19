import { FIELD_LEFT, FIELD_RIGHT, TOWER, TOWER_ENTRY_X, TOWER_Y } from './fieldTypes'

export type Kind = 'start' | 'wood' | 'spring' | 'ferry' | 'crack' | 'roof'
export interface Deck { x:number; h:number; w:number; kind:Kind }
export const decks: readonly Deck[] = [
  { x:0, h:0, w:150, kind:'start' },
  { x:-91, h:40, w:54, kind:'wood' },
  { x:10, h:80, w:42, kind:'spring' },
  { x:88, h:166, w:60, kind:'wood' },
  { x:17, h:206, w:48, kind:'ferry' },
  { x:-56, h:246, w:46, kind:'crack' },
  { x:-116, h:286, w:58, kind:'wood' },
  { x:-42, h:326, w:40, kind:'spring' },
  { x:46, h:414, w:54, kind:'wood' },
  { x:112, h:454, w:42, kind:'crack' },
  { x:48, h:494, w:46, kind:'ferry' },
  { x:-20, h:534, w:118, kind:'roof' },
]
export const ROOF = decks.at(-1)!.h
export const TOWER_STEP = 1/120
const gravity = 660
const springSpeed = 385
const clamp = (v:number,a:number,b:number)=>Math.max(a,Math.min(b,v))
export const flightSeeds = Array.from({length:7},(_,i)=>({
  x:TOWER-72-47*i+Math.sin(i*2.3)*49, h:ROOF-46-i*71,
}))

export type TowerEvent = 'jump'|'spring'|'crack'|'drop'|'roof'|'open'|'seed'|'land'

// World height increases upwards from the road. Screen scrolling is kept out of
// collision tests, including the one-way crossing test on the return arc.
export class TowerRun {
  phase:'walk'|'climb'|'roof'|'glide'|'drop' = 'walk'
  x = TOWER
  h = 0
  vx = 0
  vy = 0
  scroll = 0
  stand = 0
  private roadHeight = 0
  private carry = 0
  time = 0
  glideTime = 0
  collected = new Set<number>()
  private buffer = 0
  private coyote = 0
  private launch = -1
  private aim = -1
  private flash = -1
  private flashAt = -10
  private cracks = new Map<number,number>()
  constructor(public emit:(event:TowerEvent)=>void = ()=>{}, public course:readonly Deck[]=decks) {}
  useCourse(course:readonly Deck[]){
    if(this.active)throw new Error('A running climb cannot change its layout')
    this.course=course
  }
  // Fork exactly the runtime state; BFS cannot change live state or play audio.
  fork(){
    const copy=Object.assign(new TowerRun(()=>{},this.course),this)
    copy.emit=()=>{}
    copy.cracks=new Map(this.cracks)
    copy.collected=new Set(this.collected)
    return copy
  }
  get active(){return this.phase!=='walk'}
  get y(){return TOWER_Y-this.h+Math.round(this.scroll)}
  get grounded(){return this.stand>=0}
  get next(){return this.grounded && this.stand+1<this.course.length ? this.stand+1 : -1}
  deckX(i:number) {
    const d=this.course[i]
    return TOWER+d.x+(d.kind==='ferry'?Math.sin(this.time*1.8+i)*22:0)
  }
  springAge(i:number){return this.flash===i?this.time-this.flashAt:Infinity}
  crackLife(i:number){
    const life=(this.cracks.get(i)??Infinity)-this.time
    if(life<=-2){this.cracks.delete(i);return Infinity}
    return life
  }
  start(x=TOWER_ENTRY_X,y=TOWER_Y) {
    this.phase='climb'
    this.x=x
    this.roadHeight=this.h=TOWER_Y-y
    this.scroll=this.glideTime=this.time=this.carry=0
    this.vx=this.vy=this.coyote=this.buffer=0
    this.stand=0
    this.launch=this.aim=this.flash=-1
    this.collected.clear()
    this.cracks.clear()
  }
  // Deliberate drop-through ignores every deck, including springs and the roof.
  drop(){
    if(!this.active || this.phase==='drop')return
    this.phase='drop'
    this.launch=this.aim=this.stand=-1
    this.buffer=this.coyote=0
    this.vy=Math.min(0,this.vy)
  }
  private land(gliding:boolean){
    this.phase='walk'
    this.stand=0
    this.h=this.roadHeight
    this.scroll=this.vx=this.vy=0
    this.emit(gliding?'land':'drop')
  }
  jump(){
    if(this.phase==='roof'){
      this.phase='glide'
      this.stand=-1
      this.vy=75
      this.vx=-68
      this.emit('open')
    }else if(this.phase==='climb' && this.launch<0){
      if(this.stand===0)this.aim=1
      this.buffer=.15
    }
  }
  tick(dt:number,dir:number) {
    if(!this.active){this.time+=dt;return}
    if(!Number.isFinite(dt)||dt<=0)return
    this.carry+=dt
    while(this.carry+1e-9>=TOWER_STEP && this.active) {
      const step=TOWER_STEP
      this.carry=Math.max(0,this.carry-step)
      this.time+=step
      if(this.phase==='glide') this.fly(step,dir)
      else this.climb(step,dir)
      if(this.active){
        this.scroll+=(Math.max(0,this.h-86)-this.scroll)*(1-Math.exp(-step*9))
        // Keep the landing visible even when dropping from the roof at full speed.
        this.scroll=Math.min(this.scroll,Math.max(0,this.h-this.roadHeight))
      }
    }
  }
  private climb(dt:number,dir:number) {
    if(this.launch>=0){
      if(this.springAge(this.launch)<.1)return
      this.aim=this.launch+1
      this.launch=this.stand=-1
      this.vy=springSpeed
      this.emit('spring')
    }
    if(this.grounded){
      const i=this.stand
      if(this.course[i].kind==='ferry') this.x+=(Math.sin(this.time*1.8+i)-Math.sin((this.time-dt)*1.8+i))*22
      if(this.crackLife(i)<=0) {
        this.stand=-1
        this.coyote=.1
        this.emit('crack')
      }
    }
    if(this.buffer>0 && (this.grounded || this.coyote>0)){
      this.stand=-1
      this.coyote=this.buffer=0
      this.vy=268
      this.emit('jump')
    }
    this.buffer-=dt
    this.coyote-=dt
    // A spring has a safe default trajectory. Steering overrides the assist.
    this.vx=dir*168
    if(this.aim>=0){
      const dx=this.deckX(this.aim)-this.x
      const speed=this.aim===1?168:124
      if(!dir) this.vx=clamp(dx*6,-speed,speed)
      else if(Math.abs(dx)<6 || dir*dx<0) this.aim=-1
    }
    this.x=clamp(this.x+this.vx*dt,FIELD_LEFT,FIELD_RIGHT)
    if(this.grounded){
      const edge=this.course[this.stand].w/2+3
      const center=this.deckX(this.stand)
      if(Math.abs(this.x-center)>edge) {
        if(this.phase==='roof')this.phase='climb'
        this.stand=-1
        this.coyote=.105
      }
      return
    }
    const old=this.h
    this.h+=this.vy*dt-gravity*dt*dt*.5
    this.vy-=gravity*dt
    if(this.vy>=0)return
    if(this.h<=this.roadHeight){this.land(false);return}
    if(this.phase==='drop')return
    for(let i=this.course.length-1;i>0;i--){
      const d=this.course[i]
      if(old<d.h || this.h>d.h || Math.abs(this.x-this.deckX(i))>d.w/2+4 || this.crackLife(i)<=0)continue
      this.h=d.h
      this.stand=i
      this.aim=-1
      this.vy=0
      if(d.kind==='spring'){
        this.flash=this.launch=i
        this.flashAt=this.time
        this.buffer=0
        this.vx=0
      }
      if(d.kind==='crack' && !this.cracks.has(i))this.cracks.set(i,this.time+1.6)
      if(d.kind==='roof'){
        this.phase='roof'
        this.buffer=0
        this.emit('roof')
      }
      return
    }
  }
  private fly(dt:number,dir:number) {
    this.glideTime+=dt
    this.vx+=(-48+dir*146+14*Math.sin(this.glideTime*2)-this.vx)*(1-Math.exp(-dt*5))
    this.x=clamp(this.x+this.vx*dt,1020,FIELD_RIGHT-18)
    this.vy=Math.max(-82,this.vy-dt*(this.glideTime<.36?470:95))
    this.h+=this.vy*dt
    flightSeeds.forEach((p,i)=>{
      if(!this.collected.has(i) && Math.hypot(p.x-this.x,p.h-this.h)<23){
        this.collected.add(i)
        this.emit('seed')
      }
    })
    if(this.h<=this.roadHeight)this.land(true)
  }
}
