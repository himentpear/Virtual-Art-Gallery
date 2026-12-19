import { makeWestPaintings } from './WestPaintings'
import type { ArtworkId, ArtworkInspectionData } from '../types'
import { bayer4, createPixelSurface, lerpColor, mulberry32, px } from './PixelCanvasBuilder'

export interface GeneratedArtworks {
  prologueTreeCanvas: HTMLCanvasElement
  prologueBannerCanvas: HTMLCanvasElement
  prologueTreeDataUrl: string
  prologueBannerDataUrl: string
  centerCanvas: HTMLCanvasElement
  leftCanvas: HTMLCanvasElement
  rightCanvas: HTMLCanvasElement
  westCenterCanvas: HTMLCanvasElement
  westLeftCanvas: HTMLCanvasElement
  westRightCanvas: HTMLCanvasElement
  eastCenterCanvas: HTMLCanvasElement
  eastLeftCanvas: HTMLCanvasElement
  eastRightCanvas: HTMLCanvasElement
  waterfallZones: Array<{ x: number; y: number; w: number; h: number }>
  starPoints: Array<{ x: number; y: number; phase: number; color: string }>
  west: ReturnType<typeof makeWestPaintings>
  eastEmberPoints: Array<{ x: number; y: number; phase: number }>
  inspections: Record<ArtworkId, ArtworkInspectionData>
}

function paintCenterMasterpiece(): {
  canvas: HTMLCanvasElement
  waterfallZones: Array<{ x: number; y: number; w: number; h: number }>
  starPoints: Array<{ x: number; y: number; phase: number; color: string }>
} {
  const W = 114
  const H = 184
  const surf = createPixelSurface(W, H)
  const { ctx } = surf
  const rand = mulberry32(4207)

  // 1. Dithered twilight night sky gradient
  const skyTop: [number, number, number] = [14, 21, 56]
  const skyMid: [number, number, number] = [34, 49, 118]
  const skyLow: [number, number, number] = [74, 65, 146]
  for (let y = 0; y < H; y++) {
    const t = y / (H - 1)
    const c =
      t < 0.55
        ? lerpColor(skyTop, skyMid, t / 0.55)
        : lerpColor(skyMid, skyLow, (t - 0.55) / 0.45)
    for (let x = 0; x < W; x++) {
      const d = bayer4(x, y) * 0.06
      const tt = Math.min(1, t + d)
      const col =
        tt < 0.55
          ? lerpColor(skyTop, skyMid, tt / 0.55)
          : lerpColor(skyMid, skyLow, (tt - 0.55) / 0.45)
      px(ctx, x, y, 1, 1, col || c)
    }
  }

  // 2. Stars
  const starPoints: Array<{ x: number; y: number; phase: number; color: string }> = []
  for (let i = 0; i < 68; i++) {
    const sx = Math.floor(rand() * W)
    const sy = Math.floor(rand() * 88)
    const col = rand() > 0.7 ? '#ffdff7' : rand() > 0.4 ? '#c5dcff' : '#8da9ec'
    px(ctx, sx, sy, 1, 1, col)
    if (i % 5 === 0) {
      starPoints.push({ x: sx, y: sy, phase: rand() * Math.PI * 2, color: col })
    }
  }

  // 3. Pink-lavender glowing full moon at upper right
  const mx = 86
  const my = 26
  for (let dy = -12; dy <= 12; dy++) {
    for (let dx = -12; dx <= 12; dx++) {
      const dist = Math.hypot(dx, dy)
      if (dist <= 5.2) {
        const core = dist < 3.6 ? '#ffe4f2' : '#f4a8d2'
        px(ctx, mx + dx, my + dy, 1, 1, core)
      } else if (dist <= 11 && bayer4(mx + dx, my + dy) > (dist - 5.2) / 6.2) {
        px(ctx, mx + dx, my + dy, 1, 1, dist < 7.8 ? '#a464ad' : '#584c9c')
      }
    }
  }

  // 4. Distant tiny floating isle far right
  px(ctx, 88, 57, 10, 3, '#3c407c')
  px(ctx, 90, 60, 6, 3, '#272959')
  px(ctx, 92, 54, 3, 3, '#574e8e')

  // 5. Billowing pink/violet/indigo pixel clouds around the floating castles
  const cloudPuffs: Array<[number, number, number, string, string]> = [
    [16, 48, 12, '#7d6cb8', '#44468a'],
    [28, 58, 14, '#c38bc4', '#6d5c9f'],
    [18, 72, 16, '#dda2ce', '#7c65a5'],
    [94, 72, 15, '#c689bf', '#675398'],
    [82, 82, 14, '#e5a4cf', '#7f62a5'],
    [12, 108, 15, '#c78ec6', '#5c5296'],
    [98, 112, 16, '#b782bd', '#554d91'],
    [24, 144, 18, '#dca4d0', '#6d5da0'],
    [88, 148, 17, '#c791c8', '#5e5599'],
    [42, 162, 16, '#e2abd2', '#7d69aa'],
  ]
  for (const [cx, cy, r, lit, mid] of cloudPuffs) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d = Math.hypot(dx * 0.85, dy * 1.15) / r
        if (d > 1 - rand() * 0.22) continue
        const x = cx + dx
        const y = cy + dy
        if (x < 0 || x >= W || y < 0 || y >= H) continue
        const isLit = dy < -r * 0.15 || (dy < r * 0.2 && bayer4(x, y) > 0.45)
        px(ctx, x, y, 1, 1, isLit ? lit : mid)
      }
    }
  }

  // 6. Central Floating Castle & Rock Island (y = 38..94)
  // Rock island underside
  for (let row = 0; row < 20; row++) {
    const halfW = Math.max(2, Math.round(23 * (1 - row / 21) + Math.sin(row * 0.7) * 2))
    const y = 70 + row
    for (let dx = -halfW; dx <= halfW; dx++) {
      const shade = dx < -halfW * 0.35 ? '#5b4b7a' : dx > halfW * 0.3 ? '#1e2046' : '#353160'
      px(ctx, 56 + dx, y, 1, 1, shade)
    }
  }
  // Island grassy top plateau
  px(ctx, 32, 68, 48, 3, '#679c7b')
  px(ctx, 35, 67, 42, 2, '#92c987')

  // Main Castle spires (rose-gold & twilight purple)
  const castleParts: Array<[number, number, number, number, string, string]> = [
    [40, 56, 8, 12, '#d89ab4', '#6d568c'],
    [42, 50, 4, 6, '#f2b8c6', '#8d689d'],
    [50, 46, 12, 22, '#e6a5bc', '#735a93'],
    [53, 39, 6, 7, '#f8cad0', '#966ea2'],
    [55, 34, 2, 5, '#ffe1dc', '#b47ca9'], // tallest spire
    [62, 52, 9, 16, '#d99bb5', '#685088'],
    [64, 46, 5, 6, '#f0b6c5', '#876398'],
    [46, 59, 20, 9, '#f2b8c6', '#695289'],
  ]
  for (const [bx, by, bw, bh, litCol, shadowCol] of castleParts) {
    px(ctx, bx, by, bw, bh, shadowCol)
    px(ctx, bx, by, Math.max(1, Math.floor(bw * 0.55)), bh, litCol)
    // Castle warm lit windows
    if (bw >= 6 && bh >= 8) {
      px(ctx, bx + Math.floor(bw / 2) - 1, by + 4, 1, 2, '#ffe8a4')
    }
  }

  // 7. Secondary Side Floating Islands & Ruins (Left & Right)
  // Left island (x ~ 22, y ~ 98)
  for (let r = 0; r < 14; r++) {
    const hw = Math.max(2, Math.round(14 * (1 - r / 15)))
    px(ctx, 22 - hw, 98 + r, hw * 2, 1, r < 4 ? '#3f4578' : '#242952')
  }
  px(ctx, 9, 96, 26, 3, '#538e7f')
  px(ctx, 14, 88, 6, 8, '#9378a8')
  px(ctx, 15, 84, 3, 4, '#d89ab4')

  // Right island (x ~ 92, y ~ 94)
  for (let r = 0; r < 15; r++) {
    const hw = Math.max(2, Math.round(15 * (1 - r / 16)))
    px(ctx, 92 - hw, 94 + r, hw * 2, 1, r < 4 ? '#3d4172' : '#23274e')
  }
  px(ctx, 78, 92, 28, 3, '#54897a')
  px(ctx, 88, 80, 8, 12, '#8b71a2')
  px(ctx, 90, 74, 4, 6, '#e0a0b8')

  // 8. Mid-chasm dark rocky cliffs behind waterfalls (y = 104..160)
  for (let y = 106; y < 164; y++) {
    const lw = Math.round(28 + Math.sin(y * 0.2) * 4)
    const rw = Math.round(26 + Math.cos(y * 0.18) * 4)
    px(ctx, 0, y, lw, 1, y < 126 ? '#2b325c' : '#1b2242')
    px(ctx, W - rw, y, rw, 1, y < 126 ? '#2a3058' : '#19203f')
  }
  // Central chasm cliff wall
  px(ctx, 36, 112, 42, 46, '#23325b')
  px(ctx, 44, 116, 26, 40, '#1c284e')

  // 9. Luminous Waterfalls plunging down!
  const waterfallZones = [
    { x: 46, y: 88, w: 6, h: 48 },
    { x: 56, y: 90, w: 7, h: 52 },
    { x: 24, y: 100, w: 5, h: 46 },
    { x: 84, y: 96, w: 5, h: 50 },
    { x: 38, y: 122, w: 4, h: 40 },
    { x: 70, y: 120, w: 5, h: 44 },
  ]
  for (const wf of waterfallZones) {
    for (let dy = 0; dy < wf.h; dy++) {
      for (let dx = 0; dx < wf.w; dx++) {
        const edge = dx === 0 || dx === wf.w - 1
        const col = edge ? '#4d98d4' : (dy + dx) % 3 === 0 ? '#d8fbff' : '#85d8f2'
        px(ctx, wf.x + dx, wf.y + dy, 1, 1, col)
      }
    }
    // Misty splash pool at waterfall base
    px(ctx, wf.x - 2, wf.y + wf.h - 2, wf.w + 4, 3, '#b8f3ff')
  }

  // 10. Lower Foreground Emerald Cliff & Radiant World Tree (y = 136..184)
  // Radiant golden-green aura behind World Tree
  const treeX = 59
  const treeY = 148
  for (let dy = -26; dy <= 16; dy++) {
    for (let dx = -28; dx <= 28; dx++) {
      const d = Math.hypot(dx * 0.85, dy)
      if (d < 24 && bayer4(treeX + dx, treeY + dy) > d / 24) {
        px(ctx, treeX + dx, treeY + dy, 1, 1, d < 12 ? '#ffe588' : '#7ac898')
      }
    }
  }

  // Lower grassy foreground cliff (right & center-bottom)
  for (let y = 152; y < H; y++) {
    const startX = Math.max(0, Math.round(44 - (y - 152) * 1.4))
    px(ctx, startX, y, W - startX, 1, y < 158 ? '#3e7f5a' : '#1b3540')
  }
  // Highlight mossy cliff top
  px(ctx, 44, 152, 70, 3, '#72c973')
  px(ctx, 50, 150, 42, 3, '#a4e87c')
  // Lower left cliff ledge with small waterfall
  px(ctx, 0, 162, 34, 22, '#1f2e4f')
  px(ctx, 0, 160, 28, 3, '#57987c')
  px(ctx, 20, 164, 5, 20, '#85d8f2')

  // World Tree trunk & gnarled roots
  px(ctx, treeX - 2, treeY + 2, 5, 11, '#4c3228')
  px(ctx, treeX - 1, treeY + 2, 2, 10, '#82583d')
  px(ctx, treeX - 5, treeY + 11, 11, 3, '#3b251e')

  // Radiant golden-emerald World Tree canopy
  const treePuffs: Array<[number, number, number]> = [
    [treeX, treeY - 7, 13],
    [treeX - 10, treeY - 3, 9],
    [treeX + 10, treeY - 3, 9],
    [treeX - 5, treeY - 12, 8],
    [treeX + 6, treeY - 11, 8],
  ]
  for (const [cx, cy, r] of treePuffs) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d = Math.hypot(dx * 0.9, dy * 1.1) / r
        if (d > 1 - rand() * 0.25) continue
        const col =
          dy < -r * 0.25
            ? '#fff29c'
            : dy < r * 0.2
              ? '#b4e86a'
              : d < 0.7
                ? '#4ea854'
                : '#236342'
        px(ctx, cx + dx, cy + dy, 1, 1, col)
      }
    }
  }

  return { canvas: surf.canvas, waterfallZones, starPoints }
}

function paintLeftBridgePainting(): HTMLCanvasElement {
  const W = 56
  const H = 34
  const surf = createPixelSurface(W, H)
  const { ctx } = surf
  const rand = mulberry32(8123)

  // Deep forest night sky & mountain ridge
  for (let y = 0; y < H; y++) {
    const t = y / (H - 1)
    const c = lerpColor([16, 28, 56], [46, 76, 112], t)
    px(ctx, 0, y, W, 1, c)
  }
  // Distant mountain silhouette
  for (let x = 0; x < W; x++) {
    const mh = Math.round(11 + Math.sin(x * 0.14) * 4 + Math.cos(x * 0.27) * 2)
    px(ctx, x, mh, 1, H - mh, '#1a2f4d')
  }
  // Misty canyon glow behind arch bridge
  for (let dy = -9; dy <= 9; dy++) {
    for (let dx = -12; dx <= 12; dx++) {
      const d = Math.hypot(dx * 0.7, dy)
      if (d < 10 && bayer4(28 + dx, 18 + dy) > d / 10) {
        px(ctx, 28 + dx, 18 + dy, 1, 1, '#5897b8')
      }
    }
  }
  // Stone arch bridge
  px(ctx, 8, 17, 40, 4, '#2f3d52')
  px(ctx, 8, 16, 40, 1, '#607a96')
  // Arch cutout showing glowing misty water
  for (let dx = -9; dx <= 9; dx++) {
    const archY = 20 + Math.round(Math.sqrt(Math.max(0, 81 - dx * dx)) * 0.5)
    px(ctx, 28 + dx, 20, 1, archY - 19, '#5ca8c4')
  }
  // River below
  for (let y = 24; y < H; y++) {
    px(ctx, 0, y, W, 1, y < 28 ? '#27536e' : '#163047')
    if (rand() > 0.4) px(ctx, 18 + Math.floor(rand() * 20), y, 3, 1, '#85d6e6')
  }
  // Framing dark pine silhouettes left and right
  for (let i = 0; i < 6; i++) {
    px(ctx, i * 3, 8 + (i % 3) * 3, 4, H - 8, '#102030')
    px(ctx, W - 4 - i * 3, 9 + (i % 2) * 4, 4, H - 9, '#102030')
  }

  return surf.canvas
}

function paintRightDuskPainting(): HTMLCanvasElement {
  const W = 56
  const H = 34
  const surf = createPixelSurface(W, H)
  const { ctx } = surf
  const rand = mulberry32(9341)

  // Violet -> rose -> warm amber dusk sky
  for (let y = 0; y < H; y++) {
    const t = y / (H - 1)
    const c =
      t < 0.48
        ? lerpColor([42, 34, 84], [148, 76, 128], t / 0.48)
        : lerpColor([148, 76, 128], [228, 146, 108], (t - 0.48) / 0.52)
    px(ctx, 0, y, W, 1, c)
  }

  // Wispy dusk clouds
  for (let i = 0; i < 16; i++) {
    const cx = Math.floor(rand() * 44) + 4
    const cy = Math.floor(rand() * 14) + 3
    px(ctx, cx, cy, 7 + Math.floor(rand() * 7), 1, '#f4b8c4')
  }

  // Far ridge (purple)
  for (let x = 0; x < W; x++) {
    const h = Math.round(16 + Math.sin(x * 0.11 + 1.2) * 3 + Math.cos(x * 0.25) * 2)
    px(ctx, x, h, 1, H - h, '#5b396c')
  }
  // Mid ridge (deep violet)
  for (let x = 0; x < W; x++) {
    const h = Math.round(21 + Math.cos(x * 0.14) * 3)
    px(ctx, x, h, 1, H - h, '#39264d')
  }
  // Foreground dark citadel / spire silhouette on right
  px(ctx, 0, 27, W, 7, '#1d1630')
  px(ctx, 35, 19, 15, 10, '#231938')
  px(ctx, 41, 10, 4, 15, '#2b1e42')
  px(ctx, 42, 6, 2, 5, '#3b2852')
  // Tiny warm city lights
  px(ctx, 38, 22, 1, 1, '#ffd485')
  px(ctx, 42, 15, 1, 1, '#ffd485')
  px(ctx, 46, 23, 1, 1, '#ff9f6b')

  return surf.canvas
}

function toUpscaledDataUrl(canvas: HTMLCanvasElement, factor = 4): string {
  const up = document.createElement('canvas')
  up.width = canvas.width * factor
  up.height = canvas.height * factor
  const ctx = up.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(canvas, 0, 0, up.width, up.height)
  return up.toDataURL('image/png')
}

function paintEastSanctuaryMasterpiece(): {
  canvas: HTMLCanvasElement
  emberPoints: Array<{ x: number; y: number; phase: number }>
} {
  const W = 96
  const H = 168
  const surf = createPixelSurface(W, H)
  const { ctx } = surf
  const rand = mulberry32(9512)

  // Crimson-violet-amber twilight sky
  for (let y = 0; y < H; y++) {
    const t = y / (H - 1)
    for (let x = 0; x < W; x++) {
      const d = bayer4(x, y) * 0.06
      const tt = Math.min(1, t + d)
      const col =
        tt < 0.5
          ? lerpColor([28, 12, 34], [86, 28, 58], tt / 0.5)
          : lerpColor([86, 28, 58], [156, 74, 58], (tt - 0.5) / 0.5)
      px(ctx, x, y, 1, 1, col)
    }
  }

  // Crimson-gold eclipse moon (upper center-left)
  const mx = 34
  const my = 32
  for (let dy = -16; dy <= 16; dy++) {
    for (let dx = -16; dx <= 16; dx++) {
      const d = Math.hypot(dx, dy)
      if (d <= 9) {
        px(ctx, mx + dx, my + dy, 1, 1, d < 6.4 ? '#2b1224' : '#ffbb6e')
      } else if (d <= 15 && bayer4(mx + dx, my + dy) > (d - 9) / 6.5) {
        px(ctx, mx + dx, my + dy, 1, 1, d < 12 ? '#e66c63' : '#8c354c')
      }
    }
  }

  // Distant violet clouds
  for (let i = 0; i < 8; i++) {
    const cx = 10 + i * 11
    const cy = 62 + (i % 3) * 14
    px(ctx, cx, cy, 18, 4, '#b85a6a')
    px(ctx, cx + 3, cy + 3, 14, 3, '#692a4c')
  }

  // Floating Sanctuary Cathedral & Rose-Gold Arches (center y = 44..114)
  for (let r = 0; r < 18; r++) {
    const hw = Math.max(2, Math.round(20 * (1 - r / 19)))
    px(ctx, 56 - hw, 102 + r, hw * 2, 1, r < 6 ? '#5e324a' : '#2a162a')
  }
  px(ctx, 35, 99, 42, 4, '#d18d69')
  // Sanctuary arches and spires
  px(ctx, 42, 66, 28, 34, '#7d445c')
  px(ctx, 42, 66, 12, 34, '#c7777e')
  px(ctx, 49, 50, 14, 49, '#9e5466')
  px(ctx, 49, 50, 6, 49, '#eab08d')
  px(ctx, 53, 38, 6, 12, '#ffd6a3')
  px(ctx, 55, 30, 2, 8, '#fff0cf')
  // Glowing stained-glass lancet windows
  px(ctx, 53, 62, 6, 14, '#ffe194')
  px(ctx, 54, 64, 4, 10, '#fff7d4')
  px(ctx, 45, 78, 4, 9, '#ffbf70')
  px(ctx, 63, 78, 4, 9, '#ffbf70')

  // Ascending floating marble stairways (y = 114..168)
  for (let s = 0; s < 14; s++) {
    const sx = 18 + s * 4
    const sy = 158 - s * 4
    px(ctx, sx, sy, 22, 3, '#f2c199')
    px(ctx, sx, sy + 3, 22, 3, '#633249')
    if (s % 3 === 0) {
      // Glowing brazier / lantern on stairway balustrade
      px(ctx, sx + 2, sy - 4, 2, 4, '#472536')
      px(ctx, sx + 2, sy - 6, 2, 2, '#ffe58c')
    }
  }
  // Foreground warm abyssal stone terraces
  px(ctx, 0, 148, 34, 20, '#2e1627')
  px(ctx, 58, 136, 38, 32, '#281322')

  const emberPoints: Array<{ x: number; y: number; phase: number }> = []
  for (let i = 0; i < 24; i++) {
    const ex = Math.floor(rand() * (W - 12)) + 6
    const ey = Math.floor(rand() * (H - 20)) + 14
    px(ctx, ex, ey, 1, 1, '#ffde8a')
    emberPoints.push({ x: ex, y: ey, phase: rand() * Math.PI * 2 })
  }

  return { canvas: surf.canvas, emberPoints }
}

function paintEastHarvestSidePainting(): HTMLCanvasElement {
  const W = 56
  const H = 34
  const surf = createPixelSurface(W, H)
  const { ctx } = surf

  // Warm sunset sky
  for (let y = 0; y < 22; y++) {
    px(ctx, 0, y, W, 1, lerpColor([92, 52, 86], [242, 166, 94], y / 21))
  }
  // Glowing setting sun
  px(ctx, 36, 10, 6, 6, '#ffe59c')
  px(ctx, 37, 11, 4, 4, '#ffffff')
  // Distant skyship silhouette
  px(ctx, 14, 8, 9, 2, '#4a2b46')
  px(ctx, 16, 6, 5, 2, '#d18782')
  // Golden wheat hills
  for (let x = 0; x < W; x++) {
    const hy1 = Math.round(18 + Math.sin(x * 0.1) * 2)
    const hy2 = Math.round(24 + Math.cos(x * 0.14) * 2)
    px(ctx, x, hy1, 1, H - hy1, '#b87639')
    px(ctx, x, hy2, 1, H - hy2, '#e6b253')
    if (x % 3 === 0) px(ctx, x, hy2 + 2, 1, 2, '#ffe082')
  }
  return surf.canvas
}

function paintEastAlchemySidePainting(): HTMLCanvasElement {
  const W = 56
  const H = 34
  const surf = createPixelSurface(W, H)
  const { ctx } = surf

  // Cozy candlelit workshop backdrop
  px(ctx, 0, 0, W, H, '#1f1621')
  // Arched starry window in center
  px(ctx, 21, 4, 14, 18, '#17284a')
  px(ctx, 25, 8, 1, 1, '#fff0b3')
  px(ctx, 30, 12, 1, 1, '#9be8ff')
  px(ctx, 20, 3, 16, 2, '#422d26')
  // Left & right wooden bookshelves
  for (const bx of [2, 40]) {
    px(ctx, bx, 4, 14, 22, '#33221c')
    for (let sy = 8; sy <= 20; sy += 6) {
      px(ctx, bx + 1, sy, 12, 1, '#54392c')
      px(ctx, bx + 2, sy - 3, 2, 3, '#c45b68')
      px(ctx, bx + 5, sy - 4, 2, 4, '#5fa8bd')
      px(ctx, bx + 8, sy - 3, 3, 3, '#d9a452')
    }
  }
  // Workbench & glowing cyan/amber alembics
  px(ctx, 0, 26, W, 8, '#2b1b16')
  px(ctx, 0, 25, W, 2, '#573b2c')
  px(ctx, 18, 20, 4, 5, '#6cf2e0') // cyan flask
  px(ctx, 32, 21, 5, 4, '#ffbd59') // amber flask
  px(ctx, 26, 22, 2, 3, '#fff6cc') // candle flame

  return surf.canvas
}

/**
 * First Hall Main Visual: "生长中的算法树" (The Growing Algorithmic Tree, 64x94 px)
 * Palette from Section 6.2:
 * - Ivory White (#f4efe2)
 * - Dark Brown & Ink Black (#16110e, #261c16)
 * - Dark Red (#a83c32, #d45848) for robotics & pruned states
 * - Sage Green (#6e987c, #94c4a2) for cultivation & organic branches
 * - Warm Yellow (#f2c977, #ffe89e) for seed core, optimal path & shadow stage
 */
function paintAlgorithmicTreeMasterpiece(): HTMLCanvasElement {
  const W = 64
  const H = 94
  const surf = createPixelSurface(W, H)
  const { ctx } = surf

  // 1. Deep ink-brown background with subtle ivory grid dots (discrete state space)
  for (let y = 0; y < H; y++) {
    const t = y / (H - 1)
    const bg = lerpColor([20, 16, 14], [38, 28, 22], t)
    px(ctx, 0, y, W, 1, bg)
  }
  // Inner ivory border hairline
  px(ctx, 2, 2, W - 4, 1, 'rgba(244, 239, 226, 0.22)')
  px(ctx, 2, H - 3, W - 4, 1, 'rgba(244, 239, 226, 0.22)')
  px(ctx, 2, 2, 1, H - 4, 'rgba(244, 239, 226, 0.18)')
  px(ctx, W - 3, 2, 1, H - 4, 'rgba(244, 239, 226, 0.18)')

  // Subtle state-space grid intersections
  for (let gy = 8; gy < H - 10; gy += 8) {
    for (let gx = 8; gx < W - 6; gx += 8) {
      px(ctx, gx, gy, 1, 1, 'rgba(244, 239, 226, 0.09)')
    }
  }

  // Top header ornament (Ivory + Warm Yellow emblem)
  px(ctx, 22, 5, 20, 1, '#b89a64')
  px(ctx, 28, 4, 8, 1, '#f4efe2')

  // 2. Bottom Soil Plinth & Glowing Pixel Seed (y = 74..90, x = 32)
  px(ctx, 8, 84, 48, 6, '#140f0c')
  px(ctx, 12, 82, 40, 2, '#3b2b20')
  px(ctx, 18, 81, 28, 1, '#6e987c')
  // Root network in sage green & dark brown
  px(ctx, 24, 83, 16, 1, '#587d65')
  px(ctx, 20, 85, 6, 1, '#44614e')
  px(ctx, 38, 85, 6, 1, '#44614e')
  // Glowing seed core at (30..34, 75..80)
  px(ctx, 28, 74, 8, 7, 'rgba(242, 201, 119, 0.22)')
  px(ctx, 29, 75, 6, 5, '#6e987c')
  px(ctx, 30, 76, 4, 4, '#f2c977')
  px(ctx, 31, 77, 2, 2, '#fff8de')

  // 3. Pruned Branches (fading dark red #a83c32 / #682822 with terminal 'x' / hollow nodes)
  // Left low pruned branch
  px(ctx, 22, 66, 9, 1, '#7a2e28')
  px(ctx, 16, 61, 6, 1, '#632420')
  px(ctx, 16, 62, 1, 4, '#632420')
  px(ctx, 13, 59, 3, 3, '#8c352d')
  px(ctx, 14, 60, 1, 1, '#1c1512') // hollow pruned node
  // Right low pruned branch
  px(ctx, 33, 64, 10, 1, '#7a2e28')
  px(ctx, 43, 58, 1, 7, '#632420')
  px(ctx, 43, 58, 6, 1, '#521e1b')
  px(ctx, 48, 56, 3, 3, '#9e3b32')
  px(ctx, 49, 57, 1, 1, '#1c1512')
  // Mid-center pruned dead-end state
  px(ctx, 31, 48, 1, 8, '#7a2e28')
  px(ctx, 30, 45, 4, 3, '#a83c32')
  px(ctx, 31, 46, 2, 1, '#261c16')

  // 4. Cultivated Main Trunk & Optimal BFS Search Edges (Sage Green + Warm Yellow)
  // Trunk rising from seed (31..32, 56..75)
  px(ctx, 31, 56, 2, 19, '#6e987c')
  px(ctx, 31, 60, 1, 15, '#94c4a2')
  px(ctx, 32, 62, 1, 12, '#f2c977') // optimal path gold trace

  // Primary bifurcation at y = 55
  px(ctx, 20, 55, 24, 2, '#6e987c')
  px(ctx, 21, 55, 22, 1, '#f2c977')
  // Left main branch rising to y = 36
  px(ctx, 20, 36, 2, 20, '#6e987c')
  px(ctx, 20, 38, 1, 17, '#f2c977')
  // Right main branch rising to y = 36
  px(ctx, 42, 36, 2, 20, '#6e987c')
  px(ctx, 43, 38, 1, 17, '#94c4a2')

  // Secondary branches & BFS state nodes (squares)
  const stateNodes: Array<[number, number, string, string]> = [
    [30, 66, '#f2c977', '#fff6d6'],
    [30, 54, '#94c4a2', '#f4efe2'],
    [19, 54, '#f2c977', '#fff6d6'],
    [41, 54, '#94c4a2', '#f4efe2'],
    [19, 43, '#f2c977', '#fff6d6'],
    [41, 43, '#f2c977', '#fff6d6'],
  ]
  for (const [nx, ny, borderCol, coreCol] of stateNodes) {
    px(ctx, nx, ny, 4, 4, borderCol)
    px(ctx, nx + 1, ny + 1, 2, 2, coreCol)
  }

  // Upper-middle pruned sub-branches
  px(ctx, 11, 44, 8, 1, '#8c352d')
  px(ctx, 9, 43, 3, 3, '#a83c32')
  px(ctx, 45, 44, 8, 1, '#8c352d')
  px(ctx, 52, 43, 3, 3, '#a83c32')

  // 5. Left Canopy: Exhibit A "咔哒！全体出发" (Clockwork Robot, Arrows & Grid, x = 7..29, y = 12..36)
  // Canopy foliage backdrop in sage green & warm brown
  px(ctx, 8, 14, 22, 20, 'rgba(110, 152, 124, 0.16)')
  px(ctx, 9, 15, 20, 18, '#23201b')
  px(ctx, 9, 15, 20, 1, '#a83c32')
  px(ctx, 9, 32, 20, 1, '#6e987c')
  px(ctx, 9, 15, 1, 18, '#a83c32')
  px(ctx, 28, 15, 1, 18, '#6e987c')
  // Mini 3x3 puzzle board grid lines
  for (let gx = 13; gx <= 25; gx += 4) px(ctx, gx, 17, 1, 14, '#38302a')
  for (let gy = 19; gy <= 29; gy += 4) px(ctx, 11, gy, 16, 1, '#38302a')
  // Clockwork Robot icon (center-left of mini board)
  px(ctx, 18, 17, 2, 2, '#f2c977') // antenna
  px(ctx, 15, 19, 8, 7, '#b84a39') // robot head/chassis in dark red
  px(ctx, 16, 20, 6, 5, '#d46552')
  px(ctx, 17, 21, 1, 2, '#fff8de') // left eye
  px(ctx, 20, 21, 1, 2, '#fff8de') // right eye
  // Synchronized direction arrow glyph (→) in warm yellow
  px(ctx, 12, 28, 8, 1, '#f2c977')
  px(ctx, 18, 27, 1, 3, '#f2c977')
  // Target tile highlight
  px(ctx, 23, 27, 3, 3, '#8ab898')
  px(ctx, 24, 28, 1, 1, '#f4efe2')

  // 6. Right Canopy: Exhibit B "啪嗒！影子剧院" (Shadow Puppet, Projection Cone & Stage, x = 35..56, y = 12..36)
  px(ctx, 34, 14, 22, 20, 'rgba(242, 201, 119, 0.14)')
  px(ctx, 35, 15, 20, 18, '#1e1916')
  px(ctx, 35, 15, 20, 1, '#f2c977')
  px(ctx, 35, 32, 20, 1, '#6e987c')
  px(ctx, 35, 15, 1, 18, '#6e987c')
  px(ctx, 54, 15, 1, 18, '#f2c977')
  // Diagonal projection light beam across stage
  for (let d = 0; d < 12; d++) {
    px(ctx, 38 + d, 18 + Math.floor(d * 0.8), 6, 2, 'rgba(242, 201, 119, 0.28)')
  }
  // Ivory paper-puppet silhouette at upper-left of stage
  px(ctx, 38, 18, 3, 3, '#f4efe2') // head
  px(ctx, 37, 21, 5, 4, '#d9cfb8') // torso/cape
  // Projected dark shadow figure + matching convergence star at bottom-right
  px(ctx, 47, 24, 3, 6, '#120e0c')
  px(ctx, 46, 29, 5, 2, '#a83c32')
  px(ctx, 48, 28, 2, 2, '#ffe89e') // shadow convergence spark

  // Bridge arc connecting both canopies into a unified crown (y = 9..13)
  px(ctx, 20, 10, 24, 1, '#8ab898')
  px(ctx, 26, 8, 12, 1, '#f2c977')
  px(ctx, 30, 7, 4, 4, '#f2c977')
  px(ctx, 31, 8, 2, 2, '#fff8de')

  return surf.canvas
}

/**
 * First Hall Left Alcove Banner: "从种子到花园 · 四单元导览图谱" (68x34 px)
 * Ivory parchment background (#efe8d6) with 4 stages: 播种 -> 修剪 -> 栽培 -> 开花
 */
function paintPrologueFlowBanner(): HTMLCanvasElement {
  const W = 68
  const H = 34
  const surf = createPixelSurface(W, H)
  const { ctx } = surf

  // Ivory parchment base + dark brown frame border
  px(ctx, 0, 0, W, H, '#241b15')
  px(ctx, 1, 1, W - 2, H - 2, '#eae1cd')
  px(ctx, 2, 2, W - 4, H - 4, '#f4efe2')
  // Top & bottom subtle rule lines in dark red & sage green
  px(ctx, 4, 4, W - 8, 1, '#a83c32')
  px(ctx, 4, H - 5, W - 8, 1, '#6e987c')

  // 4 Stage Medallions across x = 6..62 (each 12x16 at y = 8..24)
  const stagesX = [6, 21, 36, 51]
  for (let i = 0; i < 4; i++) {
    const sx = stagesX[i]
    px(ctx, sx, 8, 11, 16, '#261c16')
    px(ctx, sx + 1, 9, 9, 14, '#1b1511')
    if (i < 3) {
      // Connecting arrow between stages
      px(ctx, sx + 11, 15, 4, 2, '#b88c4a')
    }
  }

  // Stage 1 (播种): Warm Yellow Seed + Sprout
  px(ctx, 10, 18, 3, 3, '#f2c977')
  px(ctx, 11, 14, 1, 4, '#6e987c')
  px(ctx, 9, 14, 2, 1, '#8ab898')
  px(ctx, 12, 13, 2, 1, '#8ab898')

  // Stage 2 (修剪): BFS Branching + Dark Red Pruned Cut
  px(ctx, 26, 17, 1, 5, '#8ab898')
  px(ctx, 24, 14, 5, 1, '#8ab898')
  px(ctx, 24, 11, 1, 3, '#f2c977')
  px(ctx, 28, 11, 1, 3, '#c85244') // pruned red branch
  px(ctx, 27, 11, 3, 1, '#c85244')

  // Stage 3 (栽培): Level Grid + Creator Cursor
  for (let gx = 38; gx <= 44; gx += 3) px(ctx, gx, 11, 1, 10, '#4a3d33')
  for (let gy = 11; gy <= 20; gy += 3) px(ctx, 38, gy, 7, 1, '#4a3d33')
  px(ctx, 39, 15, 2, 2, '#6e987c')
  px(ctx, 42, 12, 2, 2, '#f2c977')

  // Stage 4 (开花): Blossoming Algorithmic Garden Flower
  px(ctx, 56, 16, 1, 6, '#6e987c')
  px(ctx, 54, 17, 2, 1, '#8ab898')
  px(ctx, 57, 18, 2, 1, '#8ab898')
  px(ctx, 54, 11, 5, 5, '#c85244')
  px(ctx, 55, 12, 3, 3, '#f2c977')
  px(ctx, 56, 13, 1, 1, '#fff8de')

  return surf.canvas
}

export function generateAllArtworks(): GeneratedArtworks {
  const prologueTreeCanvas = paintAlgorithmicTreeMasterpiece()
  const prologueBannerCanvas = paintPrologueFlowBanner()
  const center = paintCenterMasterpiece()
  const leftCanvas = paintLeftBridgePainting()
  const rightCanvas = paintRightDuskPainting()
  const west = makeWestPaintings()
  const eastCenter = paintEastSanctuaryMasterpiece()
  const eastLeftCanvas = paintEastHarvestSidePainting()
  const eastRightCanvas = paintEastAlchemySidePainting()

  return {
    prologueTreeCanvas,
    prologueBannerCanvas,
    prologueTreeDataUrl: toUpscaledDataUrl(prologueTreeCanvas, 4),
    prologueBannerDataUrl: toUpscaledDataUrl(prologueBannerCanvas, 4),
    centerCanvas: center.canvas,
    leftCanvas,
    rightCanvas,
    westCenterCanvas: west.center,
    westLeftCanvas: west.left,
    westRightCanvas: west.right,
    eastCenterCanvas: eastCenter.canvas,
    eastLeftCanvas,
    eastRightCanvas,
    waterfallZones: center.waterfallZones,
    starPoints: center.starPoints,
    west,
    eastEmberPoints: eastCenter.emberPoints,
    inspections: {
      center_painting: {
        id: 'center_painting',
        title: '《苍穹浮空城与世界树》',
        englishTitle: 'Citadel of the Astral Cascade & World Tree',
        artist: '索菲娅 · 艾尔温 (Sophia Elwin)',
        era: '星历 742 年 · 中庭主展画',
        medium: '夜光矿彩与星尘釉像素绘板',
        dimensions: '420 × 680 cm（中庭双层挑空主展墙）',
        description:
          '描绘悬浮于紫罗兰星海中的古代天空王都，粉月悬于天际，千道苍蓝瀑布自浮岛边缘倾泻而下，浇灌着崖顶沐浴圣光的金色世界树。',
        curatorialNote:
          '当展厅天窗的星辉倾泻而下，画作底座灯带会唤醒画中的像素水流与微光。点击下方「激活画境星辉共鸣」可唤醒全长廊星尘共振。',
        canvasDataUrl: toUpscaledDataUrl(center.canvas, 3),
        accentColor: '#7be0f5',
      },
      left_plaque: {
        id: 'left_plaque',
        title: '《幽谷古桥》',
        englishTitle: 'Moonlit Arch of the Whispering Ravine',
        artist: '莱恩哈特 · 维恩 (Leonhardt Vane)',
        era: '星历 738 年 · 中庭西偏廊画',
        medium: '群青冷釉木板像素画',
        dimensions: '165 × 105 cm（中庭左侧展位）',
        description:
          '群山环抱的静谧峡谷之中，古老的石拱桥横跨薄雾弥漫的月光溪流，松影摇曳，唯有流水与风声穿行其间。',
        curatorialNote:
          '顶部双层射灯以 3200K 暖金光束烘托冷色调山谷画作，在深色黑曜石地砖上投射出静谧的蓝金对比。',
        canvasDataUrl: toUpscaledDataUrl(leftCanvas, 6),
        accentColor: '#67b8de',
      },
      right_plaque: {
        id: 'right_plaque',
        title: '《暮光远山与孤塔》',
        englishTitle: 'Dusk Spire Beyond the Violet Ridges',
        artist: '伊莎贝拉 · 克洛斯 (Isabella Cross)',
        era: '星历 740 年 · 中庭东偏廊画',
        medium: '暮霞金粉像素油彩',
        dimensions: '165 × 105 cm（中庭右侧展位）',
        description:
          '晚霞将远方层叠的紫罗兰山脉染成琥珀与绛紫，山脊尽头的守望孤塔亮起微弱灯火，静待旅人归来。',
        curatorialNote:
          '东偏廊导览屏记录了画师对黄昏大气散射像素抖动技法的笔记，并与西偏廊《幽谷古桥》形成昼夜呼应。',
        canvasDataUrl: toUpscaledDataUrl(rightCanvas, 6),
        accentColor: '#f2a679',
      },
      west_center_painting: {
        id: 'west_center_painting',
        title: '《值得走的路》',
        englishTitle: 'The Path Worth Taking',
        artist: '栽培与剪枝',
        era: '第一展厅 · 权衡枯荣',
        medium: '程序生成像素动画',
        dimensions: '120 × 168 px',
        description: '蓝绿色的光从下方入口逐层扩散，三座迷宫渐次亮起。',
        curatorialNote: '沿金色的线回望，试着找出通往星光的那条路。',
        canvasDataUrl: toUpscaledDataUrl(west.center, 4),
        accentColor: '#66efd8',
      },
      west_left_plaque: {
        id: 'west_left_plaque',
        title: '《第一场春雨》',
        englishTitle: 'First Rain',
        artist: '栽培与剪枝',
        era: '第一展厅 · 权衡枯荣',
        medium: '程序生成像素动画',
        dimensions: '100 × 80 px',
        description: '雨穿过群山与荒地，一粒种子在微光中生根。',
        curatorialNote: '同一片土地上，权重改变了哪一粒种子先发芽。',
        canvasDataUrl: toUpscaledDataUrl(west.left, 4),
        accentColor: '#a3edbb',
      },
      west_right_plaque: {
        id: 'west_right_plaque',
        title: '《剪枝与盛放》',
        englishTitle: 'Pruning and Bloom',
        artist: '栽培与剪枝',
        era: '第一展厅 · 权衡枯荣',
        medium: '程序生成像素动画',
        dimensions: '100 × 80 px',
        description: '暮光里，伸向两侧的枝条落下，树冠开出一片花。',
        curatorialNote: '修去重复的分枝，为留下的花朵腾出空间。',
        canvasDataUrl: toUpscaledDataUrl(west.right, 4),
        accentColor: '#ffae7e',
      },
      east_center_painting: {
        id: 'east_center_painting',
        title: '《绯月圣堂与浮空阶梯》',
        englishTitle: 'Crimson Eclipse Sanctuary & Ascending Steps',
        artist: '卡珊德拉 · 维尔 (Cassandra Vale)',
        era: '星历 743 年 · 东翼主展画',
        medium: '赤铜绯晶彩与浮雕金粉',
        dimensions: '360 × 620 cm（东翼绯月大厅）',
        description:
          '日蚀绯月高悬天际，沿着悬浮汉白玉阶梯攀升至云端玫瑰金圣堂，沿途灯火如星火缓缓升腾。',
        curatorialNote:
          '东翼主画以暖金与赤紫为主调，底座暖光在夜间长廊尽头营造出宛若古老教堂般的庄严仪式感。',
        canvasDataUrl: toUpscaledDataUrl(eastCenter.canvas, 3),
        accentColor: '#ffad7a',
      },
      east_left_plaque: {
        id: 'east_left_plaque',
        title: '《黄金麦浪与远帆》',
        englishTitle: 'Golden Harvest Fields & Distant Skyships',
        artist: '米洛 · 哈特 (Milo Hart)',
        era: '星历 736 年 · 东翼夕照展位',
        medium: '琥珀金粉与木板油彩',
        dimensions: '165 × 105 cm（东翼左侧）',
        description:
          '落日余晖铺满层叠金色麦田，一艘旧式飞空艇正迎着晚霞与暮风驶向远方山巅港湾。',
        curatorialNote:
          '画面右侧暖橙高光呼应长廊分隔柱上的青铜壁灯，让走廊过渡更为温润柔和。',
        canvasDataUrl: toUpscaledDataUrl(eastLeftCanvas, 6),
        accentColor: '#ffd078',
      },
      east_right_plaque: {
        id: 'east_right_plaque',
        title: '《星辉炼金工坊》',
        englishTitle: 'The Starlight Alchemist’s Study',
        artist: '帕特里克 · 奥尔 (Patrick Orr)',
        era: '星历 740 年 · 东翼书斋展位',
        medium: '烛光矿彩像素精细绘',
        dimensions: '165 × 105 cm（东翼右侧）',
        description:
          '摆满古籍的深夜工坊内，青蓝星露与琥珀魔药在玻璃蒸馏器中微光流转，窗外星辰静默注视。',
        curatorialNote:
          '工坊窗景与中庭天窗同样使用了冷蓝与烛黄的双色冷暖对冲技法。',
        canvasDataUrl: toUpscaledDataUrl(eastRightCanvas, 6),
        accentColor: '#ffbe6e',
      },
    },
  }
}
