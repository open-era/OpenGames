/**
 * Versioned persistence store for Drifting Voyager (`drifting-voyager.save.v1`).
 * Strictly outside `src/sim/` and prefixed with `drifting-voyager.` to pass storage isolation checks.
 */

import { createSaveStore } from '@engine';
import type { MedalTier } from './sim/types.ts';

export interface VoyagerSaveData {
  readonly bestScore: number;
  readonly highestStage: number;
  readonly bestMedal: MedalTier;
  readonly totalBullseyes: number;
}

const DEFAULT_SAVE: VoyagerSaveData = {
  bestScore: 0,
  highestStage: 1,
  bestMedal: 'NONE',
  totalBullseyes: 0,
};

const MEDAL_ORDER: Readonly<Record<MedalTier, number>> = {
  NONE: 0,
  BRONZE: 1,
  SILVER: 2,
  GOLD: 3,
  PLATINUM: 4,
};

const store = createSaveStore<VoyagerSaveData>({
  gameId: 'drifting-voyager',
  version: 1,
  defaults: DEFAULT_SAVE,
});

export function recordVoyagerRun(score: number, stage: number, medal: MedalTier, bullseyes: number): VoyagerSaveData {
  const prev = store.load();
  const next: VoyagerSaveData = {
    bestScore: Math.max(prev.bestScore, Math.floor(score)),
    highestStage: Math.max(prev.highestStage, Math.floor(stage)),
    bestMedal: MEDAL_ORDER[medal] >= MEDAL_ORDER[prev.bestMedal] ? medal : prev.bestMedal,
    totalBullseyes: prev.totalBullseyes + Math.max(0, Math.floor(bullseyes)),
  };
  store.save(next);
  return next;
}
