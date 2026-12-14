import { GameState, Level } from './types';

export function encodeState(state: GameState): string {
  // Robots have unique goal mappings, so sort by robot.id
  const robotsKey = state.robots
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((r) =>
      r.destroyed
        ? `${r.id}:X`
        : r.exited
          ? `${r.id}:E`
          : `${r.id}:${r.x},${r.y},${r.direction}`
    )
    .join(';');

  // Boxes of the same type are interchangeable in state equivalence, so sort by position & type
  const boxesKey = state.boxes
    .slice()
    .sort((a, b) => {
      if (a.x !== b.x) return a.x - b.x;
      if (a.y !== b.y) return a.y - b.y;
      return a.type.localeCompare(b.type);
    })
    .map((b) => `${b.type[0]}:${b.x},${b.y}`)
    .join(';');

  // Relevant mechanism state flags (plate pressed/latched, gate open/pendingClose, spike disarmed, cracked collapsed)
  const mechKey = Object.keys(state.mechanismStates)
    .sort()
    .map((id) => {
      const m = state.mechanismStates[id];
      return `${id}:${m.pressed ? 1 : 0}${m.latched ? 1 : 0}${m.open ? 1 : 0}${m.pendingClose ? 1 : 0}${m.disarmed ? 1 : 0}${m.collapsed ? 1 : 0}${m.broken ? 1 : 0}`;
    })
    .join(';');

  return `R[${robotsKey}]B[${boxesKey}]M[${mechKey}]`;
}

export function hasRotatorMechanism(level: Level): boolean {
  return level.mechanisms.some((m) => m.type === 'rotator');
}

export function verifyRelativeDirectionInvariant(
  initialState: GameState,
  currentState: GameState,
  level: Level
): boolean {
  if (hasRotatorMechanism(level)) {
    return true;
  }
  const activeCurrent = currentState.robots.filter((r) => !r.exited);
  if (activeCurrent.length < 2) {
    return true;
  }

  const initMap = new Map(
    initialState.robots.map((r) => [r.id, r.direction] as const)
  );

  const first = activeCurrent[0];
  const firstInitDir = initMap.get(first.id);
  if (firstInitDir === undefined) return false;

  const globalRotationDelta = (first.direction - firstInitDir + 4) % 4;

  for (let i = 1; i < activeCurrent.length; i++) {
    const r = activeCurrent[i];
    const initDir = initMap.get(r.id);
    if (initDir === undefined) return false;
    const delta = (r.direction - initDir + 4) % 4;
    if (delta !== globalRotationDelta) {
      return false;
    }
  }
  return true;
}
