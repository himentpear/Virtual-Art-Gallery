import { mulberry32, px } from '../scene/PixelCanvasBuilder'
import { FIELD_PAD, ROAD_TOP } from './fieldTypes'
import { light, stroke, type Brush } from './Landscape'

// A dried seed in a bell jar. Each ticket grows the same constellation on replay.
export function drawLantern(c:Brush,x:number,t:number,start:number,seed:number){
  const age=start?t-start:0
  const bloom=Math.min(1,age/3.2)
  const rand=mulberry32(seed||1825)
  const gold='#ffca73', white='#fff5c3'
  c.save()
  c.translate(x,ROAD_TOP+FIELD_PAD)
  light(c,0,-54,69+bloom*116,'#ff9b4938')
  px(c,-24,-6,48,6,'#181526')
  px(c,-18,-43,36,38,'#1b2133')
  px(c,-17,-41,4,35,'#805439')
  px(c,13,-41,3,35,'#654136')
  px(c,-24,-46,48,5,'#473243')
  px(c,-24,-46,48,1,gold)
  px(c,-20,-7,40,1,'#bf884a')
  for(let i=0;i<4;i++)px(c,-7+i*3,-30,2,6+i%2*3,'#ce9c60')
  for(let j=0;j<49;j++){
    const w=j>18?18:Math.sqrt(324-(18-j)**2)
    px(c,-w,-95+j,w*2,1,'#96edff1f')
    for(const s of [-1,1])px(c,w*s,-95+j,1,1,s===1?'#93bcba':'#fff2bb')
  }
  px(c,-14,-79,2,23,'#fff4d890')
  px(c,-11,-83,1,8,white)
  const y=-64+3*Math.sin(t*2)-62*bloom
  light(c,0,y,33+Math.sin(t*5)*3,'#ffbf52ad')
  for(let i=-6;i<=6;i++){
    const w=Math.ceil((6-Math.abs(i))*.66)
    px(c,-w,y+i,2*w+1,1,white)
  }
  if(start){
    const grow=(x0:number,y0:number,angle:number,d:number)=>{
      const f=Math.max(0,Math.min(1,age*2.2-d))
      const len=(15+rand()*13-d)*f
      const x1=x0+Math.sin(angle)*len,y1=y0-Math.cos(angle)*len
      const pruned=d>=3&&rand()<.25
      if(pruned) {
        const fall=Math.max(0,age-d/2-.5)%4
        px(c,x1+fall*18,y1+fall*fall*14,3,2,'#e69345')
        return
      }
      if(f>0){
        stroke(c,x0,y0,x1,y1,d<2?gold:'#ffda8388',d===0?2:1)
        if(d>2){
          light(c,x1,y1,8+3*Math.sin(t*3+x1),'#ffb64873')
          px(c,x1-1,y1-1,3,3,white)
        }
      }
      if(d<6)for(const s of [-1,1])grow(x1,y1,angle+s*(.3+.55*rand()),d+1)
    }
    grow(0,y,0,0)
    for(let j=0;j<72;j++){
      const f=(rand()+t*.11)%1
      const u=(rand()-.5)*325*bloom,v=-f*248
      px(c,u,v,1+Math.floor(rand()*2),1,j%3?gold:white)
    }
  }
  c.restore()
}
