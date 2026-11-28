import type { SoundEvent } from "./Flight";

const BASS = [38, -1, 38, 41, 38, -1, 36, -1, 38, -1, 45, 41, 38, 36, 33, -1];
const LEAD = [74, -1, -1, 77, -1, 81, -1, -1, 72, -1, 77, -1, 81, -1, 84, -1];
const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);

export class Soundtrack {
  private context: AudioContext | null = null;
  private output: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private elapsed = 0;
  private step = 0;
  muted = false;

  unlock() {
    if (this.muted) return;
    try {
      if (!this.context) {
        const context = new AudioContext();
        const master = context.createGain();
        master.gain.value = 0.68;
        const limiter = context.createDynamicsCompressor();
        limiter.threshold.value = -12;
        limiter.ratio.value = 6;
        master.connect(limiter).connect(context.destination);
        const buffer = context.createBuffer(1, Math.floor(context.sampleRate * 0.55), context.sampleRate);
        const samples = buffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        this.context = context;
        this.output = master;
        this.noise = buffer;
      }
      if (this.context.state !== "running") void this.context.resume().catch(() => {});
    } catch {
      // A browser without Web Audio can still run the game.
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.context && this.output) {
      this.output.gain.setTargetAtTime(muted ? 0 : 0.68, this.context.currentTime, 0.035);
    }
    if (!muted) this.unlock();
  }

  newRun() {
    this.elapsed = 0;
    this.step = 0;
  }

  update(dt: number, shift: number, combo: number) {
    this.elapsed -= dt;
    if (this.elapsed > 0) return;
    this.elapsed += 60 / (111 + shift * 9) / 4;
    const step = this.step++ % 16;
    const context = this.context;
    if (!context || this.muted || context.state !== "running") return;

    const t = context.currentTime + 0.018;
    if (step === 0 || step === 7 || step === 10) this.tone(t, "sine", 126, 43, 0.21, 0.34);
    if (step === 4 || step === 12) {
      this.hiss(t, 1990, 0.11, 0.20);
      this.tone(t, "triangle", 177, 77, 0.1, 0.10);
    }
    if (step % 2 === 0 || shift > 0) this.hiss(t, 6900, step % 4 === 2 ? 0.095 : 0.045, step % 2 ? 0.035 : 0.066);

    const bass = BASS[step];
    if (bass > 0) {
      this.tone(t, "sawtooth", hz(bass), hz(bass - 0.15), 0.19, 0.095, 265 + shift * 110 + combo * 45);
      this.tone(t, "sine", hz(bass - 12), hz(bass - 12), 0.15, 0.16);
    }
    const lead = LEAD[step];
    if (lead > 0) {
      this.tone(t, "triangle", hz(lead), hz(lead - 0.1), 0.18, 0.03 + shift * 0.01, 3600);
      this.tone(t + 0.19, "sine", hz(lead), hz(lead), 0.13, 0.012);
    }
    if (step === 0 || step === 8) {
      for (const note of (step === 0 ? [50, 53, 57] : [48, 53, 57])) {
        this.tone(t, "triangle", hz(note), hz(note + 0.05), 0.68, 0.021, 540, 0.12);
      }
    }
  }

  play(event: SoundEvent, value = 1) {
    const context = this.context;
    if (!context || this.muted) return;
    const t = context.currentTime + 0.01;
    switch (event) {
      case "launch":
      case "shift":
      case "win": {
        const notes = event === "launch" ? [50, 57, 62] : event === "shift" ? [62, 65, 69, 74] : [62, 65, 69, 77, 81, 86];
        notes.forEach((note, i) => {
          this.tone(t + 0.073 * i, "triangle", hz(note), hz(note), 0.26, 0.16);
          this.tone(t + 0.073 * i, "sine", hz(note + 12), hz(note + 12), 0.12, 0.08);
        });
        break;
      }
      case "tooth": {
        const note = [74, 77, 81, 84, 86][value - 1];
        this.tone(t, "triangle", hz(note), hz(note + 0.08), 0.22, 0.17);
        this.tone(t + 0.035, "sine", hz(note + 7), hz(note + 7), 0.16, 0.09);
        break;
      }
      case "pulse":
        this.tone(t, "sine", 77, 38, 0.40, 0.34);
        this.tone(t, "triangle", 850, 112, 0.28, 0.18, 1600);
        this.hiss(t + 0.017, 3350, 0.29, 0.16);
        break;
      case "attack":
        this.tone(t, "sawtooth", 91, 47, 0.20, 0.10, 230);
        this.hiss(t, 690, 0.13, 0.11);
        break;
      case "hit":
        this.hiss(t, 1450, 0.27, 0.30);
        this.tone(t, "sawtooth", 140, 34, 0.33, 0.23, 600);
        break;
      case "lost":
        [49, 47, 42, 38].forEach((note, i) => {
          this.tone(t + 0.12 * i, "triangle", hz(note), hz(note - 3), 0.32, 0.20);
        });
        break;
    }
  }

  private tone(
    time: number, wave: OscillatorType, start: number, end: number, duration: number,
    volume: number, cutoff?: number, attack = 0.008,
  ) {
    const context = this.context!;
    const osc = context.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(start, time);
    osc.frequency.exponentialRampToValueAtTime(end, time + duration);
    const envelope = this.envelope(time, attack, duration, volume);
    if (cutoff) {
      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = cutoff;
      osc.connect(filter).connect(envelope);
    } else {
      osc.connect(envelope);
    }
    osc.start(time);
    osc.stop(time + duration);
  }

  private hiss(time: number, frequency: number, duration: number, volume: number) {
    const context = this.context!;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = frequency;
    filter.Q.value = 0.65;
    source.connect(filter).connect(this.envelope(time, 0.008, duration, volume));
    source.start(time, Math.random() * 0.18);
    source.stop(time + duration);
  }

  private envelope(time: number, attack: number, duration: number, volume: number) {
    const envelope = this.context!.createGain();
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.exponentialRampToValueAtTime(volume, time + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    envelope.connect(this.output!);
    return envelope;
  }
}
