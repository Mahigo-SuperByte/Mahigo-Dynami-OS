import {Injectable, PLATFORM_ID, inject, signal} from '@angular/core';
import {isPlatformBrowser} from '@angular/common';
import {AtmosPresetId, AtmosSpeakerChannel} from '../models/os-types';

const INITIAL_SPEAKERS: AtmosSpeakerChannel[] = [
  {id: 'FL', label: 'Front L', group: 'Front', x: -1.4, y: 0.2, z: -1.6, level: 0},
  {id: 'FC', label: 'Center', group: 'Front', x: 0, y: 0.2, z: -1.8, level: 0},
  {id: 'FR', label: 'Front R', group: 'Front', x: 1.4, y: 0.2, z: -1.6, level: 0},
  {id: 'SL', label: 'Side L', group: 'Surround', x: -1.8, y: 0.2, z: 0, level: 0},
  {id: 'SR', label: 'Side R', group: 'Surround', x: 1.8, y: 0.2, z: 0, level: 0},
  {id: 'RL', label: 'Rear L', group: 'Rear', x: -1.4, y: 0.2, z: 1.6, level: 0},
  {id: 'RR', label: 'Rear R', group: 'Rear', x: 1.4, y: 0.2, z: 1.6, level: 0},
  {id: 'TFL', label: 'Top FL', group: 'Height', x: -1.1, y: 1.6, z: -1.0, level: 0},
  {id: 'TFR', label: 'Top FR', group: 'Height', x: 1.1, y: 1.6, z: -1.0, level: 0},
  {id: 'TRL', label: 'Top RL', group: 'Height', x: -1.1, y: 1.6, z: 1.0, level: 0},
  {id: 'TRR', label: 'Top RR', group: 'Height', x: 1.1, y: 1.6, z: 1.0, level: 0},
  {id: 'LFE', label: 'LFE Sub', group: 'LFE', x: 0, y: -0.8, z: -1.2, level: 0},
];

@Injectable({providedIn: 'root'})
export class AtmosAudio {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly enabled = signal(true);
  readonly preset = signal<AtmosPresetId>('cinema');
  readonly masterVolume = signal(0.68);
  readonly spatialWidth = signal(0.85);
  readonly subGain = signal(3);
  readonly airGain = signal(4);
  readonly ambientActive = signal(false);
  readonly speakers = signal<AtmosSpeakerChannel[]>(INITIAL_SPEAKERS);

  private ctx: AudioContext | null = null;
  private masterGainNode: GainNode | null = null;
  private subFilter: BiquadFilterNode | null = null;
  private airFilter: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private ambientOscillators: OscillatorNode[] = [];
  private ambientGain: GainNode | null = null;
  private decayTimer: ReturnType<typeof setInterval> | null = null;

  private ensureContext(): AudioContext | null {
    if (!this.isBrowser || !this.enabled()) return null;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      if (!AudioCtor) return null;
      this.ctx = new AudioCtor();

      this.subFilter = this.ctx.createBiquadFilter();
      this.subFilter.type = 'lowshelf';
      this.subFilter.frequency.value = 95;
      this.subFilter.gain.value = this.subGain();

      this.airFilter = this.ctx.createBiquadFilter();
      this.airFilter.type = 'highshelf';
      this.airFilter.frequency.value = 6500;
      this.airFilter.gain.value = this.airGain();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.ratio.value = 4;

      this.masterGainNode = this.ctx.createGain();
      this.masterGainNode.gain.value = this.masterVolume() * 0.35;

      this.subFilter.connect(this.airFilter);
      this.airFilter.connect(this.compressor);
      this.compressor.connect(this.masterGainNode);
      this.masterGainNode.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  setPreset(preset: AtmosPresetId): void {
    this.preset.set(preset);
    switch (preset) {
      case 'cinema':
        this.subGain.set(4.5);
        this.airGain.set(4.0);
        this.spatialWidth.set(0.9);
        break;
      case 'music':
        this.subGain.set(3.0);
        this.airGain.set(5.0);
        this.spatialWidth.set(0.75);
        break;
      case 'gaming':
        this.subGain.set(5.0);
        this.airGain.set(5.5);
        this.spatialWidth.set(1.0);
        break;
      case 'voice':
        this.subGain.set(-2.0);
        this.airGain.set(3.5);
        this.spatialWidth.set(0.4);
        break;
      case 'studio':
        this.subGain.set(0);
        this.airGain.set(0);
        this.spatialWidth.set(0.6);
        break;
      case 'bypass':
        this.subGain.set(0);
        this.airGain.set(0);
        this.spatialWidth.set(0);
        break;
    }
    this.syncFilters();
  }

  setVolume(val: number): void {
    const clamped = Math.max(0, Math.min(1, val));
    this.masterVolume.set(clamped);
    if (this.masterGainNode) {
      this.masterGainNode.gain.value = clamped * 0.35;
    }
  }

  setEq(subDb: number, airDb: number, width: number): void {
    this.subGain.set(subDb);
    this.airGain.set(airDb);
    this.spatialWidth.set(width);
    this.syncFilters();
  }

  private syncFilters(): void {
    if (this.subFilter) this.subFilter.gain.value = this.subGain();
    if (this.airFilter) this.airFilter.gain.value = this.airGain();
  }

  private pulseSpeakerNear(x: number, y: number, z: number, intensity = 0.85): void {
    this.speakers.update((list) =>
      list.map((sp) => {
        const dist = Math.hypot(sp.x - x, sp.y - y, sp.z - z);
        const energy = Math.max(0, Math.min(1, intensity * (1 - dist / 4.2)));
        return {...sp, level: Math.max(sp.level, energy)};
      }),
    );
    if (!this.decayTimer && this.isBrowser) {
      this.decayTimer = setInterval(() => {
        let anyActive = false;
        this.speakers.update((list) =>
          list.map((sp) => {
            const next = sp.level > 0.03 ? sp.level * 0.78 : 0;
            if (next > 0) anyActive = true;
            return {...sp, level: next};
          }),
        );
        if (!anyActive && this.decayTimer) {
          clearInterval(this.decayTimer);
          this.decayTimer = null;
        }
      }, 65);
    }
  }

  playSpatialTone(
    kind: 'click' | 'open' | 'close' | 'download' | 'error' | 'notify',
    screenXRatio = 0.5,
    screenYRatio = 0.5,
  ): void {
    if (!this.enabled() || this.preset() === 'bypass') return;
    const ctx = this.ensureContext();
    if (!ctx || !this.subFilter) return;

    const width = this.spatialWidth();
    const px = (screenXRatio - 0.5) * 3.2 * width;
    const py = (0.5 - screenYRatio) * 1.8 * width;
    const pz = -1.1;

    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.positionX.value = px;
    panner.positionY.value = py;
    panner.positionZ.value = pz;
    panner.connect(this.subFilter);

    const now = ctx.currentTime;
    const freqs: Record<typeof kind, number[]> = {
      click: [680],
      open: [440, 554.37, 659.25],
      close: [523.25, 392.0],
      download: [523.25, 659.25, 783.99, 1046.5],
      error: [220, 196],
      notify: [587.33, 880],
    };

    const notes = freqs[kind];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'error' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(kind === 'click' ? 0.14 : 0.18, now + idx * 0.055 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + (kind === 'click' ? 0.06 : 0.28));
      osc.connect(gain);
      gain.connect(panner);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.34);
    });

    this.pulseSpeakerNear(px, py, pz, kind === 'click' ? 0.55 : 0.95);
  }

  playSpatialSweepTest(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.subFilter) return;

    const sequence = this.speakers();
    sequence.forEach((sp, index) => {
      setTimeout(() => {
        const c = this.ensureContext();
        if (!c || !this.subFilter) return;
        const panner = c.createPanner();
        panner.panningModel = 'HRTF';
        panner.positionX.value = sp.x;
        panner.positionY.value = sp.y;
        panner.positionZ.value = sp.z;
        panner.connect(this.subFilter);

        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = sp.group === 'LFE' ? 'sine' : 'triangle';
        osc.frequency.value = sp.group === 'LFE' ? 72 : 330 + index * 42;
        const now = c.currentTime;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.24, now + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
        osc.connect(gain);
        gain.connect(panner);
        osc.start(now);
        osc.stop(now + 0.28);

        this.pulseSpeakerNear(sp.x, sp.y, sp.z, 1);
      }, index * 150);
    });
  }

  toggleAmbientSoundscape(): void {
    if (this.ambientActive()) {
      this.ambientOscillators.forEach((o) => {
        try {
          o.stop();
        } catch {
          // ignore
        }
      });
      this.ambientOscillators = [];
      this.ambientGain?.disconnect();
      this.ambientGain = null;
      this.ambientActive.set(false);
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.subFilter) return;

    const gain = ctx.createGain();
    gain.gain.value = 0.05;
    gain.connect(this.subFilter);
    this.ambientGain = gain;

    const chord = [130.81, 196.0, 246.94, 293.66];
    chord.forEach((freq, i) => {
      const panner = ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.positionX.value = (i - 1.5) * 1.1;
      panner.positionY.value = i % 2 === 0 ? 0.8 : -0.2;
      panner.positionZ.value = i < 2 ? -1.2 : 1.2;
      panner.connect(gain);

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(panner);
      osc.start();
      this.ambientOscillators.push(osc);
      this.pulseSpeakerNear(panner.positionX.value, panner.positionY.value, panner.positionZ.value, 0.7);
    });
    this.ambientActive.set(true);
  }
}
