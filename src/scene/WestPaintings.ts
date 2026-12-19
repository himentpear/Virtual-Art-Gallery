import { createPixelSurface, hash2d, lerpColor, mulberry32, px } from './PixelCanvasBuilder'
import { smooth, type HallFrame } from '../nursery/prologueCaption'

type Ctx = CanvasRenderingContext2D
const ink='#101627', light='#fff3bb'
function dot(c:Ctx,x:number,y:number,r:number,color:string) {
  for(let j=-r;j<=r;j++){
    const w=Math.round(Math.sqrt(r*r-j*j))
    px(c,x-w,y+j,2*w+1,1,color)
  }
}
function stroke(c:Ctx,x:number,y:number,u:number,v:number,color:string,size=1) {
  const n=Math.max(1,Math.ceil(Math.max(Math.abs(x-u),Math.abs(y-v))))
  for(let i=0;i<=n;i++)px(c,x+(u-x)*i/n,y+(v-y)*i/n,size,size,color)
}
function star(c:Ctx,x:number,y:number,r:number){
  dot(c,x,y,r+3,'#ffc96c16')
  dot(c,x,y,r,'#ffc96c45')
  px(c,x-r,y,r*2+1,1,'#ffda83')
  px(c,x,y-r,1,2*r+1,light)
  px(c,x,y,1,1,'#fff')
}

// A shared mountain horizon links the two cabinet paintings. Ochre replaces
// the blue of the rain as the tree flowers on the opposite side of the hall.
function valley(sunset:boolean) {
  const {ctx:c,canvas}=createPixelSurface(100,80)
  const rng=mulberry32(73)
  for(let y=0;y<80;y++){
    px(c,0,y,100,1,lerpColor(sunset?[53,35,69]:[15,35,61],sunset?[255,162,96]:[123,212,189],y/59))
  }
  for(let i=0;i<100;i++)px(c,rng()*100,rng()*43,1,1,'#ffeac16b')
  const sun=sunset?62:48
  for(const n of [29,22,17,13])dot(c,sun,31,n,'#ffe9a321')
  dot(c,sun,31,12,sunset?'#ffda89':'#d2ffea')
  for(let i=0;i<30;i++)px(c,rng()*100,rng()*36+9,rng()*18,1,'#fff2cc38')
  const ridges=sunset?['#9d5760','#693755','#37253f']:['#387379','#245365','#163041']
  ridges.forEach((col,i)=>{
    for(let x=0;x<100;x++){
      const y=38+i*9+9*Math.sin(x*.057+i*.64-1)+3*Math.cos(x*.32+i)+rng()*4
      px(c,x,y,1,80,col)
      if(i===2)px(c,x,y-rng()*6,1,8,col)
    }
  })
  for(let x=0;x<100;x++){
    const y=60+Math.abs(x-47)*.15+Math.sin(x*.21)*1.2+rng()*3
    px(c,x,y,1,29,ink)
    px(c,x,y-1,1,2,sunset?'#e69b58':'#8cc987')
    for(let i=0;i<4;i++)px(c,x,y+rng()*18,rng()*3,1,'#bf8f6248')
  }
  return canvas
}

function springRain(c:Ctx,t:number,time:number){
  const g=smooth((t-.27)/.58)
  for(let i=0;i<75;i++){
    const x=hash2d(i,4)*104, y=(hash2d(i,7)*80+time*43)%80
    if(y<59)stroke(c,x,y,x-1,y+3,'#affaff87')
  }
  for(let i=0;i<15;i++)px(c,5+6*i,66+4*Math.sin(i*1.8),2,1,'#bf8654')
  const h=60-35*g
  for(let i=0;i<4;i++)stroke(c,48,61,48+(i-1.5)*9*g,61+(12-i%2*5)*g,'#d89a62')
  for(let i=0;i<=35*g;i++){
    const x=47+Math.sin(i/6)*2
    px(c,x,60-i,3,1,'#174134')
    px(c,x,60-i,1,1,'#c5f39a')
  }
  for(const side of [-1,1]){
    const base=h+(side<0?7:1)*g
    const len=side<0?21:17
    for(let j=0;j<len*g;j++){
      const k=j/(len*g),x=48+side*j,y=base-11*Math.sin(k*1.6)*g
      const w=6*Math.sin(k*Math.PI)*g
      px(c,x,y-w,1,w+1,'#adf09b')
      px(c,x,y,1,w+1,'#248464')
      px(c,x,y,1,1,'#115040')
    }
  }
  star(c,48,61,4)
  if(t<.3)star(c,49,4+56*smooth(t/.3),3)
  else star(c,48,h-2,2)
}

function orchard(c:Ctx,t:number,time:number){
  const cut=smooth((t-.17)/.28), bloom=smooth((t-.42)/.43)
  const rng=mulberry32(115)
  function branch(x:number,y:number,angle:number,len:number,depth:number){
    const u=x+len*Math.sin(angle),v=y-len*Math.cos(angle)
    stroke(c,x,y,u,v,'#2c1a2b',depth+1)
    if(depth>0){
      stroke(c,x,y,u,v,'#b86646')
      branch(u,v,angle-.32-rng()*.59,len*.77,depth-1)
      branch(u,v,angle+.32+rng()*.59,len*.8,depth-1)
    }else{
      const r=Math.round((4+rng()*4)*bloom)
      if(!r)return
      dot(c,u,v,r,'#a9344a')
      dot(c,u+1,v-2,Math.max(0,r-1),'#ef6655')
      for(let j=0;j<12;j++){
        const a=j*2.4, d=r*Math.sqrt(j/12)
        px(c,u+Math.cos(a)*d,v-2+Math.sin(a)*d,2,2,j%3?'#ffab72':'#ffe5a0')
      }
    }
  }
  branch(46,61,-.15,16,5)
  for(const side of [-1,1]){
    const x=48+side*25,y=39
    stroke(c,48,53,x,y,'#412236',2)
    if(cut<1){
      stroke(c,x,y+cut*12,x+side*12,y-11+cut*19,'#70253a',2)
      stroke(c,x+side*7,y-6+cut*18,x+side*6,y-17+cut*23,'#70253a')
    }
    if(cut>0 && cut<1)star(c,x,y,3)
  }
  for(let i=0;i<bloom*24;i++){
    const y=(i*17+time*7)%49
    px(c,20+hash2d(i,3)*57+Math.sin(i+y*.2)*5,17+y,2,1,i%2?light:'#ff8b73')
  }
}

// Randomized spanning trees give connected variants. The blue wave is the
// actual breadth-first distance from the lower gate, gold follows its parents.
const cols=13, rows=15, exit=Math.floor(cols/2), start=(rows-1)*cols+exit
export function labyrinth(seed:number){
  const rand=mulberry32(seed), graph:number[][]=Array.from({length:cols*rows},()=>[])
  const edges:number[][]=[]
  for(let i=0;i<graph.length;i++){
    if(i%cols)edges.push([i-1,i])
    if(i>=cols)edges.push([i-cols,i])
  }
  const groups=graph.map((_,i)=>i)
  while(edges.length){
    const [a,b]=edges.splice(Math.floor(rand()*edges.length),1)[0]
    if(groups[a]===groups[b])continue
    const old=groups[a]
    for(let j=0;j<groups.length;j++)if(groups[j]===old)groups[j]=groups[b]
    graph[a].push(b)
    graph[b].push(a)
  }
  const parent=graph.map(()=>-1), distance=graph.map(()=>0), queue=[start]
  parent[start]=start
  for(const a of queue)for(const b of graph[a]){
    if(parent[b]!==-1)continue
    parent[b]=a
    distance[b]=distance[a]+1
    queue.push(b)
  }
  const path=[exit]
  while(path[0]!==start)path.unshift(parent[path[0]])
  return {parent,distance,path,limit:Math.max(...distance)}
}
const variants=[17,22,83].map(labyrinth)
const X=(i:number)=>12+(i%cols)*8, Y=(i:number)=>27+Math.floor(i/cols)*8
function maze(c:Ctx,beat:number,t:number){
  const step=beat<1?0:beat>1?3:Math.min(3,t*3.3)
  const map=variants[Math.min(2,Math.floor(step))]
  const wave=step===3?map.limit+3:Math.floor((step%1)*map.limit*1.2)
  const route=beat<2?0:beat>2?1:smooth((t-.1)/.65)
  const link=(i:number,color:string,size:number)=>{
    const a=map.parent[i],k=(size-1)/2
    stroke(c,X(a)-k,Y(a)-k,X(i)-k,Y(i)-k,color,size)
  }
  for(let i=0;i<map.parent.length;i++)link(i,'#345667',5)
  for(let i=0;i<map.parent.length;i++){
    const d=map.distance[i]
    link(i,d>wave?'#101b36':wave-d<=1?'#deffef':beat>=2?'#25777b':'#4ad0ca',3)
  }
  const length=Math.floor(route*(map.path.length-1))
  for(let j=1;j<=length;j++){
    const i=map.path[j]
    link(i,'#ffcd70',3)
    link(i,light,1)
    if(j%6===0)star(c,X(i),Y(i),3)
  }
  star(c,X(map.path[length]),Y(map.path[length]),4)
  star(c,60,14,5)
  if(route===1)stroke(c,60,18,60,27,light,2)
}

export function makeWestPaintings(){
  const left=createPixelSurface(100,80), center=createPixelSurface(120,168), right=createPixelSurface(100,80)
  const dawn=valley(false), sunset=valley(true)
  const sky=createPixelSurface(120,168)
  for(let y=0;y<168;y++)px(sky.ctx,0,y,120,1,lerpColor([19,21,49],[22,66,75],y/168))
  for(let i=0;i<190;i++)px(sky.ctx,hash2d(i,1)*120,hash2d(i,2)*168,1,1,'#ffeda49a')
  for(const x of [4,115])px(sky.ctx,x,7,1,154,'#ab8350')
  for(const y of [6,161])px(sky.ctx,4,y,112,1,'#ab8350')
  for(let i=0;i<180;i++){
    const a=i*Math.PI/90
    px(sky.ctx,60+Math.cos(a)*15,15+Math.sin(a)*8,1,1,'#ffc16d')
  }
  for(let i=-4;i<=4;i++)dot(sky.ctx,60+i*10,152,2-Math.abs(i)%2,i===0?light:'#679d95')
  function draw(frame?:HallFrame){
    const {beat,progress,time}=frame??{beat:4,progress:1,time:0}
    left.ctx.drawImage(dawn,0,0)
    springRain(left.ctx,beat===0?progress:beat<0?0:1,time)
    center.ctx.drawImage(sky.canvas,0,0)
    maze(center.ctx,beat,progress)
    right.ctx.drawImage(sunset,0,0)
    orchard(right.ctx,beat===3?progress:beat<3?0:1,time)
  }
  draw()
  return {left:left.canvas,center:center.canvas,right:right.canvas,draw}
}
