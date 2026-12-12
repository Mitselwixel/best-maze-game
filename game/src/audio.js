// Soft WebAudio chimes, synthesized live — no audio files, no network.
// The context is created on the first user gesture (browser policy) and
// every sound is a short sine/triangle envelope, kept quiet and warm.

export class ChimeBox {
  constructor() {
    this.context = null;
    this.muted = false;
  }

  ensureStarted() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (AudioCtor) this.context = new AudioCtor();
  }

  tone(frequency, delaySeconds, durationSeconds, volume, type = 'sine') {
    if (!this.context || this.muted) return;
    const start = this.context.currentTime + delaySeconds;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSeconds);
    osc.connect(gain).connect(this.context.destination);
    osc.start(start);
    osc.stop(start + durationSeconds + 0.05);
  }

  step() { this.tone(520, 0, 0.07, 0.018, 'triangle'); }
  bump() { this.tone(150, 0, 0.1, 0.03, 'triangle'); }
  shard() { [880, 1174.66, 1567.98].forEach((f, i) => this.tone(f, i * 0.09, 0.35, 0.05)); }
  unlock() { [659.25, 987.77, 1318.51].forEach((f, i) => this.tone(f, i * 0.11, 0.45, 0.055)); }
  hint() { this.tone(1046.5, 0, 0.3, 0.035); this.tone(1396.9, 0.12, 0.35, 0.03); }
  locked() { this.tone(220, 0, 0.16, 0.04, 'triangle'); this.tone(196, 0.14, 0.2, 0.04, 'triangle'); }
  win() { [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => this.tone(f, i * 0.13, 0.6, 0.055)); }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}
