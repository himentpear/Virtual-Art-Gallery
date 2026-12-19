import { FIELD_LEFT } from './fieldTypes'

export const HALL_DOOR = 596
export const HALL_TITLE = '序言 · 权衡枯荣'
export const PROLOGUE_CAPTIONS = [
  { name:'第一场春雨', seconds:7.8, x:772, y:196, zoom:2.32,
    line:'在混沌的荒原上，赋予随机种子以权重，就是替命运决定哪一粒尘埃配得上第一场春雨。' },
  { name:'迷宫的变体', seconds:6.6, x:960, y:158, zoom:1.46,
    line:'机器为同一座迷宫写下无数种变体，算法逐层验明它们并非绝境。' },
  { name:'值得走的路', seconds:5.9, x:960, y:158, zoom:1.54,
    line:'但‘能走通’只是逻辑的底线，‘值得走’才是旅程的开始。' },
  { name:'剪枝与盛放', seconds:8.8, x:1148, y:196, zoom:2.32,
    line:'譬如修去冗余的分枝，不是剥夺树的选择，而是把被无限稀释的养分，聚成一两场足够惊艳的盛放。' },
] as const

const approach = 2.9
const panorama = 2.2
const dissolve = 2.6
export const REVEAL_AT = approach + PROLOGUE_CAPTIONS.reduce((n,c)=>n+c.seconds,0) + panorama
export const TOUR_DURATION = REVEAL_AT + dissolve
export const smooth = (u:number) => {
  const t = Math.max(0,Math.min(1,u))
  return t*t*(3-2*t)
}
const fullHall = { x:960, y:180, zoom:1 }
function blend(a:typeof fullHall,b:typeof fullHall,t:number){
  return { x:a.x+(b.x-a.x)*t, y:a.y+(b.y-a.y)*t, zoom:a.zoom+(b.zoom-a.zoom)*t }
}

// One clock drives the visitor, lens, paintings, subtitles and field alpha.
// Advancing position, dashing and changes in frame rate cannot skip a painting.
export function hallFrame(time:number) {
  const walk = Math.min(1,time/approach)
  const heroX = HALL_DOOR + (FIELD_LEFT-HALL_DOOR)*walk
  const fade = smooth((time-REVEAL_AT)/dissolve)
  let camera = blend({x:HALL_DOOR+22,y:180,zoom:1},fullHall,smooth(walk))
  let beat = -1, progress = 0, opacity = 0, cursor = approach
  for (const [index,cue] of PROLOGUE_CAPTIONS.entries()) {
    const local = time-cursor
    if (local<0) break
    beat=index
    progress=Math.min(1,local/cue.seconds)
    camera=blend(PROLOGUE_CAPTIONS[index-1]??fullHall,cue,smooth(local/1.25))
    opacity=smooth((local-.45)/.75)*smooth((cue.seconds-local)/.72)
    cursor+=cue.seconds
  }
  if (time>=REVEAL_AT-panorama) {
    camera=blend(PROLOGUE_CAPTIONS[3],fullHall,smooth((time-REVEAL_AT+panorama)/1.8))
    camera=blend(camera,{x:FIELD_LEFT+22,y:180,zoom:1},fade)
  }
  // The visitor leaves the frame on the push-in, then returns in the wide shot.
  const visitorAlpha=1-smooth((time-approach)/.7)+smooth((time-REVEAL_AT+1.3)/.8)
  return { time, walk, heroX, fade, camera, beat, progress, opacity, visitorAlpha }
}
export type HallFrame = ReturnType<typeof hallFrame>
