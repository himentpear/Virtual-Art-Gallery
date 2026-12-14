import { Level } from './types';
import { isTileWallOrOutOfBounds } from './State';

export type ValidationErrorCode =
  | 'FORMAT_ERROR'
  | 'MISSING_ROBOTS'
  | 'MISSING_GOALS'
  | 'ENTITY_OVERLAP'
  | 'OUT_OF_BOUNDS_OR_WALL'
  | 'INVALID_MECHANISM_REF';

export interface LevelValidationResult {
  valid: boolean;
  errorCode: ValidationErrorCode | null;
  errors: string[];
}

export function validateLevel(level: unknown): LevelValidationResult {
  if (!level || typeof level !== 'object') {
    return {
      valid: false,
      errorCode: 'FORMAT_ERROR',
      errors: ['关卡数据不是有效的 JSON 对象'],
    };
  }

  const lv = level as Partial<Level>;
  if (
    typeof lv.width !== 'number' ||
    typeof lv.height !== 'number' ||
    lv.width < 3 ||
    lv.height < 3 ||
    lv.width > 16 ||
    lv.height > 16 ||
    !Array.isArray(lv.terrain) ||
    !lv.initialState ||
    !Array.isArray(lv.initialState.robots) ||
    !Array.isArray(lv.initialState.boxes) ||
    !Array.isArray(lv.goals) ||
    !Array.isArray(lv.mechanisms)
  ) {
    return {
      valid: false,
      errorCode: 'FORMAT_ERROR',
      errors: ['地图尺寸或核心数据结构缺失/格式错误'],
    };
  }

  const fullLevel = lv as Level;
  const activeRobots = fullLevel.initialState.robots.filter((r) => !r.exited);
  if (activeRobots.length === 0) {
    return {
      valid: false,
      errorCode: 'MISSING_ROBOTS',
      errors: ['棋盘上至少需要放置 1 台机器人'],
    };
  }

  if (fullLevel.goals.length < activeRobots.length) {
    return {
      valid: false,
      errorCode: 'MISSING_GOALS',
      errors: ['目标出口数量少于机器人数量'],
    };
  }

  for (const r of activeRobots) {
    const hasGoal = fullLevel.goals.some(
      (g) => g.id === r.goalId || g.robotId === r.id
    );
    if (!hasGoal) {
      return {
        valid: false,
        errorCode: 'MISSING_GOALS',
        errors: [`机器人 ${r.id} 缺少绑定的目标出口`],
      };
    }
  }

  // Check bounds and walls for robots, boxes, goals, mechanisms
  for (const r of activeRobots) {
    if (isTileWallOrOutOfBounds(fullLevel, r.x, r.y)) {
      return {
        valid: false,
        errorCode: 'OUT_OF_BOUNDS_OR_WALL',
        errors: [`机器人 ${r.id} 位于墙壁或棋盘边界外 (${r.x}, ${r.y})`],
      };
    }
  }

  for (const b of fullLevel.initialState.boxes) {
    if (isTileWallOrOutOfBounds(fullLevel, b.x, b.y)) {
      return {
        valid: false,
        errorCode: 'OUT_OF_BOUNDS_OR_WALL',
        errors: [`箱子 ${b.id} 位于墙壁或棋盘边界外 (${b.x}, ${b.y})`],
      };
    }
  }

  for (const g of fullLevel.goals) {
    if (isTileWallOrOutOfBounds(fullLevel, g.x, g.y)) {
      return {
        valid: false,
        errorCode: 'OUT_OF_BOUNDS_OR_WALL',
        errors: [`出口 ${g.id} 位于墙壁或棋盘边界外 (${g.x}, ${g.y})`],
      };
    }
  }

  // Check entity overlaps (robots and boxes cannot overlap with each other initially)
  const occupiedEntities = new Set<string>();
  for (const r of activeRobots) {
    const key = `${r.x},${r.y}`;
    if (occupiedEntities.has(key)) {
      return {
        valid: false,
        errorCode: 'ENTITY_OVERLAP',
        errors: [`初始实体在坐标 (${r.x}, ${r.y}) 发生重叠`],
      };
    }
    occupiedEntities.add(key);
  }
  for (const b of fullLevel.initialState.boxes) {
    const key = `${b.x},${b.y}`;
    if (occupiedEntities.has(key)) {
      return {
        valid: false,
        errorCode: 'ENTITY_OVERLAP',
        errors: [`初始实体在坐标 (${b.x}, ${b.y}) 发生重叠`],
      };
    }
    occupiedEntities.add(key);
  }

  // Check goal overlaps
  const goalCoords = new Set<string>();
  for (const g of fullLevel.goals) {
    const key = `${g.x},${g.y}`;
    if (goalCoords.has(key)) {
      return {
        valid: false,
        errorCode: 'ENTITY_OVERLAP',
        errors: [`多个出口在坐标 (${g.x}, ${g.y}) 重叠`],
      };
    }
    goalCoords.add(key);
  }

  return {
    valid: true,
    errorCode: null,
    errors: [],
  };
}
