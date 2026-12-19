import type { HeroController } from '../character/HeroController'
import type { GalleryScene } from '../scene/GalleryScene'
import { PATH_Y } from './fieldTypes'
import { hallFrame, HALL_DOOR, HALL_TITLE, PROLOGUE_CAPTIONS, TOUR_DURATION } from './prologueCaption'
import './westHall.css'

export class WestHallTour {
  readonly element = document.createElement('section')
  private caption = document.createElement('div')
  private heading = document.createElement('small')
  private line = document.createElement('p')
  private pause = document.createElement('button')
  private paused = false
  private completed = false
  private previousX = 0
  private entryY = PATH_Y
  get active(){ return !!this.gallery.hall }

  constructor(private gallery:GalleryScene, private hero:HeroController) {
    this.element.className='west-tour'
    this.element.hidden=true
    this.element.setAttribute('aria-label',HALL_TITLE)
    const back=document.createElement('button')
    back.textContent='返回大厅'
    back.onclick=()=>this.finish(false)
    this.pause.onclick=()=>this.togglePause()
    const controls=document.createElement('div')
    controls.className='west-controls'
    controls.append(this.pause,back)
    this.caption.className='west-caption'
    this.line.setAttribute('aria-live','polite')
    this.caption.append(this.heading,this.line)
    this.element.append(controls,this.caption)
  }

  start(replay=false){
    if(this.active || (this.completed && !replay))return false
    this.gallery.stopPatrol()
    this.gallery.resetManualPan()
    this.hero.clearInputs()
    this.hero.isRunning=false
    this.hero.controlsLocked=true
    this.entryY=this.hero.floorY
    this.hero.sitAt(HALL_DOOR,this.entryY,'right')
    this.hero.playPreviewClip('walk')
    this.gallery.hall=hallFrame(0)
    this.paused=false
    this.pause.textContent='暂停'
    this.element.hidden=false
    this.pause.focus({preventScroll:true})
    this.caption.style.opacity='0'
    return true
  }

  private togglePause(){
    this.paused=!this.paused
    this.pause.textContent=this.paused?'继续':'暂停'
    this.hero.playPreviewClip(this.paused || this.gallery.hall?.walk===1 ? 'idle':'walk')
  }

  key(e:KeyboardEvent){
    if(e.code==='Tab' || e.altKey || e.metaKey || e.ctrlKey)return
    if(e.code==='Enter' && e.target instanceof HTMLButtonElement && this.element.contains(e.target))return
    e.preventDefault()
    if(e.repeat)return
    if(e.code==='Escape')this.finish(false)
    if(e.code==='Space')this.togglePause()
  }

  private finish(done:boolean){
    this.completed ||= done
    this.gallery.hall=undefined
    this.element.hidden=true
    this.hero.clearInputs()
    this.hero.controlsLocked=false
    if(!done)this.hero.sitAt(538,282,'right')
    this.previousX=this.hero.x
  }

  update(dt:number,walking:boolean){
    const x=this.hero.x
    if(!this.active && walking && !this.completed && this.previousX<HALL_DOOR &&
       x>=HALL_DOOR && x-this.previousX<48)this.start()
    this.previousX=x
    const previous=this.gallery.hall
    if(!previous || this.paused || document.hidden)return
    const frame=hallFrame(previous.time+dt)
    this.gallery.hall=frame
    this.hero.x=frame.heroX
    this.hero.floorY=this.entryY+(PATH_Y-this.entryY)*frame.walk
    if(previous.walk<1 && frame.walk===1)this.hero.playPreviewClip('idle')
    if(frame.beat!==previous.beat){
      const cue=PROLOGUE_CAPTIONS[frame.beat]
      this.heading.textContent=HALL_TITLE+'　 /　0'+(frame.beat+1)+'　'+cue.name
      this.line.textContent=cue.line.replace(/，(?=就是|算法|而是)/,'，\n')
    }
    this.caption.style.opacity=String(frame.opacity)
    if(frame.time>=TOUR_DURATION)this.finish(true)
  }
}
