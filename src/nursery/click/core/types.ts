export type Direction = 0 | 1 | 2 | 3; // 0: Up, 1: Right, 2: Down, 3: Left

export type Action = 'L' | 'R' | 'F';

export type TerrainType = 'floor' | 'wall';

export interface TerrainCell {
  x: number;
  y: number;
  type: TerrainType;
  variant?: number;
}

export interface Robot {
  id: string;
  x: number;
  y: number;
  direction: Direction;
  goalId: string;
  appearanceId: string;
  exited: boolean;
  destroyed?: boolean;
}

export interface BoxEntity {
  id: string;
  x: number;
  y: number;
  type: 'standard' | 'heavy';
}

export interface Goal {
  id: string;
  x: number;
  y: number;
  robotId: string;
  appearanceId: string;
}

export interface PressurePlateConfig {
  id: string;
  type: 'pressure_plate';
  x: number;
  y: number;
  targetGateIds: string[];
  mode?: 'hold' | 'toggle';
}

export interface GateConfig {
  id: string;
  type: 'gate';
  x: number;
  y: number;
  initialOpen?: boolean;
}

export interface SpringConfig {
  id: string;
  type: 'spring';
  x: number;
  y: number;
  direction: Direction;
  strength?: number;
  triggerMechanismIds?: string[];
}

export interface RotatorConfig {
  id: string;
  type: 'rotator';
  x: number;
  y: number;
  turn: 'cw' | 'ccw';
  triggerMechanismIds?: string[];
}

export interface SpikeTrapConfig {
  id: string;
  type: 'spike_trap';
  x: number;
  y: number;
  initialOpen?: boolean;
}

export interface ConveyorConfig {
  id: string;
  type: 'conveyor';
  x: number;
  y: number;
  direction: Direction;
}

export interface CrackedFloorConfig {
  id: string;
  type: 'cracked_floor';
  x: number;
  y: number;
  initialCollapsed?: boolean;
}

export interface OneWayConfig {
  id: string;
  type: 'one_way';
  x: number;
  y: number;
  direction: Direction;
}

export interface FragileWallConfig {
  id: string;
  type: 'fragile_wall';
  x: number;
  y: number;
  initialBroken?: boolean;
}

export type MechanismConfig =
  | PressurePlateConfig
  | GateConfig
  | SpringConfig
  | RotatorConfig
  | SpikeTrapConfig
  | ConveyorConfig
  | CrackedFloorConfig
  | OneWayConfig
  | FragileWallConfig;

export interface MechanismState {
  pressed?: boolean;
  latched?: boolean;
  open?: boolean;
  pendingClose?: boolean;
  rotationCount?: number;
  triggeredCount?: number;
  disarmed?: boolean;
  collapsed?: boolean;
  broken?: boolean;
}

export interface GameState {
  robots: Robot[];
  boxes: BoxEntity[];
  mechanismStates: Record<string, MechanismState>;
  moveCount: number;
}

export type DifficultyRank = 1 | 2 | 3 | 4 | 5;
export type DifficultyLabel = 'EASY' | 'NORMAL' | 'TRICKY' | 'HARD' | 'MASTER';

export interface LevelMetadata {
  optimalSteps: number | null;
  starThresholds: [number, number, number];
  mechanics: string[];
  difficulty: DifficultyRank;
  difficultyLabel: DifficultyLabel;
  hintText?: string;
  solution?: Action[];
  author?: string;
}

export interface Level {
  schemaVersion: number;
  id: string;
  title: string;
  chapter: number;
  width: number;
  height: number;
  terrain: TerrainCell[];
  initialState: GameState;
  goals: Goal[];
  mechanisms: MechanismConfig[];
  metadata: LevelMetadata;
}

export type GameEvent =
  | {
      type: 'robot_turn';
      robotId: string;
      fromDirection: Direction;
      toDirection: Direction;
    }
  | {
      type: 'robot_move';
      robotId: string;
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
    }
  | {
      type: 'robot_blocked';
      robotId: string;
      x: number;
      y: number;
      direction: Direction;
      reason: 'wall' | 'gate' | 'robot' | 'box' | 'bounds' | 'conflict';
    }
  | {
      type: 'box_push';
      boxId: string;
      byRobotId?: string;
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
    }
  | {
      type: 'plate_change';
      plateId: string;
      x: number;
      y: number;
      pressed: boolean;
    }
  | {
      type: 'gate_change';
      gateId: string;
      x: number;
      y: number;
      open: boolean;
      pendingClose: boolean;
    }
  | {
      type: 'spring_launch';
      springId: string;
      entityType: 'box' | 'robot';
      entityId: string;
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
      direction: Direction;
    }
  | {
      type: 'rotator_turn';
      rotatorId: string;
      robotId: string;
      fromDirection: Direction;
      toDirection: Direction;
    }
  | {
      type: 'robot_exit';
      robotId: string;
      goalId: string;
      x: number;
      y: number;
    }
  | {
      type: 'trap_trigger';
      mechanismId: string;
      robotId: string;
      x: number;
      y: number;
    }
  | {
      type: 'trap_crush';
      mechanismId: string;
      boxId: string;
      x: number;
      y: number;
    }
  | {
      type: 'conveyor_slide';
      mechanismId: string;
      entityType: 'box' | 'robot';
      entityId: string;
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
      direction: Direction;
    }
  | {
      type: 'floor_crumble';
      mechanismId: string;
      x: number;
      y: number;
    }
  | {
      type: 'fragile_break';
      mechanismId: string;
      robotId: string;
      x: number;
      y: number;
    }
  | {
      type: 'loop_overflow';
      message: string;
    };

export interface SimulationResult {
  nextState: GameState;
  events: GameEvent[];
  valid: boolean;
  changed: boolean;
  won: boolean;
  failed?: boolean;
  failReason?: string;
  error?: string;
}
