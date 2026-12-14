import {
  Action,
  BoxEntity,
  DifficultyLabel,
  DifficultyRank,
  Direction,
  Goal,
  Level,
  MechanismConfig,
  Robot,
  TerrainCell,
} from '../core/types';
import { normalizeInitialState } from '../core/State';
import { validateLevel } from '../core/LevelValidator';
import { solveBFS } from '../solver/BFSSolver';

export interface ChapterInfo {
  chapter: number;
  code: string;
  title: string;
  subtitle: string;
  description: string;
}

export interface CompactRobotSpec {
  id?: string;
  x: number;
  y: number;
  dir?: Direction;
  direction?: Direction;
  goalX: number;
  goalY: number;
  appearanceId?: string;
}

export interface CompactBoxSpec {
  id?: string;
  x: number;
  y: number;
  type?: 'standard' | 'heavy';
}

/**
 * 开放式关卡定义规格（支持简写、ASCII 字符画、或完整 Level JSON）
 * 修改或新增关卡时：
 * - optimalSteps / difficulty / difficultyLabel / mechanics 均为可选，系统会自动推导与求解
 * - rows 中除了 '#' (墙) 和 '.' (地面) 外，还支持直接在字符画中放置：
 *   - '%' : 碎裂砖墙 (fragile_wall，撞击一次阻挡当步并破碎为通路)
 *   - 'N'|'E'|'S'|'W': 单向壁垒 (one_way，仅允许沿对应方向通过，其余方向视为墙阻挡)
 *   - '^' : 尖刺陷阱 (spike_trap) | '~': 脆裂地板 (cracked_floor)
 *   - 'u'|'>'|'v'|'<': 传送履带 (conveyor)
 *   - 'x' 或 'X': 箱子 (standard / heavy box)
 *   - '1'~'4': 1~4号机器人的起点（配合 asciiRobots 配置朝向）
 *   - 'a'~'d': 1~4号机器人的对应终点旗帜
 */
export interface CompactLevelSpec {
  id: string;
  chapter?: number;
  title: string;
  hintText?: string;
  difficulty?: DifficultyRank;
  difficultyLabel?: DifficultyLabel;
  mechanics?: string[];
  rows: string[];
  robots?: CompactRobotSpec[];
  asciiRobots?: Partial<Record<'1' | '2' | '3' | '4', { dir?: Direction; id?: string; appearanceId?: string }>>;
  boxes?: CompactBoxSpec[];
  mechanisms?: MechanismConfig[];
  optimalSteps?: number;
  solution?: Action[];
  author?: string;
  revision?: number;
}

export type FlexibleLevelInput = CompactLevelSpec | Level;

const APPEARANCE_PALETTE = ['alpha', 'beta', 'gamma', 'delta'] as const;

export function isFullLevelObject(input: FlexibleLevelInput): input is Level {
  return (
    'terrain' in input &&
    Array.isArray(input.terrain) &&
    'initialState' in input &&
    typeof input.initialState === 'object'
  );
}

const RANK_TO_LABEL: Record<DifficultyRank, DifficultyLabel> = {
  1: 'EASY',
  2: 'NORMAL',
  3: 'TRICKY',
  4: 'HARD',
  5: 'MASTER',
};

function inferMechanics(
  robots: Robot[],
  boxes: BoxEntity[],
  mechanisms: MechanismConfig[],
  chapter: number
): string[] {
  const set = new Set<string>();
  if (chapter === 1) set.add('sync');
  if (chapter >= 2) set.add('wall_block');
  if (robots.length >= 3) set.add('multi_robot');
  if (boxes.length > 0) set.add('crate');
  if (boxes.length >= 2) set.add('multi_crate');
  for (const m of mechanisms) {
    set.add(m.type);
  }
  return Array.from(set);
}

function inferDifficultyRank(optimalSteps: number, chapter: number): DifficultyRank {
  if (chapter >= 5 || optimalSteps >= 11) return 4;
  if (chapter >= 3 || optimalSteps >= 6) return 3;
  if (chapter >= 2 || optimalSteps >= 4) return 2;
  return 1;
}

/**
 * 计算关卡核心内容的确定性指纹（Fingerprint）
 * 当关卡地图、机器人、终点、箱子或机关被修改时，指纹会自动变化，
 * 从而在加载存档时自动识别并清理与新关卡冲突的旧通关记录。
 */
export function computeLevelFingerprint(level: Level): string {
  const terrainBits = level.terrain
    .slice()
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((t) => (t.type === 'wall' ? '1' : '0'))
    .join('');

  const robotsSig = level.initialState.robots
    .map((r) => `${r.id}:${r.x},${r.y},${r.direction}->${r.goalId}`)
    .sort()
    .join('|');

  const goalsSig = level.goals
    .map((g) => `${g.id}:${g.x},${g.y}:${g.robotId}`)
    .sort()
    .join('|');

  const boxesSig = level.initialState.boxes
    .map((b) => `${b.x},${b.y},${b.type}`)
    .sort()
    .join('|');

  const mechsSig = level.mechanisms
    .map((m) => {
      if (m.type === 'pressure_plate') {
        return `P:${m.x},${m.y},${m.mode ?? 'hold'},${(m.targetGateIds ?? []).join('+')}`;
      }
      if (m.type === 'gate') {
        return `G:${m.x},${m.y},${Boolean(m.initialOpen)}`;
      }
      if (m.type === 'spring') {
        return `S:${m.x},${m.y},${m.direction},${m.strength ?? 2}`;
      }
      if (m.type === 'spike_trap') {
        return `T:${m.x},${m.y},${Boolean(m.initialOpen)}`;
      }
      if (m.type === 'conveyor') {
        return `C:${m.x},${m.y},${m.direction}`;
      }
      if (m.type === 'cracked_floor') {
        return `F:${m.x},${m.y},${Boolean(m.initialCollapsed)}`;
      }
      if (m.type === 'one_way') {
        return `O:${m.x},${m.y},${m.direction}`;
      }
      if (m.type === 'fragile_wall') {
        return `K:${m.x},${m.y},${Boolean(m.initialBroken)}`;
      }
      return `R:${m.x},${m.y},${m.turn}`;
    })
    .sort()
    .join('|');

  const raw = `${level.width}x${level.height}#${terrainBits}#R(${robotsSig})#G(${goalsSig})#B(${boxesSig})#M(${mechsSig})`;

  // FNV-1a 32-bit deterministic hash
  let hash = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `lv_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * 归一化并校验任意外部或存档中的 Level 对象，防止旧存档残缺字段导致运行冲突
 */
export function sanitizeAndNormalizeLevel(
  raw: unknown,
  fallbackLevel?: Level
): Level | null {
  if (!raw || typeof raw !== 'object') {
    return fallbackLevel ? JSON.parse(JSON.stringify(fallbackLevel)) : null;
  }

  try {
    const candidate = JSON.parse(JSON.stringify(raw)) as Level;
    if (
      typeof candidate.width !== 'number' ||
      typeof candidate.height !== 'number' ||
      !Array.isArray(candidate.terrain) ||
      !candidate.initialState ||
      !Array.isArray(candidate.initialState.robots) ||
      !Array.isArray(candidate.goals)
    ) {
      return fallbackLevel ? JSON.parse(JSON.stringify(fallbackLevel)) : null;
    }

    candidate.schemaVersion = candidate.schemaVersion ?? 1;
    candidate.id = String(candidate.id || 'custom-level');
    candidate.title = String(candidate.title || '未命名关卡');
    candidate.chapter = Number(candidate.chapter) || 1;
    candidate.mechanisms = Array.isArray(candidate.mechanisms)
      ? candidate.mechanisms
      : [];
    candidate.initialState.boxes = Array.isArray(candidate.initialState.boxes)
      ? candidate.initialState.boxes
      : [];
    candidate.initialState.mechanismStates =
      candidate.initialState.mechanismStates ?? {};
    candidate.initialState.moveCount = 0;

    // 补全机器人与出口的 appearanceId / goalId 绑定
    candidate.initialState.robots.forEach((r, idx) => {
      r.id = r.id || String.fromCharCode(65 + idx);
      r.appearanceId =
        r.appearanceId || APPEARANCE_PALETTE[idx % APPEARANCE_PALETTE.length];
      r.exited = Boolean(r.exited);
      const boundGoal =
        candidate.goals.find((g) => g.id === r.goalId || g.robotId === r.id) ??
        candidate.goals[idx];
      if (boundGoal) {
        boundGoal.id = boundGoal.id || `goal_${r.id}`;
        boundGoal.robotId = r.id;
        boundGoal.appearanceId = r.appearanceId;
        r.goalId = boundGoal.id;
      }
    });

    const opt = candidate.metadata?.optimalSteps ?? null;
    const baseOpt = opt ?? 6;
    candidate.metadata = {
      optimalSteps: opt,
      starThresholds: candidate.metadata?.starThresholds ?? [
        baseOpt,
        baseOpt + 2,
        baseOpt + 5,
      ],
      mechanics: Array.isArray(candidate.metadata?.mechanics)
        ? candidate.metadata.mechanics
        : inferMechanics(
            candidate.initialState.robots,
            candidate.initialState.boxes,
            candidate.mechanisms,
            candidate.chapter
          ),
      difficulty: candidate.metadata?.difficulty ?? 2,
      difficultyLabel: candidate.metadata?.difficultyLabel ?? 'NORMAL',
      hintText: candidate.metadata?.hintText,
      solution: candidate.metadata?.solution,
      author: candidate.metadata?.author ?? 'CLICK! STUDIO',
    };

    candidate.initialState = normalizeInitialState(candidate);
    const validation = validateLevel(candidate);
    if (!validation.valid) {
      return fallbackLevel ? JSON.parse(JSON.stringify(fallbackLevel)) : null;
    }
    return candidate;
  } catch {
    return fallbackLevel ? JSON.parse(JSON.stringify(fallbackLevel)) : null;
  }
}

/**
 * 统一开放关卡构建函数：支持 CompactLevelSpec、ASCII 内联符号、以及完整 Level JSON
 */
export function defineLevel(
  input: FlexibleLevelInput,
  options: { autoSolve?: boolean } = { autoSolve: true }
): Level {
  if (isFullLevelObject(input)) {
    const normalized = sanitizeAndNormalizeLevel(input);
    if (!normalized) {
      throw new Error(`Invalid level object for id "${(input as Level).id}"`);
    }
    return normalized;
  }

  const spec = input;
  const height = spec.rows.length;
  const width = spec.rows[0]?.length ?? 0;
  const terrain: TerrainCell[] = [];
  const asciiBoxes: CompactBoxSpec[] = [];
  const asciiMechanisms: MechanismConfig[] = [];
  const asciiStarts = new Map<string, { x: number; y: number }>();
  const asciiGoals = new Map<string, { x: number; y: number }>();

  for (let y = 0; y < height; y++) {
    const row = spec.rows[y];
    for (let x = 0; x < width; x++) {
      const ch = row[x] ?? '.';
      const isWall = ch === '#';
      terrain.push({
        x,
        y,
        type: isWall ? 'wall' : 'floor',
        variant: (x + y) % 2,
      });

      if (ch === 'x' || ch === 'X') {
        asciiBoxes.push({
          id: `box_${x}_${y}`,
          x,
          y,
          type: ch === 'X' ? 'heavy' : 'standard',
        });
      } else if (ch === '^') {
        asciiMechanisms.push({
          id: `spike_${x}_${y}`,
          type: 'spike_trap',
          x,
          y,
          initialOpen: false,
        });
      } else if (ch === '~') {
        asciiMechanisms.push({
          id: `crack_${x}_${y}`,
          type: 'cracked_floor',
          x,
          y,
          initialCollapsed: false,
        });
      } else if (ch === '>' || ch === 'v' || ch === '<' || ch === 'u') {
        const dir = ch === 'u' ? 0 : ch === '>' ? 1 : ch === 'v' ? 2 : 3;
        asciiMechanisms.push({
          id: `conv_${x}_${y}`,
          type: 'conveyor',
          x,
          y,
          direction: dir,
        });
      } else if (ch === 'N' || ch === 'E' || ch === 'S' || ch === 'W') {
        const dir = ch === 'N' ? 0 : ch === 'E' ? 1 : ch === 'S' ? 2 : 3;
        asciiMechanisms.push({
          id: `oneway_${x}_${y}`,
          type: 'one_way',
          x,
          y,
          direction: dir,
        });
      } else if (ch === '%') {
        asciiMechanisms.push({
          id: `fwall_${x}_${y}`,
          type: 'fragile_wall',
          x,
          y,
          initialBroken: false,
        });
      } else if (ch >= '1' && ch <= '4') {
        asciiStarts.set(ch, { x, y });
      } else if (ch >= 'a' && ch <= 'd') {
        const idxKey = String(ch.charCodeAt(0) - 96); // 'a' -> '1'
        asciiGoals.set(idxKey, { x, y });
      }
    }
  }

  const combinedRobotSpecs: CompactRobotSpec[] = [...(spec.robots ?? [])];
  for (const [numKey, startPos] of asciiStarts.entries()) {
    const goalPos = asciiGoals.get(numKey);
    if (!goalPos) continue;
    const idx = Number(numKey) - 1;
    const extra = spec.asciiRobots?.[numKey as '1' | '2' | '3' | '4'];
    combinedRobotSpecs.push({
      id: extra?.id ?? String.fromCharCode(65 + idx),
      x: startPos.x,
      y: startPos.y,
      dir: extra?.dir ?? 1,
      goalX: goalPos.x,
      goalY: goalPos.y,
      appearanceId:
        extra?.appearanceId ??
        APPEARANCE_PALETTE[idx % APPEARANCE_PALETTE.length],
    });
  }

  const robots: Robot[] = combinedRobotSpecs.map((r, idx) => {
    const id = r.id ?? String.fromCharCode(65 + idx);
    const appearanceId =
      r.appearanceId ?? APPEARANCE_PALETTE[idx % APPEARANCE_PALETTE.length];
    return {
      id,
      x: r.x,
      y: r.y,
      direction: r.dir ?? r.direction ?? 1,
      goalId: `goal_${id}`,
      appearanceId,
      exited: false,
    };
  });

  const goals: Goal[] = combinedRobotSpecs.map((r, idx) => {
    const id = r.id ?? String.fromCharCode(65 + idx);
    const appearanceId =
      r.appearanceId ?? APPEARANCE_PALETTE[idx % APPEARANCE_PALETTE.length];
    return {
      id: `goal_${id}`,
      x: r.goalX,
      y: r.goalY,
      robotId: id,
      appearanceId,
    };
  });

  const allBoxSpecs = [...asciiBoxes, ...(spec.boxes ?? [])];
  const boxes: BoxEntity[] = allBoxSpecs.map((b, idx) => ({
    id: b.id ?? `box_${idx + 1}`,
    x: b.x,
    y: b.y,
    type: b.type ?? 'standard',
  }));

  const mechanisms: MechanismConfig[] = [
    ...asciiMechanisms,
    ...(spec.mechanisms ?? []).map((m) => ({
      ...m,
    })),
  ];

  const chapter =
    spec.chapter ??
    (Number(spec.id.split('-')[0]) > 0 ? Number(spec.id.split('-')[0]) : 1);
  const initialOpt = spec.optimalSteps ?? 4;
  const rank = spec.difficulty ?? inferDifficultyRank(initialOpt, chapter);
  const label = spec.difficultyLabel ?? RANK_TO_LABEL[rank];

  const level: Level = {
    schemaVersion: 1,
    id: spec.id,
    title: spec.title,
    chapter,
    width,
    height,
    terrain,
    initialState: {
      robots,
      boxes,
      mechanismStates: {},
      moveCount: 0,
    },
    goals,
    mechanisms,
    metadata: {
      optimalSteps: spec.optimalSteps ?? null,
      starThresholds: [initialOpt, initialOpt + 2, initialOpt + 5],
      mechanics:
        spec.mechanics && spec.mechanics.length > 0
          ? spec.mechanics
          : inferMechanics(robots, boxes, mechanisms, chapter),
      difficulty: rank,
      difficultyLabel: label,
      hintText: spec.hintText,
      solution: spec.solution,
      author: spec.author ?? 'CLICK! STUDIO',
    },
  };

  level.initialState = normalizeInitialState(level);

  if (options.autoSolve !== false) {
    const solved = solveBFS(level, {
      maxStates: 8000,
      maxTimeMs: 600,
      countAllShortest: false,
    });
    if (solved.status === 'solved' && solved.optimalSteps !== null) {
      const exactOpt = solved.optimalSteps;
      level.metadata.optimalSteps = exactOpt;
      level.metadata.solution = solved.solution;
      level.metadata.starThresholds = [exactOpt, exactOpt + 2, exactOpt + 5];
      if (!spec.difficulty) {
        level.metadata.difficulty = inferDifficultyRank(exactOpt, chapter);
      }
      if (!spec.difficultyLabel) {
        level.metadata.difficultyLabel =
          RANK_TO_LABEL[level.metadata.difficulty];
      }
    }
  }

  return level;
}
