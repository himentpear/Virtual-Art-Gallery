import {
  Direction,
  GameState,
  Level,
  MechanismState,
  Robot,
  BoxEntity,
} from './types';

export const DIRECTION_DELTA: Record<Direction, { dx: number; dy: number }> = {
  0: { dx: 0, dy: -1 }, // Up
  1: { dx: 1, dy: 0 },  // Right
  2: { dx: 0, dy: 1 },  // Down
  3: { dx: -1, dy: 0 }, // Left
};

export function rotateDirection(dir: Direction, turn: 'L' | 'R'): Direction {
  if (turn === 'L') {
    return ((dir + 3) % 4) as Direction;
  }
  return ((dir + 1) % 4) as Direction;
}

export function cloneState(state: GameState): GameState {
  const robots: Robot[] = state.robots.map((r) => ({ ...r }));
  const boxes: BoxEntity[] = state.boxes.map((b) => ({ ...b }));
  const mechanismStates: Record<string, MechanismState> = {};
  for (const [k, v] of Object.entries(state.mechanismStates)) {
    mechanismStates[k] = { ...v };
  }
  return {
    robots,
    boxes,
    mechanismStates,
    moveCount: state.moveCount,
  };
}

export function normalizeInitialState(level: Level): GameState {
  const state = cloneState(level.initialState);
  for (const r of state.robots) {
    r.destroyed = Boolean(r.destroyed);
  }
  // Ensure every mechanism has an explicit initialized state
  for (const mech of level.mechanisms) {
    const existing = state.mechanismStates[mech.id] ?? {};
    if (mech.type === 'gate') {
      state.mechanismStates[mech.id] = {
        open: existing.open ?? mech.initialOpen ?? false,
        pendingClose: existing.pendingClose ?? false,
      };
    } else if (mech.type === 'pressure_plate') {
      const occupied = isTileOccupiedByEntity(state, mech.x, mech.y);
      state.mechanismStates[mech.id] = {
        pressed: occupied,
        latched: existing.latched ?? occupied,
      };
    } else if (mech.type === 'spring') {
      state.mechanismStates[mech.id] = {
        triggeredCount: existing.triggeredCount ?? 0,
      };
    } else if (mech.type === 'rotator') {
      state.mechanismStates[mech.id] = {
        rotationCount: existing.rotationCount ?? 0,
      };
    } else if (mech.type === 'spike_trap') {
      state.mechanismStates[mech.id] = {
        open: existing.open ?? mech.initialOpen ?? false,
        disarmed: existing.disarmed ?? false,
      };
    } else if (mech.type === 'conveyor') {
      state.mechanismStates[mech.id] = {
        triggeredCount: existing.triggeredCount ?? 0,
      };
    } else if (mech.type === 'cracked_floor') {
      state.mechanismStates[mech.id] = {
        collapsed: existing.collapsed ?? mech.initialCollapsed ?? false,
        disarmed: existing.disarmed ?? false,
      };
    } else if (mech.type === 'fragile_wall') {
      state.mechanismStates[mech.id] = {
        broken: existing.broken ?? mech.initialBroken ?? false,
      };
    }
  }

  // Synchronize gates & retractable spike traps controlled by plates at initial state
  for (const mech of level.mechanisms) {
    if (mech.type === 'gate' || mech.type === 'spike_trap') {
      const controllingPlates = level.mechanisms.filter(
        (m) => m.type === 'pressure_plate' && m.targetGateIds.includes(mech.id)
      );
      if (controllingPlates.length > 0) {
        const anyActive = controllingPlates.some((p) => {
          const ps = state.mechanismStates[p.id];
          return p.type === 'pressure_plate' && p.mode === 'toggle'
            ? Boolean(ps?.latched)
            : Boolean(ps?.pressed);
        });
        const baseOpen = mech.initialOpen ?? false;
        state.mechanismStates[mech.id] = {
          ...state.mechanismStates[mech.id],
          open: baseOpen ? !anyActive : anyActive,
          pendingClose: false,
        };
      }
    }
  }

  return state;
}

export function isTileOccupiedByEntity(
  state: GameState,
  x: number,
  y: number
): boolean {
  return (
    state.robots.some((r) => !r.exited && !r.destroyed && r.x === x && r.y === y) ||
    state.boxes.some((b) => b.x === x && b.y === y)
  );
}

export function isTileWallOrOutOfBounds(
  level: Level,
  x: number,
  y: number
): boolean {
  if (x < 0 || y < 0 || x >= level.width || y >= level.height) {
    return true;
  }
  const cell = level.terrain.find((t) => t.x === x && t.y === y);
  return cell?.type === 'wall';
}

export function isTileClosedGate(
  level: Level,
  state: GameState,
  x: number,
  y: number
): boolean {
  for (const mech of level.mechanisms) {
    if (mech.type === 'gate' && mech.x === x && mech.y === y) {
      const ms = state.mechanismStates[mech.id];
      const isOpen = ms?.open ?? mech.initialOpen ?? false;
      if (!isOpen) return true;
    }
  }
  return false;
}

export function isTileSolid(
  level: Level,
  state: GameState,
  x: number,
  y: number,
  incomingDirection?: Direction
): 'bounds' | 'wall' | 'gate' | null {
  if (x < 0 || y < 0 || x >= level.width || y >= level.height) {
    return 'bounds';
  }
  const cell = level.terrain.find((t) => t.x === x && t.y === y);
  if (cell?.type === 'wall') {
    return 'wall';
  }
  if (isTileClosedGate(level, state, x, y)) {
    return 'gate';
  }
  for (const mech of level.mechanisms) {
    if (mech.x !== x || mech.y !== y) continue;
    if (mech.type === 'fragile_wall') {
      const broken =
        state.mechanismStates[mech.id]?.broken ?? mech.initialBroken ?? false;
      if (!broken) return 'wall';
    } else if (mech.type === 'one_way') {
      if (
        incomingDirection !== undefined &&
        incomingDirection !== mech.direction
      ) {
        return 'wall';
      }
    }
  }
  return null;
}

export function isAllRobotsExited(state: GameState): boolean {
  return (
    state.robots.length > 0 &&
    state.robots.every((r) => r.exited && !r.destroyed)
  );
}

export function hasDestroyedRobot(state: GameState): boolean {
  return state.robots.some((r) => Boolean(r.destroyed));
}
