// Time values on the wire belong to the room clock. Clients translate them once.
export interface BellScore {
  notes: Array<{id:string;until:number} | null>
  windUntil:number
}
export const quiet = ():BellScore=>({notes:[null,null],windUntil:0})

export function ring(score:BellScore,id:string,index:number,now:number) {
  const own=score.notes[index], other=score.notes[1-index]
  if(own && own.until-now>5500) return false
  score.notes[index]={id,until:now+6000}
  if(other && other.id!==id && other.until>now && score.windUntil<=now) {
    score.windUntil=now+24000
    score.notes=[null,null]
  }
  return true
}
