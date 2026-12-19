import './playground.css'
import type { HeroController } from '../character/HeroController'
import type { PromptTarget } from '../types'
import { atTower, FIELD_EXIT_END, LANTERN, ROAD_TOP, TOWER_ENTRY_X, TOWER_Y } from './fieldTypes'
import { flightSeeds, ROOF, type TowerEvent } from './TowerRun'
import type { WindCourse } from './WindCourse'
import type { FieldScene } from './FieldScene'
import type { Chapter } from './Chapter'
import { soundEngine } from './click/SoundEngine'

const text=(el:HTMLElement,s:string)=>{if(el.textContent!==s)el.textContent=s}
const keyboard=['KeyA','KeyD','ArrowLeft','ArrowRight','KeyW','ArrowUp','KeyS','ArrowDown','Space','KeyE','Escape']
const sounds = {
  jump:'move',spring:'spring',crack:'crumble',drop:'move',
  roof:'clear',open:'exit',seed:'switch',land:'unlock',
} as const

export class Playground {
  readonly element=document.createElement('div')
  private controls:HTMLElement
  private progress:HTMLProgressElement
  private hint:HTMLElement
  private title:HTMLElement
  private exit:HTMLButtonElement
  private action:HTMLButtonElement
  private layout?:WindCourse
  private layoutFailed=false
  private message:HTMLElement
  private ending=document.createElement('dialog')
  private keys=new Set<string>()
  private best=0
  private summits=0
  private noticeUntil=0
  private lastDeck=0
  constructor(private field:FieldScene, private hero:HeroController, private chapter:Chapter,
              private goWest:()=>void) {
    const el=this.element
    el.className='wind-ui'
    el.innerHTML=`
      <div class="wind-notice" role="status" hidden></div>
      <div class="wind-controls" hidden>
        <div class="wind-status">
          <strong></strong><progress max="${ROOF}"></progress><span></span>
        </div>
        <button class="wind-exit">跳下　↓ / S</button>
        <div class="wind-pad">
          <button data-steer="KeyA" aria-label="向左">◀</button>
          <button data-steer="KeyD" aria-label="向右">▶</button>
        </div>
        <button class="wind-action"></button>
      </div>`
    this.ending.className='wind-ending'
    el.append(this.ending)
    this.controls=el.querySelector('.wind-controls')!
    this.progress=el.querySelector('progress')!
    this.hint=el.querySelector('.wind-status span')!
    this.title=el.querySelector('strong')!
    this.message=el.querySelector('.wind-notice')!
    this.action=el.querySelector('.wind-action')!
    this.action.onpointerdown=e=>{e.preventDefault();field.run.jump()}
    this.action.onclick=e=>{if(!e.detail)field.run.jump()}
    this.exit=el.querySelector('.wind-exit')!
    this.exit.onclick=()=>field.run.drop()
    for(const b of el.querySelectorAll<HTMLButtonElement>('[data-steer]')){
      b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);this.keys.add(b.dataset.steer!)}
      b.onlostpointercapture=()=>this.release(b.dataset.steer!)
    }
    field.run.emit=event=>this.onEvent(event)
    const requested=new URLSearchParams(location.search).get('towerSeed')
    const seed=requested&&/^\d{1,10}$/.test(requested)&&Number(requested)<=0xffffffff
      ?Number(requested):crypto.getRandomValues(new Uint32Array(1))[0]
    const task=new Worker(new URL('./wind-course.worker.ts',import.meta.url),{type:'module'})
    const recover=()=>{
      task.terminate()
      void import('./WindCourse').then(({selectWindCourse})=>this.acceptCourse(selectWindCourse(seed)))
        .catch(()=>{this.layoutFailed=true})
    }
    const timeout=window.setTimeout(recover,5000)
    task.onerror=()=>{window.clearTimeout(timeout);recover()}
    task.onmessage=(event:MessageEvent<WindCourse>)=>{
      window.clearTimeout(timeout)
      task.terminate()
      this.acceptCourse(event.data)
    }
    task.postMessage(seed)
  }
  private acceptCourse(layout:WindCourse){
    if(layout.certificate.status!=='solvable'){this.layoutFailed=true;return}
    this.field.run.useCourse(layout.course)
    this.layout=layout
  }
  private notice(message:string,ms=1800){
    this.noticeUntil=performance.now()+ms
    text(this.message,message)
    this.message.hidden=false
  }
  private onEvent(event:TowerEvent){
    const {run}=this.field
    soundEngine.play(sounds[event])
    if(event==='spring')this.notice('弹射 ↑　松开方向键自动落台',950)
    if(event==='roof')this.summits++
    if(event==='land' || event==='drop'){
      this.field.landingAt=performance.now()/1000
      this.field.landingX=run.x
      this.field.landingY=run.y
      this.clear()
      this.hero.sitAt(run.x,run.y,this.hero.facing)
      this.noticeUntil=this.lastDeck=0
      if(event==='land'){
        this.best=Math.max(this.best,run.collected.size)
        this.notice('平安落地　◆　风种 '+this.number(run.collected.size)+' / 07　·　向右回到展厅',3500)
      }
    }
  }
  private number(n:number){return String(n).padStart(2,'0')}
  clear(){this.keys.clear()}
  release(code:string){this.keys.delete(code)}
  steer(){
    const held=(code:string)=>this.keys.has(code)||this.hero.holds(code)
    return Number(held('KeyD')||held('ArrowRight'))-Number(held('KeyA')||held('ArrowLeft'))
  }
  get occupied(){return this.field.run.active||this.ending.open}
  handle(e:KeyboardEvent){
    if(this.ending.open){
      if(e.code==='KeyE'&&!e.repeat)this.ending.close()
      return true
    }
    const run=this.field.run
    if(run.active){
      if(keyboard.includes(e.code))e.preventDefault()
      if(!e.repeat){
        if(['Escape','KeyS','ArrowDown'].includes(e.code))run.drop()
        else if(['Space','KeyW','ArrowUp'].includes(e.code) || e.code==='KeyE'&&run.phase==='roof')run.jump()
        else if(['KeyA','KeyD','ArrowLeft','ArrowRight'].includes(e.code))this.hero.onKeyDown(e.code)
      }
      return true
    }
    if(e.code==='Space' && !e.repeat && this.hero.isGrounded && atTower(this.hero.x,this.hero.floorY) &&
       !this.chapter.modal && !this.chapter.projection.visible){
      e.preventDefault()
      return this.interact()
    }
    return e.code==='KeyE' && !e.repeat && this.interact()
  }
  prompt():PromptTarget|null{
    const {x,floorY:y,isGrounded}=this.hero
    if(this.chapter.modal||this.occupied)return null
    if(atTower(x,y))return {
      id:'tower-roadside',x:TOWER_ENTRY_X,hintY:TOWER_Y-42,disabled:!isGrounded||!this.layout,
      promptText:this.layout?'[空格 / E] 起跳':this.layoutFailed?'暂不能登塔':'正在验收塔的路线…',
      label:this.layout?'风车塔 · 路边入口 · ↓ 随时跳下':'风车塔 · BFS 寻路',
    }
    if(Math.abs(x-LANTERN)<70)return {
      id:'lantern',x:LANTERN,hintY:ROAD_TOP-110,disabled:!isGrounded,
      promptText:'[E] 点亮种子灯',label:'尾声 · 留在风里的枝桠',
    }
    return null
  }
  interact(){
    if(this.occupied)return true
    const target=this.prompt()
    if(!target)return false
    if(target.disabled)return true
    if(target.id==='lantern')this.showEnding()
    else if(target.id==='tower-roadside'){
      this.chapter.projection.command('hide')
      const {x,floorY}=this.hero
      this.hero.sitAt(x,floorY,'left')
      this.field.run.start(x,floorY)
      this.field.run.jump()
    }
    return true
  }
  update(exploring:boolean,now:number){
    const {run}=this.field
    if(exploring && this.hero.x>=FIELD_EXIT_END)this.chapter.loadArchive()
    this.element.hidden=!exploring
    this.controls.hidden=!run.active
    this.message.hidden=now>=this.noticeUntil || this.ending.open
    if(!run.active)return
    if(run.grounded)this.lastDeck=run.stand
    const glide=run.phase==='glide',roof=run.phase==='roof'
    this.exit.hidden=run.phase==='drop'
    this.action.hidden=glide || this.exit.hidden
    this.progress.value=Math.max(0,run.h)
    if(this.exit.hidden){
      text(this.title,'落回麦田')
      text(this.hint,'左右移动选择落点')
      return
    }
    text(this.action,roof?'开伞　E':'跳跃　Space')
    text(this.title,roof?'顶楼　◆　风车观景台':glide?'滑翔　◆　风种 '+run.collected.size+' / '+flightSeeds.length:
      '风车塔　'+this.number(this.lastDeck)+' / '+(run.course.length-1))
    const kind=run.course[this.lastDeck+1]?.kind
    const life=run.crackLife(run.stand)
    text(this.hint,roof?'按 E 跳伞　·　↓ 直接落地':glide?'A / D 控伞　·　接住金色风种':
      life<2?'碎板　'+Math.max(0,life).toFixed(1)+'s　·　快跳！':
      kind==='spring'?'踏上绿弹板　·　松手自动弹射':kind==='ferry'?'蓝色平台往返移动　·　等它靠近':
      kind==='crack'?'橙色木板会碎　·　落地后接跳':'A / D 移动　·　空格跳跃　·　↓ 跳下')
  }
  private showEnding(){
    const dialog=this.ending
    this.hero.clearInputs()
    this.field.endingAt=performance.now()/1000
    this.field.endingSeed=this.chapter.planting?.seed??0
    soundEngine.play('clear')
    dialog.innerHTML=`<small>尾声　 /　风的标本</small>
      <h2>留下的那一枝</h2>
      <p>${this.field.endingSeed?'从票根 #'+this.field.endingSeed+' 里，落出一粒光。':'玻璃罩里，一颗种子还醒着。'}<br>
      ${this.summits?'站在塔顶时，我看见路在麦田里分了岔。':'沿着田埂走来，我把一条小路踩得很亮。'}<br>
      那些没有走过的路，成了枝叶间的风。</p>
      <div>栽下 ${this.chapter.plantCount} 棵树　·　登顶 ${this.summits} 次　·　单次最多收集 ${this.best} 枚风种</div>
      <footer><button>继续看展</button><button>重回麦田</button></footer>`
    const [close,again]=dialog.querySelectorAll('button')
    close.onclick=()=>dialog.close()
    again.onclick=()=>{dialog.close();this.goWest()}
    dialog.showModal()
  }
}
