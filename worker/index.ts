import { isRecordTape } from '../src/nursery/treeRecords'

export { GalleryRoomDO } from './GalleryRoomDO'

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)

    if (url.pathname === '/api/field') {
      const bad = () => Response.json({ error: '无效的田野请求' }, { status: 400 })
      if (request.method !== 'POST' || request.headers.get('Content-Type') !== 'application/json') return bad()
      const owner = request.headers.get('X-Seed-Wallet') ?? ''
      if (!/^[0-9a-f-]{36}$/.test(owner) || Number(request.headers.get('Content-Length')) > 1024) return bad()
      const reader=request.body?.getReader()
      if (!reader) return bad()
      const buf=new Uint8Array(1024)
      let length=0
      try {
        for (;;) {
          const next=await reader.read()
          if (next.done) break
          if (length+next.value.length>buf.length) { await reader.cancel(); return bad() }
          buf.set(next.value,length); length+=next.value.length
        }
      } catch { return bad() }
      let data:Record<string,unknown>|null
      try { data=JSON.parse(new TextDecoder().decode(buf.subarray(0,length))) } catch { return bad() }
      if (!data || typeof data.action !== 'string' || !['claim', 'plant', 'view', 'record'].includes(data.action)) return bad()
      const tape=data.tape, attempt=data.attempt
      if (data.action==='record' && (!isRecordTape(tape) || typeof attempt!=='string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(attempt))) return bad()
      const name = typeof data.name === 'string' ? data.name.trim().slice(0, 16) : ''
      const x = Number(data.x ?? 0), y = Number(data.y ?? 0), seed = Number(data.seed ?? 0), page = Number(data.page ?? 0)
      if (![x,y,seed,page].every(Number.isSafeInteger) || page < 0) return bad()
      const room = env.GALLERY_ROOM.getByName('main-hall-1')
      const result = await room.field(owner, page, data.action, name || '匿名旅人', seed, x, y, typeof tape==='string'?tape:'', typeof attempt==='string'?attempt:'')
      return Response.json(result, { status: 'error' in result ? 409 : 200, headers: { 'Cache-Control': 'no-store' } })
    }

    if (url.pathname === '/api/health') {
      return Response.json({
        ok: true,
        service: 'octopath-pixel-hall',
        environment: env.ENVIRONMENT,
        timestamp: new Date().toISOString(),
      })
    }

    if (url.pathname.startsWith('/ws/room')) {
      const roomId = url.searchParams.get('room') || 'main-hall-1'
      const stub = env.GALLERY_ROOM.getByName(roomId)
      return stub.fetch(request)
    }

    if (url.pathname === '/api/room/stats') {
      const roomId = url.searchParams.get('room') || 'main-hall-1'
      const stub = env.GALLERY_ROOM.getByName(roomId)
      const stats = await stub.getStats()
      return Response.json({
        roomId,
        onlineCount: stats.onlineCount,
        players: stats.players,
      })
    }

    return env.ASSETS.fetch(request)
  },
} satisfies ExportedHandler<Env>
