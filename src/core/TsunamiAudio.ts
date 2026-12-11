import type { TsunamiSoundPreset } from './types';

export interface WaveAudioSyncState {
  waveHeight: number;
  speed: number;
  consistency: number;
  surgeInterval: number;
  surgeEnvelope: number;
  wavePhase: number;
  isRunning: boolean;
}

interface PresetAudioProfile {
  minCutoffHz: number;
  maxCutoffHz: number;
  baseGain: number;
  surgeGainBoost: number;
  baseQ: number;
  pinkWeight: number;
}

const SOUND_PRESET_PROFILES: Record<Exclude<TsunamiSoundPreset, 'off'>, PresetAudioProfile> = {
  'calm-beach': {
    minCutoffHz: 240,
    maxCutoffHz: 960,
    baseGain: 0.42,
    surgeGainBoost: 0.48,
    baseQ: 0.65,
    pinkWeight: 0.65,
  },
  'deep-ocean': {
    minCutoffHz: 140,
    maxCutoffHz: 680,
    baseGain: 0.52,
    surgeGainBoost: 0.65,
    baseQ: 1.05,
    pinkWeight: 0.42,
  },
  'tsunami-roar': {
    minCutoffHz: 105,
    maxCutoffHz: 1450,
    baseGain: 0.58,
    surgeGainBoost: 0.95,
    baseQ: 1.45,
    pinkWeight: 0.52,
  },
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

/**
 * Generates a seamless looping stereo buffer combining brown noise (deep ocean rumble)
 * and pink noise (surf & sea-foam wash).
 */
function createOceanNoiseBuffer(
  ctx: AudioContext,
  durationSeconds = 6,
  pinkWeight = 0.5
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSeconds));
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const brownWeight = 1 - pinkWeight;

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);

    // Brown noise integrator state
    let brown = 0;

    // Paul Kellet pink noise state
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;

      // Brown noise (1/f^2)
      brown = (brown + 0.022 * white) / 1.022;
      const brownSample = brown * 3.4;

      // Pink noise (1/f)
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pinkSample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;

      data[i] = clamp(brownSample * brownWeight + pinkSample * pinkWeight, -0.95, 0.95);
    }

    // Crossfade loop edges (~80ms) to guarantee click-free continuous playback
    const fadeSamples = Math.min(Math.floor(sampleRate * 0.08), Math.floor(length / 4));
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const tailIdx = length - fadeSamples + i;
      const blended = data[i] * t + data[tailIdx] * (1 - t);
      data[i] = blended;
      data[tailIdx] = blended;
    }
  }

  return buffer;
}

/**
 * Procedural Web Audio API synthesizer that turns wave physics into dynamic ocean
 * surf, deep-water swells, and tsunami roars without external audio files.
 */
export class TsunamiAudio {
  private audioCtx: AudioContext | null = null;
  private sourceNode: AudioBufferSourceNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private gainNode: GainNode | null = null;

  private enabled = false;
  private preset: TsunamiSoundPreset = 'off';
  private volume = 0.35;
  private bufferPresetPinkWeight: number | null = null;
  private destroyed = false;

  private lastSyncState: WaveAudioSyncState = {
    waveHeight: 48,
    speed: 1,
    consistency: 0.65,
    surgeInterval: 12,
    surgeEnvelope: 0,
    wavePhase: 0,
    isRunning: false,
  };

  private interactionListenersAttached = false;
  private readonly handleUserGesture = () => {
    if (this.destroyed || !this.isActiveDesired()) {
      this.detachInteractionListeners();
      return;
    }
    void this.activateGraph();
  };

  constructor(options?: {
    sound?: boolean;
    soundPreset?: TsunamiSoundPreset;
    volume?: number;
  }) {
    this.configure(options ?? {});
  }

  private getEffectivePreset(): Exclude<TsunamiSoundPreset, 'off'> | null {
    if (!this.enabled || this.preset === 'off') return null;
    return this.preset;
  }

  private isActiveDesired(): boolean {
    return this.getEffectivePreset() !== null && this.volume > 0;
  }

  /**
   * Updates audio configuration (`sound`, `soundPreset`, `volume`) safely.
   */
  public configure(options: {
    sound?: boolean;
    soundPreset?: TsunamiSoundPreset;
    volume?: number;
  }): void {
    if (this.destroyed) return;

    if (typeof options.sound === 'boolean') {
      this.enabled = options.sound;
    }
    if (options.soundPreset !== undefined) {
      this.preset = options.soundPreset;
    }
    if (typeof options.volume === 'number' && Number.isFinite(options.volume)) {
      this.volume = clamp(options.volume, 0, 1);
    }

    const effective = this.getEffectivePreset();
    if (!effective) {
      this.detachInteractionListeners();
      this.muteSmoothly();
      return;
    }

    // Rebuild stereo buffer if preset noise balance changed significantly
    if (this.audioCtx && this.sourceNode && this.bufferPresetPinkWeight !== null) {
      const nextPinkWeight = SOUND_PRESET_PROFILES[effective].pinkWeight;
      if (Math.abs(nextPinkWeight - this.bufferPresetPinkWeight) > 0.08) {
        this.rebuildSourceBuffer(nextPinkWeight);
      }
    }

    if (this.audioCtx && this.audioCtx.state === 'running') {
      this.applyModulation(this.lastSyncState);
    } else {
      this.attachInteractionListeners();
    }
  }

  /**
   * Explicitly enables and resumes the `AudioContext` (call from a user interaction handler
   * to bypass browser autoplay restrictions immediately).
   */
  public async enable(): Promise<boolean> {
    if (this.destroyed) return false;
    this.enabled = true;
    if (this.preset === 'off') {
      this.preset = 'deep-ocean';
    }
    return this.activateGraph();
  }

  /**
   * Pauses/mutes procedural audio without destroying the graph.
   */
  public disable(): void {
    if (this.destroyed) return;
    this.enabled = false;
    this.detachInteractionListeners();
    this.muteSmoothly();
  }

  /**
   * Toggles ocean audio playback on or off.
   */
  public async toggle(force?: boolean): Promise<boolean> {
    if (this.destroyed) return false;
    const nextEnabled = typeof force === 'boolean' ? force : !this.isPlaying();
    if (nextEnabled) {
      return this.enable();
    }
    this.disable();
    return false;
  }

  /**
   * Returns `true` when sound is enabled and the `AudioContext` is actively running.
   */
  public isPlaying(): boolean {
    return (
      !this.destroyed &&
      this.isActiveDesired() &&
      this.audioCtx !== null &&
      this.audioCtx.state === 'running'
    );
  }

  /**
   * Returns `true` when sound is enabled in options (even if awaiting first user gesture).
   */
  public isEnabled(): boolean {
    return this.enabled && this.preset !== 'off';
  }

  /**
   * Synchronizes filter cutoff, Q resonance, and gain smoothly with the visual wave state.
   */
  public syncWaveState(state: WaveAudioSyncState): void {
    if (this.destroyed) return;
    this.lastSyncState = state;
    if (!this.audioCtx || this.audioCtx.state !== 'running') return;
    this.applyModulation(state);
  }

  /**
   * Disconnects nodes, removes event listeners, and closes the `AudioContext`.
   */
  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.detachInteractionListeners();

    if (this.sourceNode) {
      try {
        this.sourceNode.stop();
      } catch {
        // Ignore if already stopped
      }
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }

    if (this.filterNode) {
      this.filterNode.disconnect();
      this.filterNode = null;
    }

    if (this.gainNode) {
      this.gainNode.disconnect();
      this.gainNode = null;
    }

    if (this.audioCtx) {
      if (this.audioCtx.state !== 'closed') {
        void this.audioCtx.close().catch(() => {});
      }
      this.audioCtx = null;
    }
  }

  private async activateGraph(): Promise<boolean> {
    if (this.destroyed) return false;
    const AudioCtx = getAudioContextConstructor();
    if (!AudioCtx) return false;

    const effective = this.getEffectivePreset();
    if (!effective) return false;

    const profile = SOUND_PRESET_PROFILES[effective];

    if (!this.audioCtx) {
      try {
        this.audioCtx = new AudioCtx();
      } catch {
        return false;
      }
    }

    if (!this.filterNode || !this.gainNode || !this.sourceNode) {
      const ctx = this.audioCtx;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = profile.minCutoffHz;
      filter.Q.value = profile.baseQ;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      const buffer = createOceanNoiseBuffer(ctx, 6, profile.pinkWeight);
      this.bufferPresetPinkWeight = profile.pinkWeight;

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start(0);

      this.filterNode = filter;
      this.gainNode = gain;
      this.sourceNode = source;
    }

    if (this.audioCtx.state === 'suspended') {
      try {
        await this.audioCtx.resume();
      } catch {
        // Autoplay blocked until next user gesture; keep listeners attached
        if (!this.destroyed) {
          this.attachInteractionListeners();
        }
        return false;
      }
    }

    if (this.destroyed || !this.audioCtx) {
      return false;
    }

    if (this.audioCtx.state === 'running') {
      this.detachInteractionListeners();
      this.applyModulation(this.lastSyncState);
      return true;
    }

    return false;
  }

  private rebuildSourceBuffer(pinkWeight: number): void {
    if (!this.audioCtx || !this.filterNode) return;

    if (this.sourceNode) {
      try {
        this.sourceNode.stop();
      } catch {
        // Ignore
      }
      this.sourceNode.disconnect();
    }

    const buffer = createOceanNoiseBuffer(this.audioCtx, 6, pinkWeight);
    this.bufferPresetPinkWeight = pinkWeight;

    const nextSource = this.audioCtx.createBufferSource();
    nextSource.buffer = buffer;
    nextSource.loop = true;
    nextSource.connect(this.filterNode);
    nextSource.start(0);
    this.sourceNode = nextSource;
  }

  private applyModulation(state: WaveAudioSyncState): void {
    if (!this.audioCtx || !this.filterNode || !this.gainNode) return;

    const now = this.audioCtx.currentTime;
    const effective = this.getEffectivePreset();

    if (!effective || !state.isRunning || this.volume <= 0) {
      this.gainNode.gain.setTargetAtTime(0, now, 0.12);
      return;
    }

    const profile = SOUND_PRESET_PROFILES[effective];

    // Natural breathing surf cycle driven by the wave engine's horizontal phase
    const tideBreath = 0.5 + 0.5 * Math.sin(state.wavePhase * 0.85);
    const heightFactor = clamp(state.waveHeight / 85, 0.12, 1.45);
    const speedFactor = clamp(Math.abs(state.speed) / 1.4, 0.08, 1.6);
    const choppiness = 1 - clamp(state.consistency, 0, 1);

    // Combine rhythmic wave swell + periodic tsunami surge envelope
    const swellEnergy = clamp(
      tideBreath * 0.45 * heightFactor * (0.65 + speedFactor * 0.35) +
        state.surgeEnvelope * 0.85,
      0,
      1.35
    );

    const cutoffSpan = profile.maxCutoffHz - profile.minCutoffHz;
    const chopBoostHz = choppiness * 260;
    const targetCutoff = clamp(
      profile.minCutoffHz + cutoffSpan * clamp(swellEnergy, 0, 1.2) + chopBoostHz,
      70,
      3600
    );

    const targetQ = clamp(
      profile.baseQ + choppiness * 0.85 + state.surgeEnvelope * 0.5,
      0.5,
      4.5
    );

    const surgeMultiplier = 1 + state.surgeEnvelope * profile.surgeGainBoost;
    const energyGain = 0.42 + 0.58 * clamp(swellEnergy, 0, 1.1);
    const targetGain = clamp(
      this.volume * profile.baseGain * energyGain * surgeMultiplier * (0.75 + heightFactor * 0.25),
      0,
      1
    );

    // Smooth exponential approach (no clicks or zipper noise when sliders change)
    this.filterNode.frequency.setTargetAtTime(targetCutoff, now, 0.1);
    this.filterNode.Q.setTargetAtTime(targetQ, now, 0.12);
    this.gainNode.gain.setTargetAtTime(targetGain, now, 0.12);
  }

  private muteSmoothly(): void {
    if (!this.audioCtx || !this.gainNode) return;
    const now = this.audioCtx.currentTime;
    this.gainNode.gain.setTargetAtTime(0, now, 0.08);
  }

  private attachInteractionListeners(): void {
    if (this.interactionListenersAttached || typeof window === 'undefined') return;
    this.interactionListenersAttached = true;
    window.addEventListener('pointerdown', this.handleUserGesture, { passive: true });
    window.addEventListener('click', this.handleUserGesture, { passive: true });
    window.addEventListener('keydown', this.handleUserGesture, { passive: true });
  }

  private detachInteractionListeners(): void {
    if (!this.interactionListenersAttached || typeof window === 'undefined') return;
    this.interactionListenersAttached = false;
    window.removeEventListener('pointerdown', this.handleUserGesture);
    window.removeEventListener('click', this.handleUserGesture);
    window.removeEventListener('keydown', this.handleUserGesture);
  }
}
