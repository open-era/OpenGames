/** Public OpenVFX entry point + Website API/CDN bridge (https://openvfx.ai/). */
export * from './vfx/core/index.ts';
export * from './vfx/core/mix.ts';
export * from './vfx/effects/index.ts';
export * from './vfx/elements/index.ts';
export * from './vfx/events/bindings.ts';
export * from './vfx/themes/index.ts';
export { mountOpenGames2D, type OpenGames2DHost, type OpenGamesOptions } from './vfx/hosts/opengames2d.ts';
export { mountOpenGamesCanvas, type OpenGamesCanvasHost } from './vfx/hosts/opengames-canvas.ts';
export { mountOpenGames3D, type OpenGames3DHost, type OpenGames3DOptions } from './vfx/hosts/opengames3d.ts';
export {
  StageVfx,
  defaultVfxProfile,
  defaultVfxTheme,
  type ShowcaseVfxItem,
  type StagePlayOptions,
  type StagePopupOptions,
  type StageTrackOptions,
  type StageVfxOptions,
} from './effects/stage-vfx.ts';
export {
  OPENVFX_API_SEARCH_URL,
  OPENVFX_CDN_RUNTIME_URL,
  OPENVFX_MCP_URL,
  getRemoteOpenVfx,
  mergeRemoteEffects,
  queryOpenVfxApi,
  resolveVfxElement,
  resolveVfxTheme,
  type OpenVfxSearchMatch,
  type RemoteOpenVfxGlobal,
} from './effects/openvfx-api.ts';
