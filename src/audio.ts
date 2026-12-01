// Procedural audio (WebAudio). No audio files: every sound is synthesized.
type Wave = OscillatorType;
const MUTE_KEY = 'supermarket-survivor.muted';

class GameAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private sfxG!: GainNode; private musG!: GainNode;
  private noiseBuf!: AudioBuffer;
  muted = false;
  private musicOn = false; private step = 0; private nextT = 0; private timer: number | null = null; private intensity = 0;
  private last: Record<string, number> = {};

  constructor() {
    try { this.muted = localStorage.getItem(MUTE_KEY) === '1'; } catch { /* ignore */ }
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend(); else if (!this.muted) void this.ctx.resume();
    });
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.8; this.master.connect(this.ctx.destination);
      this.sfxG = this.ctx.createGain(); this.sfxG.gain.value = 0.55; this.sfxG.connect(this.master);
      this.musG = this.ctx.createGain(); this.musG.gain.value = 0.28; this.musG.connect(this.master);
      const len = this.ctx.sampleRate * 1; this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try { localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0'); } catch { /* ignore */ }
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.02);
    return this.muted;
  }

  private tone(f: number, dur: number, type: Wave, vol: number, slide = 0, delay = 0, dest?: AudioNode) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest ?? this.sfxG); o.start(t); o.stop(t + dur + 0.02);
  }
  private noise(dur: number, vol: number, freq: number, type: BiquadFilterType = 'lowpass', delay = 0, sweepTo = 0, dest?: AudioNode) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noiseBuf; f.type = type; f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest ?? this.sfxG); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  play(name: string) {
    if (!this.ctx || this.muted) return;
    const now = performance.now(), gap: Record<string, number> = { hit: 45, kill: 60, coin: 40, pistol: 50, knife: 60, shotgun: 80, swing: 60, pan: 120 };
    if (gap[name] && now - (this.last[name] ?? 0) < gap[name]) return;
    this.last[name] = now;
    switch (name) {
      case 'pistol': this.tone(900, 0.07, 'square', 0.18, 220); this.noise(0.05, 0.25, 3000, 'highpass'); break;
      case 'shotgun': this.noise(0.22, 0.7, 1800, 'lowpass', 0, 200); this.tone(110, 0.18, 'sawtooth', 0.35, 45); break;
      case 'knife': this.noise(0.1, 0.35, 2500, 'bandpass', 0, 6000); break;
      case 'swing': this.noise(0.16, 0.45, 900, 'bandpass', 0, 3500); break;
      case 'throw': this.noise(0.12, 0.25, 1200, 'bandpass', 0, 500); break;
      case 'explode': this.noise(0.55, 0.9, 1400, 'lowpass', 0, 90); this.tone(90, 0.45, 'sine', 0.7, 30); break;
      case 'glass': this.noise(0.18, 0.4, 5000, 'highpass'); this.tone(1400, 0.1, 'triangle', 0.15, 700); this.noise(0.5, 0.35, 700, 'lowpass', 0.05, 200); break;
      case 'pan': this.tone(520, 0.06, 'triangle', 0.1, 400); break;
      case 'hit': this.noise(0.04, 0.3, 1500, 'bandpass'); break;
      case 'kill': this.tone(260, 0.1, 'square', 0.16, 90); this.noise(0.08, 0.2, 800); break;
      case 'coin': this.tone(1318, 0.07, 'square', 0.12); this.tone(1760, 0.14, 'square', 0.12, 0, 0.06); break;
      case 'heal': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.22, 0, i * 0.07)); break;
      case 'buff': [659, 880, 1318].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.25, 0, i * 0.09)); break;
      case 'pick': this.tone(440, 0.08, 'square', 0.18); this.tone(880, 0.16, 'square', 0.18, 0, 0.07); break;
      case 'hurt': this.tone(180, 0.22, 'sawtooth', 0.4, 60); this.noise(0.15, 0.4, 600); break;
      case 'dash': this.noise(0.2, 0.5, 600, 'bandpass', 0, 2800); break;
      case 'pause': this.tone(330, 0.09, 'square', 0.15); this.tone(247, 0.12, 'square', 0.15, 0, 0.08); break;
      case 'gameover': [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.45, 'sawtooth', 0.28, f * 0.9, i * 0.32)); break;
    }
  }

  // ---- music: slow dark bass pulse + sparse high plinks ----
  setMusic(on: boolean) {
    this.musicOn = on;
    if (!this.ctx) return;
    if (on && this.timer === null) { this.nextT = this.ctx.currentTime + 0.1; this.step = 0; this.timer = window.setInterval(() => this.schedule(), 120); }
    if (!on && this.timer !== null) { clearInterval(this.timer); this.timer = null; }
  }
  setIntensity(v: number) { this.intensity = Math.max(0, Math.min(1, v)); }
  private schedule() {
    if (!this.ctx || !this.musicOn) return;
    const bass = [55, 55, 82.41, 55, 65.41, 65.41, 98, 65.41, 49, 49, 73.42, 49, 61.74, 61.74, 92.5, 69.3];
    const pent = [220, 261.6, 293.7, 329.6, 392, 440, 523.3];
    while (this.nextT < this.ctx.currentTime + 0.4) {
      const dur = 0.34 - 0.12 * this.intensity, i = this.step % 16, t = this.nextT - this.ctx.currentTime;
      const f = bass[i];
      this.tone(f, dur * 1.6, 'triangle', 0.5, 0, t, this.musG);
      this.tone(f * 2.003, dur * 0.8, 'sine', 0.12, 0, t, this.musG);
      if (i % 2 === 1) this.noise(0.04, 0.18, 7000, 'highpass', t, 0, this.musG);
      if (i % 4 === 0) this.noise(0.12, 0.35, 160, 'lowpass', t, 0, this.musG);
      if (Math.random() < 0.22 + 0.2 * this.intensity) this.tone(pent[Math.floor(Math.random() * pent.length)] * (Math.random() < 0.3 ? 2 : 1), 0.5, 'sine', 0.1, 0, t + dur * 0.5, this.musG);
      this.nextT += dur; this.step++;
    }
  }
}
export const audio = new GameAudio();
