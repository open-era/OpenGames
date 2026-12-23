import { clamp, type GameMeta, type RenderFrameContext } from '@engine';
import { createStage2D, type Stage2D } from '@engine/2d';
import { CORE_X, CORE_Y, WORLD_H, WORLD_W } from '../content/catalog.ts';
import type { BastionWorld, SimEvent } from '../sim/types.ts';
import {
  drawEnemy,
  drawHero,
  drawPickup,
  drawProjectile,
  drawSanctuaryCore,
} from './actors.ts';
import {
  createTerrainAssets,
  drawArenaEnvironment,
  drawGalleryBackdrop,
  type TerrainAssets,
} from './terrain.ts';
import {
  BastionVfxBridge,
  renderGalleryVfxPedestals,
  type GalleryVfxPedestal,
} from './vfx.ts';

export class BastionRenderer {
  private readonly stage: Stage2D;
  private readonly terrain: TerrainAssets;
  private readonly vfx = new BastionVfxBridge();
  private camX = CORE_X;
  private camY = CORE_Y;
  private lastRealTime = 0;

  constructor(canvas: HTMLCanvasElement, overlay: HTMLCanvasElement, meta: GameMeta) {
    const stage = createStage2D(canvas, overlay, meta, { unit: 24, sound: false });
    if (!stage) throw new Error('WebGL2 Stage2D failed to initialize');
    this.stage = stage;
    this.stage.setPaletteOverrides({ bloomThreshold: 0.90, bloomIntensity: 0.22 });
    this.terrain = createTerrainAssets(this.stage);
  }

  getVisualMetrics() {
    return this.stage.getVisualMetrics();
  }

  render(world: BastionWorld, frame: RenderFrameContext, events: readonly SimEvent[]): void {
    const dt =
      this.lastRealTime > 0
        ? clamp(frame.realTime - this.lastRealTime, 0, 0.05)
        : 1 / 60;
    this.lastRealTime = frame.realTime;

    this.stage.beginFrame(frame);

    if (world.scene === 'gallery') {
      this.renderGallery(frame.time);
      this.stage.endFrame(frame);
      return;
    }

    const isTitle = frame.mode === 'title';

    // Camera framing & event-driven engine juice
    if (isTitle) {
      this.camX = CORE_X;
      this.camY = CORE_Y;
      this.stage.camera.x = this.camX;
      this.stage.camera.y = this.camY;
      this.stage.camera.zoom = 1.38;
    } else {
      for (const ev of events) {
        if (ev.type === 'overdriveCast') {
          frame.juice.shake(0.55);
          frame.juice.hitstop(28);
          frame.juice.screenFlash(0x38bdf8, 0.16, 120);
        } else if (ev.type === 'enemyKilled' && ev.isBoss) {
          frame.juice.shake(0.65);
          frame.juice.hitstop(40);
          frame.juice.screenFlash(0xd946ef, 0.18, 160);
        } else if (ev.type === 'hazardExplode') {
          frame.juice.shake(0.32);
        } else if (ev.type === 'playerHit' && !ev.shielded) {
          frame.juice.shake(0.45);
          frame.juice.screenFlash(0xf43f5e, 0.18, 130);
        } else if (ev.type === 'slashSwing') {
          frame.juice.shake(0.14);
        }
      }

      const targetX = clamp(CORE_X + (world.player.x - CORE_X) * 0.22, CORE_X - 55, CORE_X + 55);
      const targetY = clamp(CORE_Y + (world.player.y - CORE_Y) * 0.22, CORE_Y - 38, CORE_Y + 38);
      this.camX += (targetX - this.camX) * Math.min(1, dt * 7);
      this.camY += (targetY - this.camY) * Math.min(1, dt * 7);

      const shake = frame.juice.getShakeOffset();
      this.stage.camera.x = this.camX + shake.x;
      this.stage.camera.y = this.camY + shake.y;
      this.stage.camera.zoom = 1.40;
    }

    // Layers 1, 2, 3: Abyss/Monoliths, Bastion Substructure, Runestone-Slate Deck
    drawArenaEnvironment(this.stage, this.terrain, frame.realTime, this.camX, this.camY);

    // === LAYER 4: Ground Hazards, Articulated Actors, Pickups & Live Projectiles ===
    this.stage.markLayer();

    // Subtle ground telegraph fill rings for active mortar hazards
    for (const h of world.hazards) {
      const progress = 1 - clamp(h.timer / Math.max(0.01, h.duration), 0, 1);
      this.stage.drawCircle(h.x, h.y, h.radius, 0xef4444, {
        alpha: 0.12 + progress * 0.18,
      });
      this.stage.drawRing(h.x, h.y, h.radius, 2.5, 0xfb923c, {
        alpha: 0.55 + progress * 0.4,
        glow: 0.75,
      });
    }

    // Sanctuary Core
    drawSanctuaryCore(
      this.stage,
      world.core.x,
      world.core.y,
      world.core.hp / world.core.maxHp,
      world.core.pulsePhase,
      world.core.hitFlash,
      frame.realTime,
      !isTitle,
    );

    // Pickups
    for (const pk of world.pickups) {
      drawPickup(this.stage, pk.kind, pk.x, pk.y, frame.realTime);
    }

    // Enemies
    for (const e of world.enemies) {
      const teleProg =
        e.telegraphTimer > 0
          ? 1 - clamp(e.telegraphTimer / Math.max(0.01, e.telegraphMax), 0, 1)
          : 0;
      drawEnemy(
        this.stage,
        e.kind,
        e.x,
        e.y,
        e.facing,
        e.animPhase,
        e.hitFlash,
        teleProg,
        e.hp / e.maxHp,
        !isTitle,
        frame.realTime,
      );
    }

    // Hero (Arcane Vanguard)
    const p = world.player;
    drawHero(
      this.stage,
      p.x,
      p.y,
      p.aimAngle,
      p.stridePhase,
      p.hitFlash,
      p.slashAnim,
      p.dashTimer,
      p.shieldTimer > 0,
      frame.realTime,
      true,
    );

    // Live 1:1 Projectiles
    for (const pr of world.projectiles) {
      drawProjectile(this.stage, pr);
    }

    // === LAYER 5: Atmospheric Foreground Motes, OpenVFX & Diegetic Banner ===
    this.stage.markLayer();
    // Subtle drifting foreground arcane dust motes (gives true 5-layer depth on both title & play)
    for (let i = 0; i < 10; i++) {
      const mx = 120 + ((i * 97 + frame.realTime * (14 + (i % 3) * 6)) % 740);
      const my = 95 + ((i * 67 + Math.sin(frame.realTime * 0.9 + i) * 34) % 450);
      const ma = 0.14 + 0.12 * Math.sin(frame.realTime * 2.2 + i * 1.3);
      this.stage.drawCircle(mx, my, 2.2 + (i % 2), i % 3 === 0 ? 0xa5f3fc : 0x38bdf8, {
        alpha: ma,
        glow: 0.65,
      });
    }

    const camTop = this.camY - 720 / (2 * this.stage.camera.zoom);
    if (!isTitle) {
      this.vfx.syncAndEmit(this.stage, world, events, camTop);
    }
    this.stage.vfx.draw();

    // Subtle Wave Banner ONLY during active gameplay (positioned in lower deck away from HUD/Boss bar!)
    if (frame.mode === 'playing' && world.waveBannerTimer > 0) {
      const alpha = clamp(world.waveBannerTimer / 0.6, 0, 1);
      const hasBoss = world.wave >= 3 && world.wave % 2 === 1;
      const bannerText = hasBoss
        ? `WAVE ${world.wave} — STORM WARDEN APPROACHES`
        : `WAVE ${world.wave} — DEFEND THE CORE`;
      this.stage.text.drawWorldText(this.camX, this.camY + 186, bannerText, {
        size: 19,
        weight: '700',
        color: hasBoss ? '#f0abfc' : '#67e8f9',
        outlineColor: '#040712',
        outlineWidth: 4,
        align: 'center',
        alpha,
      });
    }

    this.stage.endFrame(frame);
  }

  private renderGallery(time: number): void {
    this.stage.camera.x = WORLD_W * 0.5;
    this.stage.camera.y = WORLD_H * 0.5;
    this.stage.camera.zoom = 1.333;

    // Layers 1-3: Studio backdrop & framing
    drawGalleryBackdrop(this.stage, this.terrain, time);

    // Layer 4: Row 1 (7 Articulated Actors & Pickups) + Row 2 Pedestal Plinths
    this.stage.markLayer();

    this.stage.text.drawWorldText(WORLD_W * 0.5, 86, 'AETHER BASTION — STUDIO ASSET & OPENVFX GALLERY', {
      size: 20,
      weight: '800',
      color: '#e0f2fe',
      outlineColor: '#02040a',
      outlineWidth: 4,
      align: 'center',
    });

    const row1Labels = [
      'ARCANE VANGUARD',
      'SANCTUARY CORE',
      'SWARM WISP',
      'SHIELD SENTINEL',
      'MORTAR BRUTE',
      'STORM WARDEN',
      'SHARD & MEND',
    ] as const;

    const row1Y = 212;
    const row1PlinthY = 258;
    const row1LabelY = 282;
    for (let i = 0; i < row1Labels.length; i++) {
      const px = 96 + i * 128;
      this.stage.drawRect(px, row1PlinthY, 104, 14, 0x111a34, { radius: 5, mat: 'lit' });
      this.stage.drawRect(px, row1PlinthY + 6, 92, 3, 0x38bdf8, { radius: 2, alpha: 0.8, glow: 0.65 });
      this.stage.text.drawWorldText(px, row1LabelY, row1Labels[i]!, {
        size: 11,
        weight: '700',
        color: '#bae6fd',
        outlineColor: '#02040a',
        outlineWidth: 3,
        align: 'center',
      });
    }

    // Actors raised cleanly above horizontal plinth strips, facing -0.35, ZERO combat HP bars!
    drawHero(this.stage, 96, row1Y, -0.35, time * 2.4, 0, 0, 0, false, time, true);
    drawSanctuaryCore(this.stage, 224, row1Y, 1, time * 2.4, 0, time, false);
    drawEnemy(this.stage, 'wisp', 352, row1Y, -0.35, time * 6, 0, 0, 1, false, time);
    drawEnemy(this.stage, 'sentinel', 480, row1Y, -0.35, time * 4, 0, 0, 1, false, time);
    drawEnemy(this.stage, 'brute', 608, row1Y, -0.35, time * 3.5, 0, 0, 1, false, time);
    drawEnemy(this.stage, 'warden', 736, row1Y - 4, -0.35, time * 4, 0, 0, 1, false, time);
    drawPickup(this.stage, 'shard', 846, row1Y + 2, time);
    drawPickup(this.stage, 'mend', 882, row1Y + 2, time + 1.1);

    // Row 2: 8 Dedicated OpenVFX Showcase Pedestals
    const row2Labels = [
      'MUZZLE FLASH',
      'BLADE SLASH',
      'DASH TRAIL',
      'TELEGRAPH RING',
      'BLAST & SPARK',
      'LIGHTNING',
      'AEGIS & MEND',
      'SPAWN PORTAL',
    ] as const;

    const row2Y = 426;
    const row2PlinthY = 486;
    const row2LabelY = 510;
    const vfxPedestals: GalleryVfxPedestal[] = [];
    for (let i = 0; i < row2Labels.length; i++) {
      const px = 78 + i * 114.8;
      vfxPedestals.push({ label: row2Labels[i]!, x: px, y: row2Y });
      this.stage.drawRect(px, row2PlinthY, 94, 14, 0x131936, { radius: 5, mat: 'lit' });
      this.stage.drawRect(px, row2PlinthY + 6, 82, 3, 0xa855f7, { radius: 2, alpha: 0.78, glow: 0.65 });
      this.stage.text.drawWorldText(px, row2LabelY, row2Labels[i]!, {
        size: 10.5,
        weight: '700',
        color: '#e9d5ff',
        outlineColor: '#02040a',
        outlineWidth: 3,
        align: 'center',
      });
    }

    // Layer 5: Foreground studio motes & Live OpenVFX Showcase
    this.stage.markLayer();
    for (let i = 0; i < 6; i++) {
      const mx = 110 + i * 148;
      const my = 326 + Math.sin(time * 1.5 + i) * 6;
      this.stage.drawCircle(mx, my, 2.2, 0x38bdf8, { alpha: 0.25, glow: 0.6 });
    }
    renderGalleryVfxPedestals(this.stage, vfxPedestals, time);
    this.stage.vfx.draw();
  }

  dispose(): void {
    this.vfx.reset();
    this.stage.dispose();
  }
}
