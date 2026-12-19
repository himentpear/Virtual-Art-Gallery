import './field.css'
import { soundEngine } from './click/SoundEngine'
import {
  atBooth,
  atBoard,
  BOOTH,
  CREDIT_BOARD,
  FIELD_EXIT_END,
  FIELD_LEFT,
  FIELD_RIGHT,
  FIELD_TRANSITION_START,
  GENERATOR_VERSION,
  inField,
  OPTIMAL_REWARD,
  PAGE_SIZE,
  PATH_Y,
  PRICE,
  ROAD_TOP,
  type Meadow,
  type Plant,
  type Ticket,
} from './fieldTypes'
import { visit, type RequestData } from './wallet'
import { growthFor } from './seed'
import { Projection } from './Projection'
import type { FieldScene } from './FieldScene'
import type { HeroController } from '../character/HeroController'
import type { PromptTarget, VisitorProfile } from '../types'

const date=(n:number)=>new Date(n).toLocaleDateString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit'}).replaceAll('/','.')
const ticketTexture=new URL('./seed-ticket.webp',import.meta.url).href

function printedTicket(ticket:Ticket){
  const paper=document.createElement('div')
  paper.className='paper-ticket'
  paper.innerHTML=`<img alt="" width="2112" height="744">
    <strong>认领一颗种子</strong>
    <b>SEED ${ticket.seed}</b>
    <div class="ticket-details"><span dir="auto"></span><time>${date(ticket.issued)}</time></div>
    <small aria-hidden="true">${ticket.seed}</small>`
  const stock=paper.querySelector('img')!
  stock.onload=()=>paper.classList.add('printed')
  stock.src=ticketTexture
  const holder=paper.querySelector('span')!
  holder.textContent='认领人　'+ticket.name
  holder.title=ticket.name
  if(ticket.name.length>7)holder.className='long-name'
  return paper
}

export class Chapter {
  readonly element=document.createElement('div')
  readonly projection=new Projection((seed,moves)=>this.reward(seed,moves))
  private queue=Promise.resolve()
  private panel=document.createElement('dialog')
  private state?:Meadow
  private page=0
  private lastRead=0
  private busy=false
  private current?:Plant
  private near?:Plant
  private error=''
  private caption:HTMLElement
  private archive:HTMLButtonElement
  private resume:HTMLButtonElement
  private shop:boolean=false
  private visible=false
  private lastZone=''
  constructor(private field:FieldScene, private hero:HeroController, private profile:()=>VisitorProfile){
    const el=this.element
    el.className='field-ui'
    el.hidden=true
    el.innerHTML=`<div class="field-poem"></div>
      <button class="field-archive" data-field="archive"><span class="field-btn-crest">◆</span>票根与森林</button>
      <button class="field-resume" data-field="resume"><span class="field-btn-crest">◆</span>展开投影</button>
      <div class="field-walk">
        <button data-walk="KeyA" aria-label="向左走">←</button>
        <button data-walk="KeyW" aria-label="向远处走">↑</button>
        <button data-walk="KeyS" aria-label="向近处走">↓</button>
        <button data-walk="KeyD" aria-label="向右走">→</button>
      </div>`
    this.panel.className='seed-dialog'
    this.caption=el.querySelector('.field-poem')!
    this.archive=el.querySelector('.field-archive')!
    this.resume=el.querySelector('.field-resume')!
    el.append(this.projection.element,this.panel)
    el.addEventListener('click',e=>{
      const key=(e.target as HTMLElement).closest('button')?.dataset.field
      if(key)this.command(key)
    })
    for(const b of el.querySelectorAll<HTMLButtonElement>('[data-walk]')){
      b.onpointerdown=e=>{
        b.setPointerCapture(e.pointerId)
        hero.onKeyDown(b.dataset.walk!)
      }
      b.onlostpointercapture=()=>hero.onKeyUp(b.dataset.walk!)
    }
    this.panel.addEventListener('close',()=>{this.shop=false})
  }

  // A completion can arrive during a forest refresh or a purchase. Apply wallet
  // snapshots in order so an older balance never replaces a new one.
  private sync(data:RequestData){
    const next=this.queue.then(async()=>{
      const state=await visit(data)
      this.state=state
      this.page=data.page
      this.field.board.set(state.leaders)
      this.field.setTrees(state.trees,data.action==='plant'?data.seed:undefined)
      if(this.panel.open && this.panel.querySelector('.credit-list'))this.updateScores()
      return state
    })
    this.queue=next.then(()=>{},()=>{})
    return next
  }

  private async reward(seed:number,moves:string){
    const state=await this.sync({action:'optimal',name:this.profile().name,seed,moves,page:this.page})
    if(!state.awarded)return '最短解达成 · 本关奖励已领取'
    soundEngine.play('unlock')
    const pop=document.createElement('div')
    pop.className='credit-pop'
    pop.textContent='◆  +'+state.awarded+' Credit'
    this.element.append(pop)
    window.setTimeout(()=>pop.remove(),2300)
    return '首次最短解 +'+state.awarded+' Credit · 余额 '+state.credits
  }

  private async request(action:'view'|'plant'|'claim',page=0){
    if(this.busy)return
    this.lastRead=performance.now()
    this.busy=true
    this.error=''
    const seed=this.state?.ticket?.seed
    const x=Math.round(this.hero.x),y=Math.round(this.hero.floorY)
    try {
      if(action==='plant' && seed)growthFor({seed,version:GENERATOR_VERSION})
      const state=await this.sync({ action,page,name:this.profile().name,seed,x,y })
      const plant=action==='plant'?state.stubs.find(p=>p.seed===seed):undefined
      if(action==='claim' && state.ticket && this.visible){
        soundEngine.play('unlock')
        this.ticket(state.ticket)
      }
      if(plant){
        this.current=plant
        this.tear(plant)
        this.projection.open(plant.seed,growthFor(plant),true)
        soundEngine.play('spring')
      }
    }catch(e){
      this.error=e instanceof Error?e.message:'连接中断'
      if(this.panel.open)this.panel.querySelector('p')!.textContent='同步失败，关闭后重试 · '+this.error
    }finally{this.busy=false}
  }

  private tear(ticket:Ticket){
    const slip=document.createElement('div')
    slip.className='field-tear'
    slip.setAttribute('aria-hidden','true')
    const paper=printedTicket(ticket)
    slip.append(paper,printedTicket(ticket))
    this.element.append(slip)
    window.setTimeout(()=>slip.remove(),1200)
  }

  private show(body:string){
    this.hero.clearInputs()
    this.panel.innerHTML=body+'<button data-field="close" class="paper-close" aria-label="关闭">×</button>'
    if(!this.panel.open)this.panel.showModal()
  }
  private booth(){
    this.shop=true
    const cost=this.state!.stubs.length?PRICE:0
    const pending=this.state!.ticket
    this.show(`<small>CHAPTER 01　·　夏末田野</small><h2>风种放映所</h2>
      <p>「你想看看，一颗种子能长出多少种可能吗？」</p>
      <div>栽培值　${this.state!.credits} Credit</div>
      <p class="paper-hint">种下后，票面昵称、票号和树将公开保存在田野里。</p>
      <button class="paper-action" data-field="claim" ${!pending&&this.state!.credits<cost?'disabled':''}>
      ${pending?'查看已领取的票':cost?'认领一颗种子 · '+PRICE+' Credit':'免费认领第一颗种子'}　[E]</button>`)
  }
  private ticket(ticket:Ticket){
    this.shop=false
    this.show(`<p>离开售票亭，在田野里按 E 种下它。</p>
      <button class="paper-action" data-field="close">收好种子券　[E]</button>`)
    this.panel.prepend(printedTicket(ticket))
  }
  private scores(){
    this.show(`<small>风种放映所　/　${import.meta.env.DEV?'本机预览':'全服前十'}</small>
      <h2>总 Credit 榜</h2>
      <div class="credit-rank"></div>
      <ol class="credit-list"></ol>
      <p class="paper-hint">按当前余额排名，购买种子会扣除栽培值。<br>每关首次达成最短解，奖励 ${OPTIMAL_REWARD} Credit。</p>`)
    this.updateScores()
  }
  private updateScores(){
    const {rank,credits,leaders}=this.state!
    this.panel.querySelector('.credit-rank')!.textContent='我的排名　第 '+rank+' 名　·　余额 '+credits+' Credit'
    const list=this.panel.querySelector('.credit-list')!
    const scroll=list.scrollTop
    list.replaceChildren()
    leaders.forEach((entry,i)=>{
      const row=document.createElement('li')
      if(i+1===rank)row.className='mine'
      const name=document.createElement('bdi')
      name.textContent=entry.name
      row.append(String(i+1).padStart(2,'0'),name,entry.credits+' Credit')
      list.append(row)
    })
    list.scrollTop=scroll
  }
  private forest(){
    const data=this.state!
    this.show(`<small>SEED ARCHIVE　/　${data.credits} CREDIT</small><h2>票根与森林</h2>
      <p>个人票根 ${data.stubs.length} 张　·　田野里有 ${data.total} 棵树</p>
      <button data-field="scores">总 Credit 榜　·　第 ${data.rank} 名</button>
      <div class="forest-list"></div><footer>
      <button data-field="newer" ${this.page?'':'disabled'}>上一片</button>
      第 ${this.page+1} 片
      <button data-field="older" ${(this.page+1)*PAGE_SIZE<data.total?'':'disabled'}>下一片</button></footer>`)
    const list=this.panel.querySelector('.forest-list')!
    const append=(p:Plant,mine:boolean)=>{
      const b=document.createElement('button')
      const game=growthFor(p)
      b.textContent=(mine?'票根　':'挑战　')+p.name+'　#'+p.seed+'　'+date(p.planted)+'　'+game.level.title+' · 最短 '+game.solution.length+' 步'
      b.onclick=()=>this.play(p)
      list.append(b)
    }
    if(data.ticket){
      const b=document.createElement('button')
      b.textContent='待播种　#'+data.ticket.seed
      b.onclick=()=>this.ticket(data.ticket!)
      list.append(b)
    }
    for(const p of data.stubs)append(p,true)
    for(const p of data.trees)if(!data.stubs.some(s=>s.seed===p.seed))append(p,false)
  }
  private play(p:Plant){
    this.current=p
    this.panel.close()
    this.projection.open(p.seed,growthFor(p),false)
  }

  private command(key:string){
    if(key==='close') { this.panel.close(); return }
    if(key==='resume' && this.current)return this.play(this.current)
    if(this.busy && !this.state)return
    if(!this.state || this.error){void this.request('view');return}
    if(key==='claim'){
      if(this.state.ticket)this.ticket(this.state.ticket)
      else void this.request('claim')
    } else if(key==='archive') this.forest()
    else if(key==='scores')this.scores()
    else if(key==='older'||key==='newer'){
      if(!this.busy)void this.request('view',this.page+(key==='older'?1:-1)).then(()=>{if(this.panel.open)this.forest()})
    } else if(key==='use'){
      if(atBooth(this.hero.x))this.booth()
      else if(atBoard(this.hero.x,this.hero.floorY))this.scores()
      else if(this.state.ticket && this.hero.isGrounded)void this.request('plant')
      else if(this.projection.visible && this.near?.seed===this.projection.seed)this.projection.command('hide')
      else if(this.near)this.play(this.near)
      else if(!this.state.ticket)this.hero.sitAt(BOOTH,PATH_Y,this.hero.x < BOOTH ? 'right':'left')
    }
  }

  handle(e:KeyboardEvent){
    if(this.panel.open){
      if(e.code==='Escape')this.panel.close()
      else if(e.code==='KeyE'&&!e.repeat)this.command(this.shop?'claim':'close')
      else if(['Tab','Enter','Space'].includes(e.code))return true
      e.preventDefault()
      return true
    }
    if(!this.visible)return false
    if(e.code==='KeyE'){
      if(!e.repeat)this.command('use')
      return true
    }
    if(this.projection.visible){
      const key: Record<string,string>={ArrowLeft:'L',ArrowUp:'F',ArrowRight:'R',ArrowDown:'undo',KeyZ:'undo',Escape:'hide'}
      if(key[e.code]){
        e.preventDefault()
        if(!e.repeat)this.projection.command(key[e.code])
        return true
      }
    }
    return false
  }

  isFieldActive(): boolean {
    return this.visible && !this.panel.open
  }

  get modal(){return this.panel.open}
  get planting(){return this.state?.stubs[0]}
  get plantCount(){return this.state?.stubs.length??0}
  loadArchive(){
    if(!this.state && !this.lastRead)void this.request('view')
  }

  triggerPrimaryAction(): void {
    if (this.isFieldActive()) this.command('use')
  }

  getPromptTarget(cameraX: number): PromptTarget | null {
    if (!this.visible || this.panel.open) return null
    const x = this.hero.x
    const y = this.hero.floorY
    const t = this.state?.ticket

    if (this.error) {
      return {
        id: 'field_error',
        promptText: '[E] 重试同步',
        label: '夏末稻田 · 连接中断',
        x,
        hintY: y - 44,
        disabled: this.busy,
      }
    }
    if (!this.state) {
      return {
        id: 'field_loading',
        promptText: '正在打开田野…',
        label: '第一章 · 夏末稻田',
        x,
        hintY: y - 44,
        showKeycap: false,
      }
    }
    if (atBooth(x)) {
      return {
        id: t ? 'field_booth_ticket' : 'field_booth_claim',
        promptText: t ? '[E] 查看种子券' : '[E] 认领种子',
        label: '风种放映所 · 第一章售票亭',
        x: BOOTH,
        hintY: ROAD_TOP - 82,
        disabled: this.busy,
      }
    }
    if(atBoard(x,y)){
      return {
        id:'field_credit', x:CREDIT_BOARD+88, hintY:ROAD_TOP-65,
        promptText:'[E] 查看总 Credit 榜',
        label:'当前余额 '+this.state.credits+' Credit · 第 '+this.state.rank+' 名',
      }
    }
    if (t) {
      return {
        id: 'field_plant_' + t.seed,
        promptText: `[E] 种下种子 #${t.seed}`,
        label: '夏末稻田 · 在此处播种',
        x,
        hintY: y - 44,
        disabled: this.busy || !this.hero.isGrounded,
      }
    }
    if (this.projection.visible && this.near?.seed === this.projection.seed) {
      return {
        id: 'field_proj_close_' + this.near.seed,
        promptText: '[E] 收起投影',
        label: '方向键操控 · [Esc] 关闭',
        x: this.near.x,
        hintY: this.near.y - 66,
      }
    }
    if (this.near) {
      return {
        id: 'field_tree_' + this.near.seed,
        promptText: '[E] 展开算法树投影',
        label: `${this.near.name} 的树 · #${this.near.seed}`,
        x: this.near.x,
        hintY: this.near.y - 66,
      }
    }
    const boothVisible = Math.abs(BOOTH - cameraX) < 220
    return {
      id: (x < BOOTH ? 'field_goto_booth_r' : 'field_goto_booth_l') + (boothVisible ? '_on' : '_off'),
      promptText: x < BOOTH ? '[E] 前往售票亭 →' : '[E] ← 前往售票亭',
      label: x>1730?'继续向右 · 回到展厅':x>1200?'路的远侧 · 风铃与风车塔':'风种放映所 · 认领种子',
      x: BOOTH,
      hintY: ROAD_TOP - 82,
      showKeycap: boothVisible,
      disabled: this.busy,
    }
  }

  update(explore:boolean,patrol:boolean,now:number){
    const x=this.hero.x
    this.visible=explore && !patrol && inField(x)
    const here=explore && !patrol && x>FIELD_TRANSITION_START
    this.element.classList.toggle('returning',here && x>FIELD_RIGHT)
    this.element.hidden=!here
    if(!here){ if(!this.field.run.active)this.lastZone=''; return }
    const wallEnd=Math.round((FIELD_TRANSITION_START+FIELD_LEFT)/2)
    const zone=x<wallEnd?'wall':x<FIELD_LEFT?'wind':x<=FIELD_RIGHT?'field':x<FIELD_EXIT_END?'return':'end'
    if(zone!==this.lastZone){
      this.lastZone=zone
      this.caption.textContent={
        wall:'我一直以为，画框外面是墙。',wind:'直到有一天，风从里面吹了出来。',field:'第一章　·　认领一颗种子',return:'风停了，麦芒落回画框。',end:'在最右侧，点亮那盏种子灯。',
      }[zone]
      this.caption.getAnimations().forEach(a=>a.cancel())
      this.caption.animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,offset:.12},{opacity:1,offset:.72},{opacity:0,transform:'translateY(-10px)'}],{duration:4900,fill:'both'})
    }
    this.element.classList.toggle('at-field',this.visible)
    if(!this.visible)return
    // Preload once, including visits that go straight to the archive or planting.
    if(!this.lastRead)new Image().src=ticketTexture
    this.element.classList.toggle('near-grass',this.hero.floorY>PATH_Y || this.field.zoom>.6)
    const scoresOpen=this.panel.open && !!this.panel.querySelector('.credit-list')
    const interval=scoresOpen||atBoard(x,this.hero.floorY)?5000:18000
    if(!this.lastRead || now-this.lastRead>interval && (!this.panel.open||scoresOpen) && !this.projection.growing)void this.request('view',this.page)
    this.near=this.field.nearTree
    this.resume.hidden=!this.current||this.projection.visible
    this.archive.disabled=!this.state
    this.projection.tick(now)
  }
}
