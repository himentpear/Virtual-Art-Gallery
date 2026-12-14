import { Direction } from '../core/types';

export const PALETTE = {
  bgPaper: '#86cabe',
  bgPanel: '#87bbad',
  bgLight: '#fff2ca',
  stoneLight: '#74a69e',
  stoneMid: '#4d878a',
  stoneDark: '#34596a',
  inkPrimary: '#112035',
  inkSecondary: '#344961',
  lineDefault: '#253b4b',
  shadowPixel: '#8F877A',
  accentMuted: '#A88C72',
  successMuted: '#818A74',
  warningMuted: '#A7806E',
} as const;

export interface RobotColorTheme {
  id: string;
  name: string;
  antennaBulb: string;
  antennaHighlight: string;
  flagFill: string;
  flagShadow: string;
  torsoFill: string;
}

export const ROBOT_COLOR_THEMES: Record<string, RobotColorTheme> = {
  alpha: {
    id: 'alpha',
    name: '陶土暖红',
    antennaBulb: '#ff5537',
    antennaHighlight: '#ffa568',
    flagFill: '#ff5a3e',
    flagShadow: '#ae373b',
    torsoFill: '#fb7959',
  },
  beta: {
    id: 'beta',
    name: '鼠尾草绿',
    antennaBulb: '#00d978',
    antennaHighlight: '#baff70',
    flagFill: '#24ec80',
    flagShadow: '#00876c',
    torsoFill: '#36e58c',
  },
  gamma: {
    id: 'gamma',
    name: '灰雾钴蓝',
    antennaBulb: '#3458f2',
    antennaHighlight: '#83A0B8',
    flagFill: '#4080ff',
    flagShadow: '#334399',
    torsoFill: '#5487ff',
  },
  delta: {
    id: 'delta',
    name: '琥珀芥黄',
    antennaBulb: '#B08942',
    antennaHighlight: '#D4B06A',
    flagFill: '#ffcc31',
    flagShadow: '#8F7038',
    torsoFill: '#f9c749',
  },
};

export function getRobotTheme(appearanceId: string): RobotColorTheme {
  return ROBOT_COLOR_THEMES[appearanceId] ?? ROBOT_COLOR_THEMES.alpha;
}

export const LOGICAL_TILE_SIZE = 32;

function fillLogicalRect(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  scale: number,
  lx: number,
  ly: number,
  lw: number,
  lh: number,
  color: string
) {
  ctx.fillStyle = color;
  ctx.fillRect(
    Math.round(ox + lx * scale),
    Math.round(oy + ly * scale),
    Math.max(1, Math.round(lw * scale)),
    Math.max(1, Math.round(lh * scale))
  );
}

function drawLogicalStrokeBox(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  scale: number,
  lx: number,
  ly: number,
  lw: number,
  lh: number,
  thickness: number,
  color: string
) {
  fillLogicalRect(ctx, ox, oy, scale, lx, ly, lw, thickness, color);
  fillLogicalRect(ctx, ox, oy, scale, lx, ly + lh - thickness, lw, thickness, color);
  fillLogicalRect(ctx, ox, oy, scale, lx, ly, thickness, lh, color);
  fillLogicalRect(ctx, ox, oy, scale, lx + lw - thickness, ly, thickness, lh, color);
}

export function drawFloorTile(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  scale: number,
  alt: boolean = false
) {
  fillLogicalRect(ctx, ox, oy, scale, 0, 0, 32, 32, alt ? '#1537406b' : '#20485369');
  drawLogicalStrokeBox(ctx, ox, oy, scale, 0, 0, 32, 32, 1, '#baffe99a');
}

export function drawWallTile(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  scale: number
) {
  drawFloorTile(ctx, ox, oy, scale);
  const rect = (x: number, y: number, w: number, h: number, color: string) =>
    fillLogicalRect(ctx, ox, oy, scale, x, y, w, h, color);
  rect(4, 5, 25, 24, '#112e38');
  rect(4, 4, 23, 22, '#c8b699');
  rect(5, 4, 21, 2, '#ffebbc');
  rect(4, 6, 2, 18, '#ecdbb4');
  rect(9, 11, 9, 3, '#b69d85');
  rect(22, 8, 4, 16, '#927b6f');
  rect(6, 22, 19, 4, '#806e68');
}

export function drawCrateTile(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  scale: number,
  heavy: boolean = false
) {
  // Drop shadow
  fillLogicalRect(ctx, ox, oy, scale, 4, 28, 24, 2, PALETTE.stoneMid);

  // Outer box
  fillLogicalRect(
    ctx,
    ox,
    oy,
    scale,
    3,
    3,
    26,
    25,
    heavy ? PALETTE.stoneMid : '#ffdc8e'
  );
  drawLogicalStrokeBox(ctx, ox, oy, scale, 3, 3, 26, 25, 2, PALETTE.inkPrimary);

  // Inner recessed panel
  fillLogicalRect(
    ctx,
    ox,
    oy,
    scale,
    6,
    6,
    20,
    19,
    heavy ? PALETTE.stoneDark : '#c97b43'
  );
  drawLogicalStrokeBox(ctx, ox, oy, scale, 6, 6, 20, 19, 1, PALETTE.stoneDark);

  // Diagonal X crossbars inside crate (matching reference UI)
  for (let i = 0; i < 16; i++) {
    fillLogicalRect(ctx, ox, oy, scale, 8 + i, 8 + Math.floor((i * 15) / 16), 2, 2, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 22 - i, 8 + Math.floor((i * 15) / 16), 2, 2, PALETTE.inkPrimary);
  }

  // Center square boss
  fillLogicalRect(ctx, ox, oy, scale, 13, 13, 6, 5, PALETTE.stoneLight);
  drawLogicalStrokeBox(ctx, ox, oy, scale, 13, 13, 6, 5, 1, PALETTE.inkPrimary);
}

export function drawPressurePlateTile(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  scale: number,
  pressed: boolean
) {
  // Outer plate frame
  const offsetY = pressed ? 1 : 0;
  fillLogicalRect(
    ctx,
    ox,
    oy,
    scale,
    4,
    4 + offsetY,
    24,
    24,
    pressed ? PALETTE.stoneMid : PALETTE.bgPanel
  );
  drawLogicalStrokeBox(
    ctx,
    ox,
    oy,
    scale,
    4,
    4 + offsetY,
    24,
    24,
    1,
    PALETTE.lineDefault
  );

  // Corner rivets
  fillLogicalRect(ctx, ox, oy, scale, 6, 6 + offsetY, 2, 2, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 24, 6 + offsetY, 2, 2, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 6, 24 + offsetY, 2, 2, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 24, 24 + offsetY, 2, 2, PALETTE.inkPrimary);

  // Pixel octagonal/circle ring in center
  const ringFill = pressed ? '#65ffba' : '#ffcb3e';
  fillLogicalRect(ctx, ox, oy, scale, 11, 9 + offsetY, 10, 14, ringFill);
  fillLogicalRect(ctx, ox, oy, scale, 9, 11 + offsetY, 14, 10, ringFill);

  // Outline of circle
  fillLogicalRect(ctx, ox, oy, scale, 11, 8 + offsetY, 10, 2, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 11, 22 + offsetY, 10, 2, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 8, 11 + offsetY, 2, 10, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 22, 11 + offsetY, 2, 10, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 9, 9 + offsetY, 2, 2, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 21, 9 + offsetY, 2, 2, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 9, 21 + offsetY, 2, 2, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 21, 21 + offsetY, 2, 2, PALETTE.inkPrimary);
}

export function drawGateTile(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  scale: number,
  open: boolean,
  pendingClose: boolean = false
) {
  // Top mechanical header lintel
  fillLogicalRect(ctx, ox, oy, scale, 2, 2, 28, 6, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 4, 4, 24, 2, open ? '#65ffba' : '#ffcb3e');

  if (!open) {
    // Closed gate: 4 vertical iron bars across the tile
    fillLogicalRect(ctx, ox, oy, scale, 3, 8, 26, 22, 'rgba(125, 118, 105, 0.25)');
    const barXs = [5, 11, 18, 24];
    for (const bx of barXs) {
      fillLogicalRect(ctx, ox, oy, scale, bx, 8, 3, 21, PALETTE.inkPrimary);
      fillLogicalRect(ctx, ox, oy, scale, bx + 1, 8, 1, 20, PALETTE.stoneLight);
    }
    // Horizontal cross-brace
    fillLogicalRect(ctx, ox, oy, scale, 3, 17, 26, 3, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 3, 28, 26, 2, PALETTE.inkPrimary);
  } else {
    // Open gate: bars retracted to left and right sides
    fillLogicalRect(ctx, ox, oy, scale, 3, 8, 4, 21, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 25, 8, 4, 21, PALETTE.inkPrimary);
    // Floor threshold dashes
    for (let x = 9; x <= 21; x += 4) {
      fillLogicalRect(
        ctx,
        ox,
        oy,
        scale,
        x,
        27,
        2,
        2,
        pendingClose ? PALETTE.warningMuted : PALETTE.stoneDark
      );
    }
  }
}

export function drawSpringTile(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  scale: number,
  direction: Direction,
  compressed: boolean = false
) {
  // Base pad
  fillLogicalRect(ctx, ox, oy, scale, 5, 4, 22, 24, PALETTE.bgPanel);
  drawLogicalStrokeBox(ctx, ox, oy, scale, 5, 4, 22, 24, 1, PALETTE.lineDefault);

  // Coiled spring plates (matching reference bottom tile)
  const startY = compressed ? 9 : 6;
  const gap = compressed ? 4 : 5;
  for (let i = 0; i < 4; i++) {
    const y = startY + i * gap;
    fillLogicalRect(ctx, ox, oy, scale, 8, y, 16, 3, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 10, y + 1, 12, 1, PALETTE.bgLight);
    if (i < 3) {
      fillLogicalRect(
        ctx,
        ox,
        oy,
        scale,
        i % 2 === 0 ? 10 : 19,
        y + 3,
        3,
        gap - 2,
        PALETTE.inkPrimary
      );
    }
  }

  // Small direction indicator triangle on border
  if (direction === 0) {
    fillLogicalRect(ctx, ox, oy, scale, 15, 2, 2, 2, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 13, 4, 6, 1, PALETTE.inkPrimary);
  } else if (direction === 2) {
    fillLogicalRect(ctx, ox, oy, scale, 15, 28, 2, 2, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 13, 27, 6, 1, PALETTE.inkPrimary);
  } else if (direction === 1) {
    fillLogicalRect(ctx, ox, oy, scale, 28, 15, 2, 2, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 27, 13, 1, 6, PALETTE.inkPrimary);
  } else {
    fillLogicalRect(ctx, ox, oy, scale, 2, 15, 2, 2, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 4, 13, 1, 6, PALETTE.inkPrimary);
  }
}

export function drawRotatorTile(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  scale: number,
  turn: 'cw' | 'ccw'
) {
  fillLogicalRect(ctx, ox, oy, scale, 4, 4, 24, 24, PALETTE.bgPanel);
  drawLogicalStrokeBox(ctx, ox, oy, scale, 4, 4, 24, 24, 1, PALETTE.inkPrimary);

  // Circular track
  fillLogicalRect(ctx, ox, oy, scale, 11, 7, 10, 2, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 11, 23, 10, 2, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 7, 11, 2, 10, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 23, 11, 2, 10, PALETTE.inkPrimary);

  // Arrowheads indicating CW or CCW
  if (turn === 'cw') {
    fillLogicalRect(ctx, ox, oy, scale, 19, 5, 2, 6, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 11, 21, 2, 6, PALETTE.inkPrimary);
  } else {
    fillLogicalRect(ctx, ox, oy, scale, 11, 5, 2, 6, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 19, 21, 2, 6, PALETTE.inkPrimary);
  }

  // Center pivot dot
  fillLogicalRect(ctx, ox, oy, scale, 15, 15, 2, 2, PALETTE.stoneDark);
}

export function drawGoalTile(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  scale: number,
  appearanceId: string = 'alpha',
  pulseFrame: number = 0
) {
  const theme = getRobotTheme(appearanceId);

  // Pedestal base
  fillLogicalRect(ctx, ox, oy, scale, 7, 25, 16, 3, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 9, 23, 12, 2, theme.flagShadow);

  // Vertical pole + colored finial cap matching robot antenna
  fillLogicalRect(ctx, ox, oy, scale, 9, 4, 4, 2, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 10, 4, 2, 2, theme.antennaBulb);
  fillLogicalRect(ctx, ox, oy, scale, 10, 6, 2, 19, PALETTE.inkPrimary);

  // Waving flag banner with corresponding low-contrast color
  const waveOffset = pulseFrame % 2 === 1 ? 1 : 0;
  fillLogicalRect(ctx, ox, oy, scale, 12, 6, 14, 10, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 12, 8, 12, 6, theme.flagFill);
  fillLogicalRect(ctx, ox, oy, scale, 12, 12, 12, 2, theme.flagShadow);
  fillLogicalRect(
    ctx,
    ox,
    oy,
    scale,
    22,
    8 + waveOffset,
    3,
    5,
    theme.antennaHighlight
  );

  // Appearance pattern mark inside flag (1, 2, 3, 4 dots so monochrome + color both distinguish every goal)
  const dotCount =
    appearanceId === 'alpha'
      ? 1
      : appearanceId === 'beta'
        ? 2
        : appearanceId === 'gamma'
          ? 3
          : 4;
  for (let i = 0; i < dotCount; i++) {
    fillLogicalRect(
      ctx,
      ox,
      oy,
      scale,
      13 + i * 2,
      9,
      1,
      3,
      PALETTE.bgLight
    );
  }
}

export function drawSpikeTrapTile(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  scale: number,
  retracted = false,
  disarmed = false,
  frameTick = 0
) {
  drawFloorTile(ctx, ox, oy, scale);

  // Recessed iron pit border
  fillLogicalRect(ctx, ox, oy, scale, 3, 3, 26, 26, PALETTE.stoneMid);
  drawLogicalStrokeBox(ctx, ox, oy, scale, 3, 3, 26, 26, 2, PALETTE.inkPrimary);

  if (disarmed) {
    // Disarmed by crate: sunken wooden slab plugging the spike pit
    fillLogicalRect(ctx, ox, oy, scale, 5, 5, 22, 22, PALETTE.accentMuted);
    drawLogicalStrokeBox(ctx, ox, oy, scale, 5, 5, 22, 22, 2, PALETTE.lineDefault);
    fillLogicalRect(ctx, ox, oy, scale, 7, 7, 18, 2, PALETTE.bgLight);
    fillLogicalRect(ctx, ox, oy, scale, 7, 15, 18, 2, PALETTE.stoneDark);
    fillLogicalRect(ctx, ox, oy, scale, 15, 7, 2, 18, PALETTE.stoneDark);
    return;
  }

  // Dark pit interior
  fillLogicalRect(ctx, ox, oy, scale, 5, 5, 22, 22, PALETTE.stoneDark);

  const socketPositions = [
    [7, 7],
    [19, 7],
    [7, 19],
    [19, 19],
  ];

  if (retracted) {
    // Retracted harmless holes
    for (const [sx, sy] of socketPositions) {
      fillLogicalRect(ctx, ox, oy, scale, sx, sy, 6, 6, PALETTE.stoneLight);
      fillLogicalRect(ctx, ox, oy, scale, sx + 1, sy + 1, 4, 4, PALETTE.inkPrimary);
    }
    return;
  }

  // Subtle warning shimmer on socket corners
  const pulse = Math.floor(frameTick / 24) % 2 === 0;
  fillLogicalRect(ctx, ox, oy, scale, 5, 5, 3, 3, '#ff5537');
  fillLogicalRect(ctx, ox, oy, scale, 24, 5, 3, 3, '#ff5537');
  fillLogicalRect(ctx, ox, oy, scale, 5, 24, 3, 3, '#ff5537');
  fillLogicalRect(ctx, ox, oy, scale, 24, 24, 3, 3, '#ff5537');

  // 4 sharp crimson-tipped pixel spikes
  for (const [sx, sy] of socketPositions) {
    fillLogicalRect(ctx, ox, oy, scale, sx, sy + 4, 6, 3, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, sx + 1, sy + 4, 4, 2, '#ae373b');
    fillLogicalRect(ctx, ox, oy, scale, sx + 1, sy + 1, 4, 4, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, sx + 2, sy + 2, 2, 3, '#ff5537');
    fillLogicalRect(
      ctx,
      ox,
      oy,
      scale,
      sx + 2,
      sy,
      2,
      2,
      pulse ? PALETTE.bgLight : '#ffa568'
    );
  }
}

export function drawConveyorTile(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  scale: number,
  direction: Direction,
  frameTick = 0
) {
  drawFloorTile(ctx, ox, oy, scale);

  // Outer housing rail
  fillLogicalRect(ctx, ox, oy, scale, 2, 2, 28, 28, PALETTE.stoneDark);
  drawLogicalStrokeBox(ctx, ox, oy, scale, 2, 2, 28, 28, 2, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 4, 4, 24, 24, PALETTE.stoneMid);

  const offset = Math.floor(frameTick / 6) % 8;

  // Draw animated pixel chevrons along travel direction
  for (let i = -1; i <= 2; i++) {
    const pos = i * 8 + offset;
    if (direction === 1) {
      const cx = 6 + pos;
      if (cx >= 5 && cx <= 21) {
        fillLogicalRect(ctx, ox, oy, scale, cx, 9, 2, 3, PALETTE.inkPrimary);
        fillLogicalRect(ctx, ox, oy, scale, cx + 2, 12, 2, 3, PALETTE.bgLight);
        fillLogicalRect(ctx, ox, oy, scale, cx + 4, 15, 2, 2, PALETTE.bgLight);
        fillLogicalRect(ctx, ox, oy, scale, cx + 2, 17, 2, 3, PALETTE.bgLight);
        fillLogicalRect(ctx, ox, oy, scale, cx, 20, 2, 3, PALETTE.inkPrimary);
      }
    } else if (direction === 3) {
      const cx = 24 - pos;
      if (cx >= 9 && cx <= 25) {
        fillLogicalRect(ctx, ox, oy, scale, cx, 9, 2, 3, PALETTE.inkPrimary);
        fillLogicalRect(ctx, ox, oy, scale, cx - 2, 12, 2, 3, PALETTE.bgLight);
        fillLogicalRect(ctx, ox, oy, scale, cx - 4, 15, 2, 2, PALETTE.bgLight);
        fillLogicalRect(ctx, ox, oy, scale, cx - 2, 17, 2, 3, PALETTE.bgLight);
        fillLogicalRect(ctx, ox, oy, scale, cx, 20, 2, 3, PALETTE.inkPrimary);
      }
    } else if (direction === 2) {
      const cy = 6 + pos;
      if (cy >= 5 && cy <= 21) {
        fillLogicalRect(ctx, ox, oy, scale, 9, cy, 3, 2, PALETTE.inkPrimary);
        fillLogicalRect(ctx, ox, oy, scale, 12, cy + 2, 3, 2, PALETTE.bgLight);
        fillLogicalRect(ctx, ox, oy, scale, 15, cy + 4, 2, 2, PALETTE.bgLight);
        fillLogicalRect(ctx, ox, oy, scale, 17, cy + 2, 3, 2, PALETTE.bgLight);
        fillLogicalRect(ctx, ox, oy, scale, 20, cy, 3, 2, PALETTE.inkPrimary);
      }
    } else {
      const cy = 24 - pos;
      if (cy >= 9 && cy <= 25) {
        fillLogicalRect(ctx, ox, oy, scale, 9, cy, 3, 2, PALETTE.inkPrimary);
        fillLogicalRect(ctx, ox, oy, scale, 12, cy - 2, 3, 2, PALETTE.bgLight);
        fillLogicalRect(ctx, ox, oy, scale, 15, cy - 4, 2, 2, PALETTE.bgLight);
        fillLogicalRect(ctx, ox, oy, scale, 17, cy - 2, 3, 2, PALETTE.bgLight);
        fillLogicalRect(ctx, ox, oy, scale, 20, cy, 3, 2, PALETTE.inkPrimary);
      }
    }
  }
}

export function drawCrackedFloorTile(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  scale: number,
  collapsed = false,
  disarmed = false
) {
  drawFloorTile(ctx, ox, oy, scale);

  if (collapsed && disarmed) {
    // Collapsed abyss bridged by a dropped wooden crate
    fillLogicalRect(ctx, ox, oy, scale, 2, 2, 28, 28, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 4, 4, 24, 24, PALETTE.accentMuted);
    drawLogicalStrokeBox(ctx, ox, oy, scale, 4, 4, 24, 24, 2, PALETTE.lineDefault);
    fillLogicalRect(ctx, ox, oy, scale, 6, 10, 20, 2, PALETTE.stoneDark);
    fillLogicalRect(ctx, ox, oy, scale, 6, 20, 20, 2, PALETTE.stoneDark);
    return;
  }

  if (collapsed) {
    // Deep deadly abyss with jagged stone rim
    fillLogicalRect(ctx, ox, oy, scale, 2, 2, 28, 28, PALETTE.stoneDark);
    fillLogicalRect(ctx, ox, oy, scale, 4, 4, 24, 24, '#2E2B27');
    fillLogicalRect(ctx, ox, oy, scale, 6, 6, 20, 3, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 4, 14, 3, 4, PALETTE.stoneMid);
    fillLogicalRect(ctx, ox, oy, scale, 25, 11, 3, 5, PALETTE.stoneMid);
    fillLogicalRect(ctx, ox, oy, scale, 12, 25, 6, 3, PALETTE.stoneMid);
    return;
  }

  // Intact fragile stone slab with prominent fault cracks
  fillLogicalRect(ctx, ox, oy, scale, 2, 2, 28, 28, PALETTE.bgLight);
  drawLogicalStrokeBox(ctx, ox, oy, scale, 2, 2, 28, 28, 2, PALETTE.stoneDark);
  fillLogicalRect(ctx, ox, oy, scale, 6, 6, 4, 2, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 9, 8, 4, 2, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 12, 10, 3, 4, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 14, 14, 4, 3, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 17, 17, 4, 3, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 20, 20, 5, 2, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 15, 11, 6, 2, PALETTE.stoneDark);
  fillLogicalRect(ctx, ox, oy, scale, 20, 8, 4, 3, PALETTE.stoneDark);
  fillLogicalRect(ctx, ox, oy, scale, 8, 17, 6, 2, PALETTE.stoneDark);
  fillLogicalRect(ctx, ox, oy, scale, 6, 19, 3, 4, PALETTE.stoneDark);
}

export function drawOneWayTile(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  scale: number,
  direction: Direction
) {
  drawFloorTile(ctx, ox, oy, scale);

  // Outer brass-stone threshold housing
  fillLogicalRect(ctx, ox, oy, scale, 3, 3, 26, 26, PALETTE.bgPanel);
  drawLogicalStrokeBox(ctx, ox, oy, scale, 3, 3, 26, 26, 2, PALETTE.inkPrimary);

  // Heavy iron blocking plate on entry faces opposite/perpendicular to allowed travel
  const barColor = PALETTE.stoneDark;
  if (direction === 1) {
    // Allow moving East (left->right): heavy block rim on top/bottom/right reverse
    fillLogicalRect(ctx, ox, oy, scale, 5, 5, 22, 3, barColor);
    fillLogicalRect(ctx, ox, oy, scale, 5, 24, 22, 3, barColor);
    fillLogicalRect(ctx, ox, oy, scale, 24, 6, 3, 20, PALETTE.inkPrimary);
    // Bold sage pass arrow pointing East
    fillLogicalRect(ctx, ox, oy, scale, 8, 13, 8, 6, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 9, 14, 7, 4, PALETTE.successMuted);
    fillLogicalRect(ctx, ox, oy, scale, 15, 10, 3, 12, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 18, 12, 3, 8, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 21, 14, 2, 4, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 16, 12, 2, 8, PALETTE.successMuted);
    fillLogicalRect(ctx, ox, oy, scale, 18, 14, 2, 4, PALETTE.successMuted);
  } else if (direction === 3) {
    // Allow moving West
    fillLogicalRect(ctx, ox, oy, scale, 5, 5, 22, 3, barColor);
    fillLogicalRect(ctx, ox, oy, scale, 5, 24, 22, 3, barColor);
    fillLogicalRect(ctx, ox, oy, scale, 5, 6, 3, 20, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 16, 13, 8, 6, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 16, 14, 7, 4, PALETTE.successMuted);
    fillLogicalRect(ctx, ox, oy, scale, 14, 10, 3, 12, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 11, 12, 3, 8, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 9, 14, 2, 4, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 14, 12, 2, 8, PALETTE.successMuted);
    fillLogicalRect(ctx, ox, oy, scale, 12, 14, 2, 4, PALETTE.successMuted);
  } else if (direction === 2) {
    // Allow moving South
    fillLogicalRect(ctx, ox, oy, scale, 5, 5, 3, 22, barColor);
    fillLogicalRect(ctx, ox, oy, scale, 24, 5, 3, 22, barColor);
    fillLogicalRect(ctx, ox, oy, scale, 6, 24, 20, 3, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 13, 8, 6, 8, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 14, 9, 4, 7, PALETTE.successMuted);
    fillLogicalRect(ctx, ox, oy, scale, 10, 15, 12, 3, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 12, 18, 8, 3, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 14, 21, 4, 2, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 12, 16, 8, 2, PALETTE.successMuted);
    fillLogicalRect(ctx, ox, oy, scale, 14, 18, 4, 2, PALETTE.successMuted);
  } else {
    // Allow moving North (0)
    fillLogicalRect(ctx, ox, oy, scale, 5, 5, 3, 22, barColor);
    fillLogicalRect(ctx, ox, oy, scale, 24, 5, 3, 22, barColor);
    fillLogicalRect(ctx, ox, oy, scale, 6, 5, 20, 3, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 13, 16, 6, 8, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 14, 16, 4, 7, PALETTE.successMuted);
    fillLogicalRect(ctx, ox, oy, scale, 10, 14, 12, 3, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 12, 11, 8, 3, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 14, 9, 4, 2, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 12, 14, 8, 2, PALETTE.successMuted);
    fillLogicalRect(ctx, ox, oy, scale, 14, 12, 4, 2, PALETTE.successMuted);
  }
}

export function drawFragileWallTile(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  scale: number,
  broken = false
) {
  if (broken) {
    // Open passable floor with flat shattered stone pebbles
    drawFloorTile(ctx, ox, oy, scale);
    fillLogicalRect(ctx, ox, oy, scale, 5, 6, 4, 3, PALETTE.stoneMid);
    fillLogicalRect(ctx, ox, oy, scale, 6, 7, 2, 1, PALETTE.stoneDark);
    fillLogicalRect(ctx, ox, oy, scale, 22, 7, 5, 3, PALETTE.stoneMid);
    fillLogicalRect(ctx, ox, oy, scale, 24, 8, 2, 1, PALETTE.stoneDark);
    fillLogicalRect(ctx, ox, oy, scale, 7, 22, 5, 4, PALETTE.stoneMid);
    fillLogicalRect(ctx, ox, oy, scale, 9, 23, 2, 2, PALETTE.stoneDark);
    fillLogicalRect(ctx, ox, oy, scale, 20, 21, 5, 4, PALETTE.stoneMid);
    fillLogicalRect(ctx, ox, oy, scale, 21, 22, 2, 2, PALETTE.stoneDark);
    return;
  }

  // Solid cracked masonry block (same silhouette solidity as wall, clearly breakable)
  fillLogicalRect(ctx, ox, oy, scale, 0, 0, 32, 32, PALETTE.stoneDark);
  fillLogicalRect(ctx, ox, oy, scale, 2, 2, 28, 28, PALETTE.accentMuted);
  drawLogicalStrokeBox(ctx, ox, oy, scale, 0, 0, 32, 32, 2, PALETTE.inkPrimary);

  // Brick mortar seams
  fillLogicalRect(ctx, ox, oy, scale, 2, 11, 28, 2, PALETTE.stoneDark);
  fillLogicalRect(ctx, ox, oy, scale, 2, 21, 28, 2, PALETTE.stoneDark);
  fillLogicalRect(ctx, ox, oy, scale, 15, 2, 2, 9, PALETTE.stoneDark);
  fillLogicalRect(ctx, ox, oy, scale, 8, 13, 2, 8, PALETTE.stoneDark);
  fillLogicalRect(ctx, ox, oy, scale, 22, 13, 2, 8, PALETTE.stoneDark);
  fillLogicalRect(ctx, ox, oy, scale, 15, 23, 2, 7, PALETTE.stoneDark);

  // Prominent diagonal fracture fissure
  fillLogicalRect(ctx, ox, oy, scale, 6, 5, 3, 4, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 9, 8, 4, 4, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 13, 12, 4, 4, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 16, 16, 4, 4, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 20, 20, 4, 4, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 23, 24, 3, 3, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 17, 13, 3, 2, PALETTE.bgLight);
  fillLogicalRect(ctx, ox, oy, scale, 11, 15, 2, 3, PALETTE.bgLight);
}

export function drawHazardImpactBurst(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  scale: number,
  progress: number,
  kind: 'trap_trigger' | 'trap_crush' | 'floor_crumble' | 'fragile_break'
) {
  if (progress <= 0 || progress >= 1) return;
  const spread = Math.round(progress * 10);
  const size = progress < 0.5 ? 3 : 2;
  const color =
    kind === 'trap_trigger'
      ? '#ff5537'
      : kind === 'trap_crush' || kind === 'fragile_break'
        ? PALETTE.accentMuted
        : PALETTE.stoneDark;
  const highlight =
    kind === 'trap_trigger' ? '#ffa568' : PALETTE.bgLight;

  const offsets = [
    [-spread, -spread],
    [spread, -spread],
    [-spread, spread],
    [spread, spread],
    [0, -spread - 2],
    [0, spread + 2],
  ];
  for (let i = 0; i < offsets.length; i++) {
    const [dx, dy] = offsets[i];
    fillLogicalRect(
      ctx,
      ox,
      oy,
      scale,
      15 + dx,
      15 + dy,
      size,
      size,
      i % 2 === 0 ? color : highlight
    );
  }
}

export interface RobotRenderOptions {
  direction: Direction;
  appearanceId: string;
  frame?: number;
  blinking?: boolean;
  showDirectionArrow?: boolean;
  destroyed?: boolean;
  frameTick?: number;
}

export function drawRobotSprite(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  scale: number,
  options: RobotRenderOptions
) {
  const {
    direction,
    appearanceId,
    frame = 0,
    blinking = false,
    showDirectionArrow = true,
    destroyed = false,
    frameTick = 0,
  } = options;

  const theme = getRobotTheme(appearanceId);
  const bobY = destroyed ? 3 : frame % 2 === 1 ? -1 : 0;

  // Ground shadow
  fillLogicalRect(ctx, ox, oy, scale, 7, 27, 18, 2, PALETTE.stoneMid);

  // Antenna with distinct silhouette AND distinct low-saturation color bulb per robot
  if (appearanceId === 'beta') {
    // T-antenna (Sage Green)
    fillLogicalRect(ctx, ox, oy, scale, 15, 5 + bobY, 2, 2, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 11, 1 + bobY, 10, 4, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 12, 2 + bobY, 8, 2, theme.antennaBulb);
    fillLogicalRect(ctx, ox, oy, scale, 12, 2 + bobY, 3, 1, theme.antennaHighlight);
  } else if (appearanceId === 'gamma') {
    // Twin prongs (Slate Blue)
    fillLogicalRect(ctx, ox, oy, scale, 11, 1 + bobY, 4, 6, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 17, 1 + bobY, 4, 6, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 12, 2 + bobY, 2, 3, theme.antennaBulb);
    fillLogicalRect(ctx, ox, oy, scale, 18, 2 + bobY, 2, 3, theme.antennaBulb);
    fillLogicalRect(ctx, ox, oy, scale, 12, 2 + bobY, 2, 1, theme.antennaHighlight);
    fillLogicalRect(ctx, ox, oy, scale, 18, 2 + bobY, 2, 1, theme.antennaHighlight);
  } else if (appearanceId === 'delta') {
    // Wide beacon antenna (Amber Ochre)
    fillLogicalRect(ctx, ox, oy, scale, 14, 5 + bobY, 4, 2, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 12, 1 + bobY, 8, 4, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 13, 2 + bobY, 6, 2, theme.antennaBulb);
    fillLogicalRect(ctx, ox, oy, scale, 14, 2 + bobY, 2, 1, theme.antennaHighlight);
  } else {
    // Classic single bulb antenna (Terracotta Red)
    fillLogicalRect(ctx, ox, oy, scale, 15, 5 + bobY, 2, 2, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 13, 1 + bobY, 6, 4, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 14, 2 + bobY, 4, 2, theme.antennaBulb);
    fillLogicalRect(ctx, ox, oy, scale, 14, 2 + bobY, 2, 1, theme.antennaHighlight);
  }

  // Head outer box (x: 7..25, y: 7..19)
  fillLogicalRect(ctx, ox, oy, scale, 7, 7 + bobY, 18, 12, PALETTE.bgLight);
  // Head lower bevel shade
  fillLogicalRect(ctx, ox, oy, scale, 9, 16 + bobY, 14, 2, PALETTE.stoneLight);
  drawLogicalStrokeBox(
    ctx,
    ox,
    oy,
    scale,
    7,
    7 + bobY,
    18,
    12,
    2,
    PALETTE.inkPrimary
  );

  // Side ear bolts
  fillLogicalRect(ctx, ox, oy, scale, 5, 11 + bobY, 2, 4, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 25, 11 + bobY, 2, 4, PALETTE.inkPrimary);

  // Face / Back details according to direction (0: Up/Back, 1: Right, 2: Down/Front, 3: Left)
  if (direction === 0) {
    // Back of head (distinct from front: rear panel seam + 3 vent slots)
    fillLogicalRect(ctx, ox, oy, scale, 10, 10 + bobY, 12, 6, PALETTE.bgPanel);
    fillLogicalRect(ctx, ox, oy, scale, 11, 12 + bobY, 2, 3, PALETTE.stoneDark);
    fillLogicalRect(ctx, ox, oy, scale, 15, 12 + bobY, 2, 3, PALETTE.stoneDark);
    fillLogicalRect(ctx, ox, oy, scale, 19, 12 + bobY, 2, 3, PALETTE.stoneDark);
  } else if (direction === 2) {
    // Front face
    const eyeH = blinking ? 1 : 3;
    const eyeY = blinking ? 13 + bobY : 11 + bobY;
    fillLogicalRect(ctx, ox, oy, scale, 11, eyeY, 2, eyeH, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 19, eyeY, 2, eyeH, PALETTE.inkPrimary);
    // Tiny nose/mouth bar
    fillLogicalRect(ctx, ox, oy, scale, 15, 14 + bobY, 2, 1, PALETTE.stoneDark);
  } else if (direction === 1) {
    // Facing Right
    const eyeH = blinking ? 1 : 3;
    const eyeY = blinking ? 13 + bobY : 11 + bobY;
    fillLogicalRect(ctx, ox, oy, scale, 13, eyeY, 2, eyeH, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 20, eyeY, 2, eyeH, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 17, 14 + bobY, 2, 1, PALETTE.stoneDark);
  } else {
    // Facing Left
    const eyeH = blinking ? 1 : 3;
    const eyeY = blinking ? 13 + bobY : 11 + bobY;
    fillLogicalRect(ctx, ox, oy, scale, 10, eyeY, 2, eyeH, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 17, eyeY, 2, eyeH, PALETTE.inkPrimary);
    fillLogicalRect(ctx, ox, oy, scale, 13, 14 + bobY, 2, 1, PALETTE.stoneDark);
  }

  // Torso (x: 10..22, y: 19..24) with corresponding low-contrast accent fill
  fillLogicalRect(
    ctx,
    ox,
    oy,
    scale,
    10,
    19 + bobY,
    12,
    5,
    theme.torsoFill
  );
  drawLogicalStrokeBox(
    ctx,
    ox,
    oy,
    scale,
    10,
    19 + bobY,
    12,
    5,
    2,
    PALETTE.inkPrimary
  );

  // Chest identification badge (colored with antennaBulb + light pip)
  fillLogicalRect(ctx, ox, oy, scale, 12, 21 + bobY, 8, 1, theme.antennaBulb);
  if (appearanceId === 'alpha') {
    fillLogicalRect(ctx, ox, oy, scale, 15, 21 + bobY, 2, 1, PALETTE.bgLight);
  } else if (appearanceId === 'beta') {
    fillLogicalRect(ctx, ox, oy, scale, 13, 21 + bobY, 2, 1, PALETTE.bgLight);
    fillLogicalRect(ctx, ox, oy, scale, 17, 21 + bobY, 2, 1, PALETTE.bgLight);
  } else {
    fillLogicalRect(ctx, ox, oy, scale, 12, 21 + bobY, 2, 1, PALETTE.bgLight);
    fillLogicalRect(ctx, ox, oy, scale, 15, 21 + bobY, 2, 1, PALETTE.bgLight);
    fillLogicalRect(ctx, ox, oy, scale, 18, 21 + bobY, 2, 1, PALETTE.bgLight);
  }

  // Legs (alternate on walk frame)
  const leftLegH = frame % 2 === 1 ? 3 : 4;
  const rightLegH = frame % 2 === 1 ? 4 : 3;
  fillLogicalRect(ctx, ox, oy, scale, 11, 24, 3, leftLegH, PALETTE.inkPrimary);
  fillLogicalRect(ctx, ox, oy, scale, 18, 24, 3, rightLegH, PALETTE.inkPrimary);

  // Short-circuit destroyed overlay (X eyes + sparks, hide direction arrow)
  if (destroyed) {
    // Repaint face panel so normal eyes are replaced by X marks
    if (direction !== 0) {
      fillLogicalRect(ctx, ox, oy, scale, 9, 9 + bobY, 14, 7, PALETTE.bgLight);
      const ex1 = direction === 2 ? 10 : direction === 1 ? 13 : 9;
      const ex2 = direction === 2 ? 19 : direction === 1 ? 20 : 17;
      for (const ex of [ex1, ex2]) {
        fillLogicalRect(ctx, ox, oy, scale, ex, 11 + bobY, 1, 1, '#ff5537');
        fillLogicalRect(ctx, ox, oy, scale, ex + 2, 11 + bobY, 1, 1, '#ff5537');
        fillLogicalRect(ctx, ox, oy, scale, ex + 1, 12 + bobY, 1, 1, PALETTE.inkPrimary);
        fillLogicalRect(ctx, ox, oy, scale, ex, 13 + bobY, 1, 1, '#ff5537');
        fillLogicalRect(ctx, ox, oy, scale, ex + 2, 13 + bobY, 1, 1, '#ff5537');
      }
      fillLogicalRect(ctx, ox, oy, scale, 14, 15 + bobY, 4, 1, PALETTE.inkPrimary);
    }

    // Flickering static sparks around antenna & chassis
    const sparkPhase = Math.floor(frameTick / 8) % 2 === 0;
    const sparkColor = sparkPhase ? '#ff5537' : '#ffa568';
    fillLogicalRect(ctx, ox, oy, scale, sparkPhase ? 4 : 5, 5 + bobY, 2, 2, sparkColor);
    fillLogicalRect(ctx, ox, oy, scale, sparkPhase ? 25 : 26, 6 + bobY, 2, 2, sparkColor);
    fillLogicalRect(ctx, ox, oy, scale, 15, sparkPhase ? 2 + bobY : 1 + bobY, 2, 2, PALETTE.bgLight);
  }

  // Keep a bright, flag-coloured heading visible over the holographic grid.
  if (showDirectionArrow && !destroyed) {
    ctx.save();
    ctx.translate(ox + 16 * scale, oy + 16 * scale);
    ctx.rotate(direction * Math.PI / 2);
    for (let row = 0; row < 6; row++) {
      fillLogicalRect(ctx, 0, 0, scale, -row - 1, row - 16, row * 2 + 2, 1, PALETTE.inkPrimary);
      if (row > 0 && row < 5) {
        fillLogicalRect(ctx, 0, 0, scale, -row, row - 16, row * 2, 1, theme.flagFill);
      }
    }
    ctx.restore();
  }
}
