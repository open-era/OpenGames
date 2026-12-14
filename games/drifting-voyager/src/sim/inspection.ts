import type { InspectedEntity, WorldInspection } from '@engine';
import { ARCHER_H, ARCHER_W, MAX_WARDS, WORLD_H, WORLD_W, type DriftingWorld } from './types.ts';

export function inspectDriftingWorld(w: DriftingWorld): WorldInspection {
  const entities: InspectedEntity[] = [
    {
      id: 'archer-voyager',
      tag: 'player',
      x: +w.archer.x.toFixed(1),
      y: +(w.archer.y - 44).toFixed(1),
      vx: +w.archer.vx.toFixed(1),
      vy: 0,
      w: ARCHER_W,
      h: ARCHER_H,
      hp: w.archer.wards,
      maxHp: MAX_WARDS,
      active: w.outcome === 'playing',
    },
  ];

  for (const t of w.targets) {
    if (!t.alive) continue;
    const tag = t.kind === 'bell' ? 'goal' : t.kind === 'corsair' || t.kind === 'galleon' ? 'enemy' : 'prop';
    entities.push({
      id: t.id,
      tag,
      x: +t.x.toFixed(1),
      y: +t.y.toFixed(1),
      vx: +t.vx.toFixed(1),
      vy: +t.vy.toFixed(1),
      w: t.w,
      h: t.h,
      radius: t.radius,
      hp: t.hp,
      maxHp: t.maxHp,
      active: true,
    });
  }

  for (const ar of w.arrows) {
    if (!ar.active) continue;
    entities.push({
      id: ar.id,
      tag: 'projectile',
      x: +ar.x.toFixed(1),
      y: +ar.y.toFixed(1),
      vx: +ar.vx.toFixed(1),
      vy: +ar.vy.toFixed(1),
      radius: 8,
      active: true,
    });
  }

  for (const fl of w.flares) {
    if (!fl.active) continue;
    entities.push({
      id: fl.id,
      tag: 'hazard',
      x: +fl.x.toFixed(1),
      y: +fl.y.toFixed(1),
      vx: +fl.vx.toFixed(1),
      vy: +fl.vy.toFixed(1),
      radius: fl.radius,
      active: true,
    });
  }

  return {
    score: w.score,
    wave: w.stage,
    level: w.stageName,
    objective: w.bossActive ? 'Snipe all 3 Ghost Brigantine lanterns' : 'Clear coastal targets & ring the Harbor Bell to bank haul',
    outcome: w.outcome,
    bounds: { minX: 0, maxX: WORLD_W, minY: 0, maxY: WORLD_H, plane: 'xy' },
    hud: {
      stage: w.stage,
      banked: w.bankedScore,
      haul: w.unbankedHaul,
      combo: w.combo,
      wards: w.archer.wards,
      wind: Math.round(w.wind.current),
      medal: w.lastMedal,
    },
    entities,
    extra: {
      bullseyes: w.bullseyes,
      shotsFired: w.shotsFired,
      shotsHit: w.shotsHit,
      medalsEarned: w.medalsEarned,
      bossActive: w.bossActive,
      stageTime: +w.stageTime.toFixed(2),
    },
  };
}
