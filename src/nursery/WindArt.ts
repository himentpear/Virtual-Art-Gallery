import { createPixelSurface, mulberry32, px } from '../scene/PixelCanvasBuilder'
import { light, stroke, type Brush } from './Landscape'
import { BELLS, FIELD_PAD, ROAD_TOP, TOWER } from './fieldTypes'
import { decks, flightSeeds, ROOF, type TowerRun } from './TowerRun'
import type { PlayRoom } from './PlayRoom'

const ink='#382b36', cedar='#854535', ochre='#cb7743', gold='#ffbc60', ivory='#fff3bf', jade='#30847b'
const base=ROAD_TOP+FIELD_PAD
function spark(c:Brush,x:number,y:number,s:number,tint=ivory){
  px(c,x-s,y,s*2+1,1,tint)
  px(c,x,y-s,1,s*2+1,tint)
}

function pennant(c:Brush,x:number,y:number,t:number,color:string,length=22){
  for(let i=0;i<length;i++){
    const v=y+Math.sin(i*.35-t*5)*i/10
    const h=10-Math.floor(i/length*9)
    px(c,x+i,v,1,h,color)
    px(c,x+i,v,1,1,ivory)
    px(c,x+i,v+h,1,1,cedar)
  }
}

// Bake the sunlit timber, bolts and creeping vines once. The mechanisms, windsock
// and sail are separate so the collision surfaces share their exact coordinates.
function trestle(){
  const {ctx:c,canvas}=createPixelSurface(328,ROOF+10)
  c.translate(164,ROOF)
  const rand=mulberry32(371)
  for(let i=0;i<7;i++){
    const y=-i*76, w=54-i*3
    for(const sign of [-1,1]){
      const x=sign*w, u=sign*(w-3)
      stroke(c,x-2,y-6,-u-2,y-78,'#56333a',5)
      stroke(c,x-2,y-6,-u-2,y-78,'#b96440',2)
      stroke(c,x-5,y-8,u-5,y-80,ink,10)
      stroke(c,x-4,y-8,u-4,y-80,cedar,7)
      stroke(c,x-4,y-8,u-4,y-80,ochre,4)
      stroke(c,x-4,y-8,u-4,y-80,'#e9a65e')
      for(let j=0;j<20;j++){
        const d=rand()*67
        px(c,x-3+rand()*4-sign*d/26,y-d-6,1,rand()*6,j%3?'#59303965':'#ffc7768c')
      }
      px(c,x-7,y-9,14,9,ink)
      px(c,x-6,y-8,12,6,'#50616a')
      px(c,x-4,y-7,3,2,'#b5bb9b')
      px(c,x+3,y-6,2,2,ink)
    }
    px(c,-w-4,y-12,w*2+8,6,'#54323a')
    px(c,-w-4,y-12,w*2+8,2,ochre)
    px(c,-5,y-45,10,9,ink)
    px(c,-4,y-44,8,6,'#616267')
    px(c,-2,y-43,3,3,gold)
    for(let j=0;j<5;j++){
      let x=(rand()-.5)*w*2
      for(let n=0;n<rand()*12;n++){
        x+=rand()*5-2
        px(c,x,y-12+n*3,5,4,'#365448')
        px(c,x-2,y-13+n*3,4,2,n%3?'#7d9438':'#b4b839')
      }
    }
  }
  // Ground floor ticket arch, shingled canopy and lit fanlight.
  for(let i=-4;i<=4;i++){
    px(c,i*9-4,-56,9,55,ink)
    px(c,i*9-4,-55,8,54,i%2?cedar:'#a05534')
    px(c,i*9-4,-55,1,53,'#cc784a')
  }
  px(c,-17,-42,34,42,ink)
  px(c,-14,-45,28,42,ink)
  px(c,-12,-42,24,12,gold)
  px(c,-1,-42,2,12,cedar)
  px(c,-12,-37,24,2,cedar)
  for(let i=0;i<10;i++){
    const w=34+i*2
    px(c,-w,-68+i*2,w*2,3,ink)
    px(c,-w+2,-68+i*2,w*2-4,2,i%3?'#306364':'#528f78')
    for(let k=0;k<9;k++)px(c,(k-4)*w/4,-68+i*2,2,2,'#9cb27e')
  }
  px(c,-54,-49,108,4,ink)
  px(c,-54,-49,108,1,gold)
  // Lookout cabin immediately under the roof.
  px(c,-48,-ROOF,96,39,ink)
  for(let i=0;i<8;i++){
    px(c,-46+i*12,-ROOF+6,9,22,'#925345')
    px(c,-45+i*12,-ROOF+10,7,15,'#ffd674')
    px(c,-45+i*12,-ROOF+10,7,6,'#fff5bd')
  }
  px(c,-49,-ROOF+32,98,3,ochre)
  for(let i=0;i<6;i++){
    px(c,-44+i*16,-ROOF-21,2,21,'#694239')
  }
  px(c,-45,-ROOF-22,84,2,cedar)
  px(c,-45,-ROOF-22,84,1,ivory)
  return canvas
}

function sails(c:Brush,t:number){
  const x=-60,y=-ROOF-65
  px(c,x-3,y,6,68,ink)
  px(c,x-2,y,2,68,gold)
  light(c,x,y,68,'#ffdc7950')
  for(let b=0;b<8;b++){
    const a=b*Math.PI/4+t*.82, u=Math.cos(a),v=Math.sin(a)
    stroke(c,x,y,x+47*u,y+47*v,ink,2)
    for(let i=15;i<48;i++){
      const width=3+Math.floor((i-15)/5)
      stroke(c,x+i*u,y+i*v,x+i*u-v*width,y+i*v+u*width,i>40?'#cc5033':i>37?ochre:ivory,2)
    }
  }
  px(c,x-6,y-6,13,13,cedar)
  px(c,x-4,y-4,9,9,gold)
  spark(c,x,y,3)
  px(c,32,-ROOF-54,3,54,ink)
  pennant(c,35,-ROOF-54,t,'#e2603e',44)
}

function platform(c:Brush,i:number,x:number,t:number,run:TowerRun){
  const {kind,w,h}=decks[i]
  let y=-h
  const life=run.crackLife(i)
  if(life<=0){
    for(let n=0;n<8 && life>-.7;n++)px(c,x-w/2+n*5,y+life*life*180+life*(n%3)*12,4,3,ochre)
    return
  }
  if(life<.55)x+=Math.sin(t*60)*2
  const age=run.springAge(i)
  if(kind==='spring'){
    const compression=age<.1?age*70:age<.46?-5*Math.exp((.1-age)*7)*Math.cos((age-.1)*27):0
    px(c,x-w/2,y+12,w,5,ink)
    for(const dir of [-1,1]){
      for(let j=0;j<4;j++){
        const a=y+compression+(12-compression)*j/4
        const b=y+compression+(12-compression)*(j+1)/4
        const u=x+dir*11,offset=j%2?5:-5
        stroke(c,u+offset,a,u-offset,b,ink,3)
        stroke(c,u+offset,a,u-offset,b,'#bfffd6')
      }
    }
    y+=compression
    const wave=age<.6?age*50:t*11%8
    light(c,x,y,23,'#5affc8a3')
    for(let j=0;j<2;j++)for(const d of [-1,1]){
      const v=y-7-wave-j*5
      stroke(c,x,v,x+d*5,v+4,'#1e5055',3)
      stroke(c,x,v,x+d*5,v+4,'#93ffcd',2)
    }
  }
  if(kind==='ferry'){
    px(c,decks[i].x-46,y+4,92,2,'#454353')
    for(const s of [-1,1])px(c,decks[i].x+s*44-2,y+2,4,6,ivory)
  }
  if(kind==='flag'){
    const u=x+(x<0?-1:1)*(w/2-7)
    px(c,u,y-34,2,34,ink)
    pennant(c,u+2,y-34,t,i<=run.check?jade:'#ec633e')
    light(c,u+2,y-34,14,'#ffdb7280')
    spark(c,u,y-35,2)
  }
  const color=kind==='spring'?'#72ffc9':kind==='ferry'?'#65dcfd':kind==='crack'?'#ff8750':gold
  const l=x-w/2
  px(c,l-1,y,w+2,kind==='spring'?5:9,ink)
  px(c,l,y,w,3,color)
  px(c,l+1,y,w-2,1,ivory)
  if(kind!=='spring'){
    px(c,l+1,y+4,w-2,3,kind==='ferry'?'#286c8a':cedar)
    for(let j=3;j<w-1;j+=9)px(c,l+j,y+4,2,2,gold)
  }
  if(kind==='crack'){
    for(let j=7;j<w-4;j+=11)stroke(c,l+j,y,l+j-4,y+6,ink,2)
    if(life<2)px(c,l,y-3,w*life/1.6,2,'#ff4b32')
  }
  if(kind==='ferry')for(const d of [-1,1])for(const s of [-1,1])
    stroke(c,x+7*d,y+4,x+3*d,y+4+s*3,'#a5ffff')
}

export function parachute(c:Brush,x:number,y:number,t:number,open:number,drift:number){
  const w=Math.max(3,Math.round(36*open))
  const top=y-38-24*open+Math.sin(t*4)*2, cx=x+Math.sin(t*3)*4-drift*.06
  for(const side of [-1,1])for(const f of [.44,.92]){
    stroke(c,x+side*5,y-21,cx+side*w*f,top+15,'#523342')
  }
  for(let i=-w;i<=w;i++){
    const n=i/w, k=Math.min(6,Math.floor((n+1)*3.5))
    const v=top+17*(1-Math.sqrt(1-n*n))
    const bottom=top+19+Math.cos(n*7*Math.PI)*1.8
    px(c,cx+i,v-1,1,bottom-v+3,ink)
    px(c,cx+i,v,1,bottom-v,k%2?ivory:k===0||k===6?cedar:'#e65635')
    px(c,cx+i,v,1,2,k%2?'#fffef2':'#ffad63')
    px(c,cx+i,bottom-2,1,2,k%2?gold:'#982e28')
  }
  spark(c,cx,top+8,3)
}

export class WindArt {
  private frame=trestle()
  scale=.34
  draw(c:Brush,left:number,t:number,run:TowerRun,room:PlayRoom){
    const x=TOWER-left
    for(let i=0;i<2;i++){
      const u=BELLS[i]-left
      const remaining=(room.score.notes[i]?.until??0)-Date.now()
      const lit=remaining>0 || room.wind>0
      const tint=i?'#82ffdb':'#ffd75c'
      px(c,u-12,base-5,24,5,ink)
      px(c,u-10,base-5,20,2,tint)
      px(c,u-11,base-41,3,37,cedar)
      px(c,u-12,base-42,25,3,ink)
      px(c,u-12,base-42,25,1,gold)
      const v=u+2+Math.sin(t*(lit?12:2))*(lit?6:1.5)
      stroke(c,u+2,base-40,v,base-33,ink)
      light(c,v,base-25,lit?33:16,tint+(lit?'bb':'66'))
      px(c,v-7,base-32,14,12,ink)
      px(c,v-5,base-33,10,13,tint)
      px(c,v-8,base-23,16,3,cedar)
      px(c,v-7,base-23,14,1,ivory)
      px(c,v-1,base-20,3,4,gold)
      pennant(c,u-10,base-48,t,i?jade:'#d5422e',16)
      if(lit) {
        spark(c,v,base-29,3)
        px(c,u-12,base-54,24*Math.max(0,remaining)/6000,2,tint)
        for(let j=0;j<20;j++){
          const f=(t*.48+j*.173)%1
          spark(c,u+f*(TOWER-BELLS[i]),base-20-Math.sin(f*3)*68+Math.sin(j*5)*9,j%2+1,tint)
        }
      }
    }
    if(x>-200 && x<904){
      c.save()
      c.translate(x,base)
      px(c,-74*this.scale,0,150*this.scale,3,'#4825336b')
      c.scale(this.scale,this.scale)
      c.drawImage(this.frame,-164,-ROOF)
      sails(c,t)
      for(let i=0;i<decks.length;i++)platform(c,i,run.deckX(i)-TOWER,t,run)
      light(c,0,-32,32,'#ffcc696b')
      if(room.wind>0)for(let n=0;n<46;n++){
        const f=(t*.88+n*.031)%1
        spark(c,Math.cos(f*9+n)*44,-f*170,2,'#95ffe4')
      }
      if(run.phase==='climb' && run.grounded && run.next>0){
        const i=run.next
        const u=run.deckX(i)-TOWER,v=-decks[i].h-12+Math.sin(t*5)*2
        light(c,u,v,19,'#ffdc85a5')
        if(decks[i].kind!=='spring')for(const s of [-1,1]){
          stroke(c,u,v,u+s*5,v-5,ink,3)
          stroke(c,u,v,u+s*5,v-5,ivory,2)
        }
      }
      c.restore()
    }
    if(run.phase==='glide')flightSeeds.forEach(({x,h},i)=>{
      if(run.collected.has(i))return
      const u=x-left,v=base-h-13
      light(c,u,v,23,'#fff39acc')
      for(let j=-6;j<=6;j++)px(c,u-Math.floor((6-Math.abs(j))*.73),v+j,1+2*Math.floor((6-Math.abs(j))*.73),1,ochre)
      spark(c,u,v,4)
    })
    // A last wooden arrow pointing back to the gallery.
    const sign=1810-left
    px(c,sign,base-34,4,34,cedar)
    px(c,sign-17,base-33,35,14,ink)
    px(c,sign-16,base-32,33,12,cedar)
    px(c,sign-12,base-27,22,2,ivory)
    for(const s of [-1,1])stroke(c,sign+11,base-27,sign+6,base-27+s*4,ivory,2)
  }
  visitors(c:Brush,left:number,t:number,run:TowerRun,room:PlayRoom){
    for(const peer of room.peers.values()){
      const climbing=peer.activeMode==='climb'||peer.activeMode==='roof'
      const u=Math.round((climbing?TOWER+(peer.u-TOWER)*this.scale:peer.u)-left)
      const v=Math.round(base+(peer.v-ROAD_TOP)*(climbing?this.scale:1))
      const glide=peer.activeMode==='glide'
      if(u< -40||u>744 || v<0 || v>400+run.scroll)continue
      if(glide)parachute(c,u,v,t,1,0)
      const hue=peer.passId.charCodeAt(0)*37%360
      const coat='hsl('+hue+',65%,58%)',step=peer.clipId==='idle'?0:Math.round(Math.sin(t*15)*3)
      c.save()
      c.translate(u,v)
      if(peer.facing==='left')c.scale(-1,1)
      px(c,-6,-16,12,12,ink)
      px(c,-5,-15,10,9,coat)
      px(c,-8,-27,16,12,ink)
      px(c,-5,-24,12,8,'#ffe1af')
      px(c,3,-22,2,3,ink)
      px(c,-9,-29,16,6,coat)
      px(c,-10,-25,20,2,ink)
      px(c,-6,-16,13,2,ivory)
      px(c,-5+step,-5,4,5,ink)
      px(c,2-step,-5,4,5,ink)
      c.restore()
      c.save()
      c.fillStyle='#192335db'
      c.font='10px sans-serif'
      c.textAlign='center'
      const top=v-(glide?82:46)
      c.fillRect(u-34,top,68,13)
      c.fillStyle=ivory
      c.fillText(peer.name.slice(0,8),u,top+10,64)
      c.restore()
    }
  }
}
