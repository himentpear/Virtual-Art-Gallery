import { mulberry32, px } from '../scene/PixelCanvasBuilder'
import { CREDIT_BOARD, FIELD_PAD, ROAD_TOP, type CreditEntry } from './fieldTypes'
import { light, stroke, type Brush } from './Landscape'

const ink='#39202a', bark='#84402b', wood='#bf6736', honey='#ffb94e', cream='#fff4c2'
const font='12px "Fusion Pixel 12px Monospaced SC", "Cubic 11", monospace'

function bolt(c:Brush,x:number,y:number){
  px(c,x-2,y-2,5,5,ink)
  px(c,x-1,y-1,3,3,'#ca7126')
  px(c,x-1,y-1,2,2,cream)
}

function timber(c:Brush,x:number,y:number,w:number,h:number,gilded=false){
  const rand=mulberry32(w+h)
  px(c,x+3,y,w-6,h,ink)
  px(c,x,y+3,w,h-6,ink)
  px(c,x+1,y+1,w-2,h-2,ink)
  px(c,x+2,y+2,w-4,h-4,gilded?honey:wood)
  px(c,x+2,y+2,w-4,1,gilded?cream:'#ffce7a')
  px(c,x+2,y+h-4,w-4,2,gilded?'#d28022':bark)
  for(let i=0;i<40;i++)px(c,x+4+rand()*(w-17),y+4+rand()*(h-9),rand()*9,1,i%2?'#80361b66':'#ffe5996b')
}

function wheel(c:Brush,angle:number){
  c.save()
  c.translate(-83,-151)
  for(let b=0;b<4;b++){
    const a=angle+b*Math.PI/2
    const u=Math.cos(a),v=Math.sin(a)
    for(let r=19;r>1;r--){
      const width=Math.min(10,r*.8,(20-r)*2)
      const x=r*u+v*width*.22,y=r*v-u*width*.22
      stroke(c,x+v,y-u,x-v*width,y+u*width,ink,2)
      stroke(c,x,y,x-v*(width-1),y+u*(width-1),'#d64928',2)
      stroke(c,x,y,x-v*(width*.5),y+u*(width*.5),r>9?cream:'#ff8e47')
    }
  }
  bolt(c,0,0)
  c.restore()
}

// The outgoing upper leaf folds down to the axle. At the midpoint the
// incoming lower leaf unfolds. The two stationary halves remain visible.
function flap(c:Brush,x:number,w:number,from:string,to:string,age:number,first:boolean){
  const f=from===to?1:Math.min(1,Math.max(0,age/.44))
  const face=(value:string)=>{
    px(c,0,-7,w,14,first?'#632e20':'#3b2b2b')
    px(c,0,-7,w,7,first?'#823922':'#503734')
    c.fillStyle=first?'#ffdc68':cream
    c.fillText(value,Math.floor(w/2),4,w-2)
  }
  c.save()
  c.translate(x,0)
  if(f===1 || !f)face(f?to:from)
  else{
    face(to)
    c.save()
    c.beginPath()
    c.rect(0,0,w,7)
    c.clip()
    face(from)
    c.restore()
    const upper=f<.5
    c.save()
    c.scale(1,Math.abs(Math.cos(f*Math.PI)))
    c.beginPath()
    c.rect(0,upper?-7:0,w,7)
    c.clip()
    face(upper?from:to)
    px(c,0,upper?-7:6,w,1,honey)
    c.restore()
  }
  px(c,0,0,w,1,'#190f1660')
  for(const u of [0,w-1])px(c,u,-1,1,2,'#ba814b')
  c.restore()
}

function shortName(c:Brush,entry?:CreditEntry){
  if(!entry)return '—'
  if(c.measureText(entry.name).width<=68)return entry.name
  const chars=Array.from(entry.name)
  while(chars.length && c.measureText(chars.join('')+'…').width>68)chars.pop()
  return chars.join('')+'…'
}

export class CreditBoard {
  private previous:CreditEntry[]=[]
  private rows:CreditEntry[]=[]
  private flipped=-10
  private last=-10
  private angle=0

  set(leaders:CreditEntry[]){
    const next=leaders.slice(0,3)
    if(next.length===this.rows.length && next.every((v,i)=>v.name===this.rows[i].name && v.credits===this.rows[i].credits))return
    this.previous=this.rows
    this.rows=next
    this.flipped=performance.now()/1000
  }

  draw(c:Brush,left:number,t:number){
    const x=CREDIT_BOARD-left
    if(x< -110 || x>814)return
    if(t-this.last>1){
      this.previous=[]
      this.flipped=t
    }
    const age=t-this.flipped
    this.angle+=Math.min(.08,t-this.last)*(1.5+Math.max(0,1-age)*8)
    this.last=t
    c.save()
    c.translate(x,ROAD_TOP+FIELD_PAD)
    c.font=font
    c.textAlign='center'
    // Whitewashed mast, diagonal brace, pulley and drive cord.
    px(c,-90,-2,86,3,'#5a322650')
    stroke(c,-85,-94,-51,-128,ink,6)
    stroke(c,-84,-94,-50,-128,'#de9359',3)
    px(c,-89,-152,12,152,ink)
    px(c,-87,-150,8,148,bark)
    px(c,-87,-150,5,147,'#e8a76b')
    px(c,-87,-144,2,139,cream)
    for(let i=0;i<13;i++)px(c,-87+i%4,-91+i*7,2,3+i%5,wood)
    for(let i=0;i<12;i++){
      const u=-84+Math.sin(i)*5,v=-5-i*4
      px(c,u-3,v,7,4,'#3b5130')
      px(c,u-3,v,5,2,i%2?'#8d9e40':'#c0b337')
    }
    for(const d of [-3,3])stroke(c,-83,-151+d,-40,-140+d,ink)
    px(c,-44,-144,9,10,ink)
    bolt(c,-40,-141)
    timber(c,-94,-138,178,23)
    px(c,-47,-135,109,16,'#72301e')
    c.fillStyle=cream
    c.fillText('总 Credit 榜',7,-123)
    for(const u of [-82,-56,72])bolt(c,u,-127)
    wheel(c,this.angle)
    // Pairs of linked brass rings carry the three hanging planks.
    let offset=0
    for(let i=0;i<3;i++){
      const y=-98+i*28,phase=age-i*.14
      const swing=Math.round(Math.sin(t*2-i*.52)*(1+3*Math.max(0,1-age)))
      const entry=this.rows[i],old=this.previous[i]
      const first=i===0 && !!entry
      for(const u of [-48,51]){
        stroke(c,u+offset-2,y-20,u+swing-2,y-9,ink,4)
        stroke(c,u+offset-1,y-20,u+swing-1,y-10,honey,2)
      }
      offset=swing
      c.save()
      c.translate(swing,y)
      if(first){
        light(c,61,0,30,'#ffb43d77')
        for(let j=0;j<21;j++){
          const v=-9+Math.sin(t*5-j*.3)*j/8
          px(c,67+j,v,1,7-j%13*.27,'#be3821')
          px(c,67+j,v,1,1,'#ff9c40')
        }
      }
      timber(c,-70,-11,143,22,first)
      px(c,-51,-8,120,16,ink)
      c.fillStyle=first?ink:cream
      c.fillText(String(i+1),-61,5)
      if(first){
        px(c,-66,-8,11,3,'#b45b1c')
        for(const u of [-66,-62,-58])px(c,u,-10,3,4,cream)
      }
      flap(c,-50,72,shortName(c,old),shortName(c,entry),phase,first)
      const before=String(old?.credits??'—'),after=String(entry?.credits??'—')
      const count=Math.max(4,before.length,after.length)
      const w=44/count
      for(let j=0;j<count;j++){
        flap(c,24+Math.floor(j*w),Math.floor(w)-1,before.at(j-count)??'',after.at(j-count)??'',phase-.09-j*.06,first)
      }
      c.restore()
    }
    c.restore()
  }
}
