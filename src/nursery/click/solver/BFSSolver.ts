import { Action, GameState, Level } from '../core/types';
import {
  cloneState,
  isAllRobotsExited,
  normalizeInitialState,
} from '../core/State';
import { simulate, replayActions } from '../core/Simulator';
import { encodeState } from '../core/StateEncoder';
import { validateLevel } from '../core/LevelValidator';

export interface SolverOptions {
  maxStates?: number;
  maxTimeMs?: number;
  maxDepth?: number;
  countAllShortest?: boolean;
  shouldCancel?: () => boolean;
  onPrune?: (depth: number, reason: 'blocked' | 'failed' | 'repeat') => void;
  onEdge?: (parent: number, child: number, action: Action, depth: number) => void;
}

export interface SolveResult {
  status: 'solved' | 'unsolvable' | 'timeout' | 'cancelled';
  optimalSteps: number | null;
  solution: Action[];
  visitedStates: number;
  expandedStates: number;
  shortestSolutionCount: number | null;
  statePath: GameState[];
  depthHistogram: number[];
  elapsedMs: number;
  validationError?: string;
}

interface BFSNode {
  state: GameState;
  key: string;
  depth: number;
  parentIndex: number;
  action: Action | null;
  pathCount: number;
}

const ACTIONS: Action[] = ['F', 'L', 'R'];

export function solveBFS(
  level: Level,
  options: SolverOptions = {}
): SolveResult {
  const startTime = performance.now();
  const maxStates = options.maxStates ?? 25000;
  const maxTimeMs = options.maxTimeMs ?? 3500;
  const maxDepth = options.maxDepth ?? 60;
  const countAllShortest = options.countAllShortest ?? true;

  const validation = validateLevel(level);
  if (!validation.valid) {
    return {
      status: 'unsolvable',
      optimalSteps: null,
      solution: [],
      visitedStates: 0,
      expandedStates: 0,
      shortestSolutionCount: 0,
      statePath: [],
      depthHistogram: [],
      elapsedMs: Math.round(performance.now() - startTime),
      validationError: validation.errors.join('; '),
    };
  }

  const rootState = normalizeInitialState(level);
  rootState.moveCount = 0;

  if (isAllRobotsExited(rootState)) {
    return {
      status: 'solved',
      optimalSteps: 0,
      solution: [],
      visitedStates: 1,
      expandedStates: 0,
      shortestSolutionCount: 1,
      statePath: [rootState],
      depthHistogram: [1],
      elapsedMs: Math.round(performance.now() - startTime),
    };
  }

  const rootKey = encodeState(rootState);
  const queue: BFSNode[] = [
    {
      state: rootState,
      key: rootKey,
      depth: 0,
      parentIndex: -1,
      action: null,
      pathCount: 1,
    },
  ];

  // Map from encoded state key -> node index in queue
  const visitedIndexByKey = new Map<string, number>();
  visitedIndexByKey.set(rootKey, 0);

  const depthHistogram: number[] = [1];
  let head = 0;
  let expandedStates = 0;
  let foundOptimalDepth: number | null = null;
  let firstWinNodeIndex: number | null = null;
  let shortestSolutionCount = 0;

  while (head < queue.length) {
    if ((expandedStates & 63) === 0) {
      if (options.shouldCancel?.()) {
        return {
          status: 'cancelled',
          optimalSteps: null,
          solution: [],
          visitedStates: visitedIndexByKey.size,
          expandedStates,
          shortestSolutionCount: null,
          statePath: [],
          depthHistogram,
          elapsedMs: Math.round(performance.now() - startTime),
        };
      }
      if (performance.now() - startTime > maxTimeMs) {
        return {
          status: 'timeout',
          optimalSteps: null,
          solution: [],
          visitedStates: visitedIndexByKey.size,
          expandedStates,
          shortestSolutionCount: null,
          statePath: [],
          depthHistogram,
          elapsedMs: Math.round(performance.now() - startTime),
        };
      }
    }

    const current = queue[head];
    const currentIndex = head;
    head += 1;

    if (foundOptimalDepth !== null && current.depth >= foundOptimalDepth) {
      continue;
    }

    if (current.depth >= maxDepth) {
      // Exceeded depth budget without proving unsolvable
      return {
        status: 'timeout',
        optimalSteps: null,
        solution: [],
        visitedStates: visitedIndexByKey.size,
        expandedStates,
        shortestSolutionCount: null,
        statePath: [],
        depthHistogram,
        elapsedMs: Math.round(performance.now() - startTime),
      };
    }

    expandedStates += 1;

    for (const action of ACTIONS) {
      const sim = simulate(current.state, action, level);
      // Prune invalid, no-op, or fatal trap transitions
      if (!sim.valid || !sim.changed || sim.failed) {
        options.onEdge?.(currentIndex, -1, action, current.depth + 1);
        options.onPrune?.(current.depth + 1, sim.failed ? 'failed' : 'blocked');
        continue;
      }

      const nextDepth = current.depth + 1;

      if (sim.won) {
        if (foundOptimalDepth === null) {
          foundOptimalDepth = nextDepth;
          const winNode: BFSNode = {
            state: sim.nextState,
            key: encodeState(sim.nextState),
            depth: nextDepth,
            parentIndex: currentIndex,
            action,
            pathCount: current.pathCount,
          };
          firstWinNodeIndex = queue.length;
          options.onEdge?.(currentIndex, firstWinNodeIndex, action, nextDepth);
          queue.push(winNode);
          depthHistogram[nextDepth] = (depthHistogram[nextDepth] ?? 0) + 1;
          shortestSolutionCount += current.pathCount;
          if (!countAllShortest) {
            break;
          }
        } else if (nextDepth === foundOptimalDepth) {
          shortestSolutionCount += current.pathCount;
        }
        continue;
      }

      const nextKey = encodeState(sim.nextState);
      const existingIdx = visitedIndexByKey.get(nextKey);

      if (existingIdx !== undefined) {
        options.onEdge?.(currentIndex, -1, action, nextDepth);
        options.onPrune?.(nextDepth, 'repeat');
        const existingNode = queue[existingIdx];
        if (existingNode.depth === nextDepth) {
          existingNode.pathCount += current.pathCount;
        }
        continue;
      }

      if (foundOptimalDepth !== null && nextDepth >= foundOptimalDepth) {
        continue;
      }

      if (visitedIndexByKey.size >= maxStates) {
        return {
          status: 'timeout',
          optimalSteps: null,
          solution: [],
          visitedStates: visitedIndexByKey.size,
          expandedStates,
          shortestSolutionCount: null,
          statePath: [],
          depthHistogram,
          elapsedMs: Math.round(performance.now() - startTime),
        };
      }

      const newNodeIndex = queue.length;
      options.onEdge?.(currentIndex, newNodeIndex, action, nextDepth);
      visitedIndexByKey.set(nextKey, newNodeIndex);
      depthHistogram[nextDepth] = (depthHistogram[nextDepth] ?? 0) + 1;
      queue.push({
        state: sim.nextState,
        key: nextKey,
        depth: nextDepth,
        parentIndex: currentIndex,
        action,
        pathCount: current.pathCount,
      });
    }

    if (foundOptimalDepth !== null && !countAllShortest) {
      break;
    }
  }

  if (firstWinNodeIndex !== null && foundOptimalDepth !== null) {
    // Reconstruct solution and statePath
    const solution: Action[] = [];
    const statePath: GameState[] = [];
    let cursor: number = firstWinNodeIndex;
    while (cursor !== -1) {
      const node = queue[cursor];
      statePath.push(cloneState(node.state));
      if (node.action !== null) {
        solution.push(node.action);
      }
      cursor = node.parentIndex;
    }
    solution.reverse();
    statePath.reverse();

    // Verify shortest solution with the exact same simulator
    const verification = replayActions(level, rootState, solution);
    if (!verification.valid || !verification.won) {
      return {
        status: 'unsolvable',
        optimalSteps: null,
        solution: [],
        visitedStates: visitedIndexByKey.size,
        expandedStates,
        shortestSolutionCount: 0,
        statePath: [],
        depthHistogram,
        elapsedMs: Math.round(performance.now() - startTime),
        validationError: 'Shortest solution replay verification failed',
      };
    }

    return {
      status: 'solved',
      optimalSteps: solution.length,
      solution,
      visitedStates: visitedIndexByKey.size,
      expandedStates,
      shortestSolutionCount,
      statePath: verification.states,
      depthHistogram,
      elapsedMs: Math.round(performance.now() - startTime),
    };
  }

  return {
    status: 'unsolvable',
    optimalSteps: null,
    solution: [],
    visitedStates: visitedIndexByKey.size,
    expandedStates,
    shortestSolutionCount: 0,
    statePath: [],
    depthHistogram,
    elapsedMs: Math.round(performance.now() - startTime),
  };
}
