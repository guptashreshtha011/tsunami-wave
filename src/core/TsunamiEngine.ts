import { resolveLayerPalette, type LayerFillColors } from './color';
import { TsunamiAudio } from './TsunamiAudio';
import {
  DEFAULT_TSUNAMI_OPTIONS,
  type ResolvedTsunamiOptions,
  type TsunamiOptions,
  type TsunamiPositioning,
  type TsunamiSoundPreset,
} from './types';

interface WaveLayerSeed {
  phase1: number;
  phase2: number;
  phase3: number;
  phase4: number;
  phase5: number;
  freqScale: number;
  speedFactor: number;
}

interface MistParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'spray' | 'mist';
}

interface WaveSample {
  x: number;
  y: number;
  crestFactor: number;
  slope: number;
}

const MAX_MIST_PARTICLES = 140;
const STEP_PX_MIN = 5;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function resolveTargetElement(target?: HTMLElement | string): HTMLElement {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    throw new Error('TsunamiEngine requires a browser DOM environment.');
  }
  if (!target) {
    return document.body;
  }
  if (typeof target === 'string') {
    const el = document.querySelector<HTMLElement>(target);
    if (!el) {
      throw new Error(`TsunamiEngine: target selector "${target}" did not match any element.`);
    }
    return el;
  }
  return target;
}

function mergeOptions(
  base: ResolvedTsunamiOptions,
  patch?: TsunamiOptions
): ResolvedTsunamiOptions {
  if (!patch) {
    return {
      ...base,
      colors: [...base.colors],
    };
  }

  const colors =
    Array.isArray(patch.colors) && patch.colors.length > 0
      ? [...patch.colors]
      : [...base.colors];

  const VALID_SOUND_PRESETS: ReadonlySet<TsunamiSoundPreset> = new Set([
    'calm-beach',
    'deep-ocean',
    'tsunami-roar',
    'off',
  ]);

  let nextSoundPreset: TsunamiSoundPreset =
    patch.soundPreset && VALID_SOUND_PRESETS.has(patch.soundPreset)
      ? patch.soundPreset
      : base.soundPreset;

  let nextSound = typeof patch.sound === 'boolean' ? patch.sound : base.sound;

  if (patch.sound === true && patch.soundPreset === undefined && nextSoundPreset === 'off') {
    nextSoundPreset = 'deep-ocean';
  } else if (patch.soundPreset === 'off' && patch.sound === undefined) {
    nextSound = false;
  }

  return {
    colors,
    waveHeight:
      typeof patch.waveHeight === 'number' && Number.isFinite(patch.waveHeight)
        ? Math.max(0, patch.waveHeight)
        : base.waveHeight,
    baseLevel:
      typeof patch.baseLevel === 'number' && Number.isFinite(patch.baseLevel)
        ? clamp(patch.baseLevel, 0, 1)
        : base.baseLevel,
    layers:
      typeof patch.layers === 'number' && Number.isFinite(patch.layers)
        ? clamp(Math.round(patch.layers), 1, 12)
        : base.layers,
    speed:
      typeof patch.speed === 'number' && Number.isFinite(patch.speed)
        ? patch.speed
        : base.speed,
    consistency:
      typeof patch.consistency === 'number' && Number.isFinite(patch.consistency)
        ? clamp(patch.consistency, 0, 1)
        : base.consistency,
    foam: typeof patch.foam === 'boolean' ? patch.foam : base.foam,
    surgeInterval:
      typeof patch.surgeInterval === 'number' && Number.isFinite(patch.surgeInterval)
        ? Math.max(0, patch.surgeInterval)
        : base.surgeInterval,
    zIndex:
      typeof patch.zIndex === 'number' && Number.isFinite(patch.zIndex)
        ? patch.zIndex
        : base.zIndex,
    positioning: patch.positioning ?? base.positioning,
    interactive: typeof patch.interactive === 'boolean' ? patch.interactive : base.interactive,
    sound: nextSound,
    soundPreset: nextSoundPreset,
    volume:
      typeof patch.volume === 'number' && Number.isFinite(patch.volume)
        ? clamp(patch.volume, 0, 1)
        : base.volume,
  };
}

/**
 * Computes an asymmetric ocean surge envelope (gradual build -> steep crest -> tapering recession)
 * for normalized cycle progress `u` in `[0, 1]`.
 */
function asymmetricSurgeCurve(u: number): number {
  const clamped = clamp(u, 0, 1);
  const peakAt = 0.42;
  if (clamped <= peakAt) {
    const t = clamped / peakAt;
    // Smooth shoaling rise
    return t * t * (3 - 2 * t) * Math.pow(t, 0.45);
  }
  const tail = (clamped - peakAt) / (1 - peakAt);
  // Gradual tapering recession
  return Math.exp(-3.6 * tail) * (1 - tail * tail * 0.25);
}

/**
 * High-DPI HTML5 Canvas engine that renders layered, trochoidal/Gerstner-inspired ocean swells,
 * subsurface light scattering, broken sea-foam crests with lacy surf & mist spray, and periodic tsunami surges.
 */
export class TsunamiEngine {
  private readonly container: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly isBodyTarget: boolean;
  private readonly audio: TsunamiAudio;

  private options: ResolvedTsunamiOptions;
  private layerSeeds: WaveLayerSeed[] = [];
  private palette: LayerFillColors[] = [];
  private particles: MistParticle[] = [];

  private width = 0;
  private height = 0;
  private dpr = 1;

  private rafId: number | null = null;
  private lastTimestamp: number | null = null;
  private elapsedPhase = 0;
  private surgeClock = 0;
  private manualSurgeProgress = -1;

  private pointerX = 0.5;
  private pointerEnergy = 0;
  private boundPointerMove: ((e: PointerEvent) => void) | null = null;

  private resizeObserver: ResizeObserver | null = null;
  private boundWindowResize: (() => void) | null = null;
  private previousContainerPosition: string | null = null;
  private modifiedContainerPosition = false;
  private destroyed = false;

  constructor(target?: HTMLElement | string, options?: TsunamiOptions) {
    this.container = resolveTargetElement(target);
    this.isBodyTarget =
      this.container === document.body || this.container === document.documentElement;
    this.options = mergeOptions(DEFAULT_TSUNAMI_OPTIONS, options);

    this.canvas = document.createElement('canvas');
    const context = this.canvas.getContext('2d', { alpha: true });
    if (!context) {
      throw new Error('TsunamiEngine: Unable to acquire 2D canvas rendering context.');
    }
    this.ctx = context;

    this.setupCanvasElement();
    this.rebuildLayerState();
    this.audio = new TsunamiAudio({
      sound: this.options.sound,
      soundPreset: this.options.soundPreset,
      volume: this.options.volume,
    });
    this.attachResizeListeners();
    this.syncPointerListener();
    this.measureAndResize();
    this.renderFrame(0);
  }

  private getEffectivePositioning(): TsunamiPositioning {
    if (this.options.positioning) {
      return this.options.positioning;
    }
    return this.isBodyTarget ? 'fixed' : 'absolute';
  }

  private setupCanvasElement(): void {
    const positioning = this.getEffectivePositioning();

    if (
      positioning === 'absolute' &&
      !this.isBodyTarget &&
      typeof window.getComputedStyle === 'function'
    ) {
      const computedPosition = window.getComputedStyle(this.container).position;
      if (computedPosition === 'static') {
        this.previousContainerPosition = this.container.style.position;
        this.container.style.position = 'relative';
        this.modifiedContainerPosition = true;
      }
    }

    this.canvas.setAttribute('aria-hidden', 'true');
    this.canvas.dataset.tsunamiWave = 'true';
    this.applyCanvasStyles();
    this.container.appendChild(this.canvas);
  }

  private applyCanvasStyles(): void {
    const positioning = this.getEffectivePositioning();
    const style = this.canvas.style;
    style.position = positioning;
    style.top = '0';
    style.left = '0';
    style.width = '100%';
    style.height = '100%';
    style.display = 'block';
    style.pointerEvents = 'none';
    style.zIndex = String(this.options.zIndex);
  }

  private rebuildLayerState(): void {
    const count = this.options.layers;
    this.palette = resolveLayerPalette(this.options.colors, count);

    if (this.layerSeeds.length !== count) {
      const nextSeeds: WaveLayerSeed[] = [];
      for (let i = 0; i < count; i++) {
        const depth = count === 1 ? 1 : i / (count - 1);
        const golden = (i + 1) * 1.61803398875;
        nextSeeds.push({
          phase1: golden * 2.1,
          phase2: golden * 3.7 + 0.85,
          phase3: golden * 5.3 + 1.9,
          phase4: golden * 7.1 + 2.4,
          phase5: golden * 9.7 + 3.1,
          freqScale: 0.78 + (1 - depth) * 0.44,
          speedFactor: 0.42 + depth * 0.78,
        });
      }
      this.layerSeeds = nextSeeds;
    }
  }

  private attachResizeListeners(): void {
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.measureAndResize();
      });
      this.resizeObserver.observe(this.container);
    }

    if (typeof window !== 'undefined') {
      this.boundWindowResize = () => {
        this.measureAndResize();
      };
      window.addEventListener('resize', this.boundWindowResize, { passive: true });
    }
  }

  private syncPointerListener(): void {
    if (typeof window === 'undefined') return;

    if (this.options.interactive && !this.boundPointerMove) {
      this.boundPointerMove = (e: PointerEvent) => {
        if (this.destroyed || this.width <= 0) return;
        const positioning = this.getEffectivePositioning();
        if (positioning === 'fixed') {
          this.pointerX = clamp(e.clientX / Math.max(1, this.width), 0, 1);
        } else {
          const rect = this.container.getBoundingClientRect();
          this.pointerX = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
        }
        this.pointerEnergy = Math.min(1, this.pointerEnergy + 0.45);
      };
      window.addEventListener('pointermove', this.boundPointerMove, { passive: true });
    } else if (!this.options.interactive && this.boundPointerMove) {
      window.removeEventListener('pointermove', this.boundPointerMove);
      this.boundPointerMove = null;
      this.pointerEnergy = 0;
    }
  }

  private measureAndResize(): void {
    if (this.destroyed) return;

    const positioning = this.getEffectivePositioning();
    let nextWidth: number;
    let nextHeight: number;

    if (positioning === 'fixed') {
      nextWidth = window.innerWidth;
      nextHeight = window.innerHeight;
    } else {
      const rect = this.container.getBoundingClientRect();
      nextWidth = rect.width || this.container.clientWidth;
      nextHeight = rect.height || this.container.clientHeight;
    }

    const nextDpr = Math.min(window.devicePixelRatio || 1, 2.5);
    if (
      nextWidth === this.width &&
      nextHeight === this.height &&
      nextDpr === this.dpr
    ) {
      return;
    }

    this.width = Math.max(0, nextWidth);
    this.height = Math.max(0, nextHeight);
    this.dpr = nextDpr;

    this.canvas.width = Math.max(1, Math.round(this.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(this.height * this.dpr));
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    if (this.rafId === null) {
      this.renderFrame(0);
    }
  }

  /**
   * Starts the 60fps `requestAnimationFrame` animation loop.
   */
  public start(): this {
    if (
      this.destroyed ||
      this.rafId !== null ||
      typeof window === 'undefined' ||
      typeof window.requestAnimationFrame !== 'function'
    ) {
      return this;
    }
    this.lastTimestamp = null;
    const tick = (timestamp: number) => {
      if (this.destroyed) return;
      const dt =
        this.lastTimestamp === null
          ? 0.016
          : Math.min(0.05, Math.max(0, (timestamp - this.lastTimestamp) / 1000));
      this.lastTimestamp = timestamp;

      this.updateSimulation(dt);
      this.renderFrame(dt);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
    return this;
  }

  /**
   * Pauses the animation loop while keeping the canvas mounted at its current frame.
   */
  public pause(): this {
    if (
      this.rafId !== null &&
      typeof window !== 'undefined' &&
      typeof window.cancelAnimationFrame === 'function'
    ) {
      window.cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
    this.lastTimestamp = null;
    this.syncAudio(0, false);
    return this;
  }

  /**
   * Returns whether the animation loop is currently running.
   */
  public isRunning(): boolean {
    return this.rafId !== null;
  }

  /**
   * Dynamically updates wave options without recreating the canvas element.
   */
  public updateOptions(partial: TsunamiOptions): this {
    if (this.destroyed) return this;

    const prevPositioning = this.getEffectivePositioning();
    this.options = mergeOptions(this.options, partial);
    this.rebuildLayerState();
    this.applyCanvasStyles();
    this.syncPointerListener();
    this.audio.configure({
      sound: this.options.sound,
      soundPreset: this.options.soundPreset,
      volume: this.options.volume,
    });
    this.syncAudio(this.computeSurgeIntensity().envelope, this.isRunning());

    if (!this.options.foam) {
      this.particles.length = 0;
    }

    if (prevPositioning !== this.getEffectivePositioning()) {
      this.measureAndResize();
    } else if (this.rafId === null) {
      this.renderFrame(0);
    }

    return this;
  }

  /**
   * Triggers a gradually building tsunami swell and receding wash regardless of `surgeInterval`.
   */
  public triggerSurge(): this {
    if (!this.destroyed) {
      this.manualSurgeProgress = 0;
    }
    return this;
  }

  /**
   * Enables and resumes procedural ocean audio (intended to be called from a user gesture
   * to satisfy browser autoplay policies).
   */
  public async enableAudio(): Promise<boolean> {
    if (this.destroyed) return false;
    if (!this.options.sound) {
      this.options = mergeOptions(this.options, { sound: true });
    }
    this.audio.configure({
      sound: this.options.sound,
      soundPreset: this.options.soundPreset,
      volume: this.options.volume,
    });
    this.syncAudio(this.computeSurgeIntensity().envelope, this.isRunning());
    return this.audio.enable();
  }

  /**
   * Mutes procedural ocean audio without destroying the visual canvas.
   */
  public disableAudio(): this {
    if (this.destroyed) return this;
    this.options = mergeOptions(this.options, { sound: false });
    this.audio.disable();
    return this;
  }

  /**
   * Toggles procedural ocean audio on or off.
   */
  public async toggleAudio(force?: boolean): Promise<boolean> {
    if (this.destroyed) return false;
    const next = typeof force === 'boolean' ? force : !this.audio.isPlaying();
    if (next) {
      return this.enableAudio();
    }
    this.disableAudio();
    return false;
  }

  /**
   * Returns whether audio is enabled in options.
   */
  public isAudioEnabled(): boolean {
    return this.audio.isEnabled();
  }

  /**
   * Returns whether the `AudioContext` is actively playing sound right now.
   */
  public isAudioPlaying(): boolean {
    return this.audio.isPlaying();
  }

  /**
   * Stops the animation, disconnects observers/listeners, closes `AudioContext`,
   * and removes the canvas from the DOM.
   */
  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;

    this.pause();
    this.audio.destroy();

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    if (this.boundWindowResize && typeof window !== 'undefined') {
      window.removeEventListener('resize', this.boundWindowResize);
      this.boundWindowResize = null;
    }

    if (this.boundPointerMove && typeof window !== 'undefined') {
      window.removeEventListener('pointermove', this.boundPointerMove);
      this.boundPointerMove = null;
    }

    if (this.canvas.parentNode) {
      this.canvas.parentNode.removeChild(this.canvas);
    }

    if (this.modifiedContainerPosition && this.previousContainerPosition !== null) {
      this.container.style.position = this.previousContainerPosition;
      this.modifiedContainerPosition = false;
    }

    this.particles.length = 0;
    this.layerSeeds.length = 0;
    this.palette.length = 0;
  }

  /**
   * Returns the underlying `<canvas>` element managed by this engine.
   */
  public getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  /**
   * Returns a shallow copy of the currently resolved options.
   */
  public getOptions(): ResolvedTsunamiOptions {
    return {
      ...this.options,
      colors: [...this.options.colors],
    };
  }

  private updateSimulation(dt: number): void {
    this.elapsedPhase += dt * this.options.speed;
    this.surgeClock += dt;

    if (this.manualSurgeProgress >= 0) {
      this.manualSurgeProgress += dt * 0.16; // ~6.25s natural build & taper
      if (this.manualSurgeProgress >= 1) {
        this.manualSurgeProgress = -1;
      }
    }

    if (this.pointerEnergy > 0) {
      this.pointerEnergy = Math.max(0, this.pointerEnergy - dt * 0.9);
    }

    if (this.options.foam && this.particles.length > 0) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          this.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 1 - dt * 0.65;
        p.vy += (p.kind === 'spray' ? 42 : 12) * dt;
        if (p.kind === 'mist') {
          p.radius += dt * 2.2;
        }
      }
    }
  }

  private computeSurgeIntensity(): { envelope: number; travelProgress: number } {
    let periodicEnvelope = 0;
    let periodicProgress = 0.5;

    const interval = this.options.surgeInterval;
    if (interval > 0) {
      const cycle = (this.surgeClock % interval) / interval;
      // Active surge window occupies ~70% of interval for gradual rise & taper
      const activeWindow = clamp((cycle - 0.1) / 0.72, 0, 1);
      periodicEnvelope = cycle >= 0.1 && cycle <= 0.82 ? asymmetricSurgeCurve(activeWindow) : 0;
      periodicProgress = activeWindow;
    }

    let manualEnvelope = 0;
    if (this.manualSurgeProgress >= 0) {
      manualEnvelope = asymmetricSurgeCurve(this.manualSurgeProgress);
    }

    if (manualEnvelope > periodicEnvelope) {
      return {
        envelope: manualEnvelope,
        travelProgress: this.manualSurgeProgress,
      };
    }

    return {
      envelope: periodicEnvelope,
      travelProgress: periodicProgress,
    };
  }

  /**
   * Samples a multi-octave trochoidal / Gerstner-inspired wave point `(x, y)` with horizontal
   * crest bunching, depth parallax, asymmetric surge push, and optional pointer wake.
   */
  private sampleTrochoidalPoint(
    rawX: number,
    baseY: number,
    depth: number,
    seed: WaveLayerSeed,
    surgeEnvelope: number,
    surgeCenterX: number
  ): WaveSample {
    const w = Math.max(this.width, 320);
    const dir = this.options.speed >= 0 ? 1 : -1;

    // 0.0 = smooth rolling ocean swells; 1.0 = choppy multi-frequency irregular surface
    const chop = clamp(this.options.consistency, 0, 1);

    const k1 = ((Math.PI * 2) / Math.max(420, w * 0.72)) * seed.freqScale;
    const t = this.elapsedPhase * seed.speedFactor * 1.25;

    // 5 irrational-ratio wave octaves for non-repeating ocean motion
    const th1 = rawX * k1 - t + seed.phase1;
    const th2 = rawX * (k1 * 1.618) - t * 1.31 + seed.phase2;
    const th3 = rawX * (k1 * 2.414) + t * 0.72 + seed.phase3;
    const th4 = rawX * (k1 * 3.732) - t * 1.68 + seed.phase4;
    const th5 = rawX * (k1 * 5.89) + t * 1.15 + seed.phase5;

    const w2 = 0.24 + chop * 0.28;
    const w3 = 0.08 + chop * 0.30;
    const w4 = 0.03 + chop * 0.22;
    const w5 = chop * 0.14;
    const weightSum = 1 + w2 + w3 + w4 + w5;

    // Gerstner vertical displacement: cosine crests are sharpened by horizontal x-bunching
    const dispY =
      (Math.cos(th1) +
        Math.cos(th2) * w2 +
        Math.cos(th3) * w3 +
        Math.cos(th4) * w4 +
        Math.cos(th5) * w5) /
      weightSum;

    // Horizontal Gerstner orbital displacement narrows crests and widens troughs
    const steepness = (0.34 + depth * 0.36 + chop * 0.28 + surgeEnvelope * 0.34);
    const dispX =
      (Math.sin(th1) +
        Math.sin(th2) * w2 * 0.85 +
        Math.sin(th3) * w3 * 0.65 -
        Math.sin(th4) * w4 * 0.45) /
      weightSum;

    // Forward breaking lean pushes crests subtly ahead in travel direction
    const crestSkew = Math.max(0, dispY) * (0.14 + depth * 0.16 + surgeEnvelope * 0.32);
    const maxShiftX = Math.min(24, this.options.waveHeight * 0.32);
    const x = clamp(
      rawX - dir * (dispX * steepness * maxShiftX - crestSkew * maxShiftX * 0.7),
      0,
      this.width
    );

    // Localized tsunami surge swell rolling across the horizon
    let localSurge = 0;
    if (surgeEnvelope > 0.015) {
      const surgeSpread = Math.max(210, w * 0.28);
      const dx = (rawX - surgeCenterX) / surgeSpread;
      const spatialBell = Math.exp(-0.5 * dx * dx);
      localSurge = surgeEnvelope * (0.35 + 0.9 * spatialBell) * (0.55 + depth * 0.55);
    }

    // Subtle optional pointer surface wake
    let pointerRipple = 0;
    if (this.options.interactive && this.pointerEnergy > 0.01) {
      const px = this.pointerX * w;
      const dist = (rawX - px) / Math.max(90, w * 0.11);
      const env = Math.exp(-0.5 * dist * dist) * this.pointerEnergy * (0.4 + depth * 0.6);
      pointerRipple =
        env * Math.cos(dist * 4.5 - this.elapsedPhase * 3.2) * Math.min(20, this.options.waveHeight * 0.35);
    }

    const layerAmp = this.options.waveHeight * (0.54 + depth * 0.54);
    const effectiveAmp = layerAmp * (1 + localSurge * 0.92);
    // Sharpen crests gently upward while keeping troughs broad & shallow
    const asymmetricProfile =
      dispY > 0 ? Math.pow(dispY, 0.88) : -Math.pow(-dispY, 1.16) * 0.86;
    const surgeLift = localSurge * this.options.waveHeight * 0.48;

    const y = baseY - asymmetricProfile * effectiveAmp - surgeLift - pointerRipple;
    const crestFactor = clamp((asymmetricProfile + localSurge * 0.55 - 0.08) / 1.1, 0, 1);

    // Approximate derivative for specular glint & foam distribution
    const slope =
      (-Math.sin(th1) - Math.sin(th2) * w2 * 1.4 - Math.sin(th3) * w3 * 1.8) / weightSum;

    return { x, y, crestFactor, slope };
  }

  private spawnSurfParticles(x: number, y: number, surgeEnvelope: number): void {
    if (this.particles.length >= MAX_MIST_PARTICLES) return;
    const dir = this.options.speed >= 0 ? 1 : -1;

    // Fine sea-spray droplet
    this.particles.push({
      x: x + (Math.random() - 0.5) * 16,
      y: y - Math.random() * 3,
      vx: dir * (16 + Math.random() * 34 + surgeEnvelope * 30),
      vy: -(18 + Math.random() * 32 + surgeEnvelope * 26),
      radius: 0.75 + Math.random() * (1.55 + surgeEnvelope * 0.95),
      alpha: 0.5 + Math.random() * 0.45,
      life: 0,
      maxLife: 0.45 + Math.random() * 0.65,
      kind: 'spray',
    });

    // Occasional soft sea-mist puff on higher swells
    if (Math.random() < 0.28 + surgeEnvelope * 0.35 && this.particles.length < MAX_MIST_PARTICLES) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 20,
        y: y - Math.random() * 6,
        vx: dir * (8 + Math.random() * 18 + surgeEnvelope * 16),
        vy: -(7 + Math.random() * 14 + surgeEnvelope * 12),
        radius: 2.8 + Math.random() * (3.5 + surgeEnvelope * 3),
        alpha: 0.16 + Math.random() * 0.18,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.85,
        kind: 'mist',
      });
    }
  }

  private renderFrame(dt: number): void {
    const { ctx, width, height } = this;
    if (width <= 0 || height <= 0) return;

    ctx.clearRect(0, 0, width, height);

    const count = this.options.layers;
    const waterSurfaceY = height * (1 - this.options.baseLevel);
    const depthSpread = Math.min(height * 0.32, Math.max(26, this.options.waveHeight * 1.8));

    const { envelope: surgeEnvelope, travelProgress } = this.computeSurgeIntensity();
    this.syncAudio(surgeEnvelope, this.rafId !== null);

    const direction = this.options.speed >= 0 ? 1 : -1;
    const surgeCenterX =
      direction >= 0
        ? -width * 0.18 + travelProgress * width * 1.36
        : width * 1.18 - travelProgress * width * 1.36;

    const step = Math.max(STEP_PX_MIN, Math.round(width / 170));

    for (let i = 0; i < count; i++) {
      const depth = count === 1 ? 1 : i / (count - 1);
      const seed = this.layerSeeds[i];
      const colors = this.palette[i];

      // Back layers sit higher on the horizon; front layers overlap below for deep parallax
      const layerOffsetY = (depth - 0.52) * depthSpread;
      const baseY = waterSurfaceY + layerOffsetY;

      const samples: WaveSample[] = [];
      let minY = height;
      let maxY = 0;

      for (let rawX = 0; rawX <= width + step; rawX += step) {
        const clampedRawX = Math.min(rawX, width);
        const sample = this.sampleTrochoidalPoint(
          clampedRawX,
          baseY,
          depth,
          seed,
          surgeEnvelope,
          surgeCenterX
        );
        // Guarantee monotonic X progression after Gerstner horizontal shift
        if (samples.length > 0 && sample.x < samples[samples.length - 1].x) {
          sample.x = samples[samples.length - 1].x;
        }
        samples.push(sample);
        if (sample.y < minY) minY = sample.y;
        if (sample.y > maxY) maxY = sample.y;
        if (clampedRawX >= width) break;
      }

      if (samples.length < 2) continue;

      // Ensure edge pins reach [0, width] cleanly
      samples[0].x = 0;
      samples[samples.length - 1].x = width;

      // 1. Wave body fill with rich 4-stop oceanic depth gradient
      this.traceSmoothWavePath(samples);
      ctx.lineTo(width, height + 2);
      ctx.lineTo(0, height + 2);
      ctx.closePath();

      const gradTop = Math.max(0, minY);
      const gradHeight = Math.max(40, height - gradTop);
      const bodyGrad = ctx.createLinearGradient(0, gradTop, 0, height);
      bodyGrad.addColorStop(0, colors.crest);
      bodyGrad.addColorStop(clamp((maxY - minY + 18) / gradHeight, 0.08, 0.3), colors.subsurface);
      bodyGrad.addColorStop(0.58, colors.mid);
      bodyGrad.addColorStop(1, colors.deep);

      ctx.fillStyle = bodyGrad;
      ctx.fill();

      // 2. Subsurface translucent light scattering just inside upper wave crests
      this.renderSubsurfaceGlow(samples, colors, depth, surgeEnvelope);

      // 3. Broken white-water foam, lacy surf tendrils, & sea-spray mist
      if (this.options.foam && (depth >= 0.25 || count <= 2)) {
        this.renderBrokenFoam(samples, seed, colors, depth, surgeEnvelope, dt);
      }
    }

    if (this.options.foam && this.particles.length > 0) {
      this.renderMistParticles();
    }
  }

  private traceSmoothWavePath(samples: WaveSample[]): void {
    const { ctx } = this;
    ctx.beginPath();
    ctx.moveTo(samples[0].x, samples[0].y);
    for (let p = 1; p < samples.length; p++) {
      const prev = samples[p - 1];
      const curr = samples[p];
      const midX = (prev.x + curr.x) * 0.5;
      const midY = (prev.y + curr.y) * 0.5;
      ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
    }
    const last = samples[samples.length - 1];
    ctx.lineTo(last.x, last.y);
  }

  private renderSubsurfaceGlow(
    samples: WaveSample[],
    colors: LayerFillColors,
    depth: number,
    surgeEnvelope: number
  ): void {
    const { ctx } = this;
    const bandThickness = Math.max(6, this.options.waveHeight * (0.14 + depth * 0.12));

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let p = 1; p < samples.length; p++) {
      const prev = samples[p - 1];
      const curr = samples[p];
      if (curr.crestFactor < 0.28) continue;

      const intensity = clamp((curr.crestFactor - 0.26) * (0.65 + surgeEnvelope * 0.45), 0, 1);
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y + bandThickness * 0.38);
      ctx.lineTo(curr.x, curr.y + bandThickness * 0.38);
      ctx.strokeStyle = colors.subsurface;
      ctx.globalAlpha = intensity * (0.28 + depth * 0.26);
      ctx.lineWidth = bandThickness * (0.45 + intensity * 0.55);
      ctx.stroke();

      // Subtle sunlit specular highlight along steep upper ridges
      if (curr.crestFactor > 0.55 && Math.abs(curr.slope) < 0.55) {
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y + 1.5);
        ctx.lineTo(curr.x, curr.y + 1.5);
        ctx.strokeStyle = colors.glint;
        ctx.globalAlpha = (curr.crestFactor - 0.52) * (0.45 + depth * 0.35);
        ctx.lineWidth = 1.6 + depth * 1.4;
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private renderBrokenFoam(
    samples: WaveSample[],
    seed: WaveLayerSeed,
    colors: LayerFillColors,
    depth: number,
    surgeEnvelope: number,
    dt: number
  ): void {
    const { ctx } = this;
    const chop = this.options.consistency;
    const t = this.elapsedPhase * seed.speedFactor;
    const baseOpacity = (0.22 + depth * 0.52) * (1 + surgeEnvelope * 0.35);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let p = 1; p < samples.length; p++) {
      const prev = samples[p - 1];
      const curr = samples[p];
      const c = curr.crestFactor;

      // Deterministic multi-frequency foam patch modulation breaks up solid lines organically
      const foamNoise =
        0.5 +
        0.3 * Math.sin(curr.x * 0.045 - t * 1.7 + seed.phase2) +
        0.2 * Math.cos(curr.x * 0.13 + t * 0.9 + seed.phase4);

      const foamStrength = c * (0.55 + foamNoise * 0.75) + surgeEnvelope * 0.18;
      if (foamStrength < 0.34) continue;

      const patchAlpha = clamp((foamStrength - 0.32) * 1.15 * baseOpacity, 0, 0.92);

      // Soft translucent froth wash behind crest
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y + 1.5);
      ctx.lineTo(curr.x, curr.y + 1.5);
      ctx.strokeStyle = colors.glint;
      ctx.globalAlpha = patchAlpha * 0.42;
      ctx.lineWidth = 3.5 + c * (4.5 + depth * 3.5 + surgeEnvelope * 2.5);
      ctx.stroke();

      // Broken white-water crest lip with organic thickness variation
      if (foamStrength > 0.44) {
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(curr.x, curr.y);
        ctx.strokeStyle = 'rgba(255, 255, 255, 1)';
        ctx.globalAlpha = clamp(patchAlpha * 0.95, 0, 0.95);
        ctx.lineWidth = 1.1 + foamNoise * (1.8 + depth * 2.4) + surgeEnvelope * 1.4;
        ctx.stroke();
      }

      // Lacy trailing foam cells beneath breaking crests (foreground layers)
      if (depth >= 0.45 && foamStrength > 0.58 && p % 2 === 0) {
        const dropY = 3.5 + foamNoise * (7 + depth * 7 + surgeEnvelope * 6);
        const rx = 2.5 + foamNoise * (5.5 + chop * 3);
        const ry = 0.9 + foamNoise * 1.8;
        ctx.beginPath();
        ctx.ellipse(
          curr.x - (this.options.speed >= 0 ? 3 : -3),
          curr.y + dropY,
          rx,
          ry,
          curr.slope * 0.35,
          0,
          Math.PI * 2
        );
        ctx.strokeStyle = 'rgba(245, 252, 255, 1)';
        ctx.globalAlpha = patchAlpha * 0.45;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Emit drifting sea-spray & mist particles from sharp crests
      if (
        dt > 0 &&
        depth >= 0.55 &&
        foamStrength > 0.72 &&
        Math.random() < 0.055 + chop * 0.04 + surgeEnvelope * 0.16
      ) {
        this.spawnSurfParticles(curr.x, curr.y, surgeEnvelope);
      }
    }

    ctx.restore();
  }

  private renderMistParticles(): void {
    const { ctx } = this;
    ctx.save();
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const progress = p.life / p.maxLife;
      const fade = Math.sin((1 - progress) * Math.PI * 0.5);
      const alpha = clamp(p.alpha * fade, 0, 1);

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle =
        p.kind === 'spray'
          ? `rgba(255, 255, 255, ${alpha})`
          : `rgba(225, 248, 255, ${alpha})`;
      ctx.fill();
    }
    ctx.restore();
  }

  private syncAudio(surgeEnvelope: number, isRunning: boolean): void {
    this.audio.syncWaveState({
      waveHeight: this.options.waveHeight,
      speed: this.options.speed,
      consistency: this.options.consistency,
      surgeInterval: this.options.surgeInterval,
      surgeEnvelope,
      wavePhase: this.elapsedPhase,
      isRunning,
    });
  }
}
