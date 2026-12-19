import { Sprite } from 'pixi.js'
import { bayer4, createPixelSurface, hash2d, mulberry32, px, surfaceToNearestTexture } from '../scene/PixelCanvasBuilder'
import { Landscape, light, stroke, type Brush } from './Landscape'
import { growthFor, type Growth } from './seed'
import { atBooth, BOOTH, BOOTH_WIDTH, FIELD_EXIT_END, FIELD_LEFT, FIELD_PAD, FIELD_RIGHT, FIELD_TRANSITION_START, TOWER, inField, type Plant } from './fieldTypes'
import { trunkAt, type Trunk } from './treeCollision'
import type { HeroTelemetry } from '../types'
import { TowerRun } from './TowerRun'
import { WindArt, parachute } from './WindArt'
import { drawLantern } from './Lantern'
import { LANTERN } from './fieldTypes'

const clamp = (n: number) => Math.max(0, Math.min(1,n))
const ramp = (a: number,b: number,n: number) => clamp((n-a)/(b-a))

// A feathered, pixel-dithered window around the visitor. It only cuts into
// trees in front of the hero, before the foreground wheat is painted.
function canopyMask() {
  const {canvas,ctx}=createPixelSurface(48,60)
  for(let y=0;y<60;y++)for(let x=0;x<48;x++){
    const distance=Math.hypot((x-24)/23,(y-30)/26)
    const fade=.8*ramp(1,.6,distance)
    ctx.globalAlpha=Math.floor(fade*5+bayer4(x,y))/5
    ctx.fillRect(x,y,1,1)
  }
  return canvas
}

interface Limb { x:number; y:number; angle:number; gold:boolean }
function paintTree(c: Brush, seed: number, growth: Growth, age: number) {
  const r=mulberry32(seed)
  const sprout=ramp(0,.9,age), prune=ramp(3.4,4.55,age)
  const root={ x:94+Math.floor(r()*11), y:150-29*sprout, angle:(r()-.4)*.4, gold:true }
  const nodes:Limb[]=[root]
  const trace = [{x:96,y:150},root]
  const height=growth.solution.length
  const wood=['#432c28','#6a432c','#ad6a35','#e0a85a']
  const foliage=['#4c4929','#706328','#8d782e','#bea338','#ecc258','#ffda81']
  if(r()>.55) foliage.splice(0,4,'#2b4931','#4b5f30','#758338','#abb04a')
  const branch=(a:{x:number;y:number},b:{x:number;y:number},w:number)=>{
    stroke(c,a.x-w/2,a.y-w/2,b.x-w/2,b.y-w/2,wood[0],w+1)
    stroke(c,a.x-w/2,a.y-w/2,b.x-w/2,b.y-w/2,wood[w>1?1:2],w)
    if(w>1)stroke(c,a.x-w/2,a.y,b.x-w/2,b.y,wood[3])
  }
  branch(trace[0],root,1+Math.round(5*sprout))
  for(let i=0;i<7;i++)stroke(c,96,145,96+(r()-.5)*43*sprout,151+r()*3,wood[i%3],2)
  if(age<1.3)for(const dir of [-1,1]) {
    stroke(c,root.x,root.y,root.x+dir*8*sprout,root.y-5*sprout,'#64883f',3)
    px(c,root.x+dir*6*sprout,root.y-6*sprout,4,2,'#ccd948')
  }
  // No edges are visible during germination. Avoid walking the full BFS tree for each seed.
  if(age<.62){
    light(c,96,149,24*(1-.16*age),'#fff392ba')
    return
  }
  const leaves: {u:number;v:number;shade:number;size:number}[]=[]
  for (const e of growth.edges) {
    const parent=nodes[e.parent]
    const turn=e.action==='L'?-1:e.action==='R'?1:0
    const angle=parent.angle*.76+turn*(.64+r()*.48)+(r()-.47)*.38
    const step=(112/height)*(.84+r()*.38)
    const progress=ramp(.62+2.62*(e.depth-1)/height,.62+2.62*e.depth/height,age)
    const length=step*progress*(e.child<0?.62:1)
    const x=parent.x+length*Math.sin(angle)*1.16
    const y=parent.y-length*(.36+.64*Math.cos(angle))
    const gold=parent.gold && growth.solution[e.depth-1]===e.action && e.child>=0
    if(e.child>=0) nodes[e.child]={ x,y,angle,gold }
    if(gold) trace.push({x,y})
    if(e.child<0) {
      if(progress>0 && prune<1) {
        stroke(c,parent.x,parent.y,x,y,'#995237')
        px(c,x+prune*(9+e.parent%19),y+prune*prune*49,3,2,'#df7132')
      }
    } else {
      const w=1+Math.floor(4*(1-e.depth/height)**2)
      if(progress>0)branch(parent,{x,y},w)
      if(e.depth>=height*.52) {
        for(let j=0;j<18;j++){
          const t=r()*Math.PI*2, dist=r()*13, v=Math.sin(t)*dist*.6
          const shade=Math.min(5, Math.max(0,Math.floor(r()*4-v*.32)))
          const size=2+Math.floor(r()*4)
          if(progress>.5)leaves.push({u:x+Math.cos(t)*dist,v:y+v,shade,size})
        }
      }
    }
  }
  for(const p of leaves)px(c,p.u,p.v,p.size,2,foliage[p.shade])
  const reach=ramp(4.05,4.97,age)*trace.length
  for(let i=1;i<reach;i++){
    const a=trace[i-1],b=trace[i]
    stroke(c,a.x,a.y,b.x,b.y,'#ffb641',2)
    stroke(c,a.x,a.y,b.x,b.y,'#fff7ab')
    light(c,b.x,b.y,10,'#ffbd47bd')
    px(c,b.x-2,b.y-2,5,5,'#ffdb72')
    px(c,b.x-1,b.y-1,3,3,'#fffde5')
  }
  if(age<5)light(c,96,149,24*(1-.16*age),'#fff392ba')
}

class Tree {
  private growth:Growth
  private readonly size:number
  readonly trunk:Trunk
  private surface=createPixelSurface(192,160)
  private lastPaint=-1
  private born?:number
  private recordFlash=0
  constructor(public data:Plant,private readonly mode:'arrival'|'planted'|'grown') {
    if(mode==='planted')this.born=performance.now()/1000
    this.growth=growthFor(data)
    this.size=.60+.22*hash2d(data.seed,1)
    this.trunk=trunkAt(data.x,data.y,this.size)
  }
  refresh(plant:Plant) {
    if(plant.best && plant.best.moves!==this.data.best?.moves && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      this.recordFlash=performance.now()/1000
    this.data=plant
    return this
  }
  labels(c:Brush,x:number,y:number,t:number,age:number,near:boolean) {
    if(age<3.4)return
    const name=(value:string) => {
      const chars=Array.from(value)
      return chars.length<=8?value:chars.slice(0,7).join('')+'…'
    }
    const best=this.data.best
    const crown=best?(near?name(best.name)+' · ':'')+best.moves+' 步':near?'待挑战':'—'
    const flash=t-this.recordFlash
    c.save()
    c.translate(Math.round(x),Math.round(y))
    c.font='10px "Cubic 11", "Microsoft YaHei", sans-serif'
    c.textAlign='center'
    c.textBaseline='middle'
    const tag=(s:string,yy:number,bg:string,border:string,ink:string)=> {
      const width=Math.ceil(c.measureText(s).width)+8
      px(c,-Math.ceil(width/2),yy-6,width,13,border)
      px(c,-Math.ceil(width/2)+1,yy-5,width-2,11,bg)
      c.fillStyle=ink
      c.fillText(s,0,yy+1)
    }
    const wood=Math.round(-23*this.size)
    px(c,-8,wood-10,1,7,'#6d462b')
    px(c,7,wood-10,1,7,'#6d462b')
    tag(name(this.data.name),wood,'#a87342','#5a3527','#fff3cc')
    const high=Math.round(-154*this.size)
    const glow=this.recordFlash>0 && flash>=0 && flash<1.1
    tag(crown,high,glow?'#b18036':'#392f2a',best?'#8f6b3b':'#675747',glow?'#fffbd6':best?'#ffdf83':'#eddfc0')
    c.restore()
  }
  ageAt(t:number,visible:boolean) {
    if(this.mode==='grown')return 6
    if(this.mode==='arrival'){
      // Preloading, archive visits and offscreen trees must not consume the animation.
      if(this.born===undefined){
        if(!visible)return 0
        this.born=t+.45*hash2d(this.data.seed,7)
      }
      return Math.max(0,t-this.born)*2
    }
    return Math.max(0,t-this.born!)
  }
  shadow(c:Brush,x:number,y:number,age:number) {
    const size=this.size*(.1+.9*ramp(0,3.24,age))
    c.fillStyle='#32202b59'
    c.beginPath()
    c.ellipse(x+23*size,y,47*size,4*size,0,0,Math.PI*2)
    c.fill()
  }
  draw(c:Brush, x:number, y:number, t:number, age:number, highlighted:boolean) {
    // Cache the mature crown. During a group arrival, update only the growth
    // texture at a lower cadence; wind and lighting still follow the scene.
    if(this.lastPaint<5 && (this.mode!=='arrival' || age>=5 || age-this.lastPaint>=.1)){
      this.surface.ctx.clearRect(0,0,192,160)
      paintTree(this.surface.ctx,this.data.seed,this.growth,age)
      this.lastPaint=age
    }
    c.save()
    c.translate(x,y)
    c.scale(this.size,this.size)
    c.transform(1,0,.013*Math.sin(t*1.6+this.data.x),1,0,0)
    c.drawImage(this.surface.canvas,-96,-150)
    if(highlighted){
      c.save()
      c.globalCompositeOperation='lighter'
      c.globalAlpha=.24
      c.shadowColor='#ffcb57'
      c.shadowBlur=4
      c.drawImage(this.surface.canvas,-96,-150)
      c.restore()
    }
    if(age>3.45){
      for(let i=0;i<(age<5.8?42:6);i++){
        const f=(t*.34+i*.171)%1
        const u=Math.sin(i*13)*50+f*46+Math.sin(f*9+i)*7
        const v=-90+f*88+Math.cos(i)*20
        px(c,u,v,3,1,i%2?'#ffcd68':'#a97325')
        px(c,u+2,v-1,2,1,'#fce19c')
      }
    }
    c.restore()
  }
}

const W=704,H=360+2*FIELD_PAD
export class FieldScene {
  readonly run=new TowerRun()
  readonly art=new WindArt()
  endingAt=0
  endingSeed=0
  landingAt=0
  landingX=0
  landingY=0
  readonly landscape=new Landscape()
  private surface=createPixelSurface(W,H)
  readonly sprite=new Sprite(surfaceToNearestTexture(this.surface))
  private front=createPixelSurface(W,H)
  private cutout=canopyMask()
  readonly foreground=new Sprite(surfaceToNearestTexture(this.front))
  private trees:Tree[]=[]
  private firstForest=true
  private footprints:Trunk[]=[]
  get trunks():readonly Trunk[]{return this.footprints}
  private last=-1
  private focus=0
  nearTree?:Plant
  hallFade?:number
  amount=0
  get zoom(){ return this.focus }

  setTrees(plants: Plant[], fresh=0) {
    const animate=this.firstForest && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    this.trees=plants.map(p=>this.trees.find(tree=>tree.data.seed===p.seed)?.refresh(p) ??
      new Tree(p,p.seed===fresh?'planted':animate?'arrival':'grown')).sort((a,b)=>a.data.y-b.data.y)
    if(plants.length)this.firstForest=false
    this.footprints=this.trees.map(tree=>tree.trunk)
  }

  update(cx:number, hero:HeroTelemetry, exploring:boolean, patrol:boolean,dt:number) {
    const {x:heroX,floorY,jumpZ}=hero
    const t=performance.now()/1000
    const here=patrol?cx:heroX
    const a=this.hallFade ?? (exploring?Math.min(ramp(FIELD_TRANSITION_START,FIELD_LEFT,here),ramp(FIELD_EXIT_END,FIELD_RIGHT,here)):0)
    this.sprite.alpha=this.foreground.alpha=this.hallFade ?? 1
    this.amount=a
    const lantern=exploring && cx>LANTERN-460
    this.sprite.visible=a>0||lantern
    this.foreground.visible=a>0
    const run=this.run
    const near=patrol?0:1-clamp(Math.abs(heroX-BOOTH)/(BOOTH_WIDTH/2))
    this.focus+=(near*a-this.focus)*(1-Math.exp(-dt*3))
    this.nearTree=undefined
    if(exploring && !patrol && !run.active && inField(heroX) && !atBooth(heroX)){
      let closest=31
      for(const tree of this.trees){
        const d=Math.abs(tree.data.x-heroX)
        if(d<closest){
          closest=d
          this.nearTree=tree.data
        }
      }
    }
    if(!a && !lantern) return
    const left=Math.round(cx)-W/2
    this.sprite.position.set(left,-FIELD_PAD)
    this.foreground.position.copyFrom(this.sprite.position)
    const footX=Math.round(heroX), footY=Math.round(floorY)
    const lift=Math.round(jumpZ*(1-.43*a))
    if(!run.active && t-this.last<1/32 && left===this.lastLeft && footX===this.lastX && footY===this.lastY && lift===this.lastLift) return
    this.last=t
    this.lastLeft=left
    this.lastX=footX
    this.lastY=footY
    this.lastLift=lift
    const c=this.surface.ctx
    const mask=this.front.ctx
    mask.clearRect(0,0,W,H)
    c.clearRect(0,0,W,H)
    if(!a){
      drawLantern(c,LANTERN-left,t,this.endingAt,this.endingSeed)
      this.sprite.texture.source.update()
      return
    }
    const rise=Math.round(run.scroll)
    this.landscape.draw(c,left,t,BOOTH,rise)
    c.save()
    c.translate(0,rise)
    this.art.draw(c,left,t,run)
    c.restore()
    let occluded=false
    const tags:{tree:Tree;x:number;y:number;age:number;near:boolean}[]=[]
    for(const tree of this.trees){
      const p=tree.data
      const x=p.x-left
      if(x< -100||x>W+100)continue
      const y=p.y+FIELD_PAD+rise
      if(y>H+140) continue
      const inFront=p.y+rise>footY && !run.active && Math.abs(p.x-TOWER)>=150
      const age=tree.ageAt(t,a>=.85 && Math.abs(p.x-cx)<=320 && y<H)
      tree.shadow(c,x,y,age)
      if(Math.abs(p.x-TOWER)<150)c.globalAlpha=.42
      tree.draw(inFront?mask:c,x,y,t,age,p===this.nearTree)
      c.globalAlpha=1
      if(!run.active && a>.85)tags.push({tree,x,y,age,near:p===this.nearTree})
      if(inFront && Math.abs(p.x-footX)<106)occluded=true
    }
    if(occluded){
      mask.save()
      mask.globalCompositeOperation='destination-out'
      mask.drawImage(this.cutout,footX-left-24,footY+FIELD_PAD-lift-50)
      mask.restore()
    }
    if(run.phase==='glide'){
      parachute(c,heroX-left,footY+FIELD_PAD,t,Math.min(1,run.glideTime*3),run.vx)
    }
    if(!run.active || run.grounded)for(let j=0;j<5;j++)px(c,heroX-left-11+j*2,floorY+FIELD_PAD-2+j,21,1,'#3e2e3255')
    const land=t-this.landingAt
    if(this.landingAt && land<1.1)for(let i=0;i<36;i++){
      px(mask,this.landingX-left+land*Math.sin(i)*68,FIELD_PAD+this.landingY+land*(98*land-95-30*hash2d(i,4)),3,2,i%2?'#fff6b2':'#df8b33')
    }
    mask.save()
    mask.translate(0,rise)
    if(rise<84)this.landscape.wind(mask,left,t)
    mask.restore()
    // Spatial, reversible pixel erosion. Upper masonry blows away before the floor.
    if(a<1 && this.hallFade===undefined) {
      const tile=6
      for(let y=0;y<H;y+=tile)for(let x=-((left%tile+tile)%tile);x<W;x+=tile){
        const wx=Math.floor((x+left)/tile)
        const threshold=here>FIELD_RIGHT
          ?hash2d(wx,y,97)*.28+(1-y/H)*.18+x/W*.54
          :hash2d(wx,y,97)*.36+y/H*.36+(1-x/W)*.28
        if(threshold>a){
          c.clearRect(x,y,tile,tile)
          mask.clearRect(x,y,tile,tile)
        }
        if(Math.abs(threshold-a)<.017){
          const drift=hash2d(wx,y,10)
          px(c,x+drift*29,y-26*drift,2,2,drift<.5?'#ffc96c':'#ffffda')
        }
      }
    }
    if(lantern)drawLantern(c,LANTERN-left,t,this.endingAt,this.endingSeed)
    for(const tag of tags.filter(tag=>!tag.near))tag.tree.labels(mask,tag.x,tag.y,t,tag.age,false)
    const nearTag=tags.find(tag=>tag.near)
    if(nearTag)nearTag.tree.labels(mask,nearTag.x,nearTag.y,t,nearTag.age,true)
    this.sprite.texture.source.update()
    this.foreground.texture.source.update()
  }
  private lastLeft=0
  private lastX=0
  private lastY=0
  private lastLift=0
}
