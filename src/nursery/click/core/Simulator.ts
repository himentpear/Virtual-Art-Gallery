import {
  Action,
  GameEvent,
  GameState,
  Level,
  SimulationResult,
} from './types';
import {
  cloneState,
  hasDestroyedRobot,
  isAllRobotsExited,
} from './State';
import {
  resolveForwardAction,
  resolveTurnAction,
} from './CollisionResolver';
import { resolveMechanisms } from './MechanismEngine';
import { encodeState } from './StateEncoder';

export function simulate(
  state: GameState,
  action: Action,
  level: Level
): SimulationResult {
  const startState = cloneState(state);

  // If already won, failed, or no active robots remain, action is a no-op
  if (hasDestroyedRobot(startState)) {
    return {
      nextState: startState,
      events: [],
      valid: true,
      changed: false,
      won: false,
      failed: true,
    };
  }
  if (isAllRobotsExited(startState)) {
    return {
      nextState: startState,
      events: [],
      valid: true,
      changed: false,
      won: true,
      failed: false,
    };
  }

  const moveRes =
    action === 'F'
      ? resolveForwardAction(startState, level)
      : resolveTurnAction(startState, action);

  const mechRes = resolveMechanisms(
    startState,
    moveRes.nextState,
    level,
    moveRes.events
  );

  const allEvents: GameEvent[] = [...moveRes.events, ...mechRes.events];

  if (mechRes.overflow) {
    return {
      nextState: mechRes.nextState,
      events: allEvents,
      valid: false,
      changed: false,
      won: false,
      failed: false,
      error: mechRes.error ?? 'MECHANISM_OVERFLOW',
    };
  }

  const prevEncoded = encodeState(startState);
  const nextEncoded = encodeState(mechRes.nextState);
  const changed = prevEncoded !== nextEncoded;

  const finalState = mechRes.nextState;
  if (changed) {
    finalState.moveCount = startState.moveCount + 1;
  }

  const failed = Boolean(mechRes.failed) || hasDestroyedRobot(finalState);
  const won = !failed && isAllRobotsExited(finalState);

  return {
    nextState: finalState,
    events: allEvents,
    valid: true,
    changed,
    won,
    failed,
    failReason: mechRes.failReason,
  };
}

export function replayActions(
  level: Level,
  initialState: GameState,
  actions: Action[]
): {
  valid: boolean;
  won: boolean;
  states: GameState[];
  eventsPerStep: GameEvent[][];
  error?: string;
} {
  const states: GameState[] = [cloneState(initialState)];
  const eventsPerStep: GameEvent[][] = [];
  let current = cloneState(initialState);

  for (const act of actions) {
    const res = simulate(current, act, level);
    if (!res.valid) {
      return {
        valid: false,
        won: false,
        states,
        eventsPerStep,
        error: res.error,
      };
    }
    current = res.nextState;
    states.push(cloneState(current));
    eventsPerStep.push(res.events);
  }

  return {
    valid: true,
    won: isAllRobotsExited(current),
    states,
    eventsPerStep,
  };
}
