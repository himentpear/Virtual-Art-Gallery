import type { Action, GameEvent, GameState } from './click/core/types'
import { simulate } from './click/core/Simulator'
import { hasDestroyedRobot, isAllRobotsExited } from './click/core/State'
import { soundEngine } from './click/SoundEngine'
import { renderBoardToCanvas } from './click/game/BoardRenderer'
import { LOGICAL_TILE_SIZE } from './click/game/PixelSprites'
import type { Growth } from './seed'
import type { RecordReceipt } from './fieldTypes'
import { MAX_RECORD_MOVES } from './treeRecords'

export class Projection {
  readonly element=document.createElement('section')
  private board=document.createElement('canvas')
  private states:GameState[]=[]
  private tape:Action[]=[]
  private finish?:{seed:number;tape:string;attempt:string;pending:boolean}
  private recordMessage=''
  private recordRetry=false
  private game?:Growth
  private last=0
  private changed=0
  private events:GameEvent[]=[]
  private readyAt=0
  private message=''
  private justReady=false
  private zoom=1
  seed=0
  get visible(){return !this.element.hidden}
  get growing(){return performance.now()<this.readyAt}
  constructor(private readonly submit:(seed:number,tape:string,attempt:string)=>Promise<RecordReceipt>){
    const el=this.element
    el.hidden=true
    el.className='seed-projection'
    el.setAttribute('aria-label','咔哒！全体出发')
    el.innerHTML=`<header><span>⠿　咔哒！全体出发</span><button data-key="smaller" aria-label="缩小">−</button><button data-key="larger" aria-label="放大">＋</button><button data-key="hide" aria-label="收起投影">×</button></header>
      <div class="seed-circuit" hidden><span></span><b></b></div>
      <div class="seed-glass"></div>
      <div class="seed-commands">
        <button data-key="L" title="左转 ←">↶</button><button data-key="F" title="前进 ↑">↑</button><button data-key="R" title="右转 →">↷</button>
        <button data-key="undo" title="撤回 Z">撤回</button><button data-key="reset">重来</button>
      </div><div class="seed-step"></div><div class="seed-feedback" aria-live="polite"></div><button class="seed-record-retry" data-key="retry-record" hidden>重试登记成绩</button>`
    el.querySelector('.seed-glass')!.append(this.board)
    el.addEventListener('click',e=>{
      const k=(e.target as HTMLElement).closest('button')?.dataset.key
      if(k)this.command(k)
    })
    const handle=el.querySelector('header')!
    let dx=0,dy=0
    handle.onpointerdown=e=>{
      if((e.target as HTMLElement).closest('button'))return
      handle.setPointerCapture(e.pointerId)
      dx=e.clientX-el.offsetLeft
      dy=e.clientY-el.offsetTop
    }
    handle.onpointermove=e=>{
      if(handle.hasPointerCapture(e.pointerId))this.place(e.clientX-dx,e.clientY-dy)
    }
    el.onwheel=e=>{
      e.preventDefault()
      this.command(e.deltaY<0?'larger':'smaller')
    }
    window.addEventListener('resize',()=>{
      if(this.visible && el.style.left)this.place(el.offsetLeft,el.offsetTop)
    })
  }
  private place(x:number,y:number){
    const el=this.element
    el.style.left=Math.max(0,Math.min(window.innerWidth-el.offsetWidth,x))+'px'
    el.style.top=Math.max(0,Math.min(window.innerHeight-el.offsetHeight,y))+'px'
  }
  open(seed:number,game:Growth,fresh:boolean){
    if(this.seed!==seed){
      this.seed=seed
      this.game=game
      this.states=[game.level.initialState]
      this.tape=[]
      this.finish=undefined
      this.recordMessage=''
      this.recordRetry=false
      this.board.width=game.level.width*LOGICAL_TILE_SIZE
      this.board.height=game.level.height*LOGICAL_TILE_SIZE
      const circuit=this.element.querySelector<HTMLElement>('.seed-circuit')!
      circuit.hidden=!game.level.mechanisms.length
      circuit.querySelector('span')!.textContent=game.level.title
      this.events=[]
      this.last=0
      this.readyAt=fresh?performance.now()+5000:0
      this.justReady=fresh
      this.message=''
      this.changed=0
    }
    this.element.hidden=false
    if(this.element.style.left)this.place(this.element.offsetLeft,this.element.offsetTop)
    this.tick(performance.now())
  }
  private async register() {
    const run=this.finish
    if(!run || run.pending)return
    run.pending=true
    this.recordRetry=false
    this.recordMessage='全体抵达 · 正在登记成绩…'
    try {
      const result=await this.submit(run.seed,run.tape,run.attempt)
      if(this.finish!==run)return
      const detail=result.kind==='record'?`新纪录 · +${result.reward} Credit`:
        result.kind==='improved'?'刷新自己的纪录':result.kind==='tie'?'追平纪录 · 原榜首保留':`通关 · 目前最佳 ${result.best.moves} 步`
      this.recordMessage=`全体抵达 · ${detail}`
    } catch {
      if(this.finish!==run)return
      this.recordRetry=true
      this.recordMessage='全体抵达 · 成绩未登记，请重试'
    } finally { run.pending=false }
  }
  command(k:string){
    if(k==='retry-record'){void this.register();return}
    if(k==='hide'){this.element.hidden=true;return}
    if(k==='larger'||k==='smaller'){
      const el=this.element
      const x=el.offsetLeft,y=el.offsetTop
      this.zoom=Math.max(.72,Math.min(1.6,this.zoom+(k==='larger'?.1:-.1)))
      el.style.setProperty('--zoom',String(this.zoom))
      this.place(x,y)
      return
    }
    if(this.growing||!this.game)return
    const state=this.states.at(-1)!
    if(k!=='undo'&&k!=='reset'&&(hasDestroyedRobot(state)||isAllRobotsExited(state)))return
    this.message=''
    this.changed=0
    this.events=[]
    if(k==='undo'||k==='reset'){
      this.finish=undefined
      this.recordMessage=''
      this.recordRetry=false
      if(k==='undo' && this.states.length>1){this.states.pop();this.tape.pop()}
      if(k==='reset'){this.states=[this.game.level.initialState];this.tape=[]}
    }
    if(['F','L','R'].includes(k)){
      const result=simulate(state,k as Action,this.game.level)
      if(!result.changed||!result.valid){
        soundEngine.play('blocked')
        this.message=result.events.some(e=>e.type==='robot_blocked'&&e.reason==='gate')
          ?'闸门未开，先按下圆钮':'前方受阻，试试转向'
      } else {
        this.states.push(result.nextState)
        this.tape.push(k as Action)
        this.changed=performance.now()
        this.events=result.events
        const gate=result.events.find(e=>e.type==='gate_change' && e.gateId==='gate')
        if(result.failed)soundEngine.play('trap')
        else if(result.won){
          soundEngine.play('clear')
          if(this.tape.length<=MAX_RECORD_MOVES){
            this.finish={seed:this.seed,tape:this.tape.join(''),attempt:crypto.randomUUID(),pending:false}
            void this.register()
          } else this.recordMessage='全体抵达 · 本次超过排行榜 256 步上限'
        }
        else if(result.events.some(e=>e.type==='trap_crush')){
          this.message='箱子填平了刺坑，可以通过'
          soundEngine.play('crush')
        }else if(gate?.type==='gate_change'){
          this.message=gate.pendingClose?'穿过闸门后，门会关闭':gate.open?'按钮生效，闸门开启':'闸门关闭'
          soundEngine.play('switch')
        }else if(result.events.some(e=>e.type==='box_push'))soundEngine.play('push')
        else soundEngine.play(k==='F'?'move':'turn')
      }
    }
    this.last=0
  }
  tick(now:number){
    if(!this.visible||!this.game||now-this.last<32)return
    this.last=now
    const el=this.element
    const left=this.readyAt-now
    const state=this.states.at(-1)!
    const won=isAllRobotsExited(state)
    const failed=hasDestroyedRobot(state)
    const gate=state.mechanismStates.gate
    if(gate){
      const lamp=el.querySelector<HTMLElement>('.seed-circuit b')!
      const label=gate.pendingClose?'过后落闸':gate.open?'闸门已开':'闸门关闭'
      if(lamp.textContent!==label){
        lamp.textContent=label
        lamp.classList.toggle('open',!!gate.open)
      }
    }
    if(left<=0 && this.justReady) {
      this.justReady=false
      soundEngine.play('unlock')
    }
    const t=(now-this.changed)/200
    if(this.changed && t<1.5 || now%300<55 || el.dataset.drawn!==this.seed+'-'+this.states.length){
      renderBoardToCanvas(this.board.getContext('2d')!,this.game.level,state,1,{
        prevState:this.changed?this.states.at(-2):null,events:this.events,animProgress:t,frameTick:Math.floor(now/16.66),
      })
      el.dataset.drawn=this.seed+'-'+this.states.length
    }
    const rows=this.game.level.height
    this.board.style.clipPath='inset(0 0 '+Math.max(0,Math.floor((left-3000)*rows/2000)*100/rows)+'% 0)'
    const steps=el.querySelector('.seed-step')!
    const status=left>0?'SEED '+this.seed+'　'+Math.floor((5000-left)/50)+'%':
      '步数 '+(this.states.length-1)+'　最短 '+this.game.solution.length+'　#'+this.seed
    if(steps.textContent!==status)steps.textContent=status
    const feedback=el.querySelector('.seed-feedback')!
    const pit=state.mechanismStates.pit
    const [red,green]=state.robots
    const greenStart=this.game.level.initialState.robots[1]
    const waiting=green.x===greenStart.x && green.y===greenStart.y
    const stranded=gate && !gate.open && red.exited && waiting
    const hint=stranded?'绿机被困，撤回到红机离开按钮前':
      gate?.open && pit && !pit.disarmed?'推动剩下的箱子填平刺坑':
      gate?.open || red.exited || green.exited?'同步移动，抵达同色旗帜':this.game.level.metadata.hintText
    const info=left>4100?'种子萌发':left>1550?'寻找路径…':left>0?'剪枝 · 落叶':won?(this.recordMessage||'全体抵达 · 挑战完成'):
      failed?'触碰尖刺！按 Z 撤回或重来':
      this.message||(left>-1800?'关卡生成完毕':hint||'同步移动，抵达同色旗帜')
    feedback.classList.toggle('failed',failed)
    if(feedback.textContent!==info)feedback.textContent=info
    el.querySelector<HTMLButtonElement>('.seed-record-retry')!.hidden=!this.recordRetry||!won
    for(const b of el.querySelectorAll<HTMLButtonElement>('.seed-commands button')){
      const locked=left>0 || (['undo','reset'].includes(b.dataset.key!)?this.states.length===1:won||failed)
      if(b.disabled!==locked)b.disabled=locked
    }
  }
}
