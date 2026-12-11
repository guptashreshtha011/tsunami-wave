import { TsunamiEngine } from './TsunamiEngine';
import type { TsunamiOptions } from './types';

export { TsunamiEngine } from './TsunamiEngine';
export { TsunamiAudio, type WaveAudioSyncState } from './TsunamiAudio';
export {
  DEFAULT_TSUNAMI_OPTIONS,
  type ResolvedTsunamiOptions,
  type TsunamiOptions,
  type TsunamiPositioning,
  type TsunamiSoundPreset,
} from './types';

/**
 * Initializes and starts a `TsunamiEngine` instance attached to the given target element
 * (or `document.body` when omitted).
 *
 * @example
 * ```ts
 * const wave = initTsunami('#hero', { waveHeight: 60, foam: true });
 * ```
 */
export function initTsunami(
  target?: HTMLElement | string,
  options?: TsunamiOptions
): TsunamiEngine;
export function initTsunami(options?: TsunamiOptions): TsunamiEngine;
export function initTsunami(
  target?: HTMLElement | string | TsunamiOptions,
  options?: TsunamiOptions
): TsunamiEngine {
  let resolvedTarget: HTMLElement | string | undefined;
  let resolvedOptions: TsunamiOptions | undefined = options;

  const isHtmlElement =
    typeof HTMLElement !== 'undefined' && target instanceof HTMLElement;

  if (target && typeof target === 'object' && !isHtmlElement) {
    resolvedTarget = undefined;
    resolvedOptions = target as TsunamiOptions;
  } else {
    resolvedTarget = target as HTMLElement | string | undefined;
  }

  const engine = new TsunamiEngine(resolvedTarget, resolvedOptions);
  return engine.start();
}
