import type { Locale } from "./location-weather";
import type { SignalScanResult, TimelineChannel, TimelineId } from "./timelines";

/**
 * Pure Web Audio API Analog Shortwave Radio Engine
 * Zero external audio files — 100% procedural synthesis:
 * - Warm pink/white static noise + bandpass filter
 * - Superheterodyne carrier whistle (pitch drops as you approach target freq)
 * - 5 distinct procedural timeline soundscapes
 * - Mechanical relay lock click + rotary detent micro-tick
 * - SpeechSynthesis radio voice broadcast
 * - Real-time AnalyserNode waveform feed for CRT oscilloscope
 */
export class RadioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;

  // Static noise chain
  private staticGain: GainNode | null = null;
  private staticFilter: BiquadFilterNode | null = null;

  // Heterodyne carrier whistle chain
  private carrierOsc: OscillatorNode | null = null;
  private carrierGain: GainNode | null = null;

  // Timeline soundscape chain
  private sceneBus: GainNode | null = null;
  private activeSceneId: TimelineId | null = null;
  private sceneNodes: AudioNode[] = [];
  private sceneTimers: number[] = [];

  private isPowered = false;
  private isMuted = false;
  private volume = 0.72;
  private lastTickAt = 0;

  public get powered(): boolean {
    return this.isPowered;
  }

  public get muted(): boolean {
    return this.isMuted;
  }

  public async powerOn(): Promise<void> {
    if (typeof window === "undefined") return;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.isMuted ? 0 : this.volume;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.78;

      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.setupStaticGenerator();
      this.setupCarrierWhistle();

      this.sceneBus = this.ctx.createGain();
      this.sceneBus.gain.value = 0.0001;
      this.sceneBus.connect(this.masterGain);
    }

    if (this.ctx.state === "suspended") {
      await this.ctx.resume();
    }

    this.isPowered = true;
    this.setMasterGainImmediate(this.isMuted ? 0 : this.volume);
    this.playRelayClick(1.1);
  }

  public powerOff(): void {
    this.isPowered = false;
    this.stopVoice();
    this.clearScene();
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.05);
    }
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (muted) {
      this.stopVoice();
    }
    if (this.isPowered) {
      this.setMasterGainImmediate(muted ? 0 : this.volume);
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.isPowered && !this.isMuted) {
      this.setMasterGainImmediate(this.volume);
    }
  }

  private setMasterGainImmediate(target: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(Math.max(0.0001, target), now, 0.04);
  }

  private setupStaticGenerator(): void {
    if (!this.ctx || !this.masterGain) return;

    // 3 seconds of warm analog pink-ish noise with subtle shortwave crackle
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    let b0 = 0,
      b1 = 0,
      b2 = 0,
      b3 = 0,
      b4 = 0,
      b5 = 0,
      b6 = 0;

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
      b6 = white * 0.115926;

      // Occasional warm analog pop/crackle
      const crackle = Math.random() > 0.9994 ? (Math.random() * 2 - 1) * 0.35 : 0;
      data[i] = Math.max(-1, Math.min(1, pink + white * 0.14 + crackle));
    }

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1450;
    filter.Q.value = 0.85;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.28;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    source.start();

    this.staticFilter = filter;
    this.staticGain = gain;
  }

  private setupCarrierWhistle(): void {
    if (!this.ctx || !this.masterGain) return;

    const osc = this.ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 1800;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.0001;

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start();

    this.carrierOsc = osc;
    this.carrierGain = gain;
  }

  /**
   * Call continuously as the user tunes the 360° dial.
   * Updates static level, heterodyne whistle pitch/gain, and timeline soundscape mix.
   */
  public updateTuning(scan: SignalScanResult): void {
    if (!this.isPowered || !this.ctx || !this.staticGain || !this.staticFilter) {
      return;
    }
    const now = this.ctx.currentTime;

    // 1. Static drops as signal locks, but retains warm radio floor (~0.055)
    const targetStatic = scan.locked
      ? 0.055 + (1 - scan.strength) * 0.06
      : 0.27 - scan.strength * 0.14;
    this.staticGain.gain.setTargetAtTime(targetStatic, now, 0.06);

    // Bandpass warms up slightly when locked
    const targetCutoff = scan.locked ? 1150 : 1650 - scan.strength * 350;
    this.staticFilter.frequency.setTargetAtTime(targetCutoff, now, 0.08);

    // 2. Superheterodyne carrier whistle:
    // As distanceMhz shrinks toward 0, pitch sweeps smoothly down from ~2600Hz to ~220Hz
    // and vanishes cleanly into zero-beat once dead-center locked!
    if (this.carrierOsc && this.carrierGain) {
      if (scan.carrierDetected) {
        const normDist = Math.min(
          1,
          scan.distanceMhz / Math.max(0.1, scan.nearestChannel.carrierRadiusMhz)
        );
        const whistleHz = 210 + normDist * 2450;
        this.carrierOsc.frequency.setTargetAtTime(whistleHz, now, 0.035);

        // Peak whistle right outside lock zone, fading to 0 at dead center
        const bell = scan.locked
          ? Math.min(0.03, (scan.distanceMhz / scan.nearestChannel.lockBandwidthMhz) * 0.03)
          : Math.sin(Math.max(0, 1 - normDist) * Math.PI) * 0.075;

        this.carrierGain.gain.setTargetAtTime(Math.max(0.0001, bell), now, 0.04);
      } else {
        this.carrierGain.gain.setTargetAtTime(0.0001, now, 0.06);
      }
    }

    // 3. Channel soundscape crossfade
    if (scan.carrierDetected && scan.strength > 0.22) {
      if (this.activeSceneId !== scan.nearestChannel.id) {
        this.startScene(scan.nearestChannel.id);
      }
      if (this.sceneBus) {
        const sceneVol = scan.locked
          ? 0.44 + scan.strength * 0.14
          : Math.max(0.0001, (scan.strength - 0.22) * 0.45);
        this.sceneBus.gain.setTargetAtTime(sceneVol, now, 0.09);
      }
    } else {
      if (this.sceneBus) {
        this.sceneBus.gain.setTargetAtTime(0.0001, now, 0.09);
      }
      if (this.activeSceneId !== null && scan.strength < 0.05) {
        this.clearScene();
      }
    }
  }

  /** Mechanical relay click when locking onto a parallel timeline */
  public playRelayClick(intensity = 1): void {
    if (!this.ctx || !this.masterGain || this.isMuted) return;
    const now = this.ctx.currentTime;

    // Crisp transient pop
    const osc = this.ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(190 * intensity, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.045);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.26 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);

    // Metallic contact snap 28ms later
    const snap = this.ctx.createOscillator();
    snap.type = "square";
    snap.frequency.setValueAtTime(1400, now + 0.025);
    snap.frequency.exponentialRampToValueAtTime(320, now + 0.055);

    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.setValueAtTime(0.07 * intensity, now + 0.025);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    snap.connect(sg);
    sg.connect(this.masterGain);
    snap.start(now + 0.024);
    snap.stop(now + 0.07);
  }

  /** Subtle mechanical detent tick when turning the analog dial */
  public playDialTick(): void {
    if (!this.isPowered || !this.ctx || !this.masterGain || this.isMuted) return;
    const perfNow = performance.now();
    if (perfNow - this.lastTickAt < 38) return;
    this.lastTickAt = perfNow;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.014);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.032, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.018);
  }

  private clearScene(): void {
    for (const id of this.sceneTimers) {
      window.clearInterval(id);
    }
    this.sceneTimers = [];

    for (const node of this.sceneNodes) {
      try {
        if ("stop" in node && typeof (node as OscillatorNode).stop === "function") {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // already stopped
      }
    }
    this.sceneNodes = [];
    this.activeSceneId = null;
  }

  private startScene(id: TimelineId): void {
    if (!this.ctx || !this.sceneBus) return;
    this.clearScene();
    this.activeSceneId = id;

    const ctx = this.ctx;
    const bus = this.sceneBus;

    if (id === "retro-1988") {
      // Warm 1988 analog synth pad (Fmaj7) + gentle LFO vibrato
      const freqs = [174.61, 220.0, 261.63, 329.63];
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 680;
      filter.connect(bus);
      this.sceneNodes.push(filter);

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.25;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 140;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
      this.sceneNodes.push(lfo, lfoGain);

      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx % 2 === 0 ? "triangle" : "sine";
        osc.frequency.value = f;
        osc.detune.value = (idx - 1.5) * 6;
        const g = ctx.createGain();
        g.gain.value = 0.075;
        osc.connect(g);
        g.connect(filter);
        osc.start();
        this.sceneNodes.push(osc, g);
      });
    } else if (id === "flood-2089") {
      // Deep underwater drone + periodic resonant sonar ping
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 260;
      filter.connect(bus);
      this.sceneNodes.push(filter);

      [55, 82.41, 110.2].forEach((f) => {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.value = 0.11;
        osc.connect(g);
        g.connect(filter);
        osc.start();
        this.sceneNodes.push(osc, g);
      });

      const triggerSonar = () => {
        if (!this.ctx || !this.sceneBus || this.activeSceneId !== "flood-2089") return;
        const now = this.ctx.currentTime;
        const ping = this.ctx.createOscillator();
        ping.type = "sine";
        ping.frequency.setValueAtTime(1318.5, now);
        const pg = this.ctx.createGain();
        pg.gain.setValueAtTime(0.0001, now);
        pg.gain.linearRampToValueAtTime(0.14, now + 0.015);
        pg.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);
        ping.connect(pg);
        pg.connect(this.sceneBus);
        ping.start(now);
        ping.stop(now + 1.5);
      };

      triggerSonar();
      this.sceneTimers.push(window.setInterval(triggerSonar, 3200));
    } else if (id === "outbreak-day3") {
      // Tense low-frequency pulse + SOS Morse shortwave beacon
      const sub = ctx.createOscillator();
      sub.type = "sawtooth";
      sub.frequency.value = 52;
      const subFilter = ctx.createBiquadFilter();
      subFilter.type = "lowpass";
      subFilter.frequency.value = 140;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.11;
      sub.connect(subFilter);
      subFilter.connect(subGain);
      subGain.connect(bus);
      sub.start();
      this.sceneNodes.push(sub, subFilter, subGain);

      // SOS pattern in ms: dot=90, dash=260
      const playMorseSos = () => {
        if (!this.ctx || !this.sceneBus || this.activeSceneId !== "outbreak-day3") return;
        const pattern = [0.09, 0.09, 0.09, 0.25, 0.25, 0.25, 0.09, 0.09, 0.09];
        let offset = 0.05;
        const base = this.ctx.currentTime;

        pattern.forEach((dur) => {
          if (!this.ctx || !this.sceneBus) return;
          const osc = this.ctx.createOscillator();
          osc.type = "sine";
          osc.frequency.value = 840;
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.0001, base + offset);
          g.gain.linearRampToValueAtTime(0.095, base + offset + 0.008);
          g.gain.setValueAtTime(0.095, base + offset + dur - 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, base + offset + dur);
          osc.connect(g);
          g.connect(this.sceneBus);
          osc.start(base + offset);
          osc.stop(base + offset + dur + 0.02);
          offset += dur + 0.11;
        });
      };

      playMorseSos();
      this.sceneTimers.push(window.setInterval(playMorseSos, 4100));
    } else if (id === "empire-2026") {
      // Orbital harmonic hum + Korean pentatonic crystalline chime
      const hum = ctx.createOscillator();
      hum.type = "sine";
      hum.frequency.value = 130.81; // C3
      const hum2 = ctx.createOscillator();
      hum2.type = "triangle";
      hum2.frequency.value = 196.0; // G3
      const humGain = ctx.createGain();
      humGain.gain.value = 0.07;
      hum.connect(humGain);
      hum2.connect(humGain);
      humGain.connect(bus);
      hum.start();
      hum2.start();
      this.sceneNodes.push(hum, hum2, humGain);

      // Pentatonic C4, D4, E4, G4, A4, C5
      const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
      let step = 0;

      const triggerChime = () => {
        if (!this.ctx || !this.sceneBus || this.activeSceneId !== "empire-2026") return;
        const now = this.ctx.currentTime;
        const freq = scale[step % scale.length];
        step += 1;
        const osc = this.ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = freq;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.085, now + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);
        osc.connect(g);
        g.connect(this.sceneBus);
        osc.start(now);
        osc.stop(now + 1.4);
      };

      triggerChime();
      this.sceneTimers.push(window.setInterval(triggerChime, 1150));
    } else if (id === "future-self-2036") {
      // Intimate nostalgic tape harmonic + soft heartbeat lub-dub
      const padNotes = [246.94, 329.63, 369.99]; // B3, E4, F#4
      padNotes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = f;
        osc.detune.value = idx * 4 - 4;
        const g = ctx.createGain();
        g.gain.value = 0.06;
        osc.connect(g);
        g.connect(bus);
        osc.start();
        this.sceneNodes.push(osc, g);
      });

      const triggerHeartbeat = () => {
        if (!this.ctx || !this.sceneBus || this.activeSceneId !== "future-self-2036") return;
        const now = this.ctx.currentTime;
        [0, 0.24].forEach((delay, idx) => {
          if (!this.ctx || !this.sceneBus) return;
          const osc = this.ctx.createOscillator();
          osc.type = "sine";
          osc.frequency.setValueAtTime(idx === 0 ? 74 : 62, now + delay);
          osc.frequency.exponentialRampToValueAtTime(34, now + delay + 0.16);
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.0001, now + delay);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.22 : 0.15, now + delay + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.2);
          osc.connect(g);
          g.connect(this.sceneBus);
          osc.start(now + delay);
          osc.stop(now + delay + 0.22);
        });
      };

      triggerHeartbeat();
      this.sceneTimers.push(window.setInterval(triggerHeartbeat, 1450));
    }
  }

  /**
   * Speak broadcast transcript via Web Speech API with channel-specific vocal tuning.
   */
  public speakBroadcast(
    text: string,
    channel: TimelineChannel,
    locale: Locale,
    onEnd?: () => void
  ): void {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (!this.isPowered || this.isMuted) return;

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = locale === "ko" ? "ko-KR" : "en-US";
      utter.pitch =
        locale === "ko"
          ? channel.voiceProfile.koPitch
          : channel.voiceProfile.enPitch;
      utter.rate =
        locale === "ko"
          ? channel.voiceProfile.koRate
          : channel.voiceProfile.enRate;
      utter.volume = Math.min(1, Math.max(0.25, this.volume));

      const voices = window.speechSynthesis.getVoices();
      const targetPrefix = locale === "ko" ? "ko" : "en";
      const match =
        voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix)) ||
        null;
      if (match) {
        utter.voice = match;
      }

      if (onEnd) {
        utter.onend = onEnd;
        utter.onerror = onEnd;
      }

      window.speechSynthesis.speak(utter);
    } catch {
      // SpeechSynthesis blocked or unavailable
    }
  }

  public stopVoice(): void {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  /** Populate Uint8Array with time-domain waveform for the CRT oscilloscope */
  public getWaveformData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser || !this.isPowered) return false;
    this.analyser.getByteTimeDomainData(target);
    return true;
  }

  public dispose(): void {
    this.powerOff();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
