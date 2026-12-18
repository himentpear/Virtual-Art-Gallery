import { quiet, ring, type BellScore } from './BellScore'

interface Pose {x:number; floorY:number; facing:string; activeMode:string; clipId:string}
interface Visitor extends Pose {passId:string;name:string}
interface Peer extends Visitor {u:number;v:number;seen:number}
type Packet =
  | {type:'room_snapshot';players:Visitor[];score:BellScore;now:number}
  | {type:'chord';score:BellScore;now:number}
  | {type:'player_joined';player:Visitor}
  | {type:'player_left';passId:string}
  | ({type:'player_moved'} & Visitor)
  | {type:'note';passId:string;index:number;now:number}

export class PlayRoom {
  readonly id=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
  readonly peers=new Map<string,Peer>()
  score=quiet()
  status:'solo'|'joining'|'online'|'offline'='solo'
  private socket?:WebSocket
  private local?:BroadcastChannel
  private lastSend=0
  private lastPose=''
  private name=''
  private pose:Pose={x:0,floorY:0,facing:'right',activeMode:'walk',clipId:'idle'}
  private get visitor(){return {...this.pose,passId:this.id,name:this.name,title:'风铃旅人'}}
  get wind(){return Math.max(0,this.score.windUntil-Date.now())}
  get joined(){return this.status==='online'}
  private receive(p:Packet){
    if(p.type==='chord' || p.type==='room_snapshot'){
      const offset=Date.now()-p.now
      this.score={windUntil:p.score.windUntil+offset,notes:p.score.notes.map(n=>n&&{...n,until:n.until+offset})}
      if(p.type==='room_snapshot'){
        this.status='online'
        for(const visitor of p.players)this.track(visitor)
      }
    }else if(p.type==='player_joined'){
      this.track(p.player)
      if(this.local){
        this.sendPose()
        this.local.postMessage({type:'chord',score:this.score,now:Date.now()})
      }
    }else if(p.type==='player_moved'){
      this.track(p)
    }else if(p.type==='player_left')this.peers.delete(p.passId)
    else if(p.type==='note' && this.local)ring(this.score,p.passId,p.index,p.now)
  }
  private track(v:Visitor){
    if(v.passId===this.id || !Number.isFinite(v.x) || !Number.isFinite(v.floorY))return
    const old=this.peers.get(v.passId)
    this.peers.set(v.passId,{...v,name:old?.name??v.name??'旅人',u:old?.u??v.x,v:old?.v??v.floorY,seen:Date.now()})
  }
  join(name:string){
    this.leave()
    this.name=name.slice(0,12)
    if(import.meta.env.DEV){
      this.status='online'
      this.local=new BroadcastChannel('hall.bells.v1')
      this.local.onmessage=e=>this.receive(e.data)
      this.local.postMessage({type:'player_joined',player:this.visitor})
      return
    }
    this.status='joining'
    const url=new URL('/ws/room?room=wind-playground',location.href)
    url.protocol=location.protocol==='https:'?'wss:':'ws:'
    const ws=this.socket=new WebSocket(url)
    ws.onopen=()=>ws.send(JSON.stringify({type:'join',player:this.visitor}))
    ws.onmessage=e=>{if(ws===this.socket)this.receive(JSON.parse(e.data))}
    ws.onclose=()=>{
      if(ws!==this.socket)return
      this.leave()
      this.status='offline'
    }
  }
  leave(){
    this.status='solo'
    this.local?.postMessage({type:'player_left',passId:this.id})
    this.local?.close()
    this.local=undefined
    this.socket?.close()
    this.socket=undefined
    this.peers.clear()
    this.score=quiet()
  }
  private sendPose(){
    this.lastSend=Date.now()
    this.lastPose=JSON.stringify(this.pose)
    this.local?.postMessage({type:'player_moved',...this.visitor})
    if(this.socket?.readyState===WebSocket.OPEN)this.socket.send(JSON.stringify({type:'move',...this.pose}))
  }
  strike(index:number){
    const now=Date.now()
    if(this.joined && this.socket){
      this.sendPose()
      if(this.socket.readyState===WebSocket.OPEN)this.socket.send(JSON.stringify({type:'bell'}))
    }else if(ring(this.score,this.id,index,now)){
      this.local?.postMessage({type:'note',passId:this.id,index,now})
    }
  }
  update(pose:Pose,dt:number){
    this.pose=pose
    if(!this.joined)return
    const now=Date.now()
    const elapsed=now-this.lastSend
    if(elapsed>=2000 || elapsed>=90 && JSON.stringify(pose)!==this.lastPose)this.sendPose()
    const ease=1-Math.exp(-dt*12)
    for(const [id,p] of this.peers){
      if(this.local && now-p.seen>9000)this.peers.delete(id)
      p.u+=(p.x-p.u)*ease
      p.v+=(p.floorY-p.v)*ease
    }
  }
}
