/**
 * Realistic acoustic synthesizer for the Mattakokilā tensegrity instrument:
 *   1. Extended Karplus-Strong physical-modeling waveguide buffer per pluck
 *      - Pick-position comb filtering, tensioned steel stiffness shimmer,
 *        plain vs wound wire damping, and fractional-delay tuning.
 *      - Real-time pitch morphing via playbackRate bends fundamental + ALL
 *        overtones together identically to tightening/loosening real wire tension!
 *   2. Brass-sphere + hollow CFRP-tube resonant body filter bank.
 *   3. Electromagnetic sustain coil harmonic feedback oscillator bed
 *      (crossfades seamlessly when Sustain or Freeze pedals engage).
 *   4. Real AnalyserNode waveform telemetry + MediaRecorder live audio capture.
 */

interface ActiveVoice {
  wireIndex: number;
  baseGain: number;
  initialFreq: number;
  currentFreq: number;
  frozen: boolean;
  sustained: boolean;
  ksSource: AudioBufferSourceNode | null;
  sustainOscs: OscillatorNode[];
  sustainBus: GainNode;
  voiceBus: GainNode;
  panner: StereoPannerNode;
  filter: BiquadFilterNode;
  cleanupTimer: number | null;
}

export interface RecordingResult {
  url: string;
  mimeType: string;
  durationSec: number;
  ext: string;
}

export class MattakokilaSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private recordDest: MediaStreamAudioDestinationNode | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private recordStartedAt = 0;

  private voices: Map<number, ActiveVoice> = new Map();
  private ksCache: Map<string, AudioBuffer> = new Map();
  private sustainOn = false;
  private freezeOn = false;
  private volume = 0.62;
  private reverbMix = 0.44;
  private muted = false;
  private wakeListeners: Set<() => void> = new Set();

  /** Tracks per-wire visual excitation independently even before AudioContext unlocks. */
  public wireEnergies: Float32Array = new Float32Array(80);
  public wirePhases: Float32Array = new Float32Array(80);
  public wireFreqs: Float32Array = new Float32Array(80);
  public wireFrozen: Uint8Array = new Uint8Array(80);

  private timeDomainBuf: Float32Array<ArrayBuffer> = new Float32Array(
    new ArrayBuffer(256 * 4)
  );

  public subscribeWake(cb: () => void): () => void {
    this.wakeListeners.add(cb);
    return () => {
      this.wakeListeners.delete(cb);
    };
  }

  private notifyWake(): void {
    this.wakeListeners.forEach((cb) => cb());
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }

      // Acoustic signal path:
      // Dry + Lush Stereo Plate-Hall -> Warm Resonant Body EQ -> Gentle Silk Saturation -> Soft Compressor
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      this.dryGain = this.ctx.createGain();
      this.dryGain.gain.value = 1 - this.reverbMix * 0.28;

      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = this.reverbMix;

      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.createHallImpulse(this.ctx, 3.6, 2.7);

      // Hollow CFRP tube + machined brass acoustic warmth (balanced, open, never boxy)
      const tubeBody = this.ctx.createBiquadFilter();
      tubeBody.type = 'peaking';
      tubeBody.frequency.value = 185;
      tubeBody.Q.value = 0.95;
      tubeBody.gain.value = 2.4;

      const midClear = this.ctx.createBiquadFilter();
      midClear.type = 'peaking';
      midClear.frequency.value = 420;
      midClear.Q.value = 1.1;
      midClear.gain.value = -1.6;

      const wireAir = this.ctx.createBiquadFilter();
      wireAir.type = 'highshelf';
      wireAir.frequency.value = 3400;
      wireAir.gain.value = -2.8;

      // Subtle analog preamp warmth (gentle enough that chords stay glass-clear)
      const saturation = this.ctx.createWaveShaper();
      saturation.curve = this.createWarmCurve(256);
      saturation.oversample = '2x';

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 24;
      this.compressor.ratio.value = 2.8;
      this.compressor.attack.value = 0.012;
      this.compressor.release.value = 0.22;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.72;
      this.timeDomainBuf = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4));

      this.dryGain.connect(tubeBody);
      this.reverbSend.connect(this.reverbNode);
      this.reverbNode.connect(tubeBody);

      tubeBody.connect(midClear);
      midClear.connect(wireAir);
      wireAir.connect(saturation);
      saturation.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      if (typeof this.ctx.createMediaStreamDestination === 'function') {
        this.recordDest = this.ctx.createMediaStreamDestination();
        this.masterGain.connect(this.recordDest);
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Ignore autoplay restrictions before user gesture
      });
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  private createWarmCurve(samples: number): Float32Array<ArrayBuffer> {
    const buffer = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(buffer);
    const k = 1.25;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(k * x) / Math.tanh(k);
    }
    return curve;
  }

  private createHallImpulse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    // Smooth decorrelated stereo plate/chamber tail (zero metallic spike taps)
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp1 = 0;
      let lp2 = 0;
      const preDelay = Math.floor(ctx.sampleRate * (0.014 + ch * 0.006));
      for (let i = preDelay; i < length; i++) {
        const t = (i - preDelay) / (length - preDelay);
        const swell = 1 - Math.exp(-(i - preDelay) / (ctx.sampleRate * 0.045));
        const env = Math.pow(1 - t, decay) * swell;
        const white = Math.random() * 2 - 1;
        // Two-pole gentle low-pass darkening as the hall tail blooms
        const cutoff = 0.24 - 0.14 * t;
        lp1 += cutoff * (white - lp1);
        lp2 += (cutoff + 0.18) * (lp1 - lp2);
        data[i] = lp2 * env * 0.62;
      }
    }
    return buffer;
  }

  /**
   * Lush extended Karplus-Strong acoustic harp/wire synthesis:
   *  - Rounded finger-pluck excitation (warm filtered noise blended with half-sine impulse)
   *  - ~30% pick-position comb notch (removes harsh high upper partials)
   *  - Pitch-adaptive 1-pole low-pass damping (bass rings warm & long, treble blooms sweetly)
   *  - Subtle first-order allpass dispersion filter (removes synthetic metallic flanging)
   *  - Soft body resonance thump at onset
   */
  private getKarplusStrongBuffer(
    ctx: AudioContext,
    freqHz: number,
    isWound: boolean,
    isRing: boolean
  ): AudioBuffer {
    const key = `v2-${Math.round(freqHz * 2)}-${isWound ? 'w' : 'p'}-${isRing ? 'r' : 'v'}`;
    const existing = this.ksCache.get(key);
    if (existing) return existing;

    const sr = ctx.sampleRate;
    const clampedFreq = Math.max(52, Math.min(2200, freqHz));
    // Lower notes naturally sustain longer than bright upper notes
    const pitchNorm = Math.max(0, Math.min(1, Math.log2(clampedFreq / 65) / 4.2));
    const durationSec = isWound ? 5.2 : 4.6 - pitchNorm * 1.3;
    const totalSamples = Math.floor(sr * durationSec);
    const buffer = ctx.createBuffer(1, totalSamples, sr);
    const out = buffer.getChannelData(0);

    // Exact fractional period delay length
    const exactPeriod = Math.max(10, sr / clampedFreq);
    const delayLen = Math.floor(exactPeriod);
    const frac = exactPeriod - delayLen;

    // 1. Soft rounded finger-pluck excitation (eliminates harsh white-noise buzz)
    const ring = new Float32Array(delayLen + 2);
    const pickPos = isRing ? 0.31 : 0.27;
    const pickDelay = Math.max(1, Math.floor(delayLen * pickPos));
    const exc = new Float32Array(delayLen);

    let lp = 0;
    let lp2 = 0;
    const cutoff = isWound ? 0.14 : 0.21 + (1 - pitchNorm) * 0.04;
    for (let i = 0; i < delayLen; i++) {
      const ph = i / delayLen;
      const white = Math.random() * 2 - 1;
      lp += cutoff * (white - lp);
      lp2 += (cutoff + 0.08) * (lp - lp2);
      // Blend warm filtered noise with a smooth raised-sine pluck wave for pure harp warmth
      const fingerShape = Math.sin(Math.PI * ph) * Math.sin(Math.PI * ph * 1.0);
      const sineFund = Math.sin(2 * Math.PI * ph) * 0.42 + Math.sin(4 * Math.PI * ph) * 0.12;
      exc[i] = lp2 * 0.56 * (0.35 + 0.65 * fingerShape) + sineFund * (isWound ? 0.46 : 0.38);
    }
    for (let i = 0; i < delayLen; i++) {
      const delayed = i >= pickDelay ? exc[i - pickDelay] : 0;
      ring[i] = (exc[i] - delayed * 0.42) * 0.85;
    }

    // 2. Pitch-adaptive feedback loss + smoothing filter (warm, singing sustain)
    const loss = isWound ? 0.9978 : 0.9976 - pitchNorm * 0.0011;
    const blend = isWound ? 0.34 : 0.40 - pitchNorm * 0.04;

    // 3. Light first-order allpass dispersion to soften metallic integer-harmonic rigidity
    const apCoeff = isWound ? 0.22 : 0.14;
    let apPrevIn = 0;
    let apPrevOut = 0;

    let idx = 0;
    let prevOut = 0;

    // Gentle wooden/hollow-tube attack resonance at onset (< 24 ms)
    const knockLen = Math.floor(sr * 0.024);
    const knockFreq = isWound ? 132 : 196;

    // Very short smooth attack envelope (3 ms) avoids any digital click
    const atkLen = Math.floor(sr * 0.003);

    for (let i = 0; i < totalSamples; i++) {
      const nextIdx = (idx + 1) % delayLen;
      const s0 = ring[idx];
      const s1 = ring[nextIdx];
      const interp = s0 * (1 - frac) + s1 * frac;

      // Damping low-pass filter
      const damped = loss * (blend * interp + (1 - blend) * prevOut);
      prevOut = interp;

      // Allpass dispersion
      const dispersed = apCoeff * (damped - apPrevOut) + apPrevIn;
      apPrevIn = damped;
      apPrevOut = dispersed;

      ring[idx] = dispersed;

      let sample = interp;
      if (i < knockLen) {
        const kt = i / sr;
        sample += Math.sin(2 * Math.PI * knockFreq * kt) * Math.exp(-kt * 165) * 0.09;
      }
      const atkEnv = i < atkLen ? i / atkLen : 1;
      const tailFade = i > totalSamples - 2400 ? (totalSamples - i) / 2400 : 1;
      out[i] = sample * atkEnv * tailFade;
      idx = nextIdx;
    }

    // Normalize gently to consistent musical headroom
    let peak = 0;
    for (let i = 0; i < totalSamples; i++) {
      const a = Math.abs(out[i]);
      if (a > peak) peak = a;
    }
    const norm = peak > 1e-4 ? 0.82 / peak : 1;
    for (let i = 0; i < totalSamples; i++) {
      out[i] *= norm;
    }

    if (this.ksCache.size > 160) {
      const oldest = this.ksCache.keys().next().value;
      if (oldest) this.ksCache.delete(oldest);
    }
    this.ksCache.set(key, buffer);
    return buffer;
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
  }

  public setSustain(enabled: boolean): void {
    this.sustainOn = enabled;
    this.notifyWake();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.voices.forEach((v) => {
      if (v.frozen) return;
      v.sustained = enabled;
      if (enabled) {
        if (v.cleanupTimer !== null) {
          window.clearTimeout(v.cleanupTimer);
          v.cleanupTimer = null;
        }
        v.sustainBus.gain.cancelScheduledValues(now);
        v.sustainBus.gain.setTargetAtTime(v.baseGain * 0.18, now, 0.22);
        v.voiceBus.gain.cancelScheduledValues(now);
        v.voiceBus.gain.setTargetAtTime(Math.max(0.16, v.baseGain * 0.88), now, 0.18);
      } else {
        v.sustainBus.gain.cancelScheduledValues(now);
        v.sustainBus.gain.setTargetAtTime(0.0001, now, 0.48);
        v.voiceBus.gain.cancelScheduledValues(now);
        v.voiceBus.gain.setTargetAtTime(0.0001, now, 0.85);
        v.cleanupTimer = window.setTimeout(() => this.killVoice(v.wireIndex), 3400);
      }
    });
  }

  public setFreeze(enabled: boolean): void {
    this.freezeOn = enabled;
    this.notifyWake();
    if (!this.ctx) {
      for (let i = 0; i < this.wireFrozen.length; i++) {
        this.wireFrozen[i] = enabled && this.wireEnergies[i] > 0.12 ? 1 : 0;
      }
      return;
    }
    const now = this.ctx.currentTime;
    if (enabled) {
      this.voices.forEach((v) => {
        if (v.cleanupTimer !== null) {
          window.clearTimeout(v.cleanupTimer);
          v.cleanupTimer = null;
        }
        v.frozen = true;
        this.wireFrozen[v.wireIndex] = 1;
        v.sustainBus.gain.cancelScheduledValues(now);
        v.sustainBus.gain.setTargetAtTime(v.baseGain * 0.56, now, 0.14);
        v.voiceBus.gain.cancelScheduledValues(now);
        v.voiceBus.gain.setTargetAtTime(Math.max(0.18, v.baseGain * 0.72), now, 0.14);
      });
    } else {
      this.voices.forEach((v) => {
        if (!v.frozen) return;
        v.frozen = false;
        this.wireFrozen[v.wireIndex] = 0;
        if (!this.sustainOn) {
          v.sustainBus.gain.cancelScheduledValues(now);
          v.sustainBus.gain.setTargetAtTime(0.0001, now, 0.5);
          v.voiceBus.gain.cancelScheduledValues(now);
          v.voiceBus.gain.setTargetAtTime(0.0001, now, 0.78);
          v.cleanupTimer = window.setTimeout(() => this.killVoice(v.wireIndex), 3200);
        }
      });
    }
  }

  public stopAll(): void {
    this.wireEnergies.fill(0);
    this.wireFrozen.fill(0);
    this.voices.forEach((_, idx) => this.killVoice(idx, true));
    this.notifyWake();
  }

  /**
   * Pluck a single physical wire using extended Karplus-Strong synthesis
   * + seamless electromagnetic coil sustain bed.
   */
  public pluckWire(
    wireIndex: number,
    freqHz: number,
    opts?: { velocity?: number; pan?: number; isWound?: boolean; isRing?: boolean }
  ): void {
    const velocity = Math.max(0.15, Math.min(1.0, opts?.velocity ?? 0.82));
    const pan = Math.max(-0.9, Math.min(0.9, opts?.pan ?? 0));
    const isWound = opts?.isWound ?? false;
    const isRing = opts?.isRing ?? false;

    this.wireEnergies[wireIndex] = Math.min(
      1.0,
      Math.max(this.wireEnergies[wireIndex] * 0.4 + velocity, velocity)
    );
    this.wirePhases[wireIndex] = Math.random() * Math.PI * 2;
    this.wireFreqs[wireIndex] = freqHz;
    this.notifyWake();

    const ctx = this.ensureContext();
    if (!ctx || !this.dryGain || !this.reverbSend) return;

    this.killVoice(wireIndex, true);

    // Graceful polyphony cap (keeps chord bloom spacious & crystal-clear, never muddy)
    const MAX_VOICES = 14;
    if (this.voices.size >= MAX_VOICES) {
      const oldestKey = Array.from(this.voices.entries()).find(([, v]) => !v.frozen)?.[0];
      if (oldestKey !== undefined) {
        this.killVoice(oldestKey, false);
      }
    }

    const now = ctx.currentTime;
    const baseGain = velocity * (isWound ? 0.34 : 0.27) * (isRing ? 0.92 : 1.04);

    const voiceBus = ctx.createGain();
    voiceBus.gain.setValueAtTime(baseGain, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = isWound ? 0.85 : 1.0;
    filter.frequency.setValueAtTime(Math.min(6800, freqHz * 9.5), now);
    // Natural brightness roll-off over the life of the pluck
    filter.frequency.setTargetAtTime(Math.min(2600, freqHz * 3.8), now + 0.15, 0.95);

    const panner = ctx.createStereoPanner();
    panner.pan.value = pan * 0.72;

    filter.connect(voiceBus);
    voiceBus.connect(panner);
    panner.connect(this.dryGain);
    panner.connect(this.reverbSend);

    // 1. Lush Karplus-Strong physical plucked wire buffer
    const ksBuffer = this.getKarplusStrongBuffer(ctx, freqHz, isWound, isRing);
    const ksSource = ctx.createBufferSource();
    ksSource.buffer = ksBuffer;
    ksSource.playbackRate.setValueAtTime(1.0, now);
    ksSource.connect(filter);
    ksSource.start(now);

    // 2. Silky pure-sine electromagnetic coil sustain bed (no buzzy triangle oscillators!)
    const sustainBus = ctx.createGain();
    const sustainActive = this.sustainOn || this.freezeOn;
    sustainBus.gain.setValueAtTime(0.0001, now);
    if (sustainActive) {
      const targetSustain = this.freezeOn ? baseGain * 0.42 : baseGain * 0.18;
      sustainBus.gain.setTargetAtTime(targetSustain, now + 0.14, 0.34);
    }
    sustainBus.connect(filter);

    const sustainOscs: OscillatorNode[] = [];
    const ratios = isWound ? [1, 2.0] : [1, 2.001];
    const gains = isWound ? [0.78, 0.16] : [0.72, 0.22];
    for (let i = 0; i < ratios.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqHz * ratios[i], now);
      const g = ctx.createGain();
      g.gain.value = gains[i];
      osc.connect(g);
      g.connect(sustainBus);
      osc.start(now);
      sustainOscs.push(osc);
    }

    // Even when sustain is gently engaged, gracefully release old voices after ~8.5s so songs breathe cleanly
    const decaySec = sustainActive ? 8.5 : isWound ? 5.1 : 4.2;
    const voice: ActiveVoice = {
      wireIndex,
      baseGain,
      initialFreq: freqHz,
      currentFreq: freqHz,
      frozen: this.freezeOn,
      sustained: this.sustainOn,
      ksSource,
      sustainOscs,
      sustainBus,
      voiceBus,
      panner,
      filter,
      cleanupTimer: this.freezeOn
        ? null
        : window.setTimeout(() => this.killVoice(wireIndex, false), (decaySec + 0.8) * 1000),
    };
    this.voices.set(wireIndex, voice);
    if (this.freezeOn) this.wireFrozen[wireIndex] = 1;
  }

  /**
   * Real-time tension pitch bending!
   * Shifts Karplus-Strong playbackRate AND sustain oscillator frequencies together
   * so fundamental and every physical overtone bend smoothly just like a real wire.
   */
  public updateWireFrequencies(freqsHz: number[]): void {
    const now = this.ctx?.currentTime ?? 0;
    for (let i = 0; i < freqsHz.length; i++) {
      if (this.wireFrozen[i]) continue;
      this.wireFreqs[i] = freqsHz[i];
      const v = this.voices.get(i);
      if (v && !v.frozen && this.ctx) {
        const ratio = Math.max(0.5, Math.min(2.0, freqsHz[i] / Math.max(20, v.initialFreq)));
        v.currentFreq = freqsHz[i];
        if (v.ksSource) {
          v.ksSource.playbackRate.setTargetAtTime(ratio, now, 0.028);
        }
        for (let p = 0; p < v.sustainOscs.length; p++) {
          const baseRatio = p === 0 ? 1 : p === 1 ? 2.001 : 3.005;
          v.sustainOscs[p].frequency.setTargetAtTime(
            Math.max(30, freqsHz[i] * baseRatio),
            now,
            0.028
          );
        }
      }
    }
  }

  /** Fills a small normalized array [-1..1] for the live bento oscilloscope sparkline. */
  public sampleWaveform(target: number[]): boolean {
    if (!this.analyser) {
      for (let i = 0; i < target.length; i++) target[i] = 0;
      return false;
    }
    this.analyser.getFloatTimeDomainData(this.timeDomainBuf);
    const step = this.timeDomainBuf.length / target.length;
    let energy = 0;
    for (let i = 0; i < target.length; i++) {
      const val = this.timeDomainBuf[Math.floor(i * step)] || 0;
      target[i] = val;
      energy += Math.abs(val);
    }
    return energy / target.length > 0.002;
  }

  public isRecordingSupported(): boolean {
    return typeof window !== 'undefined' && typeof MediaRecorder !== 'undefined';
  }

  public startRecording(): boolean {
    const ctx = this.ensureContext();
    if (!ctx || !this.recordDest || typeof MediaRecorder === 'undefined') {
      return false;
    }
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      return true;
    }
    try {
      const preferred = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
      const mimeType = preferred.find((m) => MediaRecorder.isTypeSupported(m)) || '';
      const rec = new MediaRecorder(
        this.recordDest.stream,
        mimeType ? { mimeType } : undefined
      );
      this.recordedChunks = [];
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          this.recordedChunks.push(e.data);
        }
      };
      rec.start(100);
      this.mediaRecorder = rec;
      this.recordStartedAt = performance.now();
      return true;
    } catch {
      return false;
    }
  }

  public stopRecording(): Promise<RecordingResult | null> {
    return new Promise((resolve) => {
      const rec = this.mediaRecorder;
      if (!rec || rec.state !== 'recording') {
        resolve(null);
        return;
      }
      const durationSec = Math.max(0.1, (performance.now() - this.recordStartedAt) / 1000);
      rec.onstop = () => {
        const mimeType = rec.mimeType || 'audio/webm';
        const ext = mimeType.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(this.recordedChunks, { type: mimeType });
        const url = URL.createObjectURL(blob);
        this.mediaRecorder = null;
        this.recordedChunks = [];
        resolve({ url, mimeType, durationSec, ext });
      };
      rec.stop();
    });
  }

  /** Advances visual wire energy decay inside the render loop (returns true if any wire is still visibly moving). */
  public stepVisuals(dt: number, wireCount: number): boolean {
    let anyActive = false;
    const sustainFloor = this.sustainOn ? 0.88 : 0.0;
    const decayRate = this.sustainOn ? 0.14 : 0.96;

    for (let i = 0; i < wireCount; i++) {
      const e = this.wireEnergies[i];
      if (e <= 0.004) {
        this.wireEnergies[i] = 0;
        continue;
      }
      anyActive = true;
      if (this.wireFrozen[i]) {
        this.wireEnergies[i] = Math.max(0.55, e * Math.exp(-0.18 * dt));
      } else if (this.sustainOn && e > 0.18) {
        this.wireEnergies[i] = sustainFloor + (e - sustainFloor) * Math.exp(-decayRate * dt);
      } else {
        this.wireEnergies[i] = e * Math.exp(-decayRate * dt);
      }
      const f = this.wireFreqs[i] || 220;
      const visualOmega = 16 + Math.log2(Math.max(60, f) / 60) * 14;
      this.wirePhases[i] += visualOmega * dt;
    }
    return anyActive;
  }

  public getActiveVoiceCount(wireCount: number): number {
    let count = 0;
    for (let i = 0; i < wireCount; i++) {
      if (this.wireEnergies[i] > 0.08) count++;
    }
    return count;
  }

  private killVoice(wireIndex: number, immediate = false): void {
    const v = this.voices.get(wireIndex);
    if (!v) return;
    if (v.cleanupTimer !== null) {
      window.clearTimeout(v.cleanupTimer);
      v.cleanupTimer = null;
    }
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (immediate) {
        v.voiceBus.gain.cancelScheduledValues(now);
        v.voiceBus.gain.setTargetAtTime(0.0001, now, 0.008);
      } else {
        v.voiceBus.gain.cancelScheduledValues(now);
        v.voiceBus.gain.setTargetAtTime(0.0001, now, 0.14);
      }
      const stopAt = now + (immediate ? 0.04 : 0.45);
      if (v.ksSource) {
        try {
          v.ksSource.stop(stopAt);
        } catch {
          // Already ended
        }
      }
      for (const osc of v.sustainOscs) {
        try {
          osc.stop(stopAt);
        } catch {
          // Already stopped
        }
      }
      window.setTimeout(() => {
        try {
          v.sustainBus.disconnect();
          v.voiceBus.disconnect();
          v.filter.disconnect();
          v.panner.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      }, immediate ? 160 : 600);
    }
    this.voices.delete(wireIndex);
  }

  /**
   * Pre-computes cached Karplus-Strong buffers for the active wires across idle slices
   * so rapid live camera sweeps never stall on first-pluck synthesis.
   */
  public prewarmWires(
    wires: ReadonlyArray<{ baseFreqHz: number; isWound: boolean; kind: string }>
  ): () => void {
    let cancelled = false;
    const ctx = this.ensureContext();
    if (!ctx) return () => {};

    let idx = 0;
    const step = () => {
      if (cancelled || !this.ctx || idx >= wires.length) return;
      const batchEnd = Math.min(wires.length, idx + 3);
      for (; idx < batchEnd; idx++) {
        const w = wires[idx];
        this.getKarplusStrongBuffer(this.ctx, w.baseFreqHz, w.isWound, w.kind === 'ring');
      }
      if (idx < wires.length) {
        window.setTimeout(step, 16);
      }
    };
    window.setTimeout(step, 40);
    return () => {
      cancelled = true;
    };
  }

  public dispose(): void {
    this.stopAll();
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      try {
        this.mediaRecorder.stop();
      } catch {
        // Ignore
      }
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
