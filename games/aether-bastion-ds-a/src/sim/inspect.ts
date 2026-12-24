import type { InspectedEntity, WorldInspection } from '@engine';
import { ARENA_H, ARENA_MARGIN, ARENA_W, CORE_X, CORE_Y, OVERDRIVE_MAX, WAVES } from '../content/waves.ts';
import type { BastionWorld, GalleryFocus } from './types.ts';

const GALLERY_LABELS: Readonly<Record<Exclude<GalleryFocus, null>, string>> = {
  all: 'AETHER BASTION · ASSET SHOWCASE',
  hero: 'ARCANE VANGUARD · HERO RIG',
  wisp: 'SWARM WISP · ENEMY',
  sentinel: 'SHIELDED SENTINEL · ENEMY',
  brute: 'MORTAR BRUTE · TELEGRAPHER',
  warden: 'STORM WARDEN · MINI-BOSS',
  core: 'SANCTUARY CORE · OBJECTIVE',
  shard: 'CRYSTAL SHARD · PICKUP',
  heal: 'HEAL RELIC · PICKUP',
  bolt: 'ARCANE BOLT · PROJECTILE',
  slash: 'BLADE SLASH · MELEE ARC',
  hit: 'HIT SPARKS · IMPACT',
  blast: 'DEATH BLAST · SHOCKWAVE',
  dash: 'DASH AFTERIMAGE · TRAIL',
  telegraph: 'WARNING TELEGRAPH · 1.18s',
  pickup: 'PICKUP BURST · SHARD + HEAL',
  overdrive: 'OVERDRIVE · LIGHTNING + SHIELD',
};

export function galleryLabel(focus: GalleryFocus): string {
  if (focus === null) return '';
  return GALLERY_LABELS[focus] ?? 'ASSET SHOWCASE';
}

export function inspectBastionWorld(w: BastionWorld): WorldInspection {
  const entities: InspectedEntity[] = [];
  const isGallery = w.galleryFocus !== null;

  if (!isGallery || w.galleryFocus === 'all' || w.galleryFocus === 'hero') {
    entities.push({
      id: 'player',
      tag: 'player',
      x: w.px,
      y: w.py,
      vx: w.vx,
      vy: w.vy,
      w: 34,
      h: 44,
      radius: 17,
      hp: Math.ceil(w.hp),
      maxHp: w.maxHp,
    });
  }
  if (!isGallery || w.galleryFocus === 'all' || w.galleryFocus === 'core') {
    entities.push({
      id: 'core',
      tag: 'goal',
      x: w.coreX,
      y: w.coreY,
      w: 52,
      h: 52,
      radius: 26,
      hp: Math.ceil(w.coreHp),
      maxHp: w.coreMaxHp,
    });
  }
  for (const e of w.enemies) {
    if (!e.active) continue;
    entities.push({
      id: e.id,
      tag: 'enemy',
      x: e.x,
      y: e.y,
      vx: e.vx,
      vy: e.vy,
      w: e.radius * 2,
      h: e.radius * 2,
      radius: e.radius,
      hp: Math.ceil(e.hp),
      maxHp: Math.round(e.maxHp),
    });
  }
  for (const p of w.pickups) {
    if (!p.active) continue;
    entities.push({ id: p.id, tag: 'pickup', x: p.x, y: p.y, w: 18, h: 18, radius: 8 });
  }
  for (const z of w.zones) {
    if (!z.active) continue;
    entities.push({ id: `zone_${z.id}`, tag: 'hazard', x: z.x, y: z.y, radius: z.radius, active: z.phase === 'warn' });
  }
  for (const b of w.bolts) {
    if (!b.active) continue;
    entities.push({ id: `proj_${b.id}`, tag: 'projectile', x: b.x, y: b.y, vx: b.vx, vy: b.vy, radius: b.radius });
  }

  const waveDef = WAVES.find((wd) => wd.index === w.wave) ?? WAVES[0];
  const objective = isGallery
    ? galleryLabel(w.galleryFocus)
    : `Defend the Sanctuary Core and defeat the Storm Warden Prime`;

  const outcome = isGallery ? 'playing' : w.outcome;

  return {
    score: w.score,
    wave: w.wave,
    level: waveDef?.title ?? 'FIRST LIGHT',
    objective,
    outcome,
    bounds: { minX: 0, maxX: ARENA_W, minY: 0, maxY: ARENA_H, plane: 'xy' },
    hud: {
      CORE: `${Math.ceil(w.coreHp)}/${w.coreMaxHp}`,
      HP: `${Math.ceil(w.hp)}/${w.maxHp}`,
      ENERGY: `${Math.floor(w.energy)}/${OVERDRIVE_MAX}`,
      SHARDS: w.shards,
      COMBO: w.combo,
      TIME: `${Math.floor(w.time / 60)}:${String(Math.floor(w.time % 60)).padStart(2, '0')}`,
    },
    entities,
    extra: {
      kills: w.kills,
      combo: w.combo,
      bestCombo: w.bestCombo,
      energy: w.energy,
      overdriveTimer: w.overdriveTimer,
      shield: w.shield,
      coreHp: w.coreHp,
      coreMaxHp: w.coreMaxHp,
      waveTitle: w.waveTitle,
      waveSubtitle: w.waveSubtitle,
      waveBanner: w.waveBanner,
      dashReady: w.dashCd <= 0 ? 1 : 0,
      dashRatio: 1 - Math.min(1, w.dashCd / 0.78),
      hp: w.hp,
      maxHp: w.maxHp,
      shards: w.shards,
      time: w.time,
      outcome: outcome,
      enemiesAlive: w.enemies.reduce((n, e) => n + (e.active ? 1 : 0), 0),
      gallery: isGallery,
      playerX: w.px,
      playerY: w.py,
      aimAngle: w.aimAngle,
      camX: w.camX,
      camY: w.camY,
    },
  };
}

export const ARENA_BOUNDS = { minX: 0, maxX: ARENA_W, minY: 0, maxY: ARENA_H, margin: ARENA_MARGIN, coreX: CORE_X, coreY: CORE_Y };
