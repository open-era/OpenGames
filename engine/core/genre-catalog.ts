/**
 * Comprehensive Universal Genre, Play Style, Camera, and Viewport Catalog.
 * Covers 100 game genres, 40 play styles, 32 camera perspectives, and 3 viewport orientations.
 * Pure TypeScript data — zero DOM or renderer dependencies.
 */

import type { ArtStyleId } from './art-recipes.ts';
import type { ActiveDevice, GameRenderMode, GenreProfile, MusicMoodId } from './types.ts';

export const GENRE_IDS = [
  'action-survivor',
  'shmup-bullet-hell',
  'brawler-beatemup',
  'platformer-metroidvania',
  'endless-runner',
  'puzzle-match-logic',
  'word-trivia',
  'card-deckbuilder',
  'board-tabletop',
  'tower-defense',
  'tactical-srpg',
  'rts-4x',
  'physics-contraption',
  'city-base-builder',
  'tycoon-idle',
  'topdown-rpg-roguelike',
  'visual-novel-narrative',
  'racing-driving',
  'flight-space-sim',
  'fps-tps-shooter',
  'rhythm-music',
  'sports-arcade',
  'sandbox-creative',
  'horror-stealth',
  'fighting-duel',
  'auto-battler',
  'survival-crafting',
  'mystery-detective',
  'arcade-pinball-breaker',
  'factory-automation',
  'farming-life-sim',
  'cooking-time-mgmt',
  'creature-collector',
  'escape-room-adventure',
  'dungeon-crawler-fp',
  'rail-shooter',
  'action-rpg-soulslike',
  'mech-vehicular-combat',
  'party-minigame',
  'fishing-foraging-cozy',
  'casino-dice-roguelike',
  'turn-based-jrpg',
  'artillery-trajectory',
  'sokoban-push-puzzle',
  'falling-block-arcade',
  'nonogram-logic',
  'mahjong-tile-match',
  'golf-precision',
  'typing-combat',
  'shopkeeper-merchant',
  'colony-management',
  'naval-maritime-combat',
  'skate-trick-arcade',
  'hidden-object-seek',
  'heist-caper-tactics',
  'deck-tactics-grid',
  'rhythm-runner',
  'physics-bridge-builder',
  'submarine-sonar-sim',
  'taxi-delivery-arcade',
  'music-sandbox-sequencer',
  'monster-ranch-breeder',
  'archeology-excavation',
  'sports-management-gm',
  'courtroom-debate-mystery',
  'hacking-netrunner-sim',
  'train-railroad-tycoon',
  'parkour-firstperson',
  'alchemy-potion-craft',
  'tower-climb-roguelike',
  'space-trading-freelancer',
  'mining-drill-dig',
  'gravity-flip-platformer',
  'time-loop-puzzle',
  'merge-evolution-puzzle',
  'pipe-circuit-routing',
  'delivery-courier-3d',
  'air-traffic-control',
  'photography-safari',
  'language-cipher-decode',
  'pet-tamagotchi-care',
  'gladiator-arena-mgmt',
  'mech-garage-customizer',
  'laser-mirror-optics',
  'ice-sliding-puzzle',
  'balloon-physics-float',
  'crowd-swarm-commander',
  'pinball-roguelike',
  'survivors-bullet-heaven-3d',
  'rhythm-tactics-dungeon',
  'deck-city-builder',
  'ferry-boat-harbor-sim',
  'hospital-clinic-tycoon',
  'detective-forensics-lab',
  'music-dj-turntable',
  'domino-chain-physics',
  'origami-fold-puzzle',
  'archery-wind-range',
  'mech-tactical-squad',
  'custom',
] as const;

export type GenreId = (typeof GENRE_IDS)[number];

export const PLAY_STYLE_IDS = [
  'realtime-action',
  'precision-platformer',
  'twin-stick-aim',
  'pointer-tactile',
  'drag-and-drop',
  'turn-based',
  'realtime-with-pause',
  'first-person-look',
  'vehicle-steering',
  'rhythm-timing',
  'idle-incremental',
  'narrative-choice',
  'physics-sandbox',
  'one-button-timing',
  'grid-step-turn',
  'reticle-rail',
  'fighting-command',
  'typing-text',
  'draw-sketch-path',
  'swipe-flick-gesture',
  'command-queue-program',
  'stealth-line-of-sight',
  'physics-slingshot',
  'rhythm-lane-tap',
  'sonar-instrument-panel',
  'deck-grid-placement',
  'grapple-momentum',
  'alchemy-mixing-drag',
  'dialogue-cross-examine',
  'gravity-invert-switch',
  'camera-viewfinder-snap',
  'tile-rotate-connect',
  'merge-drag-stack',
  'swarm-rally-beacon',
  'airspace-vector-draw',
  'beat-grid-step',
  'origami-crease-fold',
  'turntable-scratch-cue',
  'bow-draw-wind-aim',
  'custom',
] as const;

export type PlayStyleId = (typeof PLAY_STYLE_IDS)[number];

export const CAMERA_STYLE_IDS = [
  'top-down',
  'side-view',
  'isometric',
  '2.5d-oblique',
  'third-person-chase',
  'first-person',
  'orbital-3d',
  'fixed-board',
  'vertical-scroll',
  'first-person-grid',
  'third-person-orbit',
  'rail-spline',
  'horizontal-scroll',
  'split-screen-dual',
  'fixed-cinematic-angles',
  'top-down-rotating',
  'side-parallax-zoom',
  'tabletop-tilted-3d',
  'cockpit-dashboard',
  'cutaway-cross-section',
  'diorama-zoom-pan',
  'split-panel-comic',
  'orbital-planet-surface',
  'viewfinder-lens-zoom',
  'subterranean-dig-follow',
  'radar-scope-ortho',
  'over-the-shoulder-3d',
  'isometric-rotatable-4dir',
  'first-person-cockpit-3d',
  'macro-tabletop-closeup',
  'multi-lane-perspective',
  'custom',
] as const;

export type CameraStyleId = (typeof CAMERA_STYLE_IDS)[number];

export const VIEWPORT_ORIENTATIONS = ['landscape', 'portrait', 'any'] as const;
export type ViewportOrientation = (typeof VIEWPORT_ORIENTATIONS)[number];
export type TouchLayoutKind = 'stick-buttons' | 'dual-stick' | 'tap-only' | 'none';

export interface PlayStyleRecipe {
  readonly id: PlayStyleId;
  readonly label: string;
  readonly inputs: readonly ActiveDevice[];
  readonly touchLayout: TouchLayoutKind;
  readonly pointerLock: boolean;
  readonly pointerFirst: boolean;
  readonly pauseFriendly: boolean;
  readonly defaultTickRate: 60 | 120;
  readonly extraPrimitives: readonly string[];
}

export interface CameraStyleRecipe {
  readonly id: CameraStyleId;
  readonly label: string;
  readonly requires3D: boolean;
  readonly preferPortrait: boolean;
  readonly worldPlane: 'xy' | 'xz';
  readonly recommendedModes: readonly GameRenderMode[];
}

export interface GenreRecipe {
  readonly id: GenreId;
  readonly label: string;
  readonly genreProfile: GenreProfile;
  readonly defaultPlayStyle: PlayStyleId;
  readonly defaultCamera: CameraStyleId;
  readonly defaultMode: GameRenderMode;
  readonly defaultArtStyle: ArtStyleId;
  readonly defaultMusicMood: MusicMoodId;
  readonly defaultOrientation: ViewportOrientation;
  readonly minFocalPx: 36 | 48 | 64;
  readonly minDepthLayers: 3 | 5;
  readonly trackPlayerStuck: boolean;
  readonly playbook: string;
  readonly enginePrimitives: readonly string[];
}

export const PLAY_STYLE_RECIPES: Readonly<Record<PlayStyleId, PlayStyleRecipe>> = {
  'realtime-action': {
    id: 'realtime-action', label: 'Real-Time Action', inputs: ['keyboard', 'mouse', 'gamepad', 'touch'],
    touchLayout: 'stick-buttons', pointerLock: false, pointerFirst: false, pauseFriendly: false, defaultTickRate: 60,
    extraPrimitives: ['createFsm', 'createJuice'],
  },
  'precision-platformer': {
    id: 'precision-platformer', label: 'Precision Platformer', inputs: ['keyboard', 'gamepad', 'touch'],
    touchLayout: 'stick-buttons', pointerLock: false, pointerFirst: false, pauseFriendly: false, defaultTickRate: 60,
    extraPrimitives: ['CharacterMover2D', 'createJuice'],
  },
  'twin-stick-aim': {
    id: 'twin-stick-aim', label: 'Twin-Stick Aim', inputs: ['keyboard', 'mouse', 'gamepad', 'touch'],
    touchLayout: 'dual-stick', pointerLock: false, pointerFirst: false, pauseFriendly: false, defaultTickRate: 60,
    extraPrimitives: ['SpatialHash2D', 'Pool'],
  },
  'pointer-tactile': {
    id: 'pointer-tactile', label: 'Pointer / Tap Tactile', inputs: ['mouse', 'touch', 'keyboard'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: true, defaultTickRate: 60,
    extraPrimitives: ['createJuice'],
  },
  'drag-and-drop': {
    id: 'drag-and-drop', label: 'Drag & Drop', inputs: ['mouse', 'touch', 'keyboard'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: true, defaultTickRate: 60,
    extraPrimitives: ['createJuice'],
  },
  'turn-based': {
    id: 'turn-based', label: 'Turn-Based', inputs: ['mouse', 'touch', 'keyboard'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: true, defaultTickRate: 60,
    extraPrimitives: ['createTurnQueue'],
  },
  'realtime-with-pause': {
    id: 'realtime-with-pause', label: 'Real-Time With Pause', inputs: ['mouse', 'keyboard', 'touch'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: true, defaultTickRate: 60,
    extraPrimitives: ['createRegistry'],
  },
  'first-person-look': {
    id: 'first-person-look', label: 'First-Person Look', inputs: ['keyboard', 'mouse', 'gamepad'],
    touchLayout: 'dual-stick', pointerLock: true, pointerFirst: false, pauseFriendly: false, defaultTickRate: 60,
    extraPrimitives: ['raycastAABB3D'],
  },
  'vehicle-steering': {
    id: 'vehicle-steering', label: 'Vehicle / Flight Steering', inputs: ['keyboard', 'gamepad', 'touch'],
    touchLayout: 'stick-buttons', pointerLock: false, pointerFirst: false, pauseFriendly: false, defaultTickRate: 60,
    extraPrimitives: ['defineEffect'],
  },
  'rhythm-timing': {
    id: 'rhythm-timing', label: 'Rhythm Timing', inputs: ['keyboard', 'mouse', 'touch', 'gamepad'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: false, pauseFriendly: false, defaultTickRate: 120,
    extraPrimitives: ['createAudioDirector'],
  },
  'idle-incremental': {
    id: 'idle-incremental', label: 'Idle / Incremental', inputs: ['mouse', 'touch', 'keyboard'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: true, defaultTickRate: 60,
    extraPrimitives: ['createSaveStore'],
  },
  'narrative-choice': {
    id: 'narrative-choice', label: 'Narrative Choice', inputs: ['mouse', 'touch', 'keyboard'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: true, defaultTickRate: 60,
    extraPrimitives: ['createFsm', 'createSaveStore'],
  },
  'physics-sandbox': {
    id: 'physics-sandbox', label: 'Physics Sandbox', inputs: ['mouse', 'touch', 'keyboard'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: true, defaultTickRate: 60,
    extraPrimitives: ['SpatialHash2D'],
  },
  'one-button-timing': {
    id: 'one-button-timing', label: 'One-Button Timing', inputs: ['keyboard', 'mouse', 'touch', 'gamepad'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: false, pauseFriendly: false, defaultTickRate: 60,
    extraPrimitives: ['createJuice', 'createFsm'],
  },
  'grid-step-turn': {
    id: 'grid-step-turn', label: 'Grid-Step Turn Crawler', inputs: ['keyboard', 'gamepad', 'mouse', 'touch'],
    touchLayout: 'stick-buttons', pointerLock: false, pointerFirst: false, pauseFriendly: true, defaultTickRate: 60,
    extraPrimitives: ['findPathGrid', 'createTurnQueue'],
  },
  'reticle-rail': {
    id: 'reticle-rail', label: 'On-Rails Reticle Aim', inputs: ['mouse', 'touch', 'gamepad', 'keyboard'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: false, defaultTickRate: 60,
    extraPrimitives: ['Pool', 'createJuice'],
  },
  'fighting-command': {
    id: 'fighting-command', label: 'Command Fighter Inputs', inputs: ['keyboard', 'gamepad', 'touch'],
    touchLayout: 'stick-buttons', pointerLock: false, pointerFirst: false, pauseFriendly: false, defaultTickRate: 60,
    extraPrimitives: ['createFsm', 'createJuice'],
  },
  'typing-text': {
    id: 'typing-text', label: 'Typing & Text Parser', inputs: ['keyboard', 'touch'],
    touchLayout: 'none', pointerLock: false, pointerFirst: false, pauseFriendly: true, defaultTickRate: 60,
    extraPrimitives: ['createRegistry', 'createSaveStore'],
  },
  'draw-sketch-path': {
    id: 'draw-sketch-path', label: 'Draw & Sketch Path', inputs: ['mouse', 'touch', 'keyboard'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: true, defaultTickRate: 60,
    extraPrimitives: ['createStageCanvas2D', 'createHistoryStack'],
  },
  'swipe-flick-gesture': {
    id: 'swipe-flick-gesture', label: 'Swipe & Flick Gesture', inputs: ['touch', 'mouse', 'keyboard'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: false, defaultTickRate: 60,
    extraPrimitives: ['createActionBuffer', 'createJuice'],
  },
  'command-queue-program': {
    id: 'command-queue-program', label: 'Command Queue / Program', inputs: ['mouse', 'keyboard', 'touch'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: true, defaultTickRate: 60,
    extraPrimitives: ['createHistoryStack', 'createTurnQueue'],
  },
  'stealth-line-of-sight': {
    id: 'stealth-line-of-sight', label: 'Stealth Line-of-Sight', inputs: ['keyboard', 'mouse', 'gamepad', 'touch'],
    touchLayout: 'stick-buttons', pointerLock: false, pointerFirst: false, pauseFriendly: true, defaultTickRate: 60,
    extraPrimitives: ['findPathGrid', 'createFsm'],
  },
  'physics-slingshot': {
    id: 'physics-slingshot', label: 'Physics Aim & Slingshot', inputs: ['mouse', 'touch', 'keyboard'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: true, defaultTickRate: 60,
    extraPrimitives: ['overlapCircle2D', 'createJuice'],
  },
  'rhythm-lane-tap': {
    id: 'rhythm-lane-tap', label: 'Rhythm Lane Tap', inputs: ['keyboard', 'touch', 'mouse', 'gamepad'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: false, pauseFriendly: false, defaultTickRate: 120,
    extraPrimitives: ['createAudioDirector', 'createActionBuffer'],
  },
  'sonar-instrument-panel': {
    id: 'sonar-instrument-panel', label: 'Sonar Instrument Panel', inputs: ['mouse', 'touch', 'keyboard'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: true, defaultTickRate: 60,
    extraPrimitives: ['createFsm', 'createAudioDirector'],
  },
  'deck-grid-placement': {
    id: 'deck-grid-placement', label: 'Deck Grid Placement', inputs: ['mouse', 'touch', 'keyboard'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: true, defaultTickRate: 60,
    extraPrimitives: ['createDeck', 'createTurnQueue'],
  },
  'grapple-momentum': {
    id: 'grapple-momentum', label: 'Grapple & Momentum', inputs: ['keyboard', 'mouse', 'gamepad', 'touch'],
    touchLayout: 'stick-buttons', pointerLock: false, pointerFirst: false, pauseFriendly: false, defaultTickRate: 60,
    extraPrimitives: ['CharacterMover2D', 'springStep'],
  },
  'alchemy-mixing-drag': {
    id: 'alchemy-mixing-drag', label: 'Alchemy Mixing Drag', inputs: ['mouse', 'touch', 'keyboard'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: true, defaultTickRate: 60,
    extraPrimitives: ['createInventory', 'createJuice'],
  },
  'dialogue-cross-examine': {
    id: 'dialogue-cross-examine', label: 'Dialogue Cross-Examine', inputs: ['mouse', 'touch', 'keyboard'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: true, defaultTickRate: 60,
    extraPrimitives: ['createDialogueRunner', 'createHistoryStack'],
  },
  'gravity-invert-switch': {
    id: 'gravity-invert-switch', label: 'Gravity Invert Switch', inputs: ['keyboard', 'gamepad', 'touch'],
    touchLayout: 'stick-buttons', pointerLock: false, pointerFirst: false, pauseFriendly: false, defaultTickRate: 60,
    extraPrimitives: ['CharacterMover2D', 'createActionBuffer'],
  },
  'camera-viewfinder-snap': {
    id: 'camera-viewfinder-snap', label: 'Camera Viewfinder Snap', inputs: ['mouse', 'touch', 'keyboard', 'gamepad'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: false, defaultTickRate: 60,
    extraPrimitives: ['createRegistry', 'createJuice'],
  },
  'tile-rotate-connect': {
    id: 'tile-rotate-connect', label: 'Tile Rotate & Connect', inputs: ['mouse', 'touch', 'keyboard'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: true, defaultTickRate: 60,
    extraPrimitives: ['createHistoryStack', 'findPathGrid'],
  },
  'merge-drag-stack': {
    id: 'merge-drag-stack', label: 'Merge Drag & Stack', inputs: ['mouse', 'touch', 'keyboard'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: true, defaultTickRate: 60,
    extraPrimitives: ['createHistoryStack', 'createJuice'],
  },
  'swarm-rally-beacon': {
    id: 'swarm-rally-beacon', label: 'Swarm Rally Beacon', inputs: ['mouse', 'touch', 'keyboard', 'gamepad'],
    touchLayout: 'stick-buttons', pointerLock: false, pointerFirst: true, pauseFriendly: false, defaultTickRate: 60,
    extraPrimitives: ['SpatialHash2D', 'flocking2D'],
  },
  'airspace-vector-draw': {
    id: 'airspace-vector-draw', label: 'Airspace Vector Draw', inputs: ['mouse', 'touch', 'keyboard'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: true, defaultTickRate: 60,
    extraPrimitives: ['SpatialHash2D', 'createFsm'],
  },
  'beat-grid-step': {
    id: 'beat-grid-step', label: 'Beat-Grid Step', inputs: ['keyboard', 'gamepad', 'mouse', 'touch'],
    touchLayout: 'stick-buttons', pointerLock: false, pointerFirst: false, pauseFriendly: false, defaultTickRate: 120,
    extraPrimitives: ['createAudioDirector', 'createActionBuffer'],
  },
  'origami-crease-fold': {
    id: 'origami-crease-fold', label: 'Origami Crease & Fold', inputs: ['mouse', 'touch', 'keyboard'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: true, defaultTickRate: 60,
    extraPrimitives: ['createHistoryStack', 'createJuice'],
  },
  'turntable-scratch-cue': {
    id: 'turntable-scratch-cue', label: 'Turntable Scratch & Cue', inputs: ['mouse', 'touch', 'keyboard', 'gamepad'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: false, defaultTickRate: 120,
    extraPrimitives: ['createAudioDirector', 'createScoreTracker'],
  },
  'bow-draw-wind-aim': {
    id: 'bow-draw-wind-aim', label: 'Bow Draw & Wind Aim', inputs: ['mouse', 'touch', 'keyboard', 'gamepad'],
    touchLayout: 'tap-only', pointerLock: false, pointerFirst: true, pauseFriendly: false, defaultTickRate: 60,
    extraPrimitives: ['createJuice', 'createActionBuffer'],
  },
  custom: {
    id: 'custom', label: 'Custom Play Style', inputs: ['keyboard', 'mouse', 'gamepad', 'touch'],
    touchLayout: 'stick-buttons', pointerLock: false, pointerFirst: false, pauseFriendly: false, defaultTickRate: 60,
    extraPrimitives: ['defineGame'],
  },
};

export const CAMERA_STYLE_RECIPES: Readonly<Record<CameraStyleId, CameraStyleRecipe>> = {
  'top-down': { id: 'top-down', label: 'Top-Down', requires3D: false, preferPortrait: false, worldPlane: 'xy', recommendedModes: ['2d', 'canvas2d', '3d'] },
  'side-view': { id: 'side-view', label: 'Side-View', requires3D: false, preferPortrait: false, worldPlane: 'xy', recommendedModes: ['2d', 'canvas2d', '3d'] },
  isometric: { id: 'isometric', label: 'Isometric', requires3D: false, preferPortrait: false, worldPlane: 'xz', recommendedModes: ['3d', '2d', 'canvas2d'] },
  '2.5d-oblique': { id: '2.5d-oblique', label: '2.5D Oblique', requires3D: false, preferPortrait: false, worldPlane: 'xy', recommendedModes: ['2d', 'canvas2d', '3d'] },
  'third-person-chase': { id: 'third-person-chase', label: 'Third-Person Chase', requires3D: true, preferPortrait: false, worldPlane: 'xz', recommendedModes: ['3d'] },
  'first-person': { id: 'first-person', label: 'First-Person', requires3D: true, preferPortrait: false, worldPlane: 'xz', recommendedModes: ['3d'] },
  'orbital-3d': { id: 'orbital-3d', label: 'Orbital 3D', requires3D: true, preferPortrait: false, worldPlane: 'xz', recommendedModes: ['3d'] },
  'fixed-board': { id: 'fixed-board', label: 'Fixed Board / Tabletop', requires3D: false, preferPortrait: false, worldPlane: 'xy', recommendedModes: ['canvas2d', '2d', '3d'] },
  'vertical-scroll': { id: 'vertical-scroll', label: 'Vertical Scroll', requires3D: false, preferPortrait: true, worldPlane: 'xy', recommendedModes: ['2d', 'canvas2d', '3d'] },
  'first-person-grid': { id: 'first-person-grid', label: 'First-Person Grid Step', requires3D: true, preferPortrait: false, worldPlane: 'xz', recommendedModes: ['3d', 'canvas2d', '2d'] },
  'third-person-orbit': { id: 'third-person-orbit', label: 'Third-Person Orbit', requires3D: true, preferPortrait: false, worldPlane: 'xz', recommendedModes: ['3d'] },
  'rail-spline': { id: 'rail-spline', label: 'On-Rails Spline Camera', requires3D: true, preferPortrait: false, worldPlane: 'xz', recommendedModes: ['3d', '2d'] },
  'horizontal-scroll': { id: 'horizontal-scroll', label: 'Horizontal Scroll', requires3D: false, preferPortrait: false, worldPlane: 'xy', recommendedModes: ['2d', 'canvas2d', '3d'] },
  'split-screen-dual': { id: 'split-screen-dual', label: 'Split-Screen Dual Viewport', requires3D: false, preferPortrait: false, worldPlane: 'xy', recommendedModes: ['2d', '3d', 'canvas2d'] },
  'fixed-cinematic-angles': { id: 'fixed-cinematic-angles', label: 'Fixed Cinematic Angles', requires3D: true, preferPortrait: false, worldPlane: 'xz', recommendedModes: ['3d', '2d'] },
  'top-down-rotating': { id: 'top-down-rotating', label: 'Top-Down Rotating Heading', requires3D: false, preferPortrait: false, worldPlane: 'xy', recommendedModes: ['2d', 'canvas2d', '3d'] },
  'side-parallax-zoom': { id: 'side-parallax-zoom', label: 'Side Dynamic Parallax Zoom', requires3D: false, preferPortrait: false, worldPlane: 'xy', recommendedModes: ['2d', 'canvas2d', '3d'] },
  'tabletop-tilted-3d': { id: 'tabletop-tilted-3d', label: 'Tabletop Tilted Diorama', requires3D: false, preferPortrait: false, worldPlane: 'xz', recommendedModes: ['canvas2d', '3d', '2d'] },
  'cockpit-dashboard': { id: 'cockpit-dashboard', label: 'Cockpit & Instrument Dashboard', requires3D: false, preferPortrait: false, worldPlane: 'xz', recommendedModes: ['3d', 'canvas2d', '2d'] },
  'cutaway-cross-section': { id: 'cutaway-cross-section', label: 'Cutaway Cross-Section', requires3D: false, preferPortrait: false, worldPlane: 'xy', recommendedModes: ['2d', 'canvas2d', '3d'] },
  'diorama-zoom-pan': { id: 'diorama-zoom-pan', label: 'Diorama Zoom & Pan', requires3D: false, preferPortrait: false, worldPlane: 'xz', recommendedModes: ['3d', '2d', 'canvas2d'] },
  'split-panel-comic': { id: 'split-panel-comic', label: 'Split-Panel Comic Framing', requires3D: false, preferPortrait: false, worldPlane: 'xy', recommendedModes: ['canvas2d', '2d'] },
  'orbital-planet-surface': { id: 'orbital-planet-surface', label: 'Orbital Planet Surface', requires3D: true, preferPortrait: false, worldPlane: 'xz', recommendedModes: ['3d'] },
  'viewfinder-lens-zoom': { id: 'viewfinder-lens-zoom', label: 'Viewfinder Lens Zoom', requires3D: false, preferPortrait: false, worldPlane: 'xy', recommendedModes: ['2d', '3d', 'canvas2d'] },
  'subterranean-dig-follow': { id: 'subterranean-dig-follow', label: 'Subterranean Dig Follow', requires3D: false, preferPortrait: false, worldPlane: 'xy', recommendedModes: ['2d', 'canvas2d'] },
  'radar-scope-ortho': { id: 'radar-scope-ortho', label: 'Radar Scope Ortho', requires3D: false, preferPortrait: false, worldPlane: 'xy', recommendedModes: ['canvas2d', '2d'] },
  'over-the-shoulder-3d': { id: 'over-the-shoulder-3d', label: 'Over-The-Shoulder 3D', requires3D: true, preferPortrait: false, worldPlane: 'xz', recommendedModes: ['3d'] },
  'isometric-rotatable-4dir': { id: 'isometric-rotatable-4dir', label: 'Isometric Rotatable 4-Dir', requires3D: false, preferPortrait: false, worldPlane: 'xz', recommendedModes: ['3d', '2d', 'canvas2d'] },
  'first-person-cockpit-3d': { id: 'first-person-cockpit-3d', label: 'First-Person 3D Cockpit', requires3D: true, preferPortrait: false, worldPlane: 'xz', recommendedModes: ['3d'] },
  'macro-tabletop-closeup': { id: 'macro-tabletop-closeup', label: 'Macro Tabletop Close-Up', requires3D: false, preferPortrait: false, worldPlane: 'xy', recommendedModes: ['canvas2d', '2d', '3d'] },
  'multi-lane-perspective': { id: 'multi-lane-perspective', label: 'Multi-Lane Perspective', requires3D: false, preferPortrait: false, worldPlane: 'xy', recommendedModes: ['2d', 'canvas2d', '3d'] },
  custom: { id: 'custom', label: 'Custom Camera', requires3D: false, preferPortrait: false, worldPlane: 'xy', recommendedModes: ['canvas2d', '2d', '3d', 'custom'] },
};

type GRow = readonly [
  string, GenreProfile, PlayStyleId, CameraStyleId, GameRenderMode, ArtStyleId,
  MusicMoodId, ViewportOrientation, 36 | 48 | 64, 3 | 5, boolean, string, readonly string[],
];

const RAW_GENRES: Readonly<Record<GenreId, GRow>> = {
  'action-survivor': ['Action Survivor', 'avatar-action', 'twin-stick-aim', 'top-down', '2d', 'neon-cyber', 'arcade-drive', 'landscape', 48, 5, true, 'docs/genres/action-shooter.md', ['SpatialHash2D', 'Pool', 'createJuice', 'createRegistry']],
  'shmup-bullet-hell': ['Bullet-Hell Shmup', 'avatar-action', 'realtime-action', 'vertical-scroll', '2d', 'synthwave-vapor', 'synthwave-pulse', 'portrait', 48, 5, true, 'docs/genres/action-shooter.md', ['Pool', 'SpatialHash2D', 'createFsm', 'createJuice']],
  'brawler-beatemup': ['Arcade Brawler', 'avatar-action', 'realtime-action', '2.5d-oblique', '2d', 'ink-cel-manga', 'arcade-drive', 'landscape', 64, 5, true, 'docs/genres/brawler-fighting.md', ['createFsm', 'SpatialHash2D', 'createJuice', 'StageVfx']],
  'platformer-metroidvania': ['Platformer', 'platformer', 'precision-platformer', 'side-view', '2d', 'sunny-stylized', 'cozy-chiptune', 'landscape', 64, 5, true, 'docs/genres/platformer.md', ['CharacterMover2D', 'Tilemap2D', 'CameraRig2D', 'createSaveStore']],
  'endless-runner': ['Endless Runner', 'platformer', 'precision-platformer', 'side-view', '2d', 'sunny-stylized', 'arcade-drive', 'landscape', 64, 5, true, 'docs/genres/platformer.md', ['CharacterMover2D', 'Pool', 'createJuice', 'createRng']],
  'puzzle-match-logic': ['Logic Puzzle', 'pointer-puzzle', 'pointer-tactile', 'fixed-board', 'canvas2d', 'cozy-pastel', 'cozy-chiptune', 'any', 36, 3, false, 'docs/genres/puzzle-board.md', ['createStageCanvas2D', 'bakeProceduralSurface', 'createSaveStore', 'createJuice']],
  'word-trivia': ['Word & Trivia', 'pointer-puzzle', 'pointer-tactile', 'fixed-board', 'canvas2d', 'minimalist-bauhaus', 'cozy-chiptune', 'portrait', 36, 3, false, 'docs/genres/puzzle-board.md', ['createStageCanvas2D', 'createRegistry', 'createSaveStore', 'createRng']],
  'card-deckbuilder': ['Card Deckbuilder', 'pointer-puzzle', 'drag-and-drop', 'fixed-board', 'canvas2d', 'hand-painted-parchment', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/card-deckbuilder.md', ['createDeck', 'draftWeightedUnique', 'createTurnQueue', 'bakeProceduralSurface']],
  'board-tabletop': ['Tabletop Board', 'tactical-strategy', 'turn-based', 'fixed-board', 'canvas2d', 'tabletop-wood', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/puzzle-board.md', ['createTurnQueue', 'findPathGrid', 'findPathHex', 'bakeProceduralSurface']],
  'tower-defense': ['Tower Defense', 'tactical-strategy', 'realtime-with-pause', 'isometric', '3d', 'tactical-clean', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/tactics-td.md', ['findPathGrid', 'SpatialHash2D', 'createRegistry', 'Pool']],
  'tactical-srpg': ['Tactical SRPG', 'tactical-strategy', 'turn-based', 'isometric', '2d', 'isometric-diorama', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/tactics-td.md', ['findPathGrid', 'findPathHex', 'bfsReachable', 'createTurnQueue']],
  'rts-4x': ['Strategy / 4X', 'tactical-strategy', 'realtime-with-pause', 'isometric', '2d', 'tactical-clean', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/tactics-td.md', ['findPathGrid', 'findPathHex', 'createRegistry', 'SpatialHash2D']],
  'physics-contraption': ['Physics Builder', 'physics-builder', 'drag-and-drop', 'side-view', 'canvas2d', 'lowpoly-clay', 'cozy-chiptune', 'landscape', 36, 3, false, 'docs/genres/physics-sandbox.md', ['createStageCanvas2D', 'overlapCircle2D', 'overlapCircleAABB2D', 'createJuice']],
  'city-base-builder': ['City Builder', 'physics-builder', 'realtime-with-pause', 'isometric', '3d', 'isometric-diorama', 'cozy-chiptune', 'landscape', 36, 3, false, 'docs/genres/colony-management.md', ['findPathGrid', 'createRegistry', 'createSaveStore', 'createInstancedGlbBatch']],
  'tycoon-idle': ['Tycoon / Idle', 'physics-builder', 'idle-incremental', 'fixed-board', 'canvas2d', 'cozy-pastel', 'cozy-chiptune', 'landscape', 36, 3, false, 'docs/genres/tycoon-idle.md', ['createRegistry', 'createSaveStore', 'createStageCanvas2D', 'createJuice']],
  'topdown-rpg-roguelike': ['Top-Down RPG', 'narrative-rpg', 'realtime-action', '2.5d-oblique', '2d', 'pixel-16bit', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/narrative-rpg.md', ['findPathGrid', 'createFsm', 'createRegistry', 'createSaveStore']],
  'visual-novel-narrative': ['Narrative Adventure', 'narrative-rpg', 'narrative-choice', 'fixed-board', 'canvas2d', 'watercolor-storybook', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/narrative-rpg.md', ['createFsm', 'createSaveStore', 'createStageCanvas2D', 'bakeProceduralSurface']],
  'racing-driving': ['Arcade Racing', 'avatar-action', 'vehicle-steering', 'third-person-chase', '3d', 'synthwave-vapor', 'synthwave-pulse', 'landscape', 48, 5, true, 'docs/genres/racing-driving.md', ['createStage3D', 'loadNormalizedGlb', 'defineEffect', 'createJuice']],
  'flight-space-sim': ['Space Flight', 'avatar-action', 'vehicle-steering', 'third-person-chase', '3d', 'orbital-hdr', 'synthwave-pulse', 'landscape', 48, 5, true, 'docs/genres/3d-action-flight.md', ['createStage3D', 'loadNormalizedGlb', 'TacticalOverlay3D', 'defineEffect']],
  'fps-tps-shooter': ['3D Shooter', 'avatar-action', 'first-person-look', 'first-person', '3d', 'sci-fi-industrial', 'arcade-drive', 'landscape', 48, 5, true, 'docs/genres/3d-action-flight.md', ['createStage3D', 'loadNormalizedGlb', 'raycastAABB3D', 'StageVfx']],
  'rhythm-music': ['Rhythm Action', 'avatar-action', 'rhythm-timing', 'vertical-scroll', '2d', 'neon-cyber', 'synthwave-pulse', 'landscape', 48, 5, false, 'docs/genres/rhythm-music.md', ['createAudioDirector', 'createJuice', 'Pool', 'StageVfx']],
  'sports-arcade': ['Arcade Sports', 'avatar-action', 'realtime-action', 'top-down', '2d', 'sunny-stylized', 'arcade-drive', 'landscape', 48, 5, true, 'docs/genres/action-shooter.md', ['overlapCircle2D', 'overlapCircleAABB2D', 'createFsm', 'createJuice']],
  'sandbox-creative': ['Creative Sandbox', 'physics-builder', 'physics-sandbox', 'orbital-3d', '3d', 'voxel-blocky', 'cozy-chiptune', 'landscape', 36, 3, false, 'docs/genres/physics-sandbox.md', ['createStage3D', 'createInstancedGlbBatch', 'createSaveStore', 'createRegistry']],
  'horror-stealth': ['Stealth Horror', 'avatar-action', 'realtime-action', 'top-down', '2d', 'dark-gothic', 'tactical-ambient', 'landscape', 48, 5, true, 'docs/genres/stealth-horror.md', ['Tilemap2D', 'findPathGrid', 'createFsm', 'createJuice']],
  'fighting-duel': ['Fighting Duel', 'avatar-action', 'realtime-action', 'side-view', '2d', 'ink-cel-manga', 'arcade-drive', 'landscape', 64, 5, true, 'docs/genres/brawler-fighting.md', ['createFsm', 'createJuice', 'overlapAABB2D', 'StageVfx']],
  'auto-battler': ['Auto-Battler', 'tactical-strategy', 'drag-and-drop', 'isometric', '3d', 'tactical-clean', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/tactics-td.md', ['createRegistry', 'createTurnQueue', 'SpatialHash2D', 'createFsm']],
  'survival-crafting': ['Survival Crafting', 'avatar-action', 'realtime-action', 'top-down', '2d', 'pixel-16bit', 'tactical-ambient', 'landscape', 48, 5, true, 'docs/genres/survival-crafting.md', ['SpatialHash2D', 'createRegistry', 'createSaveStore', 'Tilemap2D']],
  'mystery-detective': ['Mystery Detective', 'narrative-rpg', 'narrative-choice', 'fixed-board', 'canvas2d', 'noir-monochrome', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/time-loop-deduction.md', ['createFsm', 'createSaveStore', 'createStageCanvas2D', 'bakeProceduralSurface']],
  'arcade-pinball-breaker': ['Pinball & Breaker', 'avatar-action', 'realtime-action', 'vertical-scroll', '2d', 'retro-crt', 'arcade-drive', 'portrait', 48, 5, false, 'docs/genres/arcade-pinball-breaker.md', ['overlapCircle2D', 'overlapCircleAABB2D', 'createJuice', 'StageVfx']],
  'factory-automation': ['Factory Automation', 'physics-builder', 'realtime-with-pause', 'isometric', '2d', 'blueprint-schematic', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/factory-automation.md', ['findPathGrid', 'createRegistry', 'createSaveStore', 'SpatialHash2D']],
  'farming-life-sim': ['Farming & Life Sim', 'narrative-rpg', 'realtime-action', '2.5d-oblique', '2d', 'botanical-herbarium', 'cozy-chiptune', 'landscape', 48, 5, false, 'docs/genres/farming-life-sim.md', ['Tilemap2D', 'createRegistry', 'createSaveStore', 'createFsm']],
  'cooking-time-mgmt': ['Cooking & Time Mgmt', 'pointer-puzzle', 'drag-and-drop', 'top-down', 'canvas2d', 'cozy-pastel', 'arcade-drive', 'landscape', 36, 3, false, 'docs/genres/cooking-time-mgmt.md', ['createStageCanvas2D', 'createFsm', 'createJuice', 'createRegistry']],
  'creature-collector': ['Creature Collector', 'narrative-rpg', 'turn-based', '2.5d-oblique', '2d', 'pixel-16bit', 'cozy-chiptune', 'landscape', 48, 5, false, 'docs/genres/creature-collector.md', ['createTurnQueue', 'createRegistry', 'createSaveStore', 'createFsm']],
  'escape-room-adventure': ['Escape Room Adventure', 'pointer-puzzle', 'pointer-tactile', 'fixed-board', 'canvas2d', 'hand-painted-parchment', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/puzzle-board.md', ['createStageCanvas2D', 'createFsm', 'createSaveStore', 'bakeProceduralSurface']],
  'dungeon-crawler-fp': ['First-Person Dungeon Crawler', 'narrative-rpg', 'grid-step-turn', 'first-person-grid', '3d', 'dark-gothic', 'tactical-ambient', 'landscape', 48, 5, false, 'docs/genres/dungeon-crawler-fp.md', ['createStage3D', 'findPathGrid', 'createTurnQueue', 'createSaveStore']],
  'rail-shooter': ['Rail Shooter', 'avatar-action', 'reticle-rail', 'rail-spline', '3d', 'orbital-hdr', 'arcade-drive', 'landscape', 48, 5, false, 'docs/genres/3d-action-flight.md', ['createStage3D', 'Pool', 'StageVfx', 'createJuice']],
  'action-rpg-soulslike': ['Action RPG / Soulslike', 'avatar-action', 'realtime-action', 'third-person-orbit', '3d', 'dark-gothic', 'tactical-ambient', 'landscape', 64, 5, true, 'docs/genres/brawler-fighting.md', ['createStage3D', 'createFsm', 'createJuice', 'createSaveStore']],
  'mech-vehicular-combat': ['Mech & Vehicular Combat', 'avatar-action', 'twin-stick-aim', 'third-person-chase', '3d', 'sci-fi-industrial', 'arcade-drive', 'landscape', 48, 5, true, 'docs/genres/3d-action-flight.md', ['createStage3D', 'loadNormalizedGlb', 'defineEffect', 'StageVfx']],
  'party-minigame': ['Party Minigame Collection', 'avatar-action', 'one-button-timing', 'fixed-board', '2d', 'sunny-stylized', 'arcade-drive', 'landscape', 48, 5, false, 'docs/genres/action-shooter.md', ['createFsm', 'createJuice', 'createRng', 'Pool']],
  'fishing-foraging-cozy': ['Cozy Fishing & Foraging', 'narrative-rpg', 'one-button-timing', 'side-view', 'canvas2d', 'watercolor-storybook', 'cozy-chiptune', 'landscape', 48, 3, false, 'docs/genres/fishing-foraging-cozy.md', ['createStageCanvas2D', 'createRegistry', 'createSaveStore', 'createJuice']],
  'casino-dice-roguelike': ['Casino & Dice Roguelike', 'pointer-puzzle', 'turn-based', 'fixed-board', 'canvas2d', 'art-deco-gilded', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/casino-dice-roguelike.md', ['createDeck', 'draftWeightedUnique', 'createRng', 'createJuice']],
  'turn-based-jrpg': ['Turn-Based JRPG', 'narrative-rpg', 'turn-based', 'side-view', '2d', 'pixel-16bit', 'tactical-ambient', 'landscape', 48, 5, false, 'docs/genres/narrative-rpg.md', ['createTurnQueue', 'createFsm', 'createRegistry', 'createSaveStore']],
  'artillery-trajectory': ['Artillery & Trajectory', 'tactical-strategy', 'turn-based', 'horizontal-scroll', 'canvas2d', 'lowpoly-clay', 'arcade-drive', 'landscape', 36, 3, false, 'docs/genres/physics-sandbox.md', ['createStageCanvas2D', 'overlapCircle2D', 'createTurnQueue', 'createJuice']],
  'sokoban-push-puzzle': ['Sokoban Push Puzzle', 'pointer-puzzle', 'grid-step-turn', 'fixed-board', 'canvas2d', 'isometric-pixel', 'cozy-chiptune', 'landscape', 36, 3, false, 'docs/genres/puzzle-board.md', ['createHistoryStack', 'createStageCanvas2D', 'createSaveStore', 'createJuice']],
  'falling-block-arcade': ['Falling Block Arcade', 'pointer-puzzle', 'realtime-action', 'vertical-scroll', 'canvas2d', 'retro-crt', 'arcade-drive', 'portrait', 36, 3, false, 'docs/genres/puzzle-board.md', ['createActionBuffer', 'createStageCanvas2D', 'createJuice', 'createRng']],
  'nonogram-logic': ['Nonogram Picross Logic', 'pointer-puzzle', 'pointer-tactile', 'fixed-board', 'canvas2d', 'risograph-duotone', 'cozy-chiptune', 'any', 36, 3, false, 'docs/genres/puzzle-board.md', ['createHistoryStack', 'createStageCanvas2D', 'createSaveStore', 'bakeProceduralSurface']],
  'mahjong-tile-match': ['Mahjong Tile Match', 'pointer-puzzle', 'pointer-tactile', 'tabletop-tilted-3d', 'canvas2d', 'tabletop-wood', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/puzzle-board.md', ['createHistoryStack', 'createRng', 'createStageCanvas2D', 'bakeProceduralSurface']],
  'golf-precision': ['Golf & Ball Precision', 'physics-builder', 'physics-slingshot', 'top-down', '2d', 'sunny-stylized', 'cozy-chiptune', 'landscape', 36, 3, false, 'docs/genres/sports-precision.md', ['overlapCircle2D', 'overlapCircleAABB2D', 'createJuice', 'CameraRig2D']],
  'typing-combat': ['Typing Combat Arcade', 'avatar-action', 'typing-text', 'side-view', '2d', 'vector-wireframe', 'arcade-drive', 'landscape', 48, 5, false, 'docs/genres/rhythm-music.md', ['createRegistry', 'createActionBuffer', 'createJuice', 'Pool']],
  'shopkeeper-merchant': ['Shopkeeper & Merchant Sim', 'narrative-rpg', 'pointer-tactile', 'fixed-board', 'canvas2d', 'gouache-storybook', 'cozy-chiptune', 'landscape', 36, 3, false, 'docs/genres/shopkeeper-merchant.md', ['createInventory', 'createDialogueRunner', 'createSaveStore', 'createStageCanvas2D']],
  'colony-management': ['Colony Management Sim', 'tactical-strategy', 'realtime-with-pause', 'isometric', '2d', 'isometric-diorama', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/colony-management.md', ['findPathGrid', 'createInventory', 'createRegistry', 'createSaveStore']],
  'naval-maritime-combat': ['Naval Maritime Combat', 'avatar-action', 'vehicle-steering', 'top-down-rotating', '2d', 'cel-oceanic', 'arcade-drive', 'landscape', 48, 5, true, 'docs/genres/submarine-naval-sim.md', ['SpatialHash2D', 'Pool', 'createJuice', 'StageVfx']],
  'skate-trick-arcade': ['Skate & Trick Arcade', 'platformer', 'precision-platformer', 'side-parallax-zoom', '2d', 'comic-halftone', 'arcade-drive', 'landscape', 64, 5, true, 'docs/genres/parkour-trick-movement.md', ['CharacterMover2D', 'createActionBuffer', 'createFsm', 'createJuice']],
  'hidden-object-seek': ['Hidden Object Seek', 'pointer-puzzle', 'pointer-tactile', 'fixed-board', 'canvas2d', 'paper-theater', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/puzzle-board.md', ['createStageCanvas2D', 'createRegistry', 'createSaveStore', 'bakeProceduralSurface']],
  'heist-caper-tactics': ['Heist Caper Tactics', 'tactical-strategy', 'stealth-line-of-sight', 'top-down', '2d', 'noir-monochrome', 'tactical-ambient', 'landscape', 48, 5, true, 'docs/genres/heist-caper-tactics.md', ['findPathGrid', 'createFsm', 'Tilemap2D', 'createJuice']],
  'deck-tactics-grid': ['Deck Tactics Grid', 'tactical-strategy', 'deck-grid-placement', 'isometric', '2d', 'isometric-diorama', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/card-deckbuilder.md', ['createDeck', 'findPathGrid', 'createTurnQueue', 'draftWeightedUnique']],
  'rhythm-runner': ['Rhythm Runner', 'platformer', 'rhythm-lane-tap', 'side-view', '2d', 'neon-cyber', 'synthwave-pulse', 'landscape', 64, 5, false, 'docs/genres/music-rhythm-sandbox.md', ['createAudioDirector', 'createActionBuffer', 'CharacterMover2D', 'createJuice']],
  'physics-bridge-builder': ['Physics Bridge Builder', 'physics-builder', 'drag-and-drop', 'side-view', 'canvas2d', 'blueprint-schematic', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/physics-sandbox.md', ['createStageCanvas2D', 'createHistoryStack', 'overlapCircle2D', 'createJuice']],
  'submarine-sonar-sim': ['Submarine Sonar Sim', 'tactical-strategy', 'sonar-instrument-panel', 'cockpit-dashboard', 'canvas2d', 'bioluminescent-abyss', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/submarine-naval-sim.md', ['createStageCanvas2D', 'createFsm', 'createAudioDirector', 'SpatialHash2D']],
  'taxi-delivery-arcade': ['Taxi & Delivery Arcade', 'avatar-action', 'vehicle-steering', 'top-down-rotating', '2d', 'comic-halftone', 'arcade-drive', 'landscape', 48, 5, true, 'docs/genres/racing-driving.md', ['SpatialHash2D', 'findPathGrid', 'createJuice', 'StageVfx']],
  'music-sandbox-sequencer': ['Music Sandbox Sequencer', 'pointer-puzzle', 'pointer-tactile', 'fixed-board', 'canvas2d', 'cassette-futurism', 'custom', 'landscape', 36, 3, false, 'docs/genres/music-rhythm-sandbox.md', ['createAudioDirector', 'createStageCanvas2D', 'createSaveStore', 'createJuice']],
  'monster-ranch-breeder': ['Monster Ranch Breeder', 'narrative-rpg', 'pointer-tactile', 'diorama-zoom-pan', '2d', 'gouache-storybook', 'cozy-chiptune', 'landscape', 48, 5, false, 'docs/genres/creature-collector.md', ['createRegistry', 'createSaveStore', 'createRng', 'createFsm']],
  'archeology-excavation': ['Archeology Excavation', 'pointer-puzzle', 'pointer-tactile', 'cutaway-cross-section', 'canvas2d', 'terracotta-fresco', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/mining-dig-excavation.md', ['createStageCanvas2D', 'createInventory', 'createSaveStore', 'bakeProceduralSurface']],
  'sports-management-gm': ['Sports Management GM', 'tactical-strategy', 'turn-based', 'fixed-board', 'canvas2d', 'tactical-clean', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/tycoon-idle.md', ['createRegistry', 'createSaveStore', 'createRng', 'createStageCanvas2D']],
  'courtroom-debate-mystery': ['Courtroom Debate Mystery', 'narrative-rpg', 'dialogue-cross-examine', 'split-panel-comic', 'canvas2d', 'ink-cel-manga', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/courtroom-narrative.md', ['createDialogueRunner', 'createHistoryStack', 'createSaveStore', 'createStageCanvas2D']],
  'hacking-netrunner-sim': ['Hacking & Netrunner Sim', 'pointer-puzzle', 'command-queue-program', 'fixed-board', 'canvas2d', 'amber-phosphor-crt', 'synthwave-pulse', 'landscape', 36, 3, false, 'docs/genres/alchemy-hacking-sim.md', ['createStageCanvas2D', 'findPathGrid', 'createHistoryStack', 'createFsm']],
  'train-railroad-tycoon': ['Train & Railroad Tycoon', 'physics-builder', 'realtime-with-pause', 'diorama-zoom-pan', '2d', 'tabletop-wood', 'cozy-chiptune', 'landscape', 36, 3, false, 'docs/genres/railroad-traffic-sim.md', ['findPathGrid', 'createRegistry', 'createSaveStore', 'createInventory']],
  'parkour-firstperson': ['First-Person Parkour', 'platformer', 'grapple-momentum', 'first-person', '3d', 'brutalist-concrete', 'arcade-drive', 'landscape', 48, 5, true, 'docs/genres/parkour-trick-movement.md', ['createStage3D', 'raycastAABB3D', 'createActionBuffer', 'createJuice']],
  'alchemy-potion-craft': ['Alchemy Potion Craft', 'pointer-puzzle', 'alchemy-mixing-drag', 'fixed-board', 'canvas2d', 'alchemy-manuscript', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/alchemy-hacking-sim.md', ['createInventory', 'createStageCanvas2D', 'createSaveStore', 'bakeProceduralSurface']],
  'tower-climb-roguelike': ['Tower Climb Roguelike', 'tactical-strategy', 'turn-based', 'vertical-scroll', 'canvas2d', 'tarot-occult', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/card-deckbuilder.md', ['createDeck', 'draftWeightedUnique', 'createTurnQueue', 'createSaveStore']],
  'space-trading-freelancer': ['Space Trading Freelancer', 'narrative-rpg', 'realtime-with-pause', 'orbital-planet-surface', '3d', 'orbital-hdr', 'tactical-ambient', 'landscape', 48, 5, false, 'docs/genres/space-trading-sim.md', ['createStage3D', 'createInventory', 'createRegistry', 'createSaveStore']],
  'mining-drill-dig': ['Mining & Drill Dig', 'avatar-action', 'realtime-action', 'subterranean-dig-follow', '2d', 'steampunk-blueprint', 'arcade-drive', 'landscape', 48, 5, true, 'docs/genres/mining-dig-excavation.md', ['Tilemap2D', 'createInventory', 'createSaveStore', 'createJuice']],
  'gravity-flip-platformer': ['Gravity-Flip Platformer', 'platformer', 'gravity-invert-switch', 'side-view', '2d', 'neon-synth-grid', 'synthwave-pulse', 'landscape', 64, 5, true, 'docs/genres/parkour-trick-movement.md', ['CharacterMover2D', 'createActionBuffer', 'Tilemap2D', 'createJuice']],
  'time-loop-puzzle': ['Time-Loop Deduction', 'pointer-puzzle', 'pointer-tactile', 'fixed-board', 'canvas2d', 'woodcut-grimoire', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/time-loop-deduction.md', ['createHistoryStack', 'createDialogueRunner', 'createSaveStore', 'createStageCanvas2D']],
  'merge-evolution-puzzle': ['Merge Evolution Puzzle', 'pointer-puzzle', 'merge-drag-stack', 'fixed-board', 'canvas2d', 'folk-paper-cutout', 'cozy-chiptune', 'any', 36, 3, false, 'docs/genres/puzzle-board.md', ['createStageCanvas2D', 'createHistoryStack', 'createRegistry', 'createJuice']],
  'pipe-circuit-routing': ['Pipe & Circuit Routing', 'pointer-puzzle', 'tile-rotate-connect', 'fixed-board', 'canvas2d', 'steampunk-blueprint', 'tactical-ambient', 'any', 36, 3, false, 'docs/genres/pipe-circuit-optics.md', ['createStageCanvas2D', 'findPathGrid', 'createHistoryStack', 'createJuice']],
  'delivery-courier-3d': ['3D Delivery Courier', 'avatar-action', 'vehicle-steering', 'over-the-shoulder-3d', '3d', 'vaporwave-mallsoft', 'arcade-drive', 'landscape', 48, 5, true, 'docs/genres/delivery-courier-3d.md', ['createStage3D', 'loadNormalizedGlb', 'defineEffect', 'createJuice']],
  'air-traffic-control': ['Air Traffic Control', 'tactical-strategy', 'airspace-vector-draw', 'radar-scope-ortho', 'canvas2d', 'blueprint-schematic', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/railroad-traffic-sim.md', ['createStageCanvas2D', 'SpatialHash2D', 'createFsm', 'createJuice']],
  'photography-safari': ['Photography Safari', 'narrative-rpg', 'camera-viewfinder-snap', 'viewfinder-lens-zoom', '2d', 'gouache-storybook', 'cozy-chiptune', 'landscape', 48, 5, false, 'docs/genres/photography-exploration.md', ['createRegistry', 'createSaveStore', 'CameraRig2D', 'createJuice']],
  'language-cipher-decode': ['Language Cipher Decode', 'pointer-puzzle', 'pointer-tactile', 'fixed-board', 'canvas2d', 'copperplate-etching', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/language-cipher-decode.md', ['createStageCanvas2D', 'createHistoryStack', 'createRegistry', 'createSaveStore']],
  'pet-tamagotchi-care': ['Virtual Pet Care', 'narrative-rpg', 'pointer-tactile', 'fixed-board', 'canvas2d', 'pastel-crayon-sketch', 'cozy-chiptune', 'portrait', 36, 3, false, 'docs/genres/pet-tamagotchi-care.md', ['createStageCanvas2D', 'createFsm', 'createSaveStore', 'createJuice']],
  'gladiator-arena-mgmt': ['Gladiator Arena Mgmt', 'tactical-strategy', 'realtime-with-pause', 'isometric', '2d', 'marble-neoclassical', 'arcade-drive', 'landscape', 48, 5, false, 'docs/genres/gladiator-arena-mgmt.md', ['createRegistry', 'createFsm', 'createSaveStore', 'SpatialHash2D']],
  'mech-garage-customizer': ['Mech Garage Customizer', 'physics-builder', 'drag-and-drop', 'orbital-3d', '3d', 'sci-fi-industrial', 'tactical-ambient', 'landscape', 48, 5, false, 'docs/genres/mech-garage-customizer.md', ['createStage3D', 'createInventory', 'createRegistry', 'createSaveStore']],
  'laser-mirror-optics': ['Laser Mirror Optics', 'pointer-puzzle', 'tile-rotate-connect', 'fixed-board', 'canvas2d', 'isometric-bauhaus', 'tactical-ambient', 'any', 36, 3, false, 'docs/genres/pipe-circuit-optics.md', ['createStageCanvas2D', 'createHistoryStack', 'createJuice', 'bakeProceduralSurface']],
  'ice-sliding-puzzle': ['Ice Sliding Puzzle', 'pointer-puzzle', 'grid-step-turn', 'fixed-board', 'canvas2d', 'frosted-glass', 'cozy-chiptune', 'any', 36, 3, false, 'docs/genres/puzzle-board.md', ['createStageCanvas2D', 'createHistoryStack', 'createSaveStore', 'createJuice']],
  'balloon-physics-float': ['Balloon Physics Float', 'physics-builder', 'one-button-timing', 'side-view', '2d', 'pastel-crayon-sketch', 'cozy-chiptune', 'landscape', 48, 5, false, 'docs/genres/physics-sandbox.md', ['overlapCircle2D', 'springStep', 'createJuice', 'StageVfx']],
  'crowd-swarm-commander': ['Crowd Swarm Commander', 'tactical-strategy', 'swarm-rally-beacon', 'top-down', '2d', 'cel-comic-noir', 'arcade-drive', 'landscape', 48, 5, false, 'docs/genres/crowd-swarm-commander.md', ['SpatialHash2D', 'flocking2D', 'createWaveDirector', 'createJuice']],
  'pinball-roguelike': ['Pinball Roguelike', 'avatar-action', 'realtime-action', 'vertical-scroll', '2d', 'mayan-jade-carving', 'arcade-drive', 'portrait', 48, 5, false, 'docs/genres/pinball-roguelike.md', ['resolveCircleCircleBounce2D', 'resolveCircleAABBBounce2D', 'createDeck', 'createJuice']],
  'survivors-bullet-heaven-3d': ['3D Bullet-Heaven Survivors', 'avatar-action', 'realtime-action', 'third-person-orbit', '3d', 'biopunk-chitin-glow', 'arcade-drive', 'landscape', 48, 5, true, 'docs/genres/survivors-bullet-heaven-3d.md', ['createStage3D', 'SpatialHash3D', 'createWaveDirector', 'StageVfx']],
  'rhythm-tactics-dungeon': ['Rhythm Tactics Dungeon', 'tactical-strategy', 'beat-grid-step', 'top-down', '2d', 'mayan-jade-carving', 'synthwave-pulse', 'landscape', 48, 5, false, 'docs/genres/rhythm-tactics-dungeon.md', ['createAudioDirector', 'findPathGrid', 'createActionBuffer', 'createJuice']],
  'deck-city-builder': ['Deck City Builder', 'tactical-strategy', 'deck-grid-placement', 'isometric-rotatable-4dir', '2d', 'isometric-paper-craft', 'cozy-chiptune', 'landscape', 36, 3, false, 'docs/genres/deck-city-builder.md', ['createDeck', 'draftWeightedUnique', 'findPathGrid', 'createSaveStore']],
  'ferry-boat-harbor-sim': ['Ferry Boat Harbor Sim', 'physics-builder', 'vehicle-steering', 'top-down-rotating', '2d', 'cartographic-atlas', 'cozy-chiptune', 'landscape', 48, 5, false, 'docs/genres/ferry-boat-harbor-sim.md', ['SpatialHash2D', 'createQuestTracker', 'createSaveStore', 'createJuice']],
  'hospital-clinic-tycoon': ['Hospital Clinic Tycoon', 'tactical-strategy', 'realtime-with-pause', 'isometric-rotatable-4dir', '2d', 'bauhaus-poster-bold', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/hospital-clinic-tycoon.md', ['findPathGrid', 'createRegistry', 'createFsm', 'createSaveStore']],
  'detective-forensics-lab': ['Detective Forensics Lab', 'narrative-rpg', 'pointer-tactile', 'macro-tabletop-closeup', 'canvas2d', 'noir-charcoal-sketch', 'tactical-ambient', 'landscape', 36, 3, false, 'docs/genres/detective-forensics-lab.md', ['createStageCanvas2D', 'createHistoryStack', 'createDialogueRunner', 'createSaveStore']],
  'music-dj-turntable': ['Music DJ Turntable', 'avatar-action', 'turntable-scratch-cue', 'multi-lane-perspective', '2d', 'neon-arcade-carpet', 'synthwave-pulse', 'landscape', 48, 5, false, 'docs/genres/music-dj-turntable.md', ['createAudioDirector', 'createScoreTracker', 'createActionBuffer', 'createJuice']],
  'domino-chain-physics': ['Domino Chain Physics', 'physics-builder', 'drag-and-drop', 'macro-tabletop-closeup', '2d', 'isometric-paper-craft', 'cozy-chiptune', 'landscape', 36, 3, false, 'docs/genres/domino-chain-physics.md', ['SpatialHash2D', 'resolveCircleCircleBounce2D', 'createHistoryStack', 'createJuice']],
  'origami-fold-puzzle': ['Origami Fold Puzzle', 'pointer-puzzle', 'origami-crease-fold', 'macro-tabletop-closeup', 'canvas2d', 'chinese-gongbi-silk', 'cozy-chiptune', 'any', 36, 3, false, 'docs/genres/origami-fold-puzzle.md', ['createStageCanvas2D', 'createHistoryStack', 'bakeProceduralSurface', 'createJuice']],
  'archery-wind-range': ['Archery Wind Range', 'avatar-action', 'bow-draw-wind-aim', 'side-parallax-zoom', '2d', 'greek-terracotta-vase', 'tactical-ambient', 'landscape', 48, 5, false, 'docs/genres/archery-wind-range.md', ['overlapCircle2D', 'createScoreTracker', 'createActionBuffer', 'createJuice']],
  'mech-tactical-squad': ['Mech Tactical Squad', 'tactical-strategy', 'turn-based', 'isometric-rotatable-4dir', '3d', 'cyber-hologram-ui', 'tactical-ambient', 'landscape', 48, 5, false, 'docs/genres/mech-tactical-squad.md', ['createStage3D', 'findPathHex', 'createTurnQueue', 'createStatusEffectManager']],
  custom: ['Custom Game', 'custom', 'custom', 'custom', 'canvas2d', 'custom', 'none', 'landscape', 36, 3, false, 'docs/API.md', ['defineGame', 'createRng', 'createJuice', 'createSaveStore']],
};

export const GENRE_RECIPES: Readonly<Record<GenreId, GenreRecipe>> = /*#__PURE__*/ Object.fromEntries(
  GENRE_IDS.map((id) => {
    const r = RAW_GENRES[id];
    return [
      id,
      {
        id,
        label: r[0],
        genreProfile: r[1],
        defaultPlayStyle: r[2],
        defaultCamera: r[3],
        defaultMode: r[4],
        defaultArtStyle: r[5],
        defaultMusicMood: r[6],
        defaultOrientation: r[7],
        minFocalPx: r[8],
        minDepthLayers: r[9],
        trackPlayerStuck: r[10],
        playbook: r[11],
        enginePrimitives: r[12],
      },
    ];
  }),
) as Record<GenreId, GenreRecipe>;

const GENRE_SET: ReadonlySet<string> = /*#__PURE__*/ new Set(GENRE_IDS);
const PLAY_SET: ReadonlySet<string> = /*#__PURE__*/ new Set(PLAY_STYLE_IDS);
const CAM_SET: ReadonlySet<string> = /*#__PURE__*/ new Set(CAMERA_STYLE_IDS);
const ORIENT_SET: ReadonlySet<string> = /*#__PURE__*/ new Set(VIEWPORT_ORIENTATIONS);

export function isGenreId(v: string | undefined | null): v is GenreId { return typeof v === 'string' && GENRE_SET.has(v); }
export function isPlayStyleId(v: string | undefined | null): v is PlayStyleId { return typeof v === 'string' && PLAY_SET.has(v); }
export function isCameraStyleId(v: string | undefined | null): v is CameraStyleId { return typeof v === 'string' && CAM_SET.has(v); }
export function isViewportOrientation(v: string | undefined | null): v is ViewportOrientation { return typeof v === 'string' && ORIENT_SET.has(v); }
