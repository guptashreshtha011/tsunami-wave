/**
 * Positioning mode for the injected canvas element.
 */
export type TsunamiPositioning = 'fixed' | 'absolute';

/**
 * Procedural ocean audio presets synthesized via the Web Audio API.
 */
export type TsunamiSoundPreset = 'calm-beach' | 'deep-ocean' | 'tsunami-roar' | 'off';

/**
 * Configuration options for the tsunami wave background renderer.
 */
export interface TsunamiOptions {
  /**
   * Palette of CSS colors ordered back-to-front across wave layers.
   * Supports hex (`#rgb`, `#rrggbb`, `#rrggbbaa`), `rgb()`, `rgba()`, and CSS colors.
   */
  colors?: string[];
  /**
   * Amplitude of wave peaks in CSS pixels.
   * @default 54
   */
  waveHeight?: number;
  /**
   * Baseline water surface height from the bottom edge (`0.0` = bottom, `1.0` = top).
   * @default 0.36
   */
  baseLevel?: number;
  /**
   * Number of overlapping depth wave layers (recommended 3–6).
   * @default 5
   */
  layers?: number;
  /**
   * Horizontal wave travel speed multiplier (negative values reverse direction).
   * @default 1
   */
  speed?: number;
  /**
   * Ocean surface irregularity (`0.0` = smooth rolling swell, `1.0` = choppy multi-frequency ocean surface).
   * @default 0.38
   */
  consistency?: number;
  /**
   * Toggles broken white-water sea-foam crests, lacy surf, and sea-spray mist particles.
   * @default true
   */
  foam?: boolean;
  /**
   * Interval in seconds for periodic larger tsunami swells (`0` to disable).
   * @default 12
   */
  surgeInterval?: number;
  /**
   * CSS `z-index` applied to the rendered canvas element.
   * @default -1
   */
  zIndex?: number;
  /**
   * Explicit CSS positioning (`'fixed'` or `'absolute'`).
   * Defaults to `'fixed'` when mounted on `document.body`, and `'absolute'` otherwise.
   */
  positioning?: TsunamiPositioning;
  /**
   * Enables subtle pointer-driven surface ripple/wake interaction via passive `window` listeners
   * while keeping `pointer-events: none` on the canvas so underlying UI stays clickable.
   * @default false
   */
  interactive?: boolean;
  /**
   * Enables procedural Web Audio API ocean sound synthesis.
   * Audio starts on first user interaction or via `enableAudio()` / `toggleAudio()`.
   * @default false
   */
  sound?: boolean;
  /**
   * Soundscape preset for procedural ocean synthesis.
   * @default 'off'
   */
  soundPreset?: TsunamiSoundPreset;
  /**
   * Master audio volume (`0.0` to `1.0`).
   * @default 0.35
   */
  volume?: number;
}

/**
 * Fully resolved tsunami options with all defaults applied.
 */
export interface ResolvedTsunamiOptions {
  colors: string[];
  waveHeight: number;
  baseLevel: number;
  layers: number;
  speed: number;
  consistency: number;
  foam: boolean;
  surgeInterval: number;
  zIndex: number;
  positioning?: TsunamiPositioning;
  interactive: boolean;
  sound: boolean;
  soundPreset: TsunamiSoundPreset;
  volume: number;
}

/**
 * Default ocean palette and physics settings for `tsunami-wave`.
 */
export const DEFAULT_TSUNAMI_OPTIONS: ResolvedTsunamiOptions = {
  colors: ['#041a2b', '#07314a', '#0a4f6b', '#12768c', '#26a6a6'],
  waveHeight: 54,
  baseLevel: 0.36,
  layers: 5,
  speed: 1,
  consistency: 0.38,
  foam: true,
  surgeInterval: 12,
  zIndex: -1,
  interactive: false,
  sound: false,
  soundPreset: 'off',
  volume: 0.35,
};
