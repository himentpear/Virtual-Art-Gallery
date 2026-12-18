import './playground.css'
import type { HeroController } from '../character/HeroController'
import type { PromptTarget } from '../types'
import { atTower, BELLS, bellAt, FIELD_EXIT_END, inField, LANTERN, PATH_Y, ROAD_TOP, TOWER } from './fieldTypes'
import { decks, flightSeeds, ROOF, type TowerEvent } from './TowerRun'
import type { FieldScene } from './FieldScene'
import type { Chapter } from './Chapter'
import { soundEngine } from './click/SoundEngine'

const text=(el:HTMLElement,s:string)=>{if(el.textContent!==s)el.textContent=s}
const keyboard=['KeyA','KeyD','ArrowLeft','ArrowRight','KeyW','ArrowUp','Space','KeyE','Escape']
const sounds = {
  jump:'move',spring:'spring',flag:'unlock',crack:'crumble',recover:'turn',
  roof:'clear',open:'exit',seed:'switch',land:'unlock',wind:'gate',
} as const

export class Playground {
  readonly element=document.createElement('div')
  private controls:HTMLElement
  private progress:HTMLProgressElement
  private hint:HTMLElement
  private title:HTMLElement
  private action:HTMLButtonElement
  private join:HTMLButtonElement
  private notes:HTMLElement
  private message:HTMLElement
  private ending=document.createElement('dialog')
  private keys=new Set<string>()
  private best=0
  private summits=0
  private duet=false
  private wind=false
  private noticeUntil=0
  private lastDeck=0
  constructor(private field:FieldScene, private hero:HeroController, private chapter:Chapter,
              private name:()=>string, private goWest:()=>void) {
    const el=this.element
    el.className='wind-ui'
    el.innerHTML=`
      <button class="wind-join" title="加入后，其他玩家可看到你的昵称与位置。再次点击退出。" hidden></button>
      <div class="wind-notes" hidden></div>
      <div class="wind-notice" role="status" hidden></div>
      <div class="wind-controls" hidden>
        <div class="wind-status">
          <strong></strong><progress max="${ROOF}"></progress><span></span>
        </div>
        <button class="wind-exit">返回麦田　Esc</button>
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
    this.join=el.querySelector('.wind-join')!
    this.notes=el.querySelector('.wind-notes')!
    this.message=el.querySelector('.wind-notice')!
    this.action=el.querySelector('.wind-action')!
    this.action.onpointerdown=e=>{e.preventDefault();field.run.jump()}
    this.action.onclick=e=>{if(!e.detail)field.run.jump()}
    el.querySelector<HTMLButtonElement>('.wind-exit')!.onclick=()=>this.returnToPath()
    for(const b of el.querySelectorAll<HTMLButtonElement>('[data-steer]')){
      b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);this.keys.add(b.dataset.steer!)}
      b.onlostpointercapture=()=>this.release(b.dataset.steer!)
    }
    this.join.onclick=()=>{
      if(field.room.status==='joining'||field.room.joined)field.room.leave()
      else {
        field.room.join(this.name())
        this.notice('在两座风铃下分别按 E · 两位旅人须在 6 秒内合奏',3600)
      }
      this.join.blur()
    }
    field.run.emit=event=>this.onEvent(event)
    window.addEventListener('pagehide',()=>field.room.leave())
  }
  private notice(message:string,ms=1800){
    this.noticeUntil=performance.now()+ms
    text(this.message,message)
    this.message.hidden=false
  }
  private onEvent(event:TowerEvent){
    const {run}=this.field
    soundEngine.play(sounds[event])
    if(event==='recover')this.notice('风把你送回了上一个落脚点',1000)
    if(event==='spring')this.notice('弹射 ↑　松开方向键自动落台',950)
    if(event==='flag')this.notice('已点亮存档旗',1050)
    if(event==='roof')this.summits++
    if(event==='wind')this.notice('合奏成功 · 上升气流直达第一面旗')
    if(event==='land'){
      this.best=Math.max(this.best,run.collected.size)
      this.field.landingAt=performance.now()/1000
      this.field.landingX=run.x
      this.returnToPath(run.x)
      this.notice('平安落地　◆　风种 '+this.number(run.collected.size)+' / 07　·　向右回到展厅',3500)
    }
  }
  private number(n:number){return String(n).padStart(2,'0')}
  private returnToPath(x=TOWER){
    this.field.run.exit()
    this.clear()
    this.hero.clearInputs()
    this.hero.sitAt(x,PATH_Y,'right')
    this.noticeUntil=0
    this.lastDeck=0
  }
  clear(){this.keys.clear()}
  release(code:string){this.keys.delete(code)}
  steer(){
    return Number(this.keys.has('KeyD')||this.keys.has('ArrowRight'))-Number(this.keys.has('KeyA')||this.keys.has('ArrowLeft'))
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
        if(e.code==='Escape')this.returnToPath()
        else if(['Space','KeyW','ArrowUp'].includes(e.code) || e.code==='KeyE'&&run.phase==='roof')run.jump()
        else this.keys.add(e.code)
      }
      return true
    }
    return e.code==='KeyE' && !e.repeat && this.interact()
  }
  prompt():PromptTarget|null{
    const {x,floorY:y,isGrounded}=this.hero
    if(this.chapter.modal||this.occupied)return null
    const room=this.field.room
    if(atTower(x,y))return {
      id:'tower-'+Number(room.wind>0),x:TOWER,hintY:ROAD_TOP-41,disabled:!isGrounded,
      promptText:room.wind?'[E] 乘风登塔':'[E] 攀登风车塔', label:room.wind?'合奏捷径已开启':'登顶后可跳伞',
    }
    const i=bellAt(x,y)
    if(i>=0)return {
      id:'bell'+i+room.status,x:BELLS[i],hintY:ROAD_TOP-64,disabled:!isGrounded,
      promptText:i?'[E] 敲响青铃':'[E] 敲响金铃',label:room.joined?'两人分敲双铃 · 限时 6 秒':'加入合奏可开启上升气流',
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
    else if(target.x===TOWER){
      this.chapter.projection.command('hide')
      this.hero.clearInputs()
      this.hero.sitAt(TOWER,ROAD_TOP,'left')
      this.field.run.start(this.field.room.wind>0)
    }else{
      const index=bellAt(this.hero.x,this.hero.floorY)
      this.field.room.strike(index)
      soundEngine.play(index?'switch':'unlock')
      if(!this.field.room.joined)this.notice('加入合奏，和旅伴各敲一座风铃')
    }
    return true
  }
  update(exploring:boolean,now:number){
    const {run,room}=this.field
    const inMeadow=exploring && inField(this.hero.x)
    if(!inMeadow && (room.joined || room.status==='joining'))room.leave()
    if(exploring && this.hero.x>=FIELD_EXIT_END)this.chapter.loadArchive()
    this.element.hidden=!exploring
    this.controls.hidden=!run.active
    this.join.hidden=!inMeadow||run.active||this.chapter.modal||this.chapter.projection.visible
    this.message.hidden=now>=this.noticeUntil || this.ending.open
    if(!this.join.hidden){
      const label=room.joined?
        (import.meta.env.DEV?'同机':'在线')+' '+(room.peers.size+1)+' 人　·　退出合奏':
        room.status==='joining'?'连接中 · 取消':room.status==='offline'?'已断开 · 重新加入':'♫　加入合奏'
      text(this.join,label)
    }
    if(room.wind>0 && !this.wind){
      this.duet=true
      soundEngine.play('clear')
      this.notice('双铃齐鸣　·　风车塔的上升气流已开启',3000)
    }
    this.wind=room.wind>0
    this.notes.hidden=this.join.hidden||!room.joined
    if(!this.notes.hidden){
      const notes=room.score.notes.map((n,i)=>(i?'青铃 ':'金铃 ')+(n&&n.until>Date.now()?Math.ceil((n.until-Date.now())/1000)+'s':'◇'))
      text(this.notes,this.wind?'风车塔捷径　'+Math.ceil(room.wind/1000)+'s':notes.join('　·　'))
    }
    if(!run.active)return
    if(run.grounded)this.lastDeck=run.stand
    const glide=run.phase==='glide',roof=run.phase==='roof'
    this.action.hidden=glide
    this.progress.value=Math.max(0,run.h)
    text(this.action,roof?'开伞　E':'跳跃　Space')
    text(this.title,roof?'顶楼　◆　风车观景台':glide?'滑翔　◆　风种 '+run.collected.size+' / '+flightSeeds.length:
      '风车塔　'+this.number(this.lastDeck)+' / '+(decks.length-1))
    const kind=decks[this.lastDeck+1]?.kind
    const life=run.crackLife(run.stand)
    text(this.hint,roof?'左右观景　·　按 E 跳伞回麦田':glide?'A / D 控伞　·　接住金色风种':
      life<2?'碎板　'+Math.max(0,life).toFixed(1)+'s　·　快跳！':
      kind==='spring'?'踏上绿弹板　·　松手自动弹射':kind==='ferry'?'蓝色平台往返移动　·　等它靠近':
      kind==='crack'?'橙色木板会碎　·　落地后接跳':'A / D 移动　·　空格跳向金色箭头')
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
      ${this.duet?'有人在另一头摇响风铃，风就有了回声。':'那些没有走过的路，成了枝叶间的风。'}</p>
      <div>栽下 ${this.chapter.plantCount} 棵树　·　登顶 ${this.summits} 次　·　单次最多收集 ${this.best} 枚风种</div>
      <footer><button>继续看展</button><button>重回麦田</button></footer>`
    const [close,again]=dialog.querySelectorAll('button')
    close.onclick=()=>dialog.close()
    again.onclick=()=>{dialog.close();this.goWest()}
    dialog.showModal()
  }
}
