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
   * @default 48
   */
  waveHeight?: number;
  /**
   * Baseline water surface height from the bottom edge (`0.0` = bottom, `1.0` = top).
   * @default 0.34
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
   * Wave regularity (`0.0` = choppy irregular peaks, `1.0` = smooth rolling swells).
   * @default 0.65
   */
  consistency?: number;
  /**
   * Toggles white/translucent crest highlights and mist spray particles at wave peaks.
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
  sound: boolean;
  soundPreset: TsunamiSoundPreset;
  volume: number;
}

/**
 * Default ocean palette and physics settings for `tsunami-wave`.
 */
export const DEFAULT_TSUNAMI_OPTIONS: ResolvedTsunamiOptions = {
  colors: ['#071e3d', '#0d3b66', '#156594', '#2196b8', '#4ecdc4'],
  waveHeight: 48,
  baseLevel: 0.34,
  layers: 5,
  speed: 1,
  consistency: 0.65,
  foam: true,
  surgeInterval: 12,
  zIndex: -1,
  sound: false,
  soundPreset: 'off',
  volume: 0.35,
};
