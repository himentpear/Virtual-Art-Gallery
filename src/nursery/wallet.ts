import { canPlant, GENERATOR_VERSION, OPTIMAL_REWARD, PRICE, PAGE_SIZE, START_CREDITS, type Meadow, type Plant } from './fieldTypes'
import { isOptimalRun } from './seed'

export type RequestData = { action:'claim'|'plant'|'view'|'optimal'; page:number; name:string; seed?:number; x?:number; y?:number; moves?:string }

export async function visit(data: RequestData):Promise<Meadow> {
  // Plain Vite has no Durable Objects. Keep preview tickets separate from the live wallet.
  if (import.meta.env.DEV) return preview(data)
  const key='hall.field.wallet.v1'
  const owner=localStorage.getItem(key) || crypto.randomUUID()
  localStorage.setItem(key,owner)
  const res=await fetch('/api/field',{
    method:'POST',headers:{'Content-Type':'application/json','X-Seed-Wallet':owner},
    body:JSON.stringify(data),signal:AbortSignal.timeout(10000),
  })
  if (!res.headers.get('content-type')?.includes('application/json')) throw Error('田野服务暂不可用，请稍后重试')
  const result=await res.json()
  if(!res.ok)throw Error(result.error || '请稍后重试')
  return result
}

function preview(data:RequestData):Meadow {
  const key='hall.field.preview.v1'
  const state:Meadow & {rewarded?:number[]}=JSON.parse(localStorage.getItem(key) || 'null') ??
    { ticket:null,credits:START_CREDITS,trees:[],stubs:[],total:0 }
  let awarded=0
  if(data.action==='optimal'){
    const plant=state.stubs.find(p=>p.seed===data.seed)
    if(!plant || !isOptimalRun(plant,data.moves??''))throw Error('未通过最短解校验')
    state.rewarded??=[]
    if(!state.rewarded.includes(plant.seed)){
      state.rewarded.push(plant.seed)
      awarded=OPTIMAL_REWARD
      state.credits+=awarded
    }
  }
  if(data.action==='claim' && !state.ticket) {
    if(state.total && state.credits<PRICE)throw Error('栽培值不足')
    if(state.total)state.credits-=PRICE
    state.ticket={name:data.name,seed:10000000+Math.floor(Math.random()*90000000),issued:Date.now()}
  }
  if(data.action==='plant' && state.ticket && state.ticket.seed===data.seed) {
    if(!canPlant(data.x!,data.y!))throw Error('请在售票亭外的田野播种')
    const plant:Plant={...state.ticket,planted:Date.now(),x:data.x!,y:data.y!,version:GENERATOR_VERSION}
    state.stubs.unshift(plant)
    state.ticket=null
    state.total++
  }
  if(data.action!=='view')localStorage.setItem(key,JSON.stringify(state))
  state.trees=state.stubs.slice(data.page*PAGE_SIZE,(data.page+1)*PAGE_SIZE)
  return {...state,awarded,rank:1,leaders:[{name:data.name,credits:state.credits}]}
}
