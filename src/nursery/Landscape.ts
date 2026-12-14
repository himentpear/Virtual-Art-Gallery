import { bayer4, createPixelSurface, hash2d, mulberry32, px } from '../scene/PixelCanvasBuilder'
import { BOOTH_WIDTH, FIELD_PAD, GRASS_EDGE, ROAD_TOP, PATH_Y } from './fieldTypes'

const landTop=ROAD_TOP-49
const roadY=ROAD_TOP+FIELD_PAD

export type Brush = CanvasRenderingContext2D
const mix = (a: number, b: number, t: number) => a + t * (b - a)
function noise(x: number, y: number) {
  const a = Math.floor(x), b = Math.floor(y)
  const dx = x - a, dy = y - b
  const u = dx * dx * (3 - 2 * dx), v = dy * dy * (3 - 2 * dy)
  return mix(mix(hash2d(a,b),hash2d(a+1,b),u),mix(hash2d(a,b+1),hash2d(a+1,b+1),u),v)
}
function turbulence(x: number, y: number) {
  let sum = 0
  for (let weight = 1; weight > .03; weight *= .6) {
    sum += (noise(x,y) - .5) * weight
    x = x * 2.06 + 41
    y = y * 2.06 + 69
  }
  return sum
}
export function light(c: Brush, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color)
  g.addColorStop(1,color.slice(0,7)+'00')
  c.fillStyle = g
  c.fillRect(x-r,y-r,r*2,r*2)
}
export function stroke(c: Brush, x: number,y: number, u: number,v: number, color: string, w = 1) {
  const n = Math.max(1, Math.ceil(Math.hypot(u-x,v-y)))
  c.fillStyle = color
  for(let i=0;i<=n;i++) c.fillRect(Math.round(mix(x,u,i/n)), Math.round(mix(y,v,i/n)),w,w)
}

// Model cloud density once. Sampling a second ray from the sun gives every
// scallop a warm rim and a cool shadow without a shader or an image asset.
function sky() {
  const { ctx:c, canvas } = createPixelSurface(896, 310)
  const g = c.createLinearGradient(20,0,28,302)
  for(const [i,color] of ['#527888','#80a5b1','#a1c3c2','#d9dbbc','#ffe1af'].entries()) g.addColorStop(i/4,color)
  c.fillStyle = g
  c.fillRect(0,0,896,310)
  const colors = ['#526579','#6a7786','#8d8990','#b6a49a','#e7bd98','#ffdaa9','#ffebc3']
  const d = new Float32Array(896*310)
  const puffs = [[68,211,87],[161,184,76],[231,152,86],[284,171,71],[339,200,64],[427,237,44],[710,223,54],[790,202,78],[871,158,119]]
  for(let y=0;y<309;y++) for(let x=0;x<896;x++){
    const a = turbulence(x/102,y/16)
    if(a > .25 && y>20) px(c,x,y,1,1,a>.44?'#59677d8a':'#e5ceac62')
    const h = turbulence(x/32,y/30)
    let density = -160
    for (const [u,v,r] of puffs) density = Math.max(density, r - Math.hypot(x-u,y-v))
    d[y*896+x] = Math.min(density + h*30 + a*8, 240 - y + a*50)
  }
  for(let y=1;y<290;y++) for(let x=0;x<896;x++){
    const j=y*896+x, z=d[j]
    const grain = (bayer4(x,y)-.5)
    if(z < grain*2) continue
    const rim = (z-d[j-897])*.26 + (z-(d[j-4485]??z))*.19 + (z-(d[j-21528]??z))*.082
    const tone = Math.round(2.0 + (187-y)*.025 + rim + grain*.9)
    px(c,x,y,1,1,colors[Math.min(6,Math.max(0,tone))])
  }
  for(let y=211;y<310;y++) for(let x=0;x<896;x++){
    const a = turbulence(x/100,y/9)
    if(a > .1 + (y-255)**2*.00014) px(c,x,y,1,1, a>.29?'#737982':'#ada4a0')
  }
  light(c, 102,130,280,'#ffe4ba63')
  const mist=c.createLinearGradient(0,223,0,310)
  mist.addColorStop(0,'#fff4d000')
  mist.addColorStop(1,'#ffcf9b97')
  c.fillStyle=mist
  c.fillRect(0,223,896,87)
  return canvas
}

function land(){
  const {canvas,ctx:c}=createPixelSurface(2200,160)
  const rand=mulberry32(438)
  for(let x=0;x<2200;x++){
    const h= Math.round(13+noise(x/92,3)*7+rand()*2)
    px(c,x,h,1,28,'#897970')
    px(c,x,h+3,1,14,'#675954')
    if(rand()<.09) px(c,x,h-2,3+Math.floor(rand()*8),3,'#645352')
  }
  const soils = ['#b38754','#936033','#695039','#845638','#554330','#c59465','#77512f','#332e25','#292820']
  for(let y=25;y<canvas.height;y++) {
    px(c,0,y,2200,1,soils[Math.min(8,Math.floor((y-25)/8))])
    for(let x=0;x<2200;x+=1+Math.floor(rand()*4)){
      const m=noise(x/60,y/4)
      px(c,x,y,Math.floor(2+rand()*8),1,m+rand()>.92?'#ffe4922d':'#37283937')
    }
  }
  // Keep the wheat strictly behind the same edge used for walking and planting.
  const start=ROAD_TOP-landTop
  for(let j=0;j<6500;j++){
    const x=rand()*2200,y=31+rand()*(start-31),h=(y-22)*rand()*.62
    const bright=rand()+noise(x/22,y/7)
    stroke(c,x,y,x+h*.33,y-h,bright>.9?'#d1974a':'#63402c')
    px(c,x+h*.33,y-h,1+Math.floor(rand()*2),2,bright>1.22?'#ffdf8e':'#946034')
    if(rand()<.026) px(c,x+h*.33,y-h,2,1,'#fff1bb')
  }
  for(let x=0;x<2200;x++){
    const end=Math.round(GRASS_EDGE-landTop+noise(x/66,56)*5)
    for(let y=start;y<end;y++){
      const depth=Math.abs(y+landTop-PATH_Y)
      const shade=noise(x/40,y/3)*.75+rand()*.25-depth*.014
      px(c,x,y,1,1,shade>.56?'#cca476':shade>.34?'#bc9060':shade>.13?'#a87b50':'#89582f')
    }
  }
  for (let i=0;i<1800;i++) {
    const x=rand()*2200,y=start+2+rand()*(GRASS_EDGE-ROAD_TOP-4)
    px(c,x,y,rand()*9+1,1,rand()>.5?'#ffe3a43d':'#3f221638')
  }
  for(let i=0;i<2800;i++){
    const x=rand()*2200,y=GRASS_EDGE-landTop+5+rand()*55
    stroke(c,x,y,x+6,y-8,rand()>.5?'#ac733244':'#282823b0',2)
  }
  for (const x of [168,623,1244,1472]) {
    for (const u of [x,x+60]) {
      px(c,u,start-26,4,26,'#483832')
      px(c,u,start-26,1,26,'#be9666')
    }
    px(c,x,start-20,64,4,'#64452f')
    px(c,x,start-20,64,1,'#dbaf7a')
    px(c,x,start-12,64,2,'#524134')
  }
  return canvas
}

// Sample the supplied 1310×1200 sprite once. The counter is centred at source
// x=650 and the foot of the booth is at y=1130. Keep nearest sampling in-world.
function kiosk() {
  const {ctx,canvas}=createPixelSurface(134,138)
  const image=new Image()
  image.onload=()=>{
    ctx.imageSmoothingEnabled=true
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(image,114,34,1072,1104,0,0,134,138)
  }
  image.src=new URL('./seed-booth.png',import.meta.url).href
  return canvas
}

export class Landscape {
  readonly clouds=sky()
  private ground=land()
  private shop=kiosk()
  private stems=Array.from({length:860},(_,i)=>({
    x:hash2d(i,5)*740, y:GRASS_EDGE+FIELD_PAD+14+hash2d(i,4)*36, h:5+hash2d(i,2)*17, shade:hash2d(i,0)
  }))

  draw(c:Brush,left:number,time:number,shopX:number) {
    const skyX=Math.max(0,Math.min(896-c.canvas.width,Math.round(95+(left-620)*.085+Math.sin(time*.019)*43)))
    c.drawImage(this.clouds,-skyX,0)
    c.drawImage(this.ground,-left-100,landTop+FIELD_PAD)
    const poleX=Math.round(left*.32)%138
    for(let i=-1;i<6;i++){
      const x=i*138-poleX
      const wireY=roadY-52
      px(c,x,wireY-3,2,29,'#4c4141')
      for(let k=0;k<3;k++)px(c,x-3,wireY+k*3,9,1,'#5e5050')
      for(let j=1;j<138;j++)px(c,x+j,wireY+Math.sin(j/138*Math.PI)*5,1,1,'#57423a55')
    }
    const x=Math.round(shopX-left)
    if(x>-95 && x<772){
      for(let i=0;i<13;i++)px(c,x-BOOTH_WIDTH/2+i*2,roadY-3+i,BOOTH_WIDTH,1,i<5?'#28192780':'#402a3457')
      c.drawImage(this.shop,x-67,roadY-137)
      light(c,x+51,roadY-80,19+Math.sin(time*4)*2,'#ffcc629b')
      light(c,x,roadY-68,11+Math.cos(time*3),'#ffda7177')
    }
    const sun=120+Math.cos(time*.09)*30
    light(c,sun,125,235,'#ffdda042')
    for(let i=0;i<4;i++){
      c.fillStyle='#fff3ae12'
      c.beginPath()
      c.moveTo(sun+i*39,118)
      c.lineTo(sun+i*50+153,370)
      c.lineTo(sun+i*50+194,370)
      c.fill()
    }
    // Cloud shadows roll over the entire field.
    const stripe=340+360*Math.sin(time*.15)-left*.21
    const g=c.createLinearGradient(stripe-250,280,stripe+260,299)
    g.addColorStop(0,'#32234400'); g.addColorStop(.5,'#36294450'); g.addColorStop(1,'#38283200')
    c.fillStyle=g;c.fillRect(0,roadY,c.canvas.width,110)
    for (let i=0;i<6;i++){
      const u=(100+i*12+time*9-left*.09)%850
      const v=87+Math.sin(i)*13+Math.sin(time+i)*3
      const flap=Math.round(Math.sin(time*4+i*3)*2)
      stroke(c,u-3,v+flap,u,v,'#394459')
      stroke(c,u,v,u+3,v+flap,'#394459')
    }
  }

  wind(c:Brush,left:number,t:number){
    for(const [i,s] of this.stems.entries()){
      const x=((s.x-left*1.15)%740+740)%740-18
      const bend=s.h*(.26+.18*Math.sin(x*.036-t*2.4)+.09*Math.sin(x*.08+t*3.3))
      const y=s.y-s.h
      const shade=s.shade + .15*Math.sin(x*.022-t*1.6)
      stroke(c,x,s.y,x+bend,y,shade<.5?'#362e20':shade<.8?'#765022':'#c18943')
      stroke(c,x+bend,y,x+bend+3,y-4,shade>.82?'#edb854':'#6a4721',1)
      if(shade>1.04)px(c,x+bend+3,y-4,2,1,'#fff1b5')
      if(i%21===0){
        px(c,x+bend-1,y-3,4,2,'#fff1c5')
        px(c,x+bend,y-4,2,4,'#ffecb7')
        px(c,x+bend,y-3,2,2,'#d18a35')
      }
    }
    for(let i=0;i<72;i++){
      const x=(i*107+t*(4+i%7)+900-left*.5)%680, y=193+i*73%151+Math.sin(t+i)*7
      if(Math.sin(i+t)>.6)light(c,x,y,5,'#ffd676a6')
      px(c,x,y,1+(i%2),1,'#fff2beaf')
    }
  }
}
