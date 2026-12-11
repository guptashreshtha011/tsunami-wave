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
}

const MAX_MIST_PARTICLES = 90;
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
    sound: nextSound,
    soundPreset: nextSoundPreset,
    volume:
      typeof patch.volume === 'number' && Number.isFinite(patch.volume)
        ? clamp(patch.volume, 0, 1)
        : base.volume,
  };
}

/**
 * High-DPI HTML5 Canvas engine that renders layered, organic ocean waves,
 * optional sea-foam crests with mist particles, and periodic tsunami swells.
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
  private manualSurgeBoost = 0;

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

    if (positioning === 'absolute' && !this.isBodyTarget && typeof window.getComputedStyle === 'function') {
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
        // Deterministic golden-ratio phase spread prevents visible repetition across layers
        const golden = (i + 1) * 1.61803398875;
        nextSeeds.push({
          phase1: golden * 2.1,
          phase2: golden * 3.7 + 0.8,
          phase3: golden * 5.3 + 1.9,
          phase4: golden * 7.1 + 2.4,
          freqScale: 0.86 + (1 - depth) * 0.34,
          speedFactor: 0.58 + depth * 0.72,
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
    if (this.rafId !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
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
   * Triggers an immediate tsunami surge swell regardless of `surgeInterval`.
   */
  public triggerSurge(): this {
    if (!this.destroyed) {
      this.manualSurgeBoost = 1;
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
   * Stops the animation, disconnects observers/listeners, and removes the canvas from the DOM.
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

    if (this.manualSurgeBoost > 0) {
      this.manualSurgeBoost = Math.max(0, this.manualSurgeBoost - dt * 0.24);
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
        p.vy += 26 * dt; // subtle gravity settling mist back toward ocean surface
      }
    }
  }

  private computeSurgeIntensity(): { envelope: number; travelProgress: number } {
    let periodicEnvelope = 0;
    let travelProgress = 0.5;

    const interval = this.options.surgeInterval;
    if (interval > 0) {
      const cycle = (this.surgeClock % interval) / interval;
      // Smooth tsunami swell centered around 48% of the interval
      const center = 0.48;
      const sigma = 0.11;
      const dist = (cycle - center) / sigma;
      periodicEnvelope = Math.exp(-0.5 * dist * dist);
      travelProgress = clamp((cycle - 0.15) / 0.7, 0, 1);
    }

    const manualEnvelope = Math.sin(this.manualSurgeBoost * Math.PI);
    const envelope = Math.max(periodicEnvelope, manualEnvelope);
    return {
      envelope,
      travelProgress: manualEnvelope > periodicEnvelope ? 1 - this.manualSurgeBoost : travelProgress,
    };
  }

  private sampleWaveY(
    x: number,
    baseY: number,
    depth: number,
    seed: WaveLayerSeed,
    surgeEnvelope: number,
    surgeCenterX: number
  ): { y: number; crestFactor: number } {
    const w = Math.max(this.width, 320);
    const choppiness = 1 - this.options.consistency;

    // Base spatial frequency scaled gently to viewport width so waves keep natural proportions
    const baseFreq = ((Math.PI * 2) / Math.max(360, w * 0.62)) * seed.freqScale;
    const t = this.elapsedPhase * seed.speedFactor * 1.35;

    // Multi-harmonic synthesis using non-integer ratios for organic non-repeating ocean movement
    const h1 = Math.sin(x * baseFreq - t + seed.phase1);
    const h2 =
      Math.sin(x * baseFreq * 1.73 - t * 1.28 + seed.phase2) *
      (0.28 + choppiness * 0.28);
    const h3 =
      Math.sin(x * baseFreq * 2.89 + t * 0.74 + seed.phase3) *
      (0.07 + choppiness * 0.34);
    const h4 =
      Math.cos(x * baseFreq * 4.61 - t * 1.55 + seed.phase4) *
      (choppiness * 0.2);

    const norm = 1 + (0.28 + choppiness * 0.28) + (0.07 + choppiness * 0.34) + choppiness * 0.2;
    const combined = (h1 + h2 + h3 + h4) / norm;

    // Gerstner-like crest sharpening: peaks become slightly narrower and steeper than troughs
    const sharpenStrength = 0.18 + choppiness * 0.22 + surgeEnvelope * 0.24;
    const crestOnly = Math.max(0, combined);
    const shaped = combined + Math.pow(crestOnly, 1.65) * sharpenStrength;

    // Localized tsunami swell mound moving horizontally across the scene
    let localSurge = 0;
    if (surgeEnvelope > 0.02) {
      const surgeSpread = Math.max(180, w * 0.24);
      const dx = (x - surgeCenterX) / surgeSpread;
      const spatialBell = Math.exp(-0.5 * dx * dx);
      localSurge = surgeEnvelope * (0.45 + 0.85 * spatialBell) * (0.65 + depth * 0.45);
    }

    const layerAmplitude = this.options.waveHeight * (0.68 + depth * 0.42);
    const effectiveAmplitude = layerAmplitude * (1 + localSurge * 0.95);
    const surgeLift = localSurge * this.options.waveHeight * 0.45;

    // Positive shaped = crest (higher up on canvas => smaller Y coordinate)
    const y = baseY - shaped * effectiveAmplitude - surgeLift;
    const crestFactor = clamp((shaped + localSurge * 0.5 - 0.15) / 1.15, 0, 1);

    return { y, crestFactor };
  }

  private spawnMistParticle(x: number, y: number, surgeEnvelope: number): void {
    if (this.particles.length >= MAX_MIST_PARTICLES) return;
    const dir = this.options.speed >= 0 ? 1 : -1;
    this.particles.push({
      x: x + (Math.random() - 0.5) * 14,
      y: y - Math.random() * 4,
      vx: dir * (14 + Math.random() * 28 + surgeEnvelope * 24),
      vy: -(16 + Math.random() * 28 + surgeEnvelope * 22),
      radius: 1 + Math.random() * (2.2 + surgeEnvelope * 1.4),
      alpha: 0.35 + Math.random() * 0.45,
      life: 0,
      maxLife: 0.55 + Math.random() * 0.75,
    });
  }

  private renderFrame(dt: number): void {
    const { ctx, width, height } = this;
    if (width <= 0 || height <= 0) return;

    ctx.clearRect(0, 0, width, height);

    const count = this.options.layers;
    const waterSurfaceY = height * (1 - this.options.baseLevel);
    const depthSpread = Math.min(height * 0.28, Math.max(24, this.options.waveHeight * 1.65));

    const { envelope: surgeEnvelope, travelProgress } = this.computeSurgeIntensity();
    this.syncAudio(surgeEnvelope, this.rafId !== null);
    const direction = this.options.speed >= 0 ? 1 : -1;
    const surgeCenterX =
      direction >= 0
        ? -width * 0.15 + travelProgress * width * 1.3
        : width * 1.15 - travelProgress * width * 1.3;

    const step = Math.max(STEP_PX_MIN, Math.round(width / 160));

    for (let i = 0; i < count; i++) {
      const depth = count === 1 ? 1 : i / (count - 1);
      const seed = this.layerSeeds[i];
      const colors = this.palette[i];

      // Back layers sit slightly higher; front layers sit lower to overlap naturally
      const layerOffsetY = (depth - 0.55) * depthSpread;
      const baseY = waterSurfaceY + layerOffsetY;

      const pointsX: number[] = [];
      const pointsY: number[] = [];
      const crests: number[] = [];

      let minY = height;
      for (let x = 0; x <= width + step; x += step) {
        const clampedX = Math.min(x, width);
        const sample = this.sampleWaveY(
          clampedX,
          baseY,
          depth,
          seed,
          surgeEnvelope,
          surgeCenterX
        );
        pointsX.push(clampedX);
        pointsY.push(sample.y);
        crests.push(sample.crestFactor);
        if (sample.y < minY) minY = sample.y;
        if (clampedX >= width) break;
      }

      if (pointsX.length < 2) continue;

      // Build wave body fill path
      ctx.beginPath();
      ctx.moveTo(pointsX[0], pointsY[0]);
      for (let p = 1; p < pointsX.length; p++) {
        const prevX = pointsX[p - 1];
        const prevY = pointsY[p - 1];
        const currX = pointsX[p];
        const currY = pointsY[p];
        const midX = (prevX + currX) * 0.5;
        const midY = (prevY + currY) * 0.5;
        ctx.quadraticCurveTo(prevX, prevY, midX, midY);
      }
      const lastIdx = pointsX.length - 1;
      ctx.lineTo(pointsX[lastIdx], pointsY[lastIdx]);
      ctx.lineTo(width, height + 2);
      ctx.lineTo(0, height + 2);
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, Math.max(0, minY), 0, height);
      grad.addColorStop(0, colors.crest);
      grad.addColorStop(1, colors.deep);
      ctx.fillStyle = grad;
      ctx.fill();

      // Sea-foam crest highlights & mist particle emission on front-most & mid layers
      if (this.options.foam && (depth >= 0.35 || count <= 2)) {
        this.renderFoamCrest(pointsX, pointsY, crests, depth, surgeEnvelope, dt);
      }
    }

    if (this.options.foam && this.particles.length > 0) {
      this.renderMistParticles();
    }
  }

  private renderFoamCrest(
    pointsX: number[],
    pointsY: number[],
    crests: number[],
    depth: number,
    surgeEnvelope: number,
    dt: number
  ): void {
    const { ctx } = this;
    const baseOpacity = (0.22 + depth * 0.45) * (1 + surgeEnvelope * 0.35);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Soft outer foam glow
    ctx.beginPath();
    ctx.moveTo(pointsX[0], pointsY[0]);
    for (let p = 1; p < pointsX.length; p++) {
      const midX = (pointsX[p - 1] + pointsX[p]) * 0.5;
      const midY = (pointsY[p - 1] + pointsY[p]) * 0.5;
      ctx.quadraticCurveTo(pointsX[p - 1], pointsY[p - 1], midX, midY);
    }
    ctx.strokeStyle = `rgba(235, 250, 255, ${clamp(baseOpacity * 0.45, 0, 0.75)})`;
    ctx.lineWidth = 2.5 + depth * 3 + surgeEnvelope * 2;
    ctx.stroke();

    // Bright frothy crest segments where waves peak
    for (let p = 1; p < pointsX.length; p++) {
      const c = crests[p];
      if (c < 0.32) continue;

      const segmentAlpha = clamp((c - 0.3) * 1.15 * baseOpacity, 0, 0.92);
      ctx.beginPath();
      ctx.moveTo(pointsX[p - 1], pointsY[p - 1]);
      ctx.lineTo(pointsX[p], pointsY[p]);
      ctx.strokeStyle = `rgba(255, 255, 255, ${segmentAlpha})`;
      ctx.lineWidth = 1.4 + c * (2.6 + depth * 2);
      ctx.stroke();

      // Emit mist spray droplets along sharp crests on foreground layers when animating
      if (
        dt > 0 &&
        depth >= 0.6 &&
        c > 0.64 &&
        Math.random() < (0.045 + surgeEnvelope * 0.14)
      ) {
        this.spawnMistParticle(pointsX[p], pointsY[p], surgeEnvelope);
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
      ctx.fillStyle = `rgba(240, 252, 255, ${alpha})`;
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
