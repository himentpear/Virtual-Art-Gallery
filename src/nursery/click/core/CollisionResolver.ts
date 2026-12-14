import {
  BoxEntity,
  Direction,
  GameEvent,
  GameState,
  Level,
  Robot,
} from './types';
import {
  cloneState,
  DIRECTION_DELTA,
  isTileSolid,
  rotateDirection,
} from './State';

interface MoveCandidate {
  robotId: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  direction: Direction;
  boxChainIds: string[];
  terminalX: number;
  terminalY: number;
  blockedReason: 'wall' | 'gate' | 'robot' | 'box' | 'bounds' | 'conflict' | null;
}

export interface MovementResolution {
  nextState: GameState;
  events: GameEvent[];
  anyMovedOrTurned: boolean;
}

export function resolveTurnAction(
  state: GameState,
  turn: 'L' | 'R'
): MovementResolution {
  const nextState = cloneState(state);
  const events: GameEvent[] = [];
  let anyMovedOrTurned = false;

  // Sort by robot id for deterministic event ordering
  const sortedIndices = nextState.robots
    .map((_, idx) => idx)
    .sort((a, b) => nextState.robots[a].id.localeCompare(nextState.robots[b].id));

  for (const idx of sortedIndices) {
    const robot = nextState.robots[idx];
    if (robot.exited || robot.destroyed) continue;
    const fromDir = robot.direction;
    const toDir = rotateDirection(fromDir, turn);
    robot.direction = toDir;
    anyMovedOrTurned = true;
    events.push({
      type: 'robot_turn',
      robotId: robot.id,
      fromDirection: fromDir,
      toDirection: toDir,
    });
  }

  return { nextState, events, anyMovedOrTurned };
}

export function resolveForwardAction(
  state: GameState,
  level: Level
): MovementResolution {
  const nextState = cloneState(state);
  const events: GameEvent[] = [];

  const activeRobots = nextState.robots
    .filter((r) => !r.exited && !r.destroyed)
    .sort((a, b) => a.id.localeCompare(b.id));

  const startRobotAt = (x: number, y: number): Robot | undefined =>
    activeRobots.find((r) => r.x === x && r.y === y);

  const startBoxAt = (x: number, y: number): BoxEntity | undefined =>
    nextState.boxes.find((b) => b.x === x && b.y === y);

  // Step 1: Compute independent intent for each active robot
  const candidates: MoveCandidate[] = activeRobots.map((robot) => {
    const { dx, dy } = DIRECTION_DELTA[robot.direction];
    const toX = robot.x + dx;
    const toY = robot.y + dy;

    const solidReason = isTileSolid(
      level,
      nextState,
      toX,
      toY,
      robot.direction
    );
    if (solidReason) {
      return {
        robotId: robot.id,
        fromX: robot.x,
        fromY: robot.y,
        toX,
        toY,
        direction: robot.direction,
        boxChainIds: [],
        terminalX: toX,
        terminalY: toY,
        blockedReason: solidReason,
      };
    }

    // Rule: Cannot enter tile occupied by another robot at start of turn
    if (startRobotAt(toX, toY)) {
      return {
        robotId: robot.id,
        fromX: robot.x,
        fromY: robot.y,
        toX,
        toY,
        direction: robot.direction,
        boxChainIds: [],
        terminalX: toX,
        terminalY: toY,
        blockedReason: 'robot',
      };
    }

    // Trace contiguous box chain if any
    const boxChainIds: string[] = [];
    let cx = toX;
    let cy = toY;
    while (true) {
      const box = startBoxAt(cx, cy);
      if (!box) break;
      if (box.type === 'heavy') {
        return {
          robotId: robot.id,
          fromX: robot.x,
          fromY: robot.y,
          toX,
          toY,
          direction: robot.direction,
          boxChainIds: [],
          terminalX: cx,
          terminalY: cy,
          blockedReason: 'box',
        };
      }
      boxChainIds.push(box.id);
      cx += dx;
      cy += dy;
    }

    if (boxChainIds.length > 0) {
      // Check terminal tile after the last box in the chain
      const terminalSolid = isTileSolid(
        level,
        nextState,
        cx,
        cy,
        robot.direction
      );
      if (terminalSolid || startRobotAt(cx, cy)) {
        return {
          robotId: robot.id,
          fromX: robot.x,
          fromY: robot.y,
          toX,
          toY,
          direction: robot.direction,
          boxChainIds: [],
          terminalX: cx,
          terminalY: cy,
          blockedReason: 'box',
        };
      }
    }

    return {
      robotId: robot.id,
      fromX: robot.x,
      fromY: robot.y,
      toX,
      toY,
      direction: robot.direction,
      boxChainIds,
      terminalX: cx,
      terminalY: cy,
      blockedReason: null,
    };
  });

  // Step 2: Resolve conflicts among valid candidates simultaneously
  // A conflict occurs if:
  // (a) A box is pushed by more than one candidate (or in conflicting directions)
  // (b) Two or more moving candidates claim the same destination tile (either robot target or box terminal/intermediate target)
  const validCandidates = candidates.filter((c) => c.blockedReason === null);

  const boxPushers = new Map<string, MoveCandidate[]>();
  const tileClaimants = new Map<string, MoveCandidate[]>();

  const addClaim = (x: number, y: number, cand: MoveCandidate) => {
    const key = `${x},${y}`;
    const list = tileClaimants.get(key) ?? [];
    if (!list.includes(cand)) {
      list.push(cand);
      tileClaimants.set(key, list);
    }
  };

  for (const cand of validCandidates) {
    addClaim(cand.toX, cand.toY, cand);
    if (cand.boxChainIds.length > 0) {
      const { dx, dy } = DIRECTION_DELTA[cand.direction];
      addClaim(cand.terminalX, cand.terminalY, cand);
      for (const boxId of cand.boxChainIds) {
        const box = nextState.boxes.find((b) => b.id === boxId);
        if (box) {
          addClaim(box.x + dx, box.y + dy, cand);
        }
        const list = boxPushers.get(boxId) ?? [];
        list.push(cand);
        boxPushers.set(boxId, list);
      }
    }
  }

  for (const [, pushers] of boxPushers.entries()) {
    if (pushers.length > 1) {
      for (const cand of pushers) {
        cand.blockedReason = 'conflict';
      }
    }
  }

  for (const [, claimants] of tileClaimants.entries()) {
    if (claimants.length > 1) {
      for (const cand of claimants) {
        cand.blockedReason = 'conflict';
      }
    }
  }

  // What if a stationary (blocked) box is targeted by one robot while another robot's box chain tries to push into that box?
  // That is already covered by boxPushers.length > 1!
  // What if Candidate A's box chain gets invalidated due to conflict, and Candidate B was trying to move into a box that Candidate A was going to push out of the way?
  // Wait: if Candidate B was moving into a tile occupied by a box at start of turn, Candidate B's own trace included that box in Candidate B's boxChainIds, so both A and B were in boxPushers for that box, and both got marked 'conflict'!

  // Step 3: Commit all non-blocked movements simultaneously
  let anyMovedOrTurned = false;
  const movedBoxDeltas = new Map<
    string,
    { dx: number; dy: number; byRobotId: string }
  >();

  for (const cand of candidates) {
    if (cand.blockedReason !== null) {
      events.push({
        type: 'robot_blocked',
        robotId: cand.robotId,
        x: cand.fromX,
        y: cand.fromY,
        direction: cand.direction,
        reason: cand.blockedReason,
      });
      continue;
    }

    const { dx, dy } = DIRECTION_DELTA[cand.direction];
    for (const boxId of cand.boxChainIds) {
      movedBoxDeltas.set(boxId, { dx, dy, byRobotId: cand.robotId });
    }

    const robot = nextState.robots.find((r) => r.id === cand.robotId)!;
    robot.x = cand.toX;
    robot.y = cand.toY;
    anyMovedOrTurned = true;

    events.push({
      type: 'robot_move',
      robotId: robot.id,
      fromX: cand.fromX,
      fromY: cand.fromY,
      toX: cand.toX,
      toY: cand.toY,
    });
  }

  // Apply box movements in deterministic box ID order
  const sortedBoxIds = Array.from(movedBoxDeltas.keys()).sort((a, b) =>
    a.localeCompare(b)
  );
  for (const boxId of sortedBoxIds) {
    const delta = movedBoxDeltas.get(boxId)!;
    const box = nextState.boxes.find((b) => b.id === boxId)!;
    const fromX = box.x;
    const fromY = box.y;
    box.x += delta.dx;
    box.y += delta.dy;
    events.push({
      type: 'box_push',
      boxId: box.id,
      byRobotId: delta.byRobotId,
      fromX,
      fromY,
      toX: box.x,
      toY: box.y,
    });
  }

  return { nextState, events, anyMovedOrTurned };
}
