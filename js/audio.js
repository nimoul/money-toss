class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noise = null;
    this.enabled = false;
    this.scoreSound = new Audio("./assets/score.mp3");
    this.scoreSound.preload = "auto";
    this.scoreSound.volume = 0.9;
  }

  async init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") await this.ctx.resume();
      return;
    }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.52;
      this.master.connect(this.ctx.destination);

      const bufferSize = this.ctx.sampleRate * 0.35;
      this.noise = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

      this.enabled = true;
      if (this.ctx.state === "suspended") await this.ctx.resume();
    } catch {
      this.enabled = false;
    }
  }

  tone({ freq, duration, type = "sine", volume = 0.07, delay = 0, slideTo = null }) {
    if (!this.enabled || !this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo != null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  burst({ freqs, gap = 0.07, duration = 0.09, type = "sine", volume = 0.06 }) {
    freqs.forEach((freq, i) => {
      this.tone({ freq, duration, type, volume, delay: i * gap });
    });
  }

  whoosh(power = 0.5) {
    if (!this.enabled || !this.ctx || !this.noise) return;
    const t0 = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(420 + power * 680, t0);
    filter.frequency.exponentialRampToValueAtTime(180, t0 + 0.22);
    filter.Q.value = 0.9;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.05 + power * 0.05, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
    src.stop(t0 + 0.26);

    this.tone({
      freq: 240 + power * 120,
      slideTo: 90,
      duration: 0.18,
      type: "triangle",
      volume: 0.035,
    });
  }

  start() {
    this.burst({ freqs: [392, 523, 659], gap: 0.06, duration: 0.11, volume: 0.055 });
  }

  chargeStart() {
    this.tone({ freq: 220, duration: 0.04, type: "triangle", volume: 0.035 });
  }

  chargePeak() {
    this.tone({ freq: 520, duration: 0.035, type: "square", volume: 0.025 });
  }

  toss(power = 0.5) {
    this.whoosh(power);
  }

  score() {
    const sound = this.scoreSound.cloneNode();
    sound.volume = 0.9;
    sound.play().catch(() => {});
  }

  miss() {
    this.tone({ freq: 140, slideTo: 70, duration: 0.18, type: "sawtooth", volume: 0.045 });
    this.tone({ freq: 95, duration: 0.12, type: "square", volume: 0.03, delay: 0.04 });
  }

  gameOver() {
    [440, 349, 294, 220].forEach((freq, i) => {
      this.tone({
        freq,
        duration: 0.16,
        type: "sine",
        volume: 0.05,
        delay: i * 0.11,
        slideTo: freq * 0.82,
      });
    });
  }
}
