// Commodore 64 SID-inspired Web Audio API Synthesizer

class SidAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.musicTimer = null;
    this.musicStep = 0;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.28;
      this.master.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  createNoiseBuffer() {
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 1.5;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    // LFSR-style stepped retro noise
    let hold = 0;
    for (let i = 0; i < length; i++) {
      if (i % 4 === 0) {
        hold = Math.random() * 2 - 1;
      }
      data[i] = hold;
    }
    return buffer;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.28, this.ctx.currentTime, 0.02);
    }
    if (muted) {
      this.stopTitleMusic();
    }
  }

  playTone(freq, duration, type = 'square', volume = 0.25, delay = 0, slideTo = null) {
    if (this.muted || !this.ensureContext()) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playNoise(duration, filterFreq = 900, volume = 0.3, delay = 0, filterType = 'bandpass') {
    if (this.muted || !this.ensureContext() || !this.noiseBuffer) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  playTurn() {
    this.playNoise(0.07, 1100, 0.14, 0, 'bandpass');
    this.playTone(260, 0.06, 'triangle', 0.1, 0, 190);
  }

  playThermalWhoosh(dx = 0) {
    if (this.muted || !this.ensureContext() || !this.noiseBuffer) return;
    const distRatio = Math.max(0, 1 - Math.abs(dx) / 280);
    if (distRatio <= 0.05) return;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(2.5, now);
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(1250, now + 0.55);
    filter.frequency.exponentialRampToValueAtTime(340, now + 1.05);

    const gain = this.ctx.createGain();
    const peakVol = 0.05 + distRatio * 0.24;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peakVol, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);

    src.connect(filter);
    filter.connect(gain);

    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, dx / 180)), now);
      gain.connect(panner);
      panner.connect(this.master);
    } else {
      gain.connect(this.master);
    }

    src.start(now);
    src.stop(now + 1.15);
  }

  playThermalLift(combo = 1) {
    const base = 330 + Math.min(combo, 6) * 45;
    this.playTone(base, 0.08, 'square', 0.13, 0);
    this.playTone(base * 1.25, 0.08, 'square', 0.13, 0.05);
    this.playTone(base * 1.5, 0.11, 'square', 0.14, 0.1);
  }

  playVarioBeep(vy) {
    // vy < 0 is climbing (high-pitched fast beeps); vy > 0 is sinking (low-pitched slower beeps)
    if (vy < -1.0) {
      const climb = Math.min(1, (-vy - 1.0) / 14);
      const freq = 760 + climb * 580;
      this.playTone(freq, 0.055, 'square', 0.12, 0);
    } else if (vy > 1.5) {
      const sink = Math.min(1, (vy - 1.5) / 14);
      const freq = 260 - sink * 85;
      this.playTone(freq, 0.085, 'triangle', 0.14, 0);
    }
  }

  playStaticTick(chargeRatio) {
    const freq = 700 + chargeRatio * 1400;
    this.playNoise(0.045, freq, 0.1 + chargeRatio * 0.12, 0, 'highpass');
    this.playTone(140 + chargeRatio * 220, 0.04, 'sawtooth', 0.08, 0);
  }

  playLightningStrike() {
    // Sharp electric crackle followed by deep SID thunder rumble
    this.playTone(980, 0.09, 'sawtooth', 0.35, 0, 120);
    this.playNoise(0.18, 2200, 0.55, 0, 'highpass');
    this.playNoise(0.85, 220, 0.65, 0.06, 'lowpass');
    this.playTone(95, 0.55, 'sawtooth', 0.28, 0.06, 32);
  }

  playCrash() {
    this.playNoise(0.55, 360, 0.55, 0, 'lowpass');
    this.playTone(160, 0.45, 'sawtooth', 0.25, 0, 42);
  }

  playGoalFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.14, 'square', 0.2, idx * 0.09);
      this.playTone(n * 0.5, 0.14, 'triangle', 0.18, idx * 0.09);
    });
    this.playTone(1046.5, 0.38, 'square', 0.22, 0.36);
  }

  startTitleMusic() {
    if (this.muted || this.musicTimer || !this.ensureContext()) return;
    // Classic C64-style 8-step arpeggio loop
    const lead = [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 392.0];
    const bass = [130.81, 130.81, 164.81, 164.81, 196.0, 196.0, 146.83, 196.0];
    this.musicStep = 0;
    this.musicTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const i = this.musicStep % lead.length;
      this.playTone(lead[i], 0.14, 'square', 0.09, 0);
      this.playTone(bass[i], 0.16, 'triangle', 0.12, 0);
      this.musicStep++;
    }, 185);
  }

  stopTitleMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const sidAudio = new SidAudio();
