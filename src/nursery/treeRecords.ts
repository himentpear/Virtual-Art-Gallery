import { makeSeedLevel } from './seed'
import { simulate } from './click/core/Simulator'
import type { Action } from './click/core/types'
import type { TreeRecord } from './fieldTypes'

export const RECORD_REWARD = 3
export const MAX_RECORD_MOVES = 256
export const isRecordTape = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= MAX_RECORD_MOVES && !/[^FLR]/.test(value)

export function verifyTreeRun(seed: number, version: 1|2, tape: string): number | null {
  if (!isRecordTape(tape)) return null
  const level = makeSeedLevel(seed, version)
  let state = level.initialState
  for (let i=0; i<tape.length; i++) {
    const step = simulate(state, tape[i] as Action, level)
    if (!step.valid || !step.changed || step.failed) return null
    state = step.nextState
    if (step.won) return i === tape.length-1 ? state.moveCount : null
  }
  return null
}

export function recordOutcome(best: TreeRecord|null, sameHolder: boolean, moves: number) {
  if (best && moves >= best.moves) return { kind: moves === best.moves ? 'tie' : 'slower', reward:0 } as const
  return { kind: sameHolder ? 'improved' : 'record', reward:sameHolder ? 0 : RECORD_REWARD } as const
}
