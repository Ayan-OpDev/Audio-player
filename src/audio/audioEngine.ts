import {
  ALL_MODS_BY_ID,
  EQ_FREQUENCIES,
  NORMAL_MOD,
  computeModEffectiveRate,
  createDistortionCurve,
} from './presets';
import {
  AudioModPreset,
  EngineTelemetry,
  ImpulseType,
  RetuneMode,
} from './types';

export interface EnergyFrame {
  bass: number; // 0..1
  mid: number; // 0..1
  treble: number; // 0..1
  overall: number; // 0..1
  freqData: Uint8Array;
  timeData: Uint8Array;
}

export interface EngineCallbacks {
  onTimeUpdate: (currentTime: number, duration: number) => void;
  onEnded: () => void;
  onError: (message: string) => void;
  onPlayingChange: (isPlaying: boolean) => void;
  onTelemetryChange?: (telemetry: EngineTelemetry) => void;
}

export interface ModApplyState {
  modId: string;
  intensity: number;
  rateOverride: number | null;
  rainOverlay: number;
  reverbOverlay: number;
  retuneMode: RetuneMode;
}

/**
 * Memory- and CPU-efficient singleton Web Audio DSP engine.
 * - Uses HTMLAudioElement streaming via Object URLs (never decodes whole files into RAM).
 * - Only decodes a PCM AudioBuffer when the user activates 24. Reverse / Backwards,
 *   and immediately releases it when leaving Reverse mode or switching tracks.
 * - Reuses pre-allocated FFT typed arrays every animation frame (zero GC churn).
 * - Uses smooth exponential parameter transitions to prevent pops/clicks when changing mods or EQ.
 */
export class AetherAudioEngine {
  private audioEl: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private inputBus: GainNode | null = null;

  // DSP chain nodes
  private driveGain: GainNode | null = null;
  private highpass: BiquadFilterNode | null = null;
  private lowpass: BiquadFilterNode | null = null;
  private modBass: BiquadFilterNode | null = null;
  private modMid: BiquadFilterNode | null = null;
  private modTreble: BiquadFilterNode | null = null;
  private waveshaper: WaveShaperNode | null = null;
  private eqBands: BiquadFilterNode[] = [];
  private preampGain: GainNode | null = null;
  private chopGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private wetGain: GainNode | null = null;
  private panner: StereoPannerNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;

  // LFO & Ambience layers (created lazily)
  private panLfo: OscillatorNode | null = null;
  private panLfoGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private crackleSource: AudioBufferSourceNode | null = null;
  private crackleGain: GainNode | null = null;
  private impulseCache = new Map<ImpulseType, AudioBuffer>();

  // Modulation timers for wow/flutter & chopped stutter
  private modTimer: number | null = null;
  private flutterPhase = 0;

  // Pre-allocated FFT buffers (reused every frame)
  private freqBuffer: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(512));
  private timeBuffer: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(512));
  private energySnapshot: EnergyFrame = {
    bass: 0,
    mid: 0,
    treble: 0,
    overall: 0,
    freqData: this.freqBuffer,
    timeData: this.timeBuffer,
  };

  // State
  private currentBlob: Blob | null = null;
  private currentObjectUrl: string | null = null;
  private currentStreamUrl: string | null = null;
  private reversedBuffer: AudioBuffer | null = null;
  private reversedSource: AudioBufferSourceNode | null = null;
  private reversedOffsetSec = 0;
  private reversedStartCtxTime = 0;
  private isPlayingState = false;
  private currentModState: ModApplyState = {
    modId: 'normal',
    intensity: 1,
    rateOverride: null,
    rainOverlay: 0,
    reverbOverlay: 0,
    retuneMode: '432',
  };
  private currentEqGains: number[] = Array(10).fill(0);
  private currentPreampDb = 0;
  private currentVolume = 0.78;
  private isMuted = false;
  private ecoMode = false;
  private reverseRafTimer: number | null = null;
  private callbacks: EngineCallbacks;

  constructor(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
    this.audioEl = new Audio();
    this.audioEl.preload = 'metadata';
    this.audioEl.crossOrigin = 'anonymous';
    this.bindAudioElementEvents();
  }

  private bindAudioElementEvents(): void {
    this.audioEl.addEventListener('timeupdate', () => {
      if (this.isReverseActive()) return;
      this.callbacks.onTimeUpdate(this.audioEl.currentTime, this.audioEl.duration || 0);
    });
    this.audioEl.addEventListener('loadedmetadata', () => {
      if (!this.isReverseActive()) {
        this.callbacks.onTimeUpdate(this.audioEl.currentTime, this.audioEl.duration || 0);
      }
    });
    this.audioEl.addEventListener('ended', () => {
      if (this.isReverseActive()) return;
      this.isPlayingState = false;
      this.callbacks.onPlayingChange(false);
      this.callbacks.onEnded();
    });
    this.audioEl.addEventListener('error', () => {
      this.isPlayingState = false;
      this.callbacks.onPlayingChange(false);
      this.callbacks.onError('Could not decode this audio file format in the browser.');
    });
    this.audioEl.addEventListener('play', () => {
      this.isPlayingState = true;
      this.callbacks.onPlayingChange(true);
    });
    this.audioEl.addEventListener('pause', () => {
      if (!this.isReverseActive()) {
        this.isPlayingState = false;
        this.callbacks.onPlayingChange(false);
      }
    });
  }

  private ensureContext(): AudioContext {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx({ latencyHint: 'playback' });
    this.ctx = ctx;

    // Build modular DSP graph once
    this.sourceNode = ctx.createMediaElementSource(this.audioEl);
    this.inputBus = ctx.createGain();
    this.driveGain = ctx.createGain();

    this.highpass = ctx.createBiquadFilter();
    this.highpass.type = 'highpass';
    this.highpass.frequency.value = 20;
    this.highpass.Q.value = 0.7;

    this.lowpass = ctx.createBiquadFilter();
    this.lowpass.type = 'lowpass';
    this.lowpass.frequency.value = 20000;
    this.lowpass.Q.value = 0.7;

    this.modBass = ctx.createBiquadFilter();
    this.modBass.type = 'lowshelf';
    this.modBass.frequency.value = 95;
    this.modBass.gain.value = 0;

    this.modMid = ctx.createBiquadFilter();
    this.modMid.type = 'peaking';
    this.modMid.frequency.value = 1000;
    this.modMid.Q.value = 0.9;
    this.modMid.gain.value = 0;

    this.modTreble = ctx.createBiquadFilter();
    this.modTreble.type = 'highshelf';
    this.modTreble.frequency.value = 6000;
    this.modTreble.gain.value = 0;

    this.waveshaper = ctx.createWaveShaper();
    this.waveshaper.oversample = 'none'; // saves CPU significantly
    this.waveshaper.curve = null;

    this.eqBands = EQ_FREQUENCIES.map((freq, idx) => {
      const f = ctx.createBiquadFilter();
      if (idx === 0) f.type = 'lowshelf';
      else if (idx === EQ_FREQUENCIES.length - 1) f.type = 'highshelf';
      else f.type = 'peaking';
      f.frequency.value = freq;
      f.Q.value = idx === 0 || idx === EQ_FREQUENCIES.length - 1 ? 0.8 : 1.4;
      f.gain.value = this.currentEqGains[idx] ?? 0;
      return f;
    });

    this.preampGain = ctx.createGain();
    this.preampGain.gain.value = this.dbToLinear(this.currentPreampDb);

    this.chopGain = ctx.createGain();
    this.chopGain.gain.value = 1;

    this.dryGain = ctx.createGain();
    this.dryGain.gain.value = 1;

    this.convolver = ctx.createConvolver();
    this.wetGain = ctx.createGain();
    this.wetGain.gain.value = 0;

    this.panner = ctx.createStereoPanner();
    this.panner.pan.value = 0;

    // 8D Orbit LFO
    this.panLfo = ctx.createOscillator();
    this.panLfo.type = 'sine';
    this.panLfo.frequency.value = 0.14;
    this.panLfoGain = ctx.createGain();
    this.panLfoGain.gain.value = 0;
    this.panLfo.connect(this.panLfoGain);
    this.panLfoGain.connect(this.panner.pan);
    this.panLfo.start();

    // Safety ceiling limiter (prevents harsh clipping on Overdrive/Burnt/Bass Boost)
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -4;
    this.compressor.knee.value = 14;
    this.compressor.ratio.value = 10;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.16;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.isMuted ? 0 : this.currentVolume;

    this.analyser = ctx.createAnalyser();
    this.setEcoMode(this.ecoMode);
    this.analyser.smoothingTimeConstant = 0.8;

    // Connect chain
    this.sourceNode.connect(this.inputBus);
    this.inputBus.connect(this.driveGain);
    this.driveGain.connect(this.highpass);
    this.highpass.connect(this.lowpass);
    this.lowpass.connect(this.modBass);
    this.modBass.connect(this.modMid);
    this.modMid.connect(this.modTreble);
    this.modTreble.connect(this.waveshaper);

    let lastNode: AudioNode = this.waveshaper;
    for (const band of this.eqBands) {
      lastNode.connect(band);
      lastNode = band;
    }

    lastNode.connect(this.preampGain);
    this.preampGain.connect(this.chopGain);

    // Parallel dry/wet reverb routing
    this.chopGain.connect(this.dryGain);
    this.dryGain.connect(this.panner);

    this.chopGain.connect(this.convolver);
    this.convolver.connect(this.wetGain);
    this.wetGain.connect(this.panner);

    this.panner.connect(this.compressor);
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    // Apply current settings smoothly
    this.applyMod(this.currentModState);
    this.emitTelemetry();
    return ctx;
  }

  private dbToLinear(db: number): number {
    return Math.pow(10, db / 20);
  }

  private getActiveMod(): AudioModPreset {
    return ALL_MODS_BY_ID[this.currentModState.modId] ?? NORMAL_MOD;
  }

  private isReverseActive(): boolean {
    return Boolean(this.getActiveMod().params.reverse);
  }

  private getOrCreateImpulse(type: ImpulseType): AudioBuffer | null {
    if (type === 'none' || !this.ctx) return null;
    const cached = this.impulseCache.get(type);
    if (cached) return cached;

    const sr = this.ctx.sampleRate;
    const specs: Record<Exclude<ImpulseType, 'none'>, { seconds: number; decay: number; lp: number }> = {
      room: { seconds: 0.75, decay: 3.1, lp: 6500 },
      hall: { seconds: 2.35, decay: 2.1, lp: 5200 },
      stadium: { seconds: 3.4, decay: 1.75, lp: 4200 },
      mall: { seconds: 3.8, decay: 1.45, lp: 3100 },
      underwater: { seconds: 2.6, decay: 1.9, lp: 900 },
      dream: { seconds: 3.6, decay: 1.35, lp: 3800 },
    };

    const spec = specs[type];
    const length = Math.max(1024, Math.floor(sr * spec.seconds));
    const buffer = this.ctx.createBuffer(2, length, sr);
    const lpAlpha = Math.min(0.95, Math.max(0.05, (2 * Math.PI * spec.lp) / sr));

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let prev = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, spec.decay);
        const white = Math.random() * 2 - 1;
        prev += lpAlpha * (white - prev);
        data[i] = prev * env * 0.72;
      }
    }

    this.impulseCache.set(type, buffer);
    return buffer;
  }

  private ensureRainLayer(): void {
    if (!this.ctx || !this.masterGain || this.rainSource) return;
    const sr = this.ctx.sampleRate;
    const len = sr * 3; // compact 3s seamless loop (~500 KB)
    const buffer = this.ctx.createBuffer(2, len, sr);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      // Pink-ish noise for realistic warm rain
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.018) * 1.4));
      }
    }

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 0.55;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;

    this.rainSource = this.ctx.createBufferSource();
    this.rainSource.buffer = buffer;
    this.rainSource.loop = true;
    this.rainSource.connect(filter);
    filter.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    this.rainSource.start();
  }

  private ensureCrackleLayer(): void {
    if (!this.ctx || !this.masterGain || this.crackleSource) return;
    const sr = this.ctx.sampleRate;
    const len = sr * 3;
    const buffer = this.ctx.createBuffer(1, len, sr);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < len; i++) {
      let s = (Math.random() * 2 - 1) * 0.045; // faint analog tape hiss
      if (Math.random() < 0.0014) {
        s += (Math.random() * 2 - 1) * (0.28 + Math.random() * 0.4); // vinyl pop
      }
      data[i] = s;
    }

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1200;

    this.crackleGain = this.ctx.createGain();
    this.crackleGain.gain.value = 0;

    this.crackleSource = this.ctx.createBufferSource();
    this.crackleSource.buffer = buffer;
    this.crackleSource.loop = true;
    this.crackleSource.connect(hp);
    hp.connect(this.crackleGain);
    this.crackleGain.connect(this.masterGain);
    this.crackleSource.start();
  }

  public async loadTrackBlob(blob: Blob, autoPlay = false): Promise<number> {
    this.stopReversedPlayback();
    this.freeReversedBuffer();

    // Revoke previous object URL immediately to prevent RAM leaks
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }

    this.currentStreamUrl = null;
    this.currentBlob = blob;
    this.currentObjectUrl = URL.createObjectURL(blob);
    this.audioEl.src = this.currentObjectUrl;
    this.audioEl.load();

    const duration = await new Promise<number>((resolve) => {
      const done = () => {
        this.audioEl.removeEventListener('loadedmetadata', done);
        this.audioEl.removeEventListener('error', done);
        resolve(Number.isFinite(this.audioEl.duration) ? this.audioEl.duration : 0);
      };
      this.audioEl.addEventListener('loadedmetadata', done);
      this.audioEl.addEventListener('error', done);
      window.setTimeout(done, 1500);
    });

    this.applyPlaybackRateToElement();
    this.emitTelemetry();

    if (autoPlay) {
      await this.play();
    }
    return duration;
  }

  /**
   * Streams audio directly from a same-origin URL (used by Android native SAF interceptor)
   * without duplicating file bytes into JS RAM.
   */
  public async loadTrackUrl(url: string, autoPlay = false): Promise<number> {
    this.stopReversedPlayback();
    this.freeReversedBuffer();

    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }

    this.currentBlob = null;
    this.currentStreamUrl = url;
    this.audioEl.src = url;
    this.audioEl.load();

    const duration = await new Promise<number>((resolve) => {
      const done = () => {
        this.audioEl.removeEventListener('loadedmetadata', done);
        this.audioEl.removeEventListener('error', done);
        resolve(Number.isFinite(this.audioEl.duration) ? this.audioEl.duration : 0);
      };
      this.audioEl.addEventListener('loadedmetadata', done);
      this.audioEl.addEventListener('error', done);
      window.setTimeout(done, 2000);
    });

    this.applyPlaybackRateToElement();
    this.emitTelemetry();

    if (autoPlay) {
      await this.play();
    }
    return duration;
  }

  private async ensureReversedBuffer(): Promise<AudioBuffer | null> {
    if (this.reversedBuffer) return this.reversedBuffer;
    if (!this.currentBlob && !this.currentStreamUrl) return null;
    const ctx = this.ensureContext();
    try {
      const arrayBuf = this.currentBlob
        ? await this.currentBlob.arrayBuffer()
        : await fetch(this.currentStreamUrl!).then((res) => {
            if (!res.ok) throw new Error('Stream fetch failed');
            return res.arrayBuffer();
          });
      const decoded = await ctx.decodeAudioData(arrayBuf);
      // Reverse PCM samples in place (zero extra buffer copy!)
      for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
        decoded.getChannelData(ch).reverse();
      }
      this.reversedBuffer = decoded;
      this.emitTelemetry();
      return decoded;
    } catch {
      this.callbacks.onError('Could not decode audio buffer for Reverse mode.');
      return null;
    }
  }

  private freeReversedBuffer(): void {
    if (this.reversedBuffer) {
      this.reversedBuffer = null;
      this.emitTelemetry();
    }
  }

  private stopReversedPlayback(): void {
    if (this.reverseRafTimer !== null) {
      window.clearInterval(this.reverseRafTimer);
      this.reverseRafTimer = null;
    }
    if (this.reversedSource) {
      try {
        this.reversedSource.onended = null;
        this.reversedSource.stop();
        this.reversedSource.disconnect();
      } catch {
        // already stopped
      }
      this.reversedSource = null;
    }
  }

  private async startReversedPlayback(offsetSec?: number): Promise<void> {
    const ctx = this.ensureContext();
    const buf = await this.ensureReversedBuffer();
    if (!buf || !this.inputBus) return;

    this.audioEl.pause();
    this.stopReversedPlayback();

    const startOffset = Math.max(0, Math.min(buf.duration - 0.05, offsetSec ?? this.reversedOffsetSec));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const rate = computeModEffectiveRate(
      this.getActiveMod(),
      this.currentModState.intensity,
      this.currentModState.rateOverride,
      this.currentModState.retuneMode
    );
    src.playbackRate.value = rate;
    src.connect(this.inputBus);

    this.reversedSource = src;
    this.reversedOffsetSec = startOffset;
    this.reversedStartCtxTime = ctx.currentTime;
    this.isPlayingState = true;
    this.callbacks.onPlayingChange(true);

    src.onended = () => {
      if (this.reversedSource === src && this.isPlayingState) {
        this.reversedOffsetSec = 0;
        this.isPlayingState = false;
        this.callbacks.onPlayingChange(false);
        this.callbacks.onEnded();
      }
    };

    src.start(0, startOffset);
    this.reverseRafTimer = window.setInterval(() => {
      if (!this.ctx || !this.reversedBuffer || !this.isPlayingState) return;
      const elapsed = (this.ctx.currentTime - this.reversedStartCtxTime) * rate;
      const pos = Math.min(this.reversedBuffer.duration, this.reversedOffsetSec + elapsed);
      this.callbacks.onTimeUpdate(pos, this.reversedBuffer.duration);
    }, 180);
  }

  public async play(): Promise<void> {
    if (!this.currentObjectUrl && !this.currentStreamUrl) return;
    this.ensureContext();

    if (this.isReverseActive()) {
      await this.startReversedPlayback(this.reversedOffsetSec);
      return;
    }

    try {
      await this.audioEl.play();
      this.isPlayingState = true;
      this.callbacks.onPlayingChange(true);
    } catch {
      this.isPlayingState = false;
      this.callbacks.onPlayingChange(false);
    }
  }

  public pause(): void {
    if (this.isReverseActive() && this.ctx && this.reversedSource) {
      const rate = this.reversedSource.playbackRate.value;
      this.reversedOffsetSec += (this.ctx.currentTime - this.reversedStartCtxTime) * rate;
      this.stopReversedPlayback();
      this.isPlayingState = false;
      this.callbacks.onPlayingChange(false);
      return;
    }
    this.audioEl.pause();
    this.isPlayingState = false;
    this.callbacks.onPlayingChange(false);
  }

  public seek(seconds: number): void {
    if (!Number.isFinite(seconds)) return;
    if (this.isReverseActive() && this.reversedBuffer) {
      const target = Math.max(0, Math.min(this.reversedBuffer.duration, seconds));
      this.reversedOffsetSec = target;
      if (this.isPlayingState) {
        void this.startReversedPlayback(target);
      } else {
        this.callbacks.onTimeUpdate(target, this.reversedBuffer.duration);
      }
      return;
    }
    const dur = this.audioEl.duration || 0;
    this.audioEl.currentTime = Math.max(0, Math.min(dur, seconds));
    this.callbacks.onTimeUpdate(this.audioEl.currentTime, dur);
  }

  public setVolume(vol: number): void {
    this.currentVolume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain) {
      const target = this.isMuted ? 0 : this.currentVolume;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
    }
    this.audioEl.volume = 1; // volume controlled post-FX in Web Audio graph
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.currentVolume, this.ctx.currentTime, 0.03);
    }
  }

  public setPreamp(db: number): void {
    this.currentPreampDb = Math.max(-12, Math.min(12, db));
    if (this.ctx && this.preampGain) {
      this.preampGain.gain.setTargetAtTime(
        this.dbToLinear(this.currentPreampDb),
        this.ctx.currentTime,
        0.04
      );
    }
  }

  public setEqGains(gains: number[]): void {
    this.currentEqGains = gains.slice(0, 10);
    if (!this.ctx || this.eqBands.length === 0) return;
    const now = this.ctx.currentTime;
    this.eqBands.forEach((band, i) => {
      const val = Math.max(-12, Math.min(12, this.currentEqGains[i] ?? 0));
      band.gain.setTargetAtTime(val, now, 0.06);
    });
  }

  public setEcoMode(eco: boolean): void {
    this.ecoMode = eco;
    if (this.analyser) {
      const size = eco ? 512 : 1024;
      if (this.analyser.fftSize !== size) {
        this.analyser.fftSize = size;
        const binCount = this.analyser.frequencyBinCount;
        this.freqBuffer = new Uint8Array(new ArrayBuffer(binCount));
        this.timeBuffer = new Uint8Array(new ArrayBuffer(binCount));
        this.energySnapshot.freqData = this.freqBuffer;
        this.energySnapshot.timeData = this.timeBuffer;
      }
    }
    this.emitTelemetry();
  }

  private applyPlaybackRateToElement(): void {
    const mod = this.getActiveMod();
    const rate = computeModEffectiveRate(
      mod,
      this.currentModState.intensity,
      this.currentModState.rateOverride,
      this.currentModState.retuneMode
    );
    const el = this.audioEl as HTMLAudioElement & {
      preservesPitch?: boolean;
      mozPreservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    const preserve = mod.params.preservesPitch;
    if ('preservesPitch' in el) el.preservesPitch = preserve;
    if ('mozPreservesPitch' in el) el.mozPreservesPitch = preserve;
    if ('webkitPreservesPitch' in el) el.webkitPreservesPitch = preserve;
    this.audioEl.playbackRate = rate;

    if (this.reversedSource) {
      this.reversedSource.playbackRate.value = rate;
    }
  }

  public applyMod(state: ModApplyState): void {
    const prevMod = this.getActiveMod();
    this.currentModState = { ...state };
    const mod = this.getActiveMod();
    const wasReverse = prevMod.params.reverse;
    const nowReverse = mod.params.reverse;

    this.applyPlaybackRateToElement();

    if (!this.ctx || !this.driveGain || !this.highpass || !this.lowpass ||
        !this.modBass || !this.modMid || !this.modTreble || !this.waveshaper ||
        !this.dryGain || !this.wetGain || !this.convolver || !this.panLfo || !this.panLfoGain ||
        !this.chopGain) {
      return;
    }

    const now = this.ctx.currentTime;
    const tc = 0.085; // ~250ms smooth pop-free settling
    const k = Math.max(0, Math.min(1.5, state.intensity));
    const p = mod.params;

    // Smooth core EQ/filter parameters
    this.driveGain.gain.setTargetAtTime(this.dbToLinear(p.driveGainDb * k), now, tc);
    this.modBass.gain.setTargetAtTime(p.bassDb * k, now, tc);
    this.modMid.gain.setTargetAtTime(p.midDb * k, now, tc);
    this.modTreble.gain.setTargetAtTime(p.trebleDb * k, now, tc);

    const hpTarget = 20 + (p.highpassHz - 20) * Math.min(1, k);
    const lpTarget = Math.max(320, 20000 - (20000 - p.lowpassHz) * Math.min(1, k));
    this.highpass.frequency.setTargetAtTime(hpTarget, now, tc);
    this.lowpass.frequency.setTargetAtTime(lpTarget, now, tc);
    this.lowpass.Q.setTargetAtTime(0.7 + (p.lowpassQ - 0.7) * Math.min(1, k), now, tc);

    // Waveshaper
    if (p.distortionMode !== 'none' && k > 0.05) {
      this.waveshaper.curve = createDistortionCurve(
        p.distortionMode,
        Math.min(1, p.distortionAmount * k)
      );
    } else {
      this.waveshaper.curve = null;
    }

    // Reverb impulse & wet/dry blend
    const totalWet = Math.min(0.85, p.reverbMix * k + state.reverbOverlay);
    if (totalWet > 0.01) {
      const irType: ImpulseType = p.impulse !== 'none' ? p.impulse : 'hall';
      const ir = this.getOrCreateImpulse(irType);
      if (ir && this.convolver.buffer !== ir) {
        this.convolver.buffer = ir;
      }
    }
    this.wetGain.gain.setTargetAtTime(totalWet, now, tc);
    this.dryGain.gain.setTargetAtTime(1 - totalWet * 0.42, now, tc);

    // 8D Stereo Panning LFO
    if (p.panRateHz > 0 && k > 0.05) {
      this.panLfo.frequency.setTargetAtTime(p.panRateHz, now, tc);
      this.panLfoGain.gain.setTargetAtTime(Math.min(1, p.panDepth * k), now, tc);
    } else {
      this.panLfoGain.gain.setTargetAtTime(0, now, tc);
      if (this.panner) this.panner.pan.setTargetAtTime(0, now, tc);
    }

    // Rain / Ambience layer (lazy creation only when needed!)
    const totalRain = Math.min(0.85, p.rainMix * k + state.rainOverlay);
    if (totalRain > 0.01) {
      this.ensureRainLayer();
      this.rainGain?.gain.setTargetAtTime(totalRain * 0.42, now, 0.14);
    } else if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(0, now, 0.14);
    }

    // Vinyl / Tape crackle layer
    const totalCrackle = Math.min(0.85, p.crackleMix * k);
    if (totalCrackle > 0.01) {
      this.ensureCrackleLayer();
      this.crackleGain?.gain.setTargetAtTime(totalCrackle * 0.28, now, 0.14);
    } else if (this.crackleGain) {
      this.crackleGain.gain.setTargetAtTime(0, now, 0.14);
    }

    // Start/stop lightweight JS modulation timer ONLY for wow/flutter or chopped gate
    if (this.modTimer !== null) {
      window.clearInterval(this.modTimer);
      this.modTimer = null;
    }
    this.chopGain.gain.setTargetAtTime(1, now, 0.05);

    if ((p.flutterDepth > 0 || p.chopRateHz > 0) && k > 0.05) {
      this.modTimer = window.setInterval(() => {
        if (!this.isPlayingState || !this.ctx || !this.chopGain) return;
        this.flutterPhase += 0.05;
        if (p.flutterDepth > 0 && !nowReverse) {
          const base = computeModEffectiveRate(
            mod,
            this.currentModState.intensity,
            this.currentModState.rateOverride,
            this.currentModState.retuneMode
          );
          const wobble = Math.sin(this.flutterPhase * 3.1) * 0.008 * p.flutterDepth * k +
                         Math.sin(this.flutterPhase * 7.7) * 0.003 * p.flutterDepth * k;
          this.audioEl.playbackRate = Math.max(0.45, Math.min(2.0, base + wobble));
        }
        if (p.chopRateHz > 0) {
          const phase = (this.flutterPhase * p.chopRateHz) % 1;
          // Crisp rhythmic stutter dip
          const gate = phase > 0.72 && phase < 0.88 ? 0.16 : 1.0;
          this.chopGain.gain.setTargetAtTime(gate, this.ctx.currentTime, 0.018);
        }
      }, 50);
    }

    // Handle entering/leaving Reverse mode cleanly
    if (nowReverse && !wasReverse && (this.currentBlob || this.currentStreamUrl)) {
      const wasPlaying = this.isPlayingState;
      this.reversedOffsetSec = 0;
      if (wasPlaying) {
        void this.startReversedPlayback(0);
      } else {
        void this.ensureReversedBuffer().then((buf) => {
          if (buf) this.callbacks.onTimeUpdate(0, buf.duration);
        });
      }
    } else if (!nowReverse && wasReverse) {
      const wasPlaying = this.isPlayingState;
      this.stopReversedPlayback();
      this.freeReversedBuffer(); // Immediately reclaim PCM RAM!
      if (wasPlaying) {
        void this.play();
      }
    }

    this.emitTelemetry();
  }

  public getEnergyMetrics(): EnergyFrame {
    if (!this.analyser || !this.isPlayingState) {
      // Smoothly decay visual energy to zero when paused
      this.energySnapshot.bass *= 0.88;
      this.energySnapshot.mid *= 0.88;
      this.energySnapshot.treble *= 0.88;
      this.energySnapshot.overall *= 0.88;
      for (let i = 0; i < this.freqBuffer.length; i++) {
        this.freqBuffer[i] = Math.floor(this.freqBuffer[i] * 0.86);
      }
      return this.energySnapshot;
    }

    this.analyser.getByteFrequencyData(this.freqBuffer);
    this.analyser.getByteTimeDomainData(this.timeBuffer);

    const len = this.freqBuffer.length;
    const bassEnd = Math.max(4, Math.floor(len * 0.09));
    const midEnd = Math.max(bassEnd + 8, Math.floor(len * 0.42));

    let bassSum = 0;
    for (let i = 0; i < bassEnd; i++) bassSum += this.freqBuffer[i];
    let midSum = 0;
    for (let i = bassEnd; i < midEnd; i++) midSum += this.freqBuffer[i];
    let trebleSum = 0;
    for (let i = midEnd; i < len; i++) trebleSum += this.freqBuffer[i];

    this.energySnapshot.bass = bassSum / (bassEnd * 255);
    this.energySnapshot.mid = midSum / ((midEnd - bassEnd) * 255);
    this.energySnapshot.treble = trebleSum / ((len - midEnd) * 255);
    this.energySnapshot.overall =
      this.energySnapshot.bass * 0.5 +
      this.energySnapshot.mid * 0.35 +
      this.energySnapshot.treble * 0.15;

    return this.energySnapshot;
  }

  public getTelemetry(): EngineTelemetry {
    const perfMem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    const reversedBytes = this.reversedBuffer
      ? this.reversedBuffer.length * this.reversedBuffer.numberOfChannels * 4
      : 0;
    return {
      sampleRate: this.ctx?.sampleRate ?? 44100,
      fftSize: this.ecoMode ? 512 : 1024,
      bufferMode: this.reversedBuffer ? 'Reversed PCM' : 'Streamed',
      objectUrlsActive: this.currentObjectUrl || this.currentStreamUrl ? 1 : 0,
      reversedBufferMB: Math.round((reversedBytes / (1024 * 1024)) * 10) / 10,
      jsHeapMB: perfMem ? Math.round((perfMem.usedJSHeapSize / (1024 * 1024)) * 10) / 10 : null,
    };
  }

  private emitTelemetry(): void {
    this.callbacks.onTelemetryChange?.(this.getTelemetry());
  }

  public dispose(): void {
    this.stopReversedPlayback();
    this.freeReversedBuffer();
    if (this.modTimer !== null) {
      window.clearInterval(this.modTimer);
      this.modTimer = null;
    }
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }
    try {
      this.panLfo?.stop();
      this.rainSource?.stop();
      this.crackleSource?.stop();
      void this.ctx?.close();
    } catch {
      // ignore teardown errors
    }
    this.ctx = null;
  }
}
