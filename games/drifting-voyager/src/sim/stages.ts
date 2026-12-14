/**
 * Authored 6-stage campaign progression for Drifting Voyager (`stage-campaign` + `steady-ramp`).
 * Scales cleanly across 3+ minutes (Waves 1..6+) with boss milestones on stages 4 and 6+.
 */

import type { MedalTier, StageDefinition, TargetKind } from './types.ts';

export function targetSpec(kind: TargetKind): { radius: number; w: number; h: number; hp: number; points: number; bobAmp: number } {
  switch (kind) {
    case 'buoy':
      return { radius: 32, w: 66, h: 78, hp: 1, points: 100, bobAmp: 6 };
    case 'skiff':
      return { radius: 36, w: 90, h: 72, hp: 1, points: 140, bobAmp: 5 };
    case 'vane':
      return { radius: 34, w: 72, h: 84, hp: 2, points: 180, bobAmp: 4 };
    case 'corsair':
      return { radius: 40, w: 102, h: 78, hp: 2, points: 240, bobAmp: 5 };
    case 'bell':
      return { radius: 34, w: 72, h: 84, hp: 99, points: 120, bobAmp: 5 };
    case 'galleon':
      return { radius: 66, w: 156, h: 114, hp: 3, points: 500, bobAmp: 7 };
  }
}

export const CAMPAIGN_STAGES: readonly StageDefinition[] = [
  {
    stage: 1,
    name: 'HARBOR DUSK',
    baseWind: -36,
    windRange: 52,
    shiftEverySec: 11.5,
    parSec: 24,
    isBossStage: false,
    lightingShift: 0.0,
    spawns: [
      { kind: 'buoy', x: 540, y: 504, patrolAmpX: 28, patrolAmpY: 0, patrolSpeed: 0.8, phase: 0.0 },
      { kind: 'skiff', x: 780, y: 492, patrolAmpX: 95, patrolAmpY: 0, patrolSpeed: 1.15, phase: 1.2 },
      { kind: 'buoy', x: 1020, y: 468, patrolAmpX: 36, patrolAmpY: 42, patrolSpeed: 1.0, phase: 2.3 },
      { kind: 'bell', x: 760, y: 330, patrolAmpX: 46, patrolAmpY: 16, patrolSpeed: 0.9, phase: 0.5 },
    ],
  },
  {
    stage: 2,
    name: 'SHIFTING SQUALL',
    baseWind: 78,
    windRange: 96,
    shiftEverySec: 9.0,
    parSec: 27,
    isBossStage: false,
    lightingShift: 0.22,
    spawns: [
      { kind: 'vane', x: 520, y: 470, patrolAmpX: 40, patrolAmpY: 24, patrolSpeed: 1.05, phase: 0.3 },
      { kind: 'skiff', x: 760, y: 506, patrolAmpX: 85, patrolAmpY: 0, patrolSpeed: 1.35, phase: 1.7 },
      { kind: 'buoy', x: 1030, y: 308, patrolAmpX: 50, patrolAmpY: 54, patrolSpeed: 1.15, phase: 2.8 },
      { kind: 'vane', x: 995, y: 498, patrolAmpX: 45, patrolAmpY: 0, patrolSpeed: 0.9, phase: 3.9 },
      { kind: 'bell', x: 730, y: 274, patrolAmpX: 60, patrolAmpY: 20, patrolSpeed: 1.0, phase: 0.8 },
    ],
  },
  {
    stage: 3,
    name: 'CORSAIR COVE',
    baseWind: -108,
    windRange: 122,
    shiftEverySec: 8.2,
    parSec: 30,
    isBossStage: false,
    lightingShift: 0.48,
    spawns: [
      { kind: 'corsair', x: 775, y: 506, patrolAmpX: 74, patrolAmpY: 0, patrolSpeed: 1.1, phase: 0.4 },
      { kind: 'skiff', x: 515, y: 486, patrolAmpX: 58, patrolAmpY: 0, patrolSpeed: 1.3, phase: 1.8 },
      { kind: 'vane', x: 930, y: 342, patrolAmpX: 64, patrolAmpY: 46, patrolSpeed: 1.2, phase: 2.6 },
      { kind: 'corsair', x: 1060, y: 512, patrolAmpX: 76, patrolAmpY: 0, patrolSpeed: 1.05, phase: 3.4 },
      { kind: 'bell', x: 640, y: 262, patrolAmpX: 68, patrolAmpY: 18, patrolSpeed: 1.1, phase: 1.1 },
    ],
  },
  {
    stage: 4,
    name: 'GHOST BRIGANTINE',
    baseWind: 118,
    windRange: 138,
    shiftEverySec: 7.8,
    parSec: 36,
    isBossStage: true,
    lightingShift: 0.72,
    spawns: [
      { kind: 'galleon', x: 920, y: 472, patrolAmpX: 120, patrolAmpY: 12, patrolSpeed: 0.72, phase: 0.0 },
      { kind: 'buoy', x: 505, y: 360, patrolAmpX: 46, patrolAmpY: 48, patrolSpeed: 1.25, phase: 1.4 },
      { kind: 'bell', x: 740, y: 244, patrolAmpX: 72, patrolAmpY: 18, patrolSpeed: 1.05, phase: 2.1 },
    ],
  },
  {
    stage: 5,
    name: 'MIDNIGHT MAELSTROM',
    baseWind: -142,
    windRange: 158,
    shiftEverySec: 7.0,
    parSec: 33,
    isBossStage: false,
    lightingShift: 0.9,
    spawns: [
      { kind: 'corsair', x: 590, y: 508, patrolAmpX: 78, patrolAmpY: 0, patrolSpeed: 1.25, phase: 0.2 },
      { kind: 'vane', x: 958, y: 320, patrolAmpX: 70, patrolAmpY: 54, patrolSpeed: 1.35, phase: 1.6 },
      { kind: 'skiff', x: 875, y: 498, patrolAmpX: 80, patrolAmpY: 0, patrolSpeed: 1.5, phase: 2.4 },
      { kind: 'corsair', x: 1125, y: 510, patrolAmpX: 50, patrolAmpY: 0, patrolSpeed: 1.2, phase: 3.8 },
      { kind: 'buoy', x: 485, y: 338, patrolAmpX: 48, patrolAmpY: 56, patrolSpeed: 1.35, phase: 0.9 },
      { kind: 'bell', x: 716, y: 236, patrolAmpX: 60, patrolAmpY: 22, patrolSpeed: 1.15, phase: 2.9 },
    ],
  },
];

/** Retrieve authored stage or generate an escalating endless storm stage for stages >= 6. */
export function getStageDefinition(stageNum: number): StageDefinition {
  const idx = Math.max(1, stageNum) - 1;
  if (idx < CAMPAIGN_STAGES.length) {
    return CAMPAIGN_STAGES[idx]!;
  }
  const cycle = idx - CAMPAIGN_STAGES.length;
  const isBoss = cycle % 2 === 0;
  const ampScale = Math.min(1.5, 1 + cycle * 0.12);
  const windDir = cycle % 2 === 0 ? 1 : -1;
  if (isBoss) {
    return {
      stage: stageNum,
      name: `SOVEREIGN GALE ${stageNum}`,
      baseWind: windDir * Math.min(185, 136 + cycle * 14),
      windRange: Math.min(195, 152 + cycle * 12),
      shiftEverySec: Math.max(5.5, 7.2 - cycle * 0.3),
      parSec: 36,
      isBossStage: true,
      lightingShift: 1.0,
      spawns: [
        { kind: 'galleon', x: 946, y: 468, patrolAmpX: 116, patrolAmpY: 14, patrolSpeed: 0.8 * ampScale, phase: 0.4 },
        { kind: 'corsair', x: 595, y: 510, patrolAmpX: 56, patrolAmpY: 0, patrolSpeed: 1.18 * ampScale, phase: 1.5 },
        { kind: 'vane', x: 820, y: 270, patrolAmpX: 70, patrolAmpY: 42, patrolSpeed: 1.25 * ampScale, phase: 2.2 },
        { kind: 'bell', x: 550, y: 238, patrolAmpX: 68, patrolAmpY: 18, patrolSpeed: 1.1, phase: 0.9 },
      ],
    };
  }
  return {
    stage: stageNum,
    name: `TEMPEST WATCH ${stageNum}`,
    baseWind: windDir * Math.min(190, 144 + cycle * 12),
    windRange: Math.min(200, 160 + cycle * 10),
    shiftEverySec: Math.max(5.2, 6.8 - cycle * 0.25),
    parSec: 32,
    isBossStage: false,
    lightingShift: 0.85,
    spawns: [
      { kind: 'corsair', x: 582, y: 508, patrolAmpX: 80, patrolAmpY: 0, patrolSpeed: 1.3 * ampScale, phase: 0.3 },
      { kind: 'skiff', x: 870, y: 496, patrolAmpX: 82, patrolAmpY: 0, patrolSpeed: 1.45 * ampScale, phase: 1.4 },
      { kind: 'vane', x: 1010, y: 318, patrolAmpX: 76, patrolAmpY: 56, patrolSpeed: 1.35 * ampScale, phase: 2.5 },
      { kind: 'corsair', x: 1126, y: 512, patrolAmpX: 54, patrolAmpY: 0, patrolSpeed: 1.2 * ampScale, phase: 3.7 },
      { kind: 'buoy', x: 500, y: 332, patrolAmpX: 52, patrolAmpY: 52, patrolSpeed: 1.4 * ampScale, phase: 0.8 },
      { kind: 'bell', x: 740, y: 232, patrolAmpX: 70, patrolAmpY: 22, patrolSpeed: 1.2, phase: 1.9 },
    ],
  };
}

/** Grade stage completion speed against stage par time (`speedrun-timer-medal`). */
export function evaluateSpeedMedal(stageTime: number, parSec: number): { readonly medal: MedalTier; readonly bonus: number } {
  if (stageTime <= parSec * 0.62) return { medal: 'PLATINUM', bonus: 450 };
  if (stageTime <= parSec * 0.85) return { medal: 'GOLD', bonus: 300 };
  if (stageTime <= parSec * 1.15) return { medal: 'SILVER', bonus: 180 };
  return { medal: 'BRONZE', bonus: 100 };
}
