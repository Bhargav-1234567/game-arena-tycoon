import { SNAKE_LEVELS } from './snake/levels.ts';
import type { WorkshopState } from '../systems/WorkshopSystem.ts';

export type MiniGameType = 'puzzle' | 'snake_escape' | 'city_rush' | 'cooking_rush';

export type MiniGameRewardPoolId =
  | 'puzzle_rewards'
  | 'snake_escape_rewards'
  | 'city_rush_rewards'
  | 'cooking_rush_rewards';

export interface MiniGameProgressSummary {
  unlocked: boolean;
  completed: boolean;
  statusLabel: string;
  progressLabel: string;
  bestScoreLabel: string | null;
  actionLabel: string;
}

export interface MiniGameDefinition {
  id: string;
  number: number;
  name: string;
  subtitle: string;
  description: string;
  gameType: MiniGameType;
  enabled: boolean;
  available: boolean;
  rewardPoolId: MiniGameRewardPoolId;
  rewardSummary: string;
  thumbnailArt: string;
  thumbnailClass: string;
  getProgress: (state: WorkshopState) => MiniGameProgressSummary;
}

export const GAME_LAB_REGISTRY: readonly MiniGameDefinition[] = [
  {
    id: 'game_01',
    number: 1,
    name: 'Puzzle',
    subtitle: 'Match-3 Hardware Circuits',
    description: 'Match hardware tiles, clear hazards, and route power across 100 motherboard levels to advance the Game Lab Pass.',
    gameType: 'puzzle',
    enabled: true,
    available: true,
    rewardPoolId: 'puzzle_rewards',
    rewardSummary: 'Game Lab Pass XP and diamonds',
    thumbnailArt: '🧩',
    thumbnailClass: 'gamelab-thumb-puzzle',
    getProgress: (state: WorkshopState): MiniGameProgressSummary => {
      const completedCount = state.completed.length;
      const completed = completedCount >= 100;
      const hasActiveSession = state.session !== null && state.session.status !== 'won';
      const actionLabel = hasActiveSession
        ? `Resume Level ${state.session!.level} →`
        : completedCount > 0
          ? `Play Level ${state.highestUnlocked} →`
          : 'Play Game #1 →';

      return {
        unlocked: true,
        completed,
        statusLabel: completed ? 'Completed' : hasActiveSession ? 'In Progress' : 'Available',
        progressLabel: `${completedCount} / 100 levels · Next: Level ${state.highestUnlocked}`,
        bestScoreLabel: state.wins > 0 ? `Wins: ${state.wins}` : null,
        actionLabel,
      };
    },
  },
  {
    id: 'game_02',
    number: 2,
    name: 'Snake Escape',
    subtitle: 'Snake Untangling Puzzle',
    description: 'Free dense snake clusters by clearing the lanes in front of their heads.',
    gameType: 'snake_escape',
    enabled: true,
    available: true,
    rewardPoolId: 'snake_escape_rewards',
    rewardSummary: 'Game Lab Pass XP and diamonds',
    thumbnailArt: '🐍',
    thumbnailClass: 'gamelab-thumb-snake',
    getProgress: (state: WorkshopState): MiniGameProgressSummary => {
      const progress = state.miniGames?.game_02;
      const completedCount = progress?.completedLevels.length ?? 0;
      const currentLevel = Math.min(SNAKE_LEVELS.length, progress?.currentLevel ?? 1);
      const completed = completedCount >= SNAKE_LEVELS.length;
      return {
        unlocked: true,
        completed,
        statusLabel: completed ? 'Completed' : completedCount > 0 ? 'In Progress' : 'Available',
        progressLabel: `${completedCount} / ${SNAKE_LEVELS.length} levels · Next: Level ${currentLevel}`,
        bestScoreLabel: progress && progress.bestScore > 0 ? `Best: ${progress.bestScore}` : null,
        actionLabel: completedCount > 0 ? `Play Level ${currentLevel} →` : 'Play Game #2 →',
      };
    },
  },
  {
    id: 'game_03',
    number: 3,
    name: 'City Rush',
    subtitle: '3D Endless Runner',
    description: 'Sprint down a three-lane city track, dodge roadblocks, and collect coins at rising speeds.',
    gameType: 'city_rush',
    enabled: true,
    available: true,
    rewardPoolId: 'city_rush_rewards',
    rewardSummary: 'Game Lab Pass XP and diamonds',
    thumbnailArt: '🏃',
    thumbnailClass: 'gamelab-thumb-city',
    getProgress: (state: WorkshopState): MiniGameProgressSummary => {
      const progress = state.miniGames?.game_03;
      const milestones = progress?.completedLevels.length ?? 0;
      const bestDist = progress?.bestDistance ?? 0;
      return {
        unlocked: true,
        completed: milestones >= 7,
        statusLabel: milestones >= 7 ? 'Completed' : bestDist > 0 ? 'In Progress' : 'Available',
        progressLabel: `${milestones} / 7 milestones · Best: ${progress?.bestScore ?? 0} pts`,
        bestScoreLabel: progress && progress.bestScore > 0 ? `Best: ${progress.bestScore}` : null,
        actionLabel: bestDist > 0 ? 'Run Again →' : 'Play Game #3 →',
      };
    },
  },
  {
    id: 'game_04',
    number: 4,
    name: 'Cooking Rush',
    subtitle: 'Counter Time-Management',
    description: 'Prepare recipes, manage ingredient combos, and serve hungry customers before patience runs out.',
    gameType: 'cooking_rush',
    enabled: true,
    available: true,
    rewardPoolId: 'cooking_rush_rewards',
    rewardSummary: 'Game Lab Pass XP and diamonds',
    thumbnailArt: '🍔',
    thumbnailClass: 'gamelab-thumb-cooking',
    getProgress: (state: WorkshopState): MiniGameProgressSummary => {
      const progress = state.miniGames?.game_04;
      const completedCount = progress?.completedLevels.length ?? 0;
      const currentLevel = Math.min(100, progress?.currentLevel ?? 1);
      const completed = completedCount >= 100;
      return {
        unlocked: true,
        completed,
        statusLabel: completed ? 'Completed' : completedCount > 0 ? 'In Progress' : 'Available',
        progressLabel: `${completedCount} / 100 shifts · ${Object.values(progress?.cooking?.stars ?? {}).reduce((sum, stars) => sum + stars, 0)} / 300 stars`,
        bestScoreLabel: progress && progress.bestScore > 0 ? `Best: ${progress.bestScore}` : null,
        actionLabel: completedCount > 0 ? `Shift ${currentLevel} →` : 'Choose shift →',
      };
    },
  },
];

export function getRegisteredGames(): readonly MiniGameDefinition[] {
  return GAME_LAB_REGISTRY.filter((game) => game.enabled);
}

export function getRegisteredGame(id: string): MiniGameDefinition | undefined {
  return GAME_LAB_REGISTRY.find((game) => game.id === id && game.enabled);
}
