import {
  GameEvent,
  GameState,
  Level,
} from '../core/types';
import {
  drawConveyorTile,
  drawCrackedFloorTile,
  drawCrateTile,
  drawFloorTile,
  drawFragileWallTile,
  drawGateTile,
  drawGoalTile,
  drawHazardImpactBurst,
  drawOneWayTile,
  drawPressurePlateTile,
  drawRobotSprite,
  drawRotatorTile,
  drawSpikeTrapTile,
  drawSpringTile,
  drawWallTile,
  LOGICAL_TILE_SIZE,
  PALETTE,
} from './PixelSprites';

export interface BoardRenderOptions {
  prevState?: GameState | null;
  animProgress?: number; // 0..1 during transition
  events?: GameEvent[];
  frameTick?: number;
  showCoordinates?: boolean;
  hoverCell?: { x: number; y: number } | null;
}

export function renderBoardToCanvas(
  ctx: CanvasRenderingContext2D,
  level: Level,
  state: GameState,
  scale: number,
  options: BoardRenderOptions = {}
) {
  ctx.imageSmoothingEnabled = false;
  const tilePx = LOGICAL_TILE_SIZE * scale;
  const totalW = level.width * tilePx;
  const totalH = level.height * tilePx;

  ctx.clearRect(0, 0, totalW, totalH);

  const frameTick = options.frameTick ?? 0;
  const progress =
    options.animProgress !== undefined
      ? Math.max(0, Math.min(1, options.animProgress))
      : 1;

  // 1. Draw Terrain (Floor & Walls)
  for (let y = 0; y < level.height; y++) {
    for (let x = 0; x < level.width; x++) {
      const cell = level.terrain.find((t) => t.x === x && t.y === y);
      const ox = x * tilePx;
      const oy = y * tilePx;
      if (cell?.type === 'wall') {
        drawWallTile(ctx, ox, oy, scale);
      } else {
        drawFloorTile(ctx, ox, oy, scale, (x + y) % 2 === 1);
      }

      if (options.showCoordinates) {
        ctx.fillStyle = PALETTE.stoneDark;
        ctx.font = `bold ${Math.max(8, Math.round(6 * scale))}px monospace`;
        ctx.fillText(`${x},${y}`, ox + 3 * scale, oy + 8 * scale);
      }
    }
  }

  // 2. Draw Floor Mechanisms (Pressure Plates, Rotators, Springs, Gates)
  for (const mech of level.mechanisms) {
    const ox = mech.x * tilePx;
    const oy = mech.y * tilePx;
    const ms = state.mechanismStates[mech.id];

    if (mech.type === 'pressure_plate') {
      const active =
        mech.mode === 'toggle'
          ? Boolean(ms?.latched)
          : Boolean(ms?.pressed);
      drawPressurePlateTile(ctx, ox, oy, scale, active);
    } else if (mech.type === 'rotator') {
      drawRotatorTile(ctx, ox, oy, scale, mech.turn);
    } else if (mech.type === 'spring') {
      const springTriggered = options.events?.some(
        (e) => e.type === 'spring_launch' && e.springId === mech.id
      );
      drawSpringTile(
        ctx,
        ox,
        oy,
        scale,
        mech.direction,
        Boolean(springTriggered && progress < 0.5)
      );
    } else if (mech.type === 'gate') {
      const isOpen = ms?.open ?? mech.initialOpen ?? false;
      drawGateTile(ctx, ox, oy, scale, isOpen, Boolean(ms?.pendingClose));
    } else if (mech.type === 'spike_trap') {
      const retracted = Boolean(ms?.open ?? mech.initialOpen);
      const disarmed = Boolean(ms?.disarmed);
      drawSpikeTrapTile(ctx, ox, oy, scale, retracted, disarmed, frameTick);
    } else if (mech.type === 'conveyor') {
      drawConveyorTile(ctx, ox, oy, scale, mech.direction, frameTick);
    } else if (mech.type === 'cracked_floor') {
      const collapsed = Boolean(ms?.collapsed ?? mech.initialCollapsed);
      const disarmed = Boolean(ms?.disarmed);
      drawCrackedFloorTile(ctx, ox, oy, scale, collapsed, disarmed);
    } else if (mech.type === 'one_way') {
      drawOneWayTile(ctx, ox, oy, scale, mech.direction);
    } else if (mech.type === 'fragile_wall') {
      const broken = Boolean(ms?.broken ?? mech.initialBroken);
      drawFragileWallTile(ctx, ox, oy, scale, broken);
    }
  }

  // 3. Draw Goals (Flags)
  for (const goal of level.goals) {
    const ox = goal.x * tilePx;
    const oy = goal.y * tilePx;
    drawGoalTile(
      ctx,
      ox,
      oy,
      scale,
      goal.appearanceId,
      Math.floor(frameTick / 30)
    );
  }

  // 4. Draw Crates (with optional interpolation from prevState)
  for (const box of state.boxes) {
    let bx = box.x;
    let by = box.y;
    if (options.prevState && progress < 1) {
      const prevBox = options.prevState.boxes.find((b) => b.id === box.id);
      if (prevBox) {
        bx = prevBox.x + (box.x - prevBox.x) * progress;
        by = prevBox.y + (box.y - prevBox.y) * progress;
      }
    }
    const ox = Math.round(bx * tilePx);
    const oy = Math.round(by * tilePx);
    drawCrateTile(ctx, ox, oy, scale, box.type === 'heavy');
  }

  // 5. Draw Active Robots (with interpolation & idle/walk frames)
  for (const robot of state.robots) {
    if (robot.exited) {
      // If robot just exited during this step's animation, draw it during first half of animation
      if (options.prevState && progress < 0.75) {
        const prevRobot = options.prevState.robots.find(
          (r) => r.id === robot.id
        );
        if (prevRobot && !prevRobot.exited) {
          const rx = prevRobot.x + (robot.x - prevRobot.x) * progress;
          const ry = prevRobot.y + (robot.y - prevRobot.y) * progress;
          drawRobotSprite(
            ctx,
            Math.round(rx * tilePx),
            Math.round(ry * tilePx),
            scale,
            {
              direction: robot.direction,
              appearanceId: robot.appearanceId,
              frame: 1,
              blinking: false,
            }
          );
        }
      }
      continue;
    }

    let rx = robot.x;
    let ry = robot.y;
    let isMoving = false;
    if (options.prevState && progress < 1) {
      const prevRobot = options.prevState.robots.find(
        (r) => r.id === robot.id
      );
      if (prevRobot) {
        if (prevRobot.x !== robot.x || prevRobot.y !== robot.y) {
          isMoving = true;
        }
        rx = prevRobot.x + (robot.x - prevRobot.x) * progress;
        ry = prevRobot.y + (robot.y - prevRobot.y) * progress;
      }
    }

    const isDestroyed = Boolean(robot.destroyed);
    const walkFrame = isDestroyed
      ? 0
      : isMoving
        ? Math.floor(progress * 4) % 2
        : Math.floor(frameTick / 45) % 2;
    const blinking = !isDestroyed && !isMoving && frameTick % 140 > 132;

    drawRobotSprite(
      ctx,
      Math.round(rx * tilePx),
      Math.round(ry * tilePx),
      scale,
      {
        direction: robot.direction,
        appearanceId: robot.appearanceId,
        frame: walkFrame,
        blinking,
        destroyed: isDestroyed,
        frameTick,
      }
    );
  }

  // 5b. Hazard / Crush / Crumble Impact Sparks during step transitions
  if (options.events && progress < 1) {
    for (const ev of options.events) {
      if (
        ev.type === 'trap_trigger' ||
        ev.type === 'trap_crush' ||
        ev.type === 'floor_crumble' ||
        ev.type === 'fragile_break'
      ) {
        drawHazardImpactBurst(
          ctx,
          ev.x * tilePx,
          ev.y * tilePx,
          scale,
          progress,
          ev.type
        );
      }
    }
  }

  // 6. Editor hover highlight if applicable
  if (options.hoverCell) {
    const { x, y } = options.hoverCell;
    if (x >= 0 && y >= 0 && x < level.width && y < level.height) {
      ctx.strokeStyle = PALETTE.inkPrimary;
      ctx.lineWidth = Math.max(2, scale);
      ctx.strokeRect(
        x * tilePx + scale,
        y * tilePx + scale,
        tilePx - 2 * scale,
        tilePx - 2 * scale
      );
    }
  }
}
