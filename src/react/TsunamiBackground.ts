import { createElement, useEffect, useRef, type CSSProperties } from 'react';
import { TsunamiEngine } from '../core/TsunamiEngine';
import { DEFAULT_TSUNAMI_OPTIONS, type TsunamiOptions } from '../core/types';

/**
 * Props for the `<TsunamiBackground />` React component.
 */
export interface TsunamiBackgroundProps extends TsunamiOptions {
  /** Optional CSS class applied to the wrapper container. */
  className?: string;
  /** Optional inline styles applied to the wrapper container. */
  style?: CSSProperties;
  /** Pauses or resumes the wave animation loop without unmounting the canvas. */
  paused?: boolean;
  /** Optional callback receiving the underlying `TsunamiEngine` controller once mounted. */
  onReady?: (engine: TsunamiEngine) => void;
}

/**
 * React wrapper component that mounts and synchronizes a `TsunamiEngine` canvas
 * using `useRef` and `useEffect`, updating options dynamically without recreating the canvas.
 */
export function TsunamiBackground({
  colors,
  waveHeight,
  baseLevel,
  layers,
  speed,
  consistency,
  foam,
  surgeInterval,
  zIndex,
  positioning,
  interactive,
  sound,
  soundPreset,
  volume,
  className,
  style,
  paused = false,
  onReady,
}: TsunamiBackgroundProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TsunamiEngine | null>(null);

  const colorsKey = colors ? colors.join('|') : '';

  // Mount and destroy the canvas engine once for the component lifetime
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const engine = new TsunamiEngine(container, {
      colors,
      waveHeight,
      baseLevel,
      layers,
      speed,
      consistency,
      foam,
      surgeInterval,
      interactive,
      sound,
      soundPreset,
      volume,
      zIndex: 0,
      positioning: 'absolute',
    });

    engineRef.current = engine;
    if (!paused) {
      engine.start();
    }
    onReady?.(engine);

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // Intentionally run once on mount/unmount; prop updates are synced dynamically below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync wave option props dynamically without recreating the canvas
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    const resolvedSound = sound ?? DEFAULT_TSUNAMI_OPTIONS.sound;
    const resolvedSoundPreset =
      soundPreset ?? (resolvedSound ? 'deep-ocean' : DEFAULT_TSUNAMI_OPTIONS.soundPreset);

    engine.updateOptions({
      colors: colors ?? DEFAULT_TSUNAMI_OPTIONS.colors,
      waveHeight: waveHeight ?? DEFAULT_TSUNAMI_OPTIONS.waveHeight,
      baseLevel: baseLevel ?? DEFAULT_TSUNAMI_OPTIONS.baseLevel,
      layers: layers ?? DEFAULT_TSUNAMI_OPTIONS.layers,
      speed: speed ?? DEFAULT_TSUNAMI_OPTIONS.speed,
      consistency: consistency ?? DEFAULT_TSUNAMI_OPTIONS.consistency,
      foam: foam ?? DEFAULT_TSUNAMI_OPTIONS.foam,
      surgeInterval: surgeInterval ?? DEFAULT_TSUNAMI_OPTIONS.surgeInterval,
      interactive: interactive ?? DEFAULT_TSUNAMI_OPTIONS.interactive,
      sound: resolvedSound,
      soundPreset: resolvedSoundPreset,
      volume: volume ?? DEFAULT_TSUNAMI_OPTIONS.volume,
      zIndex: 0,
      positioning: 'absolute',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    colorsKey,
    waveHeight,
    baseLevel,
    layers,
    speed,
    consistency,
    foam,
    surgeInterval,
    interactive,
    sound,
    soundPreset,
    volume,
  ]);

  // Sync play/pause state
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    if (paused) {
      engine.pause();
    } else {
      engine.start();
    }
  }, [paused]);

  const resolvedPosition = positioning ?? 'fixed';
  const resolvedZIndex = zIndex ?? DEFAULT_TSUNAMI_OPTIONS.zIndex;

  const wrapperStyle: CSSProperties = {
    position: resolvedPosition,
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
    overflow: 'hidden',
    zIndex: resolvedZIndex,
    ...style,
  };

  return createElement('div', {
    ref: containerRef,
    className,
    style: wrapperStyle,
    'aria-hidden': true,
  });
}
