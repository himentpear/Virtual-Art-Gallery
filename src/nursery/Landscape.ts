import { bayer4, createPixelSurface, hash2d, mulberry32, px } from '../scene/PixelCanvasBuilder'
import { BOOTH, BOOTH_WIDTH, FIELD_PAD, GRASS_EDGE, PATH_Y, ROAD_TOP } from './fieldTypes'

const LAND_DEPTH = 54
const landTop = ROAD_TOP - LAND_DEPTH
const roadY = ROAD_TOP + FIELD_PAD
const CLOUD_TILE_W = 960
const HILL_TILE_W = 960
const GROUND_W = 2700
const GROUND_OFFSET = 100 // ground canvas x = world x + GROUND_OFFSET

export type Brush = CanvasRenderingContext2D

const mix = (a: number, b: number, t: number) => a + t * (b - a)
const mod = (n: number, m: number) => ((n % m) + m) % m

function noise(x: number, y: number) {
  const a = Math.floor(x)
  const b = Math.floor(y)
  const dx = x - a
  const dy = y - b
  const u = dx * dx * (3 - 2 * dx)
  const v = dy * dy * (3 - 2 * dy)
  return mix(
    mix(hash2d(a, b), hash2d(a + 1, b), u),
    mix(hash2d(a, b + 1), hash2d(a + 1, b + 1), u),
    v,
  )
}

/** Horizontally periodic value noise so tiled cloud & mountain layers wrap seamlessly. */
function noiseTile(x: number, y: number, period: number, seed = 0) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const dx = x - ix
  const dy = y - iy
  const u = dx * dx * (3 - 2 * dx)
  const v = dy * dy * (3 - 2 * dy)
  const x0 = mod(ix, period)
  const x1 = (x0 + 1) % period
  return mix(
    mix(hash2d(x0, iy, seed), hash2d(x1, iy, seed), u),
    mix(hash2d(x0, iy + 1, seed), hash2d(x1, iy + 1, seed), u),
    v,
  )
}

function turbulenceTile(x: number, y: number, period: number, seed = 0, octaves = 4) {
  let sum = 0
  let weight = 1
  let freq = 1
  for (let i = 0; i < octaves; i++) {
    sum += (noiseTile(x * freq, y * freq, period * freq, seed + i * 31) - 0.5) * weight
    weight *= 0.56
    freq *= 2
  }
  return sum
}

export function light(c: Brush, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, color.slice(0, 7) + '00')
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
}

export function stroke(c: Brush, x: number, y: number, u: number, v: number, color: string, w = 1) {
  const n = Math.max(1, Math.ceil(Math.hypot(u - x, v - y)))
  c.fillStyle = color
  for (let i = 0; i <= n; i++) {
    c.fillRect(Math.round(mix(x, u, i / n)), Math.round(mix(y, v, i / n)), w, w)
  }
}

/** Static late-summer sky gradient with subtle Bayer dithering and warm solar glow. */
function buildSkyBase(): HTMLCanvasElement {
  const W = 704
  const H = 266
  const { ctx: c, canvas } = createPixelSurface(W, H)
  const stops: Array<[number, [number, number, number]]> = [
    [0.0, [68, 114, 142]],
    [0.26, [104, 150, 170]],
    [0.54, [151, 190, 191]],
    [0.78, [215, 220, 190]],
    [1.0, [255, 224, 170]],
  ]
  const sampleSky = (t: number): string => {
    const u = Math.max(0, Math.min(1, t))
    for (let i = 0; i < stops.length - 1; i++) {
      const [t0, c0] = stops[i]
      const [t1, c1] = stops[i + 1]
      if (u <= t1) {
        const f = (u - t0) / (t1 - t0)
        const r = Math.round(mix(c0[0], c1[0], f))
        const g = Math.round(mix(c0[1], c1[1], f))
        const b = Math.round(mix(c0[2], c1[2], f))
        return `rgb(${r},${g},${b})`
      }
    }
    return 'rgb(255,224,170)'
  }

  for (let y = 0; y < H; y++) {
    const baseT = y / (H - 1)
    for (let x = 0; x < W; x++) {
      const d = (bayer4(x, y) - 0.5) * 0.022
      px(c, x, y, 1, 1, sampleSky(baseT + d))
    }
  }

  // Soft warm afternoon solar bloom at upper-left
  light(c, 122, 108, 220, '#ffe6b858')
  light(c, 114, 98, 92, '#fff5d64a')
  return canvas
}

/** High-altitude wind-combed cirrus filaments (seamlessly tiled). */
function buildCirrusLayer(): HTMLCanvasElement {
  const W = CLOUD_TILE_W
  const H = 112
  const { ctx: c, canvas } = createPixelSurface(W, H)
  const periodX = 12
  for (let y = 10; y < H - 4; y++) {
    const band = Math.sin(((y - 10) / (H - 14)) * Math.PI)
    for (let x = 0; x < W; x++) {
      const u = (x / W) * periodX
      const shear = u + y * 0.045
      const streak = turbulenceTile(shear, y / 11, periodX, 307, 4)
      const mask = turbulenceTile(u * 0.5, y / 28, periodX / 2, 509, 3)
      const val = streak * 0.72 + mask * 0.55 + (band - 0.5) * 0.34
      const grain = (bayer4(x, y) - 0.5) * 0.16
      if (val + grain > 0.24) {
        const bright = val + grain > 0.38
        px(c, x, y, 1, 1, bright ? '#fff5dc92' : '#dce7e65e')
      }
    }
  }
  return canvas
}

/**
 * Volumetric pixel-art cloud bank baked with periodic wrap + multi-tap sun-ray rim shading.
 * Produces rich Ghibli/Shinkai-style summer cumulus towers without per-frame noise cost.
 */
function buildCumulusLayer(opts: {
  height: number
  baseFloor: number
  puffs: Array<[number, number, number]>
  palette: string[]
  noiseScaleX: number
  noiseScaleY: number
  seed: number
  turbAmp: number
  rimBoost: number
  yOffsetLit: number
}): HTMLCanvasElement {
  const W = CLOUD_TILE_W
  const H = opts.height
  const { ctx: c, canvas } = createPixelSurface(W, H)
  const d = new Float32Array(W * H)
  const periodX = Math.max(4, Math.round(W / opts.noiseScaleX))

  for (let y = 0; y < H; y++) {
    const row = y * W
    for (let x = 0; x < W; x++) {
      const nx = (x / W) * periodX
      const ny = y / opts.noiseScaleY
      const h = turbulenceTile(nx, ny, periodX, opts.seed, 4)
      const wisp = turbulenceTile(nx * 0.5, y / 18, Math.max(2, periodX >> 1), opts.seed + 91, 3)

      let density = -160
      for (const [u, v, r] of opts.puffs) {
        let dx = Math.abs(x - u)
        if (dx > W * 0.5) dx = W - dx
        const dy = (y - v) * 1.06
        const cand = r - Math.hypot(dx, dy)
        if (cand > density) density = cand
      }

      // Flatten bottom into a gentle atmospheric condensation shelf
      const floorCut = opts.baseFloor - y + wisp * 30
      d[row + x] = Math.min(density + h * opts.turbAmp + wisp * 10, floorCut)
    }
  }

  const maxIdx = opts.palette.length - 1
  for (let y = 2; y < H - 1; y++) {
    const row = y * W
    const row1 = Math.max(0, y - 1) * W
    const row4 = Math.max(0, y - 4) * W
    const row12 = Math.max(0, y - 12) * W
    for (let x = 0; x < W; x++) {
      const z = d[row + x]
      const grain = bayer4(x, y) - 0.5
      if (z < grain * 2.4) continue

      const x1 = (x - 1 + W) % W
      const x4 = (x - 5 + W) % W
      const x12 = (x - 15 + W) % W
      const rim =
        (z - d[row1 + x1]) * 0.3 * opts.rimBoost +
        (z - d[row4 + x4]) * 0.21 * opts.rimBoost +
        (z - d[row12 + x12]) * 0.085 * opts.rimBoost

      // Soft darker underside near cloud base shelf
      const bottomShade = Math.max(0, (y - (opts.baseFloor - 26)) * 0.048)
      const tone = Math.round(2.35 + (opts.yOffsetLit - y) * 0.021 + rim - bottomShade + grain * 0.92)
      px(c, x, y, 1, 1, opts.palette[Math.min(maxIdx, Math.max(0, tone))])
    }
  }

  return canvas
}

/** Translucent warm golden-peach low cloud wisps skimming the distant horizon. */
function buildLowWispLayer(): HTMLCanvasElement {
  const W = CLOUD_TILE_W
  const H = 74
  const { ctx: c, canvas } = createPixelSurface(W, H)
  const periodX = 10
  for (let y = 6; y < H - 4; y++) {
    const centerBias = ((y - 38) / 30) ** 2
    for (let x = 0; x < W; x++) {
      const u = (x / W) * periodX
      const a = turbulenceTile(u, y / 10, periodX, 821, 3)
      const grain = (bayer4(x, y) - 0.5) * 0.1
      if (a + grain > 0.12 + centerBias * 0.28) {
        const col = a > 0.29 ? '#8f8b9599' : a > 0.2 ? '#e3c4a488' : '#ffe3b36e'
        px(c, x, y, 1, 1, col)
      }
    }
  }
  return canvas
}

/** Layered distant blue-violet mountain range + wooded olive foothills + tiny rural silhouettes. */
function buildFarHorizon(): HTMLCanvasElement {
  const W = HILL_TILE_W
  const H = 82
  const { ctx: c, canvas } = createPixelSurface(W, H)

  // 1. Far misty blue-violet mountain range (wraps seamlessly with smooth directional ridge shading)
  const ridges = new Float32Array(W)
  for (let x = 0; x < W; x++) {
    const a = (x / W) * Math.PI * 2
    ridges[x] =
      23 +
      Math.sin(a * 2 + 0.6) * 8.5 +
      Math.cos(a * 5 - 0.4) * 4.5 +
      Math.sin(a * 9 + 1.4) * 2.2 +
      (noiseTile((x / W) * 16, 2, 16, 41) - 0.5) * 4.2
  }
  for (let x = 0; x < W; x++) {
    const y0 = Math.round(ridges[x])
    // Smooth terrain slope derivative from upper-left sun (negative = left-facing sunlit slope)
    const dh = ridges[(x + 4) % W] - ridges[(x - 4 + W) % W]
    const sunFacing = Math.max(-1, Math.min(1, -dh / 6.5))
    for (let y = y0; y < H; y++) {
      const depth = (y - y0) / Math.max(1, H - y0)
      const d = (bayer4(x, y) - 0.5) * 0.18
      // Smooth shaded value combining sun-facing slope + vertical atmospheric aerial perspective
      const litScore = sunFacing * 0.55 * (1 - depth * 0.7) + (1 - depth) * 0.15 + d
      let col: string
      if (depth > 0.66 + d * 0.45) col = '#a9b1b5'
      else if (litScore > 0.24) col = '#91a5b4'
      else if (litScore > -0.05) col = '#7c91a3'
      else col = '#687e94'
      px(c, x, y, 1, 1, col)
    }
  }

  // 2. Closer warm-olive wooded hills & cedar/cypress treeline
  for (let x = 0; x < W; x++) {
    const a = (x / W) * Math.PI * 2
    const hill =
      42 +
      Math.sin(a * 3 + 2.1) * 5 +
      Math.cos(a * 7 + 0.3) * 2.8 +
      (noiseTile((x / W) * 24, 5, 24, 97) - 0.5) * 4
    const treeBump = Math.floor(noiseTile((x / W) * 96, 8, 96, 151) * 4)
    const y0 = Math.round(hill - treeBump)
    for (let y = y0; y < H; y++) {
      const dy = y - y0
      const shade = noiseTile((x / W) * 64, y / 5, 64, 211)
      let col = '#4f6253'
      if (dy < 3 && shade > 0.48) col = '#7c8b5e' // sunlit canopy rim
      else if (dy > 16) col = '#445448'
      else if (shade < 0.32) col = '#3d4f46'
      px(c, x, y, 1, 1, col)
    }
  }

  // 3. Distant rural village roofs, barn & water tower silhouettes tucked into the treeline
  const drawFarmhouse = (hx: number, hy: number) => {
    // Gabled dark tiled roof + sunlit ridge + warm lime wall
    px(c, hx - 7, hy + 2, 14, 3, '#444651')
    px(c, hx - 5, hy, 10, 2, '#55545e')
    px(c, hx - 4, hy, 8, 1, '#98908a')
    px(c, hx - 5, hy + 5, 10, 5, '#c6baa3')
    px(c, hx + 1, hy + 5, 4, 5, '#897e74')
    px(c, hx - 3, hy + 6, 2, 2, '#ffe19c') // tiny sunlit window glint
  }
  drawFarmhouse(178, 39)
  drawFarmhouse(196, 41)
  drawFarmhouse(636, 37)

  // Slender rural water tower / wind-vane silhouette near x = 448
  px(c, 446, 29, 8, 5, '#596166')
  px(c, 445, 28, 10, 1, '#a99f8c')
  px(c, 447, 34, 1, 10, '#444b52')
  px(c, 452, 34, 1, 10, '#444b52')
  px(c, 448, 37, 4, 1, '#4d545c')

  // Soft warm afternoon atmospheric haze at the foot of the hills
  const haze = c.createLinearGradient(0, 48, 0, H)
  haze.addColorStop(0, '#ffe3b300')
  haze.addColorStop(1, '#f3d4a47a')
  c.fillStyle = haze
  c.fillRect(0, 48, W, H - 48)

  return canvas
}

/** World-locked terraced golden rice paddy, irrigation ditch, country path & rural props. */
function buildGround(): HTMLCanvasElement {
  const H = 170
  const { canvas, ctx: c } = createPixelSurface(GROUND_W, H)
  const rand = mulberry32(438)
  const start = LAND_DEPTH // y = 54 corresponds to ROAD_TOP (world y = 272)
  const grassStart = GRASS_EDGE - landTop // y = 114
  const boothGx = BOOTH + GROUND_OFFSET // 924

  // 1. Far treeline hedge / bamboo strip along top of the rice plain (y = 8..22)
  for (let x = 0; x < GROUND_W; x++) {
    const h = Math.round(11 + noise(x / 84, 3) * 5 + noise(x / 18, 9) * 3)
    px(c, x, h, 1, 16, '#5f6f46')
    px(c, x, h + 3, 1, 12, '#47573b')
    if (rand() < 0.14) {
      px(c, x, h - 2, 2 + Math.floor(rand() * 5), 3, rand() > 0.4 ? '#79884e' : '#3a4a34')
    }
  }

  // 2. Terraced Rice Paddy Plots (y = 19..start-6) with perspective bunds (田埂)
  const plotPalettes: Array<[string, string, string]> = [
    ['#b8883b', '#d9aa4d', '#f5d678'], // warm ripe harvest gold
    ['#a3873a', '#c9a646', '#ecd276'], // olive-gold late ripening
    ['#c5903f', '#e3b554', '#ffe28c'], // bright sunlit amber rice
    ['#9d7536', '#be8f40', '#e3be68'], // deeper shaded ochre plot
  ]
  const tierBounds = [19, 27, 36, 47]
  for (let tier = 0; tier < tierBounds.length - 1; tier++) {
    const y0 = tierBounds[tier]
    const y1 = tierBounds[tier + 1]
    const plotW = 148 + tier * 46
    for (let y = y0; y < y1; y++) {
      const rowT = (y - y0) / Math.max(1, y1 - y0)
      for (let x = 0; x < GROUND_W; x++) {
        // Perspective-slanted vertical divider between adjacent rice plots
        const slant = Math.round((y - 19) * 0.55)
        const plotIdx = Math.floor((x + slant + tier * 63) / plotW)
        const localX = mod(x + slant + tier * 63, plotW)
        const pal = plotPalettes[mod(plotIdx + tier * 2, plotPalettes.length)]
        const grain = noise(x / 16, y / 4) * 0.7 + rand() * 0.3

        if (localX < 3) {
          // Slanted grassy earth bund (田埂) between plots
          px(c, x, y, 1, 1, localX === 0 ? '#7f8c46' : localX === 1 ? '#5b6c39' : '#3f4a2a')
        } else {
          const col = grain > 0.72 ? pal[2] : grain > 0.34 ? pal[1] : pal[0]
          px(c, x, y, 1, 1, col)
          if (rowT < 0.18 && grain < 0.5) {
            px(c, x, y, 1, 1, '#5d4a2944')
          }
        }
      }
    }
    // Horizontal grassy earth bund separating tiers
    px(c, 0, y0, GROUND_W, 1, '#8c994f')
    px(c, 0, y0 + 1, GROUND_W, 1, '#586938')
    px(c, 0, y0 + 2, GROUND_W, 1, '#39412766')
  }

  // Dense individual golden rice stalks & drooping ears across all mid-ground plots
  for (let j = 0; j < 7800; j++) {
    const x = rand() * GROUND_W
    const y = 21 + rand() * (start - 27)
    const depth = (y - 18) / (start - 18)
    const h = (2.5 + depth * 9.5) * (0.65 + rand() * 0.55)
    const lean = h * (0.28 + rand() * 0.16)
    const bright = rand() * 0.7 + noise(x / 26, y / 7) * 0.85
    stroke(c, x, y, x + lean, y - h, bright > 0.82 ? '#cf9a42' : bright > 0.5 ? '#8e692c' : '#574a29')
    // Drooping golden rice panicle tip
    const earCol = bright > 1.05 ? '#ffe794' : bright > 0.74 ? '#e8bc58' : '#b28034'
    px(c, x + lean, y - h, 2, 2, earCol)
    px(c, x + lean + 1, y - h + 1, 2, 1, earCol)
    if (rand() < 0.032) {
      px(c, x + lean, y - h, 2, 1, '#fff6cc')
    }
  }

  // 3. Traditional wooden rice-drying racks (稻架 / はざかけ) in the mid-ground paddy
  const drawRiceRack = (rx: number, ry: number, width: number) => {
    // Back shadow in paddy
    px(c, rx + 2, ry + 11, width + 4, 2, '#3d2d1d70')
    // Crossed bamboo A-frame supports at left & right
    for (const pxPos of [rx, rx + width]) {
      stroke(c, pxPos - 3, ry + 12, pxPos + 2, ry, '#543c29', 1)
      stroke(c, pxPos + 3, ry + 12, pxPos - 2, ry, '#6b4d34', 1)
    }
    // Horizontal pole + hanging golden rice sheaves
    px(c, rx - 3, ry + 2, width + 6, 2, '#7d5a3b')
    px(c, rx - 3, ry + 2, width + 6, 1, '#ba9060')
    for (let sx = rx + 2; sx < rx + width - 2; sx += 3) {
      const sh = 6 + (sx % 3)
      px(c, sx, ry + 3, 2, sh, '#c89238')
      px(c, sx, ry + 3, 1, sh - 1, '#f0c864')
      px(c, sx, ry + 3 + sh, 2, 1, '#805725')
    }
  }
  drawRiceRack(620, 29, 34)
  drawRiceRack(1218, 27, 40)
  drawRiceRack(1510, 30, 36)

  // 4. Stone-edged Irrigation Ditch (灌溉水渠) along the paddy-road boundary (y = start-7 .. start-1)
  const ditchY = start - 7
  const bridges: Array<[number, number]> = [
    [boothGx - 78, boothGx + 82], // Solid earth apron around Wind-Seed Booth
    [712, 740],
    [1178, 1204],
    [1414, 1440],
  ]
  const isBridgeOrApron = (x: number) => bridges.some(([a, b]) => x >= a && x <= b)

  for (let x = 0; x < GROUND_W; x++) {
    if (isBridgeOrApron(x)) {
      // Grassy earth bank / timber bridge planks
      const onBoothApron = x >= boothGx - 78 && x <= boothGx + 82
      if (onBoothApron) {
        px(c, x, ditchY, 1, 7, x % 3 === 0 ? '#8c7548' : '#74673f')
        px(c, x, ditchY, 1, 2, '#5a6b38')
      } else {
        // Rustic weathered wooden plank footbridge across the irrigation ditch
        const plankGap = x % 4 === 0
        px(c, x, ditchY, 1, 7, plankGap ? '#443022' : '#7b583a')
        if (!plankGap) px(c, x, ditchY + 1, 1, 2, '#b98b5b')
        px(c, x, ditchY + 6, 1, 1, '#3b261b')
      }
      continue
    }
    // Stone & moss north curb
    px(c, x, ditchY, 1, 1, x % 7 === 0 ? '#4d5b36' : '#78725e')
    px(c, x, ditchY + 1, 1, 1, '#4f4d43')
    // Shallow reflective sky-water channel
    const rip = noise(x / 14, 17)
    px(c, x, ditchY + 2, 1, 1, rip > 0.55 ? '#9ec6c8' : '#6f9cb0')
    px(c, x, ditchY + 3, 1, 1, rip > 0.68 ? '#f0deb9' : '#85b3be')
    px(c, x, ditchY + 4, 1, 1, '#588296')
    // South bank lip beside dirt road
    px(c, x, ditchY + 5, 1, 1, '#685136')
    px(c, x, ditchY + 6, 1, 1, '#473624')
  }

  // 5. Lower soil base behind foreground grass (y = grassStart .. H)
  const soils = ['#7a5734', '#63462d', '#4c3a28', '#3c3324', '#2e2b21', '#26251d']
  for (let y = grassStart - 4; y < H; y++) {
    const idx = Math.min(soils.length - 1, Math.max(0, Math.floor((y - grassStart + 4) / 9)))
    px(c, 0, y, GROUND_W, 1, soils[idx])
  }

  // 6. Beaten Country Dirt Path (y = start .. grassStart) with wheel ruts & warm pebbles
  const pathCenterLocal = PATH_Y - landTop
  for (let x = 0; x < GROUND_W; x++) {
    const end = Math.round(grassStart + noise(x / 58, 56) * 5)
    for (let y = start; y < end; y++) {
      const distCenter = Math.abs(y - pathCenterLocal)
      // Subtle twin bicycle/cart tracks flanking path center
      const rut = Math.min(Math.abs(y - (pathCenterLocal - 10)), Math.abs(y - (pathCenterLocal + 10)))
      const rutShade = rut < 3 ? -0.09 * (1 - rut / 3) : 0
      const shade = noise(x / 36, y / 3.2) * 0.72 + rand() * 0.28 - distCenter * 0.013 + rutShade
      px(
        c,
        x,
        y,
        1,
        1,
        shade > 0.58 ? '#d5ae7e' : shade > 0.36 ? '#c19563' : shade > 0.15 ? '#a97d50' : '#875a32',
      )
    }
  }
  // Stepping stones & gravel apron in front of the Wind-Seed Booth
  for (let sx = boothGx - 54; sx <= boothGx + 50; sx += 11) {
    const sy = start + 3 + ((sx * 3) % 5)
    px(c, sx, sy, 8, 4, '#7d6c5a')
    px(c, sx + 1, sy, 6, 2, '#b9a68a')
  }
  // Path pebbles, sunlit dust streaks & grassy verges
  for (let i = 0; i < 2000; i++) {
    const x = rand() * GROUND_W
    const y = start + 1 + rand() * (GRASS_EDGE - ROAD_TOP - 3)
    px(c, x, y, 1 + rand() * 8, 1, rand() > 0.48 ? '#ffe7ae3e' : '#3e221536')
  }
  // Encroaching grass tufts along top & bottom edges of the dirt path
  for (let i = 0; i < 420; i++) {
    const gx = rand() * GROUND_W
    if (Math.abs(gx - boothGx) < 58) continue
    const gy = start + rand() * 3
    stroke(c, gx, gy, gx + 1, gy - 3 - rand() * 3, rand() > 0.45 ? '#7c8b43' : '#526232')
    if (rand() < 0.2) px(c, gx + 1, gy - 4, 2, 1, rand() > 0.5 ? '#fff2c4' : '#f7b9b0')
  }

  // 7. Foreground paddy base stalks below road edge
  for (let i = 0; i < 3200; i++) {
    const x = rand() * GROUND_W
    const y = grassStart + 4 + rand() * 54
    stroke(c, x, y, x + 5 + rand() * 3, y - 7 - rand() * 4, rand() > 0.5 ? '#a87b3348' : '#2a2b20b8', 2)
  }

  // 8. Weathered Wooden Paddy Fences + Wildflower Clumps (strictly outside booth footprint)
  const fenceXs = [420, 756, 1094, 1326, 1564]
  for (const fx of fenceXs) {
    const fw = 64
    // Fence shadow onto road/bank
    px(c, fx + 2, start - 2, fw + 4, 3, '#3c29204a')
    for (const postX of [fx, fx + 30, fx + 60]) {
      px(c, postX, start - 23, 4, 23, '#46342c')
      px(c, postX, start - 23, 1, 23, '#c49b6c')
      px(c, postX + 1, start - 23, 2, 1, '#d8b482')
    }
    px(c, fx - 2, start - 18, fw + 8, 3, '#63452e')
    px(c, fx - 2, start - 18, fw + 8, 1, '#dfb57f')
    px(c, fx - 1, start - 10, fw + 6, 2, '#513c2c')
    px(c, fx - 1, start - 10, fw + 6, 1, '#a98156')

    // Wildflower clumps & grass tufts tucked at fence posts
    for (const postX of [fx - 1, fx + 29, fx + 59]) {
      px(c, postX - 2, start - 4, 8, 4, '#566835')
      px(c, postX - 1, start - 5, 5, 2, '#7d8e47')
      px(c, postX, start - 6, 2, 1, '#fff3c8')
      px(c, postX + 3, start - 5, 2, 1, '#f4b6ad')
    }
  }

  // 9. Small Wooden Wayfinding Signpost near Field Entrance (world x ≈ 758 -> gx = 858)
  const signGx = boothGx - 66
  px(c, signGx, start - 22, 3, 22, '#49352a')
  px(c, signGx, start - 22, 1, 22, '#b98f5f')
  px(c, signGx - 6, start - 19, 17, 7, '#6f4c31')
  px(c, signGx - 6, start - 19, 17, 1, '#dfb780')
  px(c, signGx - 5, start - 17, 15, 4, '#e9d3a3')
  px(c, signGx - 3, start - 16, 9, 1, '#6b4730')
  px(c, signGx + 7, start - 16, 2, 2, '#a83c32') // little red arrow dot pointing right to booth
  px(c, signGx - 2, start - 4, 7, 4, '#576835')

  return canvas
}

// Sample the supplied 1310×1200 sprite once. The counter is centred at source
// x=650 and the foot of the booth is at y=1130. Keep nearest sampling in-world.
function buildKiosk(): HTMLCanvasElement {
  const { ctx, canvas } = createPixelSurface(134, 138)
  const image = new Image()
  image.onload = () => {
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, 114, 34, 1072, 1104, 0, 0, 134, 138)
  }
  image.src = new URL('./seed-booth.png', import.meta.url).href
  return canvas
}

interface ForegroundStalk {
  x: number
  y: number
  h: number
  shade: number
  hasFlower: number // 0 = none, 1 = cream daisy, 2 = pink cosmos, 3 = marigold
  earLen: number
}

interface Dragonfly {
  baseX: number
  baseY: number
  speed: number
  phase: number
  color: string
}

export class Landscape {
  private readonly skyBase = buildSkyBase()
  private readonly cirrus = buildCirrusLayer()
  private readonly farCumulus = buildCumulusLayer({
    height: 236,
    baseFloor: 214,
    puffs: [
      [112, 176, 74],
      [182, 134, 82],
      [246, 168, 66],
      [318, 204, 42],
      [626, 196, 52],
      [708, 152, 78],
      [786, 114, 92],
      [856, 156, 68],
    ],
    palette: ['#52657c', '#6a7c92', '#8e92a1', '#b8a69e', '#e8be98', '#ffdda8', '#fff4d4'],
    noiseScaleX: 30,
    noiseScaleY: 28,
    seed: 109,
    turbAmp: 30,
    rimBoost: 1.04,
    yOffsetLit: 176,
  })
  private readonly midCumulus = buildCumulusLayer({
    height: 150,
    baseFloor: 132,
    puffs: [
      [84, 92, 34],
      [126, 82, 38],
      [166, 98, 28],
      [414, 78, 36],
      [458, 68, 42],
      [502, 84, 30],
      [744, 96, 32],
      [786, 88, 36],
      [826, 102, 26],
    ],
    palette: ['#6d7f96', '#8d96a8', '#bdaea6', '#eabfa0', '#ffe3b2', '#fff9e2'],
    noiseScaleX: 22,
    noiseScaleY: 18,
    seed: 463,
    turbAmp: 19,
    rimBoost: 1.22,
    yOffsetLit: 106,
  })
  private readonly cloudlets = [
    { x: 64, y: 54, w: 46, h: 12, speed: 24, phase: 0.3 },
    { x: 290, y: 78, w: 58, h: 14, speed: 29, phase: 1.6 },
    { x: 520, y: 44, w: 38, h: 10, speed: 22, phase: 2.9 },
    { x: 740, y: 94, w: 62, h: 15, speed: 32, phase: 4.1 },
    { x: 890, y: 66, w: 48, h: 12, speed: 26, phase: 5.4 },
  ]
  private readonly lowWisps = buildLowWispLayer()
  private readonly farHorizon = buildFarHorizon()
  private readonly ground = buildGround()
  private readonly shop = buildKiosk()

  private readonly stems: ForegroundStalk[] = Array.from({ length: 820 }, (_, i) => ({
    x: hash2d(i, 5) * 740,
    y: GRASS_EDGE + FIELD_PAD + 14 + hash2d(i, 4) * 38,
    h: 6 + hash2d(i, 2) * 19,
    shade: hash2d(i, 0),
    hasFlower: i % 29 === 0 ? 1 : i % 43 === 0 ? 2 : i % 53 === 0 ? 3 : 0,
    earLen: 3 + Math.floor(hash2d(i, 9) * 4),
  }))

  private readonly dragonflies: Dragonfly[] = [
    { baseX: 160, baseY: GRASS_EDGE + FIELD_PAD - 8, speed: 22, phase: 0.4, color: '#d85c3c' },
    { baseX: 430, baseY: GRASS_EDGE + FIELD_PAD - 16, speed: 17, phase: 2.3, color: '#e59238' },
    { baseX: 610, baseY: GRASS_EDGE + FIELD_PAD - 5, speed: 26, phase: 4.1, color: '#c94c38' },
  ]

  private drawTiled(c: Brush, img: HTMLCanvasElement, scrollX: number, y: number, alpha = 1) {
    const tw = img.width
    const cw = c.canvas.width
    const ox = -mod(Math.round(scrollX), tw)
    if (alpha < 1) {
      c.save()
      c.globalAlpha = alpha
      for (let dx = ox; dx < cw; dx += tw) c.drawImage(img, dx, y)
      c.restore()
    } else {
      for (let dx = ox; dx < cw; dx += tw) c.drawImage(img, dx, y)
    }
  }

  draw(c: Brush, left: number, time: number, shopX: number, rise = 0) {
    const cw = c.canvas.width

    // 1. Base late-summer afternoon sky gradient
    c.drawImage(this.skyBase, 0, 0)
    if (rise) {
      c.drawImage(this.skyBase, 0, 90, cw, 166, 0, 90, cw, 312)
      px(c, 0, 0, cw, 400, 'rgba(18,55,118,' + Math.min(.36, rise / 1300) + ')')
    }
    c.save()
    c.translate(0, Math.round(rise * .24))

    // 2. Multi-layered continuously drifting dynamic clouds (5 distinct speeds + parallax)
    const relLeft = left - 620
    // High cirrus filaments gliding across the upper sky
    this.drawTiled(c, this.cirrus, relLeft * 0.035 - time * 5.8, 2)
    // Monumental distant summer cumulonimbus towers (入道云)
    const farBob = Math.round(Math.sin(time * 0.35) * 1.8)
    this.drawTiled(c, this.farCumulus, relLeft * 0.068 - time * 9.5, 10 + farBob)
    // Mid-altitude fair-weather cumulus banks sailing visibly across the azure sky gaps
    const midBob = Math.round(Math.sin(time * 0.55 + 1.3) * 1.6)
    this.drawTiled(c, this.midCumulus, relLeft * 0.115 - time * 19.5, 58 + midBob, 0.95)
    // Independent fast-drifting sculpted sunlit cloudlets for unmistakable live sky motion
    for (const cl of this.cloudlets) {
      const cx = mod(cl.x + time * cl.speed - relLeft * 0.14, CLOUD_TILE_W) - 80
      if (cx < -cl.w || cx > cw + cl.w) continue
      const cy = Math.round(cl.y + Math.sin(time * 0.65 + cl.phase) * 2.2)
      const hw = Math.round(cl.w * 0.5)
      // Shaded lavender-slate flat belly
      px(c, cx - hw + 4, cy + 2, cl.w - 8, 4, '#8894a8b8')
      px(c, cx - hw + 8, cy + 5, cl.w - 16, 2, '#6d7e9699')
      // Warm sunlit peach & cream puffs on upper rim
      px(c, cx - hw + 2, cy, cl.w - 4, 4, '#f3d1a9cc')
      px(c, cx - Math.round(hw * 0.62), cy - 4, Math.round(cl.w * 0.58), 5, '#ffe7b8d8')
      px(c, cx - Math.round(hw * 0.42), cy - 6, Math.round(cl.w * 0.36), 3, '#fff9e2e6')
      px(c, cx + Math.round(hw * 0.08), cy - 3, Math.round(cl.w * 0.32), 4, '#fff4d6d8')
    }
    // Low sunlit warm horizon cloud wisps
    this.drawTiled(c, this.lowWisps, relLeft * 0.15 - time * 24.0, 174, 0.86)
    c.restore()
    if (rise) {
      this.drawTiled(c, this.cirrus, relLeft * .035 - time * 6, Math.round(rise * .06 - 30), .78)
      this.drawTiled(c, this.midCumulus, relLeft * .18 - time * 23, Math.round(rise * .43 + 100), .7)
    }
    c.translate(0, rise)

    // Warm horizon atmosphere glow blending sky into far mountains
    const mist = c.createLinearGradient(0, 198, 0, 266)
    mist.addColorStop(0, '#fff3cd00')
    mist.addColorStop(1, '#ffd49e8a')
    c.fillStyle = mist
    c.fillRect(0, 198, cw, 68)

    // 3. Distant blue-violet mountain range & wooded foothills (parallax)
    this.drawTiled(c, this.farHorizon, relLeft * 0.16, landTop + FIELD_PAD - 44)

    // 4. World-locked terraced golden rice paddy, irrigation ditch, country path & props
    c.drawImage(this.ground, -left - GROUND_OFFSET, landTop + FIELD_PAD)

    // 5. Live shimmering irrigation water reflections (world-locked outside bridge & booth apron)
    const ditchScreenY = roadY - 5
    const boothScreenX = Math.round(shopX - left)
    for (let i = 0; i < 44; i++) {
      const wx = Math.floor(left / 16) * 16 + i * 16 + Math.round(Math.sin(time * 1.8 + i * 1.3) * 3)
      const gx = wx + GROUND_OFFSET
      const inBoothApron = gx >= BOOTH + GROUND_OFFSET - 80 && gx <= BOOTH + GROUND_OFFSET + 84
      const onBridge =
        (gx >= 710 && gx <= 742) || (gx >= 1176 && gx <= 1206) || (gx >= 1412 && gx <= 1442)
      if (inBoothApron || onBridge) continue
      const sx = wx - left
      if (sx < -6 || sx > cw + 6) continue
      const glint = Math.sin(time * 3.1 + i * 2.1)
      if (glint > 0.15) {
        px(c, sx, ditchScreenY + (i % 2), 3 + (i % 3), 1, glint > 0.65 ? '#fff7d4cc' : '#c6edf099')
      }
    }

    // 6. Travelling Wind Waves across Mid-Ground Golden Rice Paddies (中景风吹稻浪)
    const waveRows = [
      { y: roadY - 31, step: 7, h: 3, amp: 0.72 },
      { y: roadY - 21, step: 6, h: 4, amp: 0.88 },
      { y: roadY - 11, step: 5, h: 5, amp: 1.0 },
    ]
    for (let r = 0; r < waveRows.length; r++) {
      const row = waveRows[r]
      const startWx = Math.floor(left / row.step) * row.step
      for (let wx = startWx; wx < left + cw + row.step; wx += row.step) {
        const sx = wx - left
        const wave =
          Math.sin(wx * 0.029 - time * 2.25 + r * 1.15) +
          0.45 * Math.sin(wx * 0.064 - time * 3.1 + r * 0.6)
        if (wave > 0.42) {
          const lean = Math.round((1.5 + wave) * row.amp)
          const bright = wave > 0.92
          px(c, sx + lean, row.y - row.h + 1, 3, 1, bright ? '#fff3bdcc' : '#f4cf67aa')
          px(c, sx + lean - 1, row.y - row.h + 2, 3, 1, '#dfa84490')
        } else if (wave < -0.58) {
          px(c, sx, row.y - row.h + 2, 4, 2, '#754e2444')
        }
      }
    }

    // 7. Animated Scarecrow (稻草人) nodding gently out in the open golden rice paddy (world x = 1076)
    const scX = Math.round(1076 - left)
    if (scX > -24 && scX < cw + 24) {
      const scY = roadY - 14
      const nod = Math.round(Math.sin(time * 1.9 + 0.5) * 1)
      // Vertical wooden stake & bamboo crossbar
      px(c, scX, scY - 16, 2, 20, '#5a3f2b')
      px(c, scX - 9, scY - 12, 20, 2, '#7b593c')
      // Faded indigo coat & fluttering sleeve ribbons
      px(c, scX - 4, scY - 12, 10, 10, '#3e526b')
      px(c, scX - 4, scY - 12, 3, 10, '#58718d')
      px(c, scX - 4, scY - 6, 10, 1, '#d9b56e') // straw belt
      const flutter = Math.round(Math.sin(time * 4.4) * 1.5)
      px(c, scX - 9, scY - 10, 3, 3 + Math.max(0, flutter), '#536c87')
      px(c, scX + 8, scY - 10, 3, 3 + Math.max(0, -flutter), '#384a61')
      // Straw head & conical woven bamboo hat (斗笠)
      px(c, scX - 2 + nod, scY - 17, 5, 5, '#e8cfa0')
      px(c, scX - 6 + nod, scY - 18, 13, 2, '#b98944')
      px(c, scX - 4 + nod, scY - 20, 9, 2, '#d8aa5b')
      px(c, scX - 2 + nod, scY - 21, 5, 1, '#f3d284')
    }

    // 8. Spinning Wooden Pinwheel beside the Booth Signpost (echoing "风种放映所")
    const pwX = Math.round(shopX - 64 - left)
    if (pwX > -16 && pwX < cw + 16) {
      const pwY = roadY - 24
      px(c, pwX, pwY, 1, 21, '#684b34')
      const ang = time * 3.4
      const bladeCols = ['#d45848', '#fff2cc', '#e8b954', '#7ea688']
      for (let b = 0; b < 4; b++) {
        const a = ang + (b * Math.PI) / 2
        const bx = Math.round(pwX + Math.cos(a) * 4.2)
        const by = Math.round(pwY + Math.sin(a) * 4.2)
        stroke(c, pwX, pwY, bx, by, bladeCols[b], 2)
      }
      px(c, pwX, pwY, 1, 1, '#fff9e6')
    }

    // 9. Country Utility Poles, Insulators & Swaying Double Catenary Power Lines
    const poleSpan = 152
    const poleOffset = mod(Math.round(left * 0.32), poleSpan)
    const wireY = roadY - 54
    for (let i = -1; i < 6; i++) {
      const px0 = i * poleSpan - poleOffset
      // Wooden pole with sunlit left highlight & cross-arms
      px(c, px0, wireY - 4, 3, 34, '#473c3c')
      px(c, px0, wireY - 4, 1, 34, '#7d695e')
      px(c, px0 - 5, wireY, 13, 2, '#5c4d49')
      px(c, px0 - 4, wireY + 5, 11, 1, '#584947')
      // Tiny ceramic insulators
      px(c, px0 - 4, wireY - 1, 1, 1, '#e8e5d8')
      px(c, px0 + 6, wireY - 1, 1, 1, '#e8e5d8')
      // Pole transformer on every second pole
      if (mod(Math.floor((left * 0.32 + px0) / poleSpan), 2) === 0) {
        px(c, px0 + 3, wireY + 7, 4, 6, '#3e424a')
        px(c, px0 + 3, wireY + 7, 1, 6, '#6e7278')
      }
      // Double swaying catenary power wires
      const sway = Math.sin(time * 1.5 + i * 1.4) * 0.7
      for (let j = 1; j < poleSpan; j++) {
        const sag = Math.sin((j / poleSpan) * Math.PI)
        const y1 = wireY + sag * (5.6 + sway)
        const y2 = wireY + 5 + sag * (6.8 + sway * 1.15)
        px(c, px0 + j, y1, 1, 1, '#4c3b386b')
        px(c, px0 + j, y2, 1, 1, '#4c3b3850')
      }
      // Tiny perched swallow resting on wire on alternating spans
      if ((i + 10) % 2 === 0) {
        const bx = px0 + Math.round(poleSpan * 0.42)
        const by = Math.round(wireY + Math.sin(0.42 * Math.PI) * (5.6 + sway)) - 2
        px(c, bx, by, 2, 2, '#2c3649')
        px(c, bx + 2, by + 1, 1, 1, '#2c3649')
      }
    }

    // 10. Wind-Seed Projection Booth (风种放映所) + Ground Shadow & Warm Lantern Glow
    if (boothScreenX > -95 && boothScreenX < 772) {
      for (let i = 0; i < 13; i++) {
        px(
          c,
          boothScreenX - BOOTH_WIDTH / 2 + i * 2,
          roadY - 3 + i,
          BOOTH_WIDTH,
          1,
          i < 5 ? '#28192780' : '#402a3457',
        )
      }
      c.drawImage(this.shop, boothScreenX - 67, roadY - 137)
      light(c, boothScreenX + 51, roadY - 80, 19 + Math.sin(time * 4) * 2, '#ffcc629b')
      light(c, boothScreenX, roadY - 68, 11 + Math.cos(time * 3), '#ffda7177')
    }

    // 11. Crepuscular Sunbeams Filtering Through Drifting Clouds
    const sunX = 116 + Math.cos(time * 0.08) * 20
    light(c, sunX, 114, 225, '#ffdea03b')
    for (let i = 0; i < 4; i++) {
      const rayPulse = 0.55 + 0.45 * Math.sin(time * 0.45 + i * 1.65)
      const alphaHex = Math.round(12 + rayPulse * 13)
        .toString(16)
        .padStart(2, '0')
      c.fillStyle = `#fff3ae${alphaHex}`
      c.beginPath()
      c.moveTo(sunX + i * 42 - 10, 104)
      c.lineTo(sunX + i * 54 + 148, 376)
      c.lineTo(sunX + i * 54 + 194, 376)
      c.fill()
    }

    // 12. Continuously Drifting Cloud Shadows Synchronized with Cloud Wind Direction
    const shadowPeriod = 1180
    for (let s = 0; s < 2; s++) {
      const stripe = mod(time * 18 + s * 590 - left * 0.24, shadowPeriod) - 240
      const sg = c.createLinearGradient(stripe - 210, roadY - 34, stripe + 210, roadY + 46)
      sg.addColorStop(0, '#33254400')
      sg.addColorStop(0.5, s === 0 ? '#372a4648' : '#3a2c4434')
      sg.addColorStop(1, '#38283200')
      c.fillStyle = sg
      c.fillRect(0, roadY - 40, cw, 148)
    }

    // 13. Gliding Late-Summer Swallows & Distant White Egret
    for (let i = 0; i < 7; i++) {
      const speed = 10 + (i % 3) * 3.5
      const u = mod(80 + i * 94 + time * speed - left * 0.1, 840) - 40
      const v = 74 + Math.sin(i * 1.7) * 24 + Math.sin(time * 1.4 + i) * 3.5
      const flap = Math.round(Math.sin(time * 5.2 + i * 2.4) * 2)
      stroke(c, u - 3, v + flap, u, v, '#364258')
      stroke(c, u, v, u + 3, v + flap, '#364258')
    }
    // Single serene white egret gliding low over the distant rice fields
    const egretX = mod(540 - time * 13 - left * 0.2, 920) - 60
    const egretY = roadY - 58 + Math.sin(time * 1.3) * 4
    const egretFlap = Math.round(Math.sin(time * 3.4) * 2.2)
    stroke(c, egretX - 4, egretY + egretFlap, egretX, egretY, '#fffdf2', 1)
    stroke(c, egretX, egretY, egretX + 4, egretY + egretFlap, '#fffdf2', 1)
    px(c, egretX - 1, egretY, 2, 1, '#e8e2d2')
    c.translate(0, -rise)
  }

  /** Foreground wind-swept golden rice stalks with heavy drooping panicles, wildflowers & dragonflies. */
  wind(c: Brush, left: number, t: number) {
    for (const s of this.stems) {
      const x = mod(s.x - left * 1.15, 740) - 18
      const gust = Math.sin(x * 0.032 - t * 2.45) + 0.5 * Math.sin(x * 0.078 - t * 3.4)
      const bend = s.h * (0.24 + 0.17 * gust)
      const tipX = x + bend
      const tipY = s.y - s.h
      const shade = s.shade + 0.18 * Math.sin(x * 0.024 - t * 1.75)

      // Curved green-gold rice stalk
      const stalkCol = shade < 0.42 ? '#394122' : shade < 0.74 ? '#726024' : '#b7893a'
      stroke(c, x, s.y, tipX, tipY, stalkCol)

      // Heavy drooping golden rice panicle (垂坠稻穗) curving softly downward at the tip
      const earCol = shade > 0.8 ? '#f2c75a' : shade > 0.5 ? '#cc9438' : '#7b5723'
      const droopDir = bend >= 0 ? 1 : -1
      for (let e = 0; e < s.earLen; e++) {
        const ex = tipX + droopDir * (e * 1.15)
        const ey = tipY - 1 + e * 0.65
        px(c, ex, ey, 2, 1, e === 0 && shade > 0.94 ? '#fff4be' : earCol)
      }
      if (shade > 0.98) {
        px(c, tipX + droopDir, tipY - 1, 2, 1, '#fff6c6')
      }

      // Late-summer roadside wildflowers (white daisy, pink cosmos, golden marigold)
      if (s.hasFlower === 1) {
        px(c, tipX - 1, tipY - 3, 4, 2, '#fff5d4')
        px(c, tipX, tipY - 4, 2, 4, '#fff1c5')
        px(c, tipX, tipY - 3, 2, 2, '#d89336')
      } else if (s.hasFlower === 2) {
        px(c, tipX - 1, tipY - 3, 4, 2, '#f7bfd0')
        px(c, tipX, tipY - 4, 2, 4, '#f2a4bc')
        px(c, tipX, tipY - 3, 2, 2, '#ffdf78')
      } else if (s.hasFlower === 3) {
        px(c, tipX - 1, tipY - 3, 3, 3, '#f0a63b')
        px(c, tipX, tipY - 2, 1, 1, '#fff3b8')
      }
    }

    // Darting late-summer red/amber dragonflies hovering over the rice panicles
    for (const df of this.dragonflies) {
      const dx = mod(df.baseX + t * df.speed + Math.sin(t * 1.8 + df.phase) * 26 - left * 0.95, 760) - 24
      const dy = df.baseY + Math.sin(t * 2.9 + df.phase) * 7 + Math.cos(t * 1.3 + df.phase) * 3
      const wingUp = Math.sin(t * 28 + df.phase) > 0 ? -1 : 1
      px(c, dx - 2, dy, 5, 1, df.color) // slender abdomen
      px(c, dx + 2, dy, 1, 1, '#3a241b') // head
      px(c, dx, dy + wingUp, 2, 1, '#fff9e6aa') // fluttering translucent wings
      px(c, dx - 1, dy - wingUp, 2, 1, '#dff4ff88')
    }

    // Floating warm sunlit pollen motes & dandelion fluff
    for (let i = 0; i < 68; i++) {
      const x = mod(i * 107 + t * (5 + (i % 7)) + 900 - left * 0.5, 680)
      const y = 186 + ((i * 73) % 162) + Math.sin(t * 1.1 + i) * 7
      if (Math.sin(i + t * 1.4) > 0.62) {
        light(c, x, y, 5, '#ffd676a0')
      }
      px(c, x, y, 1 + (i % 2), 1, '#fff3c4b8')
    }
  }
}
