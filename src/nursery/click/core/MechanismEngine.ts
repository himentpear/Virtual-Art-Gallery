import {
  ConveyorConfig,
  CrackedFloorConfig,
  FragileWallConfig,
  GameEvent,
  GameState,
  Level,
  PressurePlateConfig,
  RotatorConfig,
  SpikeTrapConfig,
  SpringConfig,
} from './types';
import {
  cloneState,
  DIRECTION_DELTA,
  isTileOccupiedByEntity,
  isTileSolid,
  rotateDirection,
} from './State';

export const MAX_CHAIN_STEPS = 24;

export interface MechanismResolution {
  nextState: GameState;
  events: GameEvent[];
  overflow: boolean;
  failed?: boolean;
  failReason?: string;
  error?: string;
}

function snapshotSubState(state: GameState): string {
  const r = state.robots
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id))
    .map(
      (x) =>
        `${x.id}:${x.x},${x.y},${x.direction},${x.exited ? 1 : 0},${x.destroyed ? 1 : 0}`
    )
    .join('|');
  const b = state.boxes
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((x) => `${x.id}:${x.x},${x.y}`)
    .join('|');
  const m = Object.keys(state.mechanismStates)
    .sort()
    .map((k) => {
      const ms = state.mechanismStates[k];
      return `${k}:${ms.pressed ? 1 : 0},${ms.latched ? 1 : 0},${ms.open ? 1 : 0},${ms.pendingClose ? 1 : 0},${ms.disarmed ? 1 : 0},${ms.collapsed ? 1 : 0},${ms.broken ? 1 : 0}`;
    })
    .join('|');
  return `${r}#${b}#${m}`;
}

export function resolveMechanisms(
  prevTurnState: GameState,
  postMoveState: GameState,
  level: Level,
  moveEvents: GameEvent[] = []
): MechanismResolution {
  const state = cloneState(postMoveState);
  const events: GameEvent[] = [];

  // Track which robots/boxes have been rotated or conveyed this turn
  const rotatedThisTurn = new Set<string>();
  const conveyedThisTurn = new Set<string>();

  // Track visited snapshots inside the chain loop to detect infinite spring/mechanism loops
  const seenSnapshots = new Set<string>();

  const plates = level.mechanisms
    .filter((m): m is PressurePlateConfig => m.type === 'pressure_plate')
    .sort((a, b) => a.id.localeCompare(b.id));

  const gates = level.mechanisms
    .filter((m) => m.type === 'gate')
    .sort((a, b) => a.id.localeCompare(b.id));

  const springs = level.mechanisms
    .filter((m): m is SpringConfig => m.type === 'spring')
    .sort((a, b) => a.id.localeCompare(b.id));

  const rotators = level.mechanisms
    .filter((m): m is RotatorConfig => m.type === 'rotator')
    .sort((a, b) => a.id.localeCompare(b.id));

  const spikeTraps = level.mechanisms
    .filter((m): m is SpikeTrapConfig => m.type === 'spike_trap')
    .sort((a, b) => a.id.localeCompare(b.id));

  const conveyors = level.mechanisms
    .filter((m): m is ConveyorConfig => m.type === 'conveyor')
    .sort((a, b) => a.id.localeCompare(b.id));

  const crackedFloors = level.mechanisms
    .filter((m): m is CrackedFloorConfig => m.type === 'cracked_floor')
    .sort((a, b) => a.id.localeCompare(b.id));

  const fragileWalls = level.mechanisms
    .filter((m): m is FragileWallConfig => m.type === 'fragile_wall')
    .sort((a, b) => a.id.localeCompare(b.id));

  // Record initial positions from start of turn to know who moved onto/off mechanisms
  const prevRobotPos = new Map<string, { x: number; y: number }>();
  for (const r of prevTurnState.robots) {
    if (!r.exited && !r.destroyed) {
      prevRobotPos.set(r.id, { x: r.x, y: r.y });
    }
  }
  const prevBoxPos = new Map<string, { x: number; y: number }>();
  for (const b of prevTurnState.boxes) {
    prevBoxPos.set(b.id, { x: b.x, y: b.y });
  }

  // 0. Fragile Walls: Any robot bumping into an intact fragile_wall is blocked this turn AND shatters the wall
  if (fragileWalls.length > 0) {
    for (const ev of moveEvents) {
      if (ev.type !== 'robot_blocked' || ev.reason !== 'wall') continue;
      const { dx, dy } = DIRECTION_DELTA[ev.direction];
      const tx = ev.x + dx;
      const ty = ev.y + dy;
      for (const fw of fragileWalls) {
        if (fw.x !== tx || fw.y !== ty) continue;
        const ms = state.mechanismStates[fw.id] ?? {
          broken: fw.initialBroken ?? false,
        };
        if (!ms.broken) {
          state.mechanismStates[fw.id] = {
            ...ms,
            broken: true,
          };
          events.push({
            type: 'fragile_break',
            mechanismId: fw.id,
            robotId: ev.robotId,
            x: fw.x,
            y: fw.y,
          });
        }
      }
    }
  }

  let step = 0;
  while (true) {
    step += 1;
    if (step > MAX_CHAIN_STEPS) {
      const msg = `Mechanism chain exceeded maximum limit of ${MAX_CHAIN_STEPS} steps`;
      events.push({ type: 'loop_overflow', message: msg });
      return {
        nextState: state,
        events,
        overflow: true,
        error: 'MECHANISM_LOOP_OVERFLOW',
      };
    }

    let stepChanged = false;

    // 1. Cracked Floors: Collapse if an entity stepped off it and tile is now vacated
    for (const cf of crackedFloors) {
      const ms = state.mechanismStates[cf.id] ?? {
        collapsed: cf.initialCollapsed ?? false,
        disarmed: false,
      };
      if (ms.collapsed || ms.disarmed) continue;

      let someoneLeft = false;
      for (const [rId, pos] of prevRobotPos.entries()) {
        if (pos.x === cf.x && pos.y === cf.y) {
          const curR = state.robots.find((r) => r.id === rId);
          if (!curR || curR.exited || curR.x !== cf.x || curR.y !== cf.y) {
            someoneLeft = true;
            break;
          }
        }
      }
      if (!someoneLeft) {
        for (const [bId, pos] of prevBoxPos.entries()) {
          if (pos.x === cf.x && pos.y === cf.y) {
            const curB = state.boxes.find((b) => b.id === bId);
            if (!curB || curB.x !== cf.x || curB.y !== cf.y) {
              someoneLeft = true;
              break;
            }
          }
        }
      }

      if (someoneLeft && !isTileOccupiedByEntity(state, cf.x, cf.y)) {
        state.mechanismStates[cf.id] = {
          ...ms,
          collapsed: true,
        };
        events.push({
          type: 'floor_crumble',
          mechanismId: cf.id,
          x: cf.x,
          y: cf.y,
        });
        stepChanged = true;
      }
    }

    // 2. Rotators: Rotate any robot that moved onto the rotator tile and hasn't been rotated by it yet
    for (const rot of rotators) {
      const robot = state.robots.find(
        (r) => !r.exited && !r.destroyed && r.x === rot.x && r.y === rot.y
      );
      if (robot) {
        const prev = prevRobotPos.get(robot.id);
        const enteredTile = !prev || prev.x !== robot.x || prev.y !== robot.y;
        const rotKey = `${rot.id}:${robot.id}`;
        if (enteredTile && !rotatedThisTurn.has(rotKey)) {
          rotatedThisTurn.add(rotKey);
          const fromDir = robot.direction;
          const toDir = rotateDirection(fromDir, rot.turn === 'cw' ? 'R' : 'L');
          robot.direction = toDir;
          const ms = state.mechanismStates[rot.id] ?? {};
          state.mechanismStates[rot.id] = {
            ...ms,
            rotationCount: (ms.rotationCount ?? 0) + 1,
          };
          events.push({
            type: 'rotator_turn',
            rotatorId: rot.id,
            robotId: robot.id,
            fromDirection: fromDir,
            toDirection: toDir,
          });
          stepChanged = true;
        }
      }
    }

    // 3. Springs: Launch any box (or robot) that entered the spring tile
    for (const spring of springs) {
      const strength = spring.strength ?? 1;
      const { dx, dy } = DIRECTION_DELTA[spring.direction];

      // Check box on spring
      const box = state.boxes.find(
        (b) => b.x === spring.x && b.y === spring.y
      );
      if (box) {
        const prev = prevBoxPos.get(box.id);
        const entered = !prev || prev.x !== box.x || prev.y !== box.y;
        if (entered) {
          let targetX = box.x;
          let targetY = box.y;
          for (let s = 0; s < strength; s++) {
            const nx = targetX + dx;
            const ny = targetY + dy;
            if (
              isTileSolid(level, state, nx, ny, spring.direction) ||
              isTileOccupiedByEntity(state, nx, ny)
            ) {
              break;
            }
            targetX = nx;
            targetY = ny;
          }
          if (targetX !== box.x || targetY !== box.y) {
            const fromX = box.x;
            const fromY = box.y;
            prevBoxPos.set(box.id, { x: fromX, y: fromY });
            box.x = targetX;
            box.y = targetY;
            const ms = state.mechanismStates[spring.id] ?? {};
            state.mechanismStates[spring.id] = {
              ...ms,
              triggeredCount: (ms.triggeredCount ?? 0) + 1,
            };
            events.push({
              type: 'spring_launch',
              springId: spring.id,
              entityType: 'box',
              entityId: box.id,
              fromX,
              fromY,
              toX: targetX,
              toY: targetY,
              direction: spring.direction,
            });
            stepChanged = true;
          }
        }
      }

      // Check robot on spring
      const robot = state.robots.find(
        (r) => !r.exited && !r.destroyed && r.x === spring.x && r.y === spring.y
      );
      if (robot) {
        const prev = prevRobotPos.get(robot.id);
        const entered = !prev || prev.x !== robot.x || prev.y !== robot.y;
        if (entered) {
          let targetX = robot.x;
          let targetY = robot.y;
          for (let s = 0; s < strength; s++) {
            const nx = targetX + dx;
            const ny = targetY + dy;
            if (
              isTileSolid(level, state, nx, ny, spring.direction) ||
              isTileOccupiedByEntity(state, nx, ny)
            ) {
              break;
            }
            targetX = nx;
            targetY = ny;
          }
          if (targetX !== robot.x || targetY !== robot.y) {
            const fromX = robot.x;
            const fromY = robot.y;
            prevRobotPos.set(robot.id, { x: fromX, y: fromY });
            robot.x = targetX;
            robot.y = targetY;
            const ms = state.mechanismStates[spring.id] ?? {};
            state.mechanismStates[spring.id] = {
              ...ms,
              triggeredCount: (ms.triggeredCount ?? 0) + 1,
            };
            events.push({
              type: 'spring_launch',
              springId: spring.id,
              entityType: 'robot',
              entityId: robot.id,
              fromX,
              fromY,
              toX: targetX,
              toY: targetY,
              direction: spring.direction,
            });
            stepChanged = true;
          }
        }
      }
    }

    // 4. Conveyors: Slide any box or active robot standing on the conveyor 1 tile along direction (max once per tile per entity per turn)
    for (const conv of conveyors) {
      const { dx, dy } = DIRECTION_DELTA[conv.direction];

      const box = state.boxes.find((b) => b.x === conv.x && b.y === conv.y);
      if (box) {
        const key = `${conv.id}:box:${box.id}`;
        if (!conveyedThisTurn.has(key)) {
          const nx = box.x + dx;
          const ny = box.y + dy;
          if (
            !isTileSolid(level, state, nx, ny, conv.direction) &&
            !isTileOccupiedByEntity(state, nx, ny)
          ) {
            conveyedThisTurn.add(key);
            const fromX = box.x;
            const fromY = box.y;
            prevBoxPos.set(box.id, { x: fromX, y: fromY });
            box.x = nx;
            box.y = ny;
            const ms = state.mechanismStates[conv.id] ?? {};
            state.mechanismStates[conv.id] = {
              ...ms,
              triggeredCount: (ms.triggeredCount ?? 0) + 1,
            };
            events.push({
              type: 'conveyor_slide',
              mechanismId: conv.id,
              entityType: 'box',
              entityId: box.id,
              fromX,
              fromY,
              toX: nx,
              toY: ny,
              direction: conv.direction,
            });
            stepChanged = true;
          }
        }
      }

      const robot = state.robots.find(
        (r) => !r.exited && !r.destroyed && r.x === conv.x && r.y === conv.y
      );
      if (robot) {
        const key = `${conv.id}:robot:${robot.id}`;
        if (!conveyedThisTurn.has(key)) {
          const nx = robot.x + dx;
          const ny = robot.y + dy;
          if (
            !isTileSolid(level, state, nx, ny, conv.direction) &&
            !isTileOccupiedByEntity(state, nx, ny)
          ) {
            conveyedThisTurn.add(key);
            const fromX = robot.x;
            const fromY = robot.y;
            prevRobotPos.set(robot.id, { x: fromX, y: fromY });
            robot.x = nx;
            robot.y = ny;
            const ms = state.mechanismStates[conv.id] ?? {};
            state.mechanismStates[conv.id] = {
              ...ms,
              triggeredCount: (ms.triggeredCount ?? 0) + 1,
            };
            events.push({
              type: 'conveyor_slide',
              mechanismId: conv.id,
              entityType: 'robot',
              entityId: robot.id,
              fromX,
              fromY,
              toX: nx,
              toY: ny,
              direction: conv.direction,
            });
            stepChanged = true;
          }
        }
      }
    }

    // 5. Pressure Plates: Check occupancy
    for (const plate of plates) {
      const occupied = isTileOccupiedByEntity(state, plate.x, plate.y);
      const ms = state.mechanismStates[plate.id] ?? {
        pressed: false,
        latched: false,
      };
      const wasPressed = Boolean(ms.pressed);
      const wasLatched = Boolean(ms.latched);

      if (occupied !== wasPressed) {
        const nextLatched =
          plate.mode === 'toggle'
            ? occupied
              ? !wasLatched
              : wasLatched
            : occupied;
        state.mechanismStates[plate.id] = {
          ...ms,
          pressed: occupied,
          latched: nextLatched,
        };
        events.push({
          type: 'plate_change',
          plateId: plate.id,
          x: plate.x,
          y: plate.y,
          pressed: occupied,
        });
        stepChanged = true;
      }
    }

    // 6. Gates & Retractable Spike Traps: Update based on controlling pressure plates
    for (const gate of gates) {
      const controllingPlates = plates.filter((p) =>
        p.targetGateIds.includes(gate.id)
      );
      if (controllingPlates.length === 0) continue;

      const anyActive = controllingPlates.some((p) => {
        const ps = state.mechanismStates[p.id];
        return p.mode === 'toggle' ? Boolean(ps?.latched) : Boolean(ps?.pressed);
      });

      const baseOpen = gate.initialOpen ?? false;
      const desiredOpen = baseOpen ? !anyActive : anyActive;

      const ms = state.mechanismStates[gate.id] ?? {
        open: baseOpen,
        pendingClose: false,
      };
      const currentOpen = Boolean(ms.open);
      const currentPending = Boolean(ms.pendingClose);

      if (desiredOpen) {
        if (!currentOpen || currentPending) {
          state.mechanismStates[gate.id] = {
            ...ms,
            open: true,
            pendingClose: false,
          };
          events.push({
            type: 'gate_change',
            gateId: gate.id,
            x: gate.x,
            y: gate.y,
            open: true,
            pendingClose: false,
          });
          stepChanged = true;
        }
      } else {
        const occupied = isTileOccupiedByEntity(state, gate.x, gate.y);
        if (occupied) {
          if (currentOpen && !currentPending) {
            state.mechanismStates[gate.id] = {
              ...ms,
              open: true,
              pendingClose: true,
            };
            events.push({
              type: 'gate_change',
              gateId: gate.id,
              x: gate.x,
              y: gate.y,
              open: true,
              pendingClose: true,
            });
            stepChanged = true;
          }
        } else {
          if (currentOpen || currentPending) {
            state.mechanismStates[gate.id] = {
              ...ms,
              open: false,
              pendingClose: false,
            };
            events.push({
              type: 'gate_change',
              gateId: gate.id,
              x: gate.x,
              y: gate.y,
              open: false,
              pendingClose: false,
            });
            stepChanged = true;
          }
        }
      }
    }

    for (const spike of spikeTraps) {
      const controllingPlates = plates.filter((p) =>
        p.targetGateIds.includes(spike.id)
      );
      if (controllingPlates.length === 0) continue;
      const ms = state.mechanismStates[spike.id] ?? {
        open: spike.initialOpen ?? false,
        disarmed: false,
      };
      if (ms.disarmed) continue;

      const anyActive = controllingPlates.some((p) => {
        const ps = state.mechanismStates[p.id];
        return p.mode === 'toggle' ? Boolean(ps?.latched) : Boolean(ps?.pressed);
      });

      const baseOpen = spike.initialOpen ?? false;
      const desiredOpen = baseOpen ? !anyActive : anyActive;
      if (Boolean(ms.open) !== desiredOpen) {
        state.mechanismStates[spike.id] = {
          ...ms,
          open: desiredOpen,
        };
        events.push({
          type: 'gate_change',
          gateId: spike.id,
          x: spike.x,
          y: spike.y,
          open: desiredOpen,
          pendingClose: false,
        });
        stepChanged = true;
      }
    }

    // 7. Hazard Disarm (Boxes fill/crush active spike traps or collapsed pits)
    //    AND Fatal Hazard Trigger (Active robots touch active spike traps or collapsed pits)
    const activeHazards: Array<{
      id: string;
      type: 'spike_trap' | 'cracked_floor';
      x: number;
      y: number;
    }> = [];

    for (const spike of spikeTraps) {
      const ms = state.mechanismStates[spike.id] ?? {
        open: spike.initialOpen ?? false,
        disarmed: false,
      };
      if (!ms.open && !ms.disarmed) {
        activeHazards.push({ id: spike.id, type: 'spike_trap', x: spike.x, y: spike.y });
      }
    }
    for (const cf of crackedFloors) {
      const ms = state.mechanismStates[cf.id] ?? {
        collapsed: cf.initialCollapsed ?? false,
        disarmed: false,
      };
      if (ms.collapsed && !ms.disarmed) {
        activeHazards.push({ id: cf.id, type: 'cracked_floor', x: cf.x, y: cf.y });
      }
    }

    // Check boxes first -> box crushes/fills the hazard permanently!
    for (const haz of activeHazards) {
      const boxIdx = state.boxes.findIndex(
        (b) => b.x === haz.x && b.y === haz.y
      );
      if (boxIdx >= 0) {
        const [removedBox] = state.boxes.splice(boxIdx, 1);
        const ms = state.mechanismStates[haz.id] ?? {};
        state.mechanismStates[haz.id] = {
          ...ms,
          disarmed: true,
        };
        events.push({
          type: 'trap_crush',
          mechanismId: haz.id,
          boxId: removedBox.id,
          x: haz.x,
          y: haz.y,
        });
        stepChanged = true;
      }
    }

    // Check robots touching active non-disarmed hazards -> Immediate Failure!
    for (const haz of activeHazards) {
      const ms = state.mechanismStates[haz.id];
      if (ms?.disarmed) continue;

      const victim = state.robots
        .filter((r) => !r.exited && !r.destroyed && r.x === haz.x && r.y === haz.y)
        .sort((a, b) => a.id.localeCompare(b.id))[0];

      if (victim) {
        victim.destroyed = true;
        events.push({
          type: 'trap_trigger',
          mechanismId: haz.id,
          robotId: victim.id,
          x: haz.x,
          y: haz.y,
        });
        return {
          nextState: state,
          events,
          overflow: false,
          failed: true,
          failReason:
            haz.type === 'spike_trap'
              ? `机器人 ${victim.id} 触碰尖刺陷阱损毁！`
              : `机器人 ${victim.id} 坠入塌陷深渊！`,
        };
      }
    }

    // 8. Goal Exits: Any active non-destroyed robot standing on its matching goal exits the board!
    const sortedRobots = state.robots
      .filter((r) => !r.exited && !r.destroyed)
      .sort((a, b) => a.id.localeCompare(b.id));

    for (const robot of sortedRobots) {
      const matchingGoal = level.goals.find(
        (g) =>
          g.x === robot.x &&
          g.y === robot.y &&
          (g.id === robot.goalId || g.robotId === robot.id)
      );
      if (matchingGoal) {
        robot.exited = true;
        events.push({
          type: 'robot_exit',
          robotId: robot.id,
          goalId: matchingGoal.id,
          x: matchingGoal.x,
          y: matchingGoal.y,
        });
        stepChanged = true;
      }
    }

    if (!stepChanged) {
      break;
    }

    const snap = snapshotSubState(state);
    if (seenSnapshots.has(snap)) {
      const msg = 'Detected deterministic cycle in mechanism chain reaction';
      events.push({ type: 'loop_overflow', message: msg });
      return {
        nextState: state,
        events,
        overflow: true,
        error: 'MECHANISM_CYCLE_DETECTED',
      };
    }
    seenSnapshots.add(snap);
  }

  return {
    nextState: state,
    events,
    overflow: false,
    failed: false,
  };
}
