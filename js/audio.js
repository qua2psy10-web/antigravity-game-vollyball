/**
 * IGNITE VOLLEY - Procedural Web Audio Synthesizer & High-Energy Sports Anime BGM Sequencer
 */

// MIDI note -> Frequency helper
function mtof(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// 8-bar (128 16th-note steps) Heroic Sports Anime Progression:
// Bar 1: Am | Bar 2: F | Bar 3: G | Bar 4: E7 | Bar 5: F | Bar 6: Dm | Bar 7: E7 | Bar 8: Am -> E7
const BASS_ROOTS = [
  45, 45, 45, 45, // Am (A2)
  41, 41, 41, 41, // F  (F2)
  43, 43, 43, 43, // G  (G2)
  40, 40, 44, 47, // E7 (E2 - G#2 - B2)
  41, 41, 41, 41, // F  (F2)
  38, 38, 38, 38, // Dm (D2)
  40, 40, 40, 44, // E7 (E2 - G#2)
  45, 45, 40, 40, // Am -> E
];

// [stepIndex (0..127), midiNote, durationIn16ths]
const LEAD_MELODY = [
  // Bar 1 (Am): Energetic opening motif
  [0, 69, 3], [3, 71, 1], [4, 72, 4], [8, 76, 4], [12, 74, 2], [14, 72, 2],
  // Bar 2 (F)
  [16, 69, 6], [22, 72, 2], [24, 77, 4], [28, 76, 4],
  // Bar 3 (G)
  [32, 74, 3], [35, 76, 1], [36, 79, 4], [40, 76, 4], [44, 74, 2], [46, 71, 2],
  // Bar 4 (E7)
  [48, 76, 10], [58, 74, 2], [60, 72, 2], [62, 71, 2],

  // Bar 5 (F): Soaring chorus climb
  [64, 77, 4], [68, 76, 2], [70, 77, 2], [72, 81, 6], [78, 79, 2],
  // Bar 6 (Dm)
  [80, 77, 4], [84, 74, 4], [88, 76, 4], [92, 77, 4],
  // Bar 7 (E7): Dramatic tension build!
  [96, 76, 4], [100, 74, 2], [102, 76, 2], [104, 80, 6], [110, 81, 2],
  // Bar 8 (Am): Heroic resolution + turnaround
  [112, 81, 10], [122, 76, 2], [124, 74, 2], [126, 71, 2],
];

const MELODY_MAP = new Map(LEAD_MELODY.map(([step, note, len]) => [step, { note, len }]));

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.bgmEnabled = true;
    this.bgmPlaying = false;
    this.climaxMode = false;
    this.noiseBuffer = null;

    this._bgmTimer = null;
    this._currentStep = 0;
    this._nextNoteTime = 0;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this._createNoiseBuffer();
  }

  _createNoiseBuffer() {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 1.5;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) {
      this._stopScheduler();
    } else if (this.bgmPlaying && this.bgmEnabled) {
      this._startScheduler();
    }
    return this.muted;
  }

  toggleBgm() {
    this.bgmEnabled = !this.bgmEnabled;
    if (!this.bgmEnabled) {
      this._stopScheduler();
    } else if (this.bgmPlaying && !this.muted) {
      this.init();
      this._startScheduler();
    }
    return this.bgmEnabled;
  }

  setClimaxMode(isClimax) {
    this.climaxMode = Boolean(isClimax);
  }

  startBgm() {
    this.bgmPlaying = true;
    if (this.muted || !this.bgmEnabled) return;
    this.init();
    this._startScheduler();
  }

  stopBgm() {
    this.bgmPlaying = false;
    this._stopScheduler();
  }

  _startScheduler() {
    if (!this.ctx || this._bgmTimer) return;
    this._nextNoteTime = this.ctx.currentTime + 0.04;
    this._bgmTimer = setInterval(() => this._scheduleBgmWindow(), 40);
  }

  _stopScheduler() {
    if (this._bgmTimer) {
      clearInterval(this._bgmTimer);
      this._bgmTimer = null;
    }
  }

  _scheduleBgmWindow() {
    if (!this.ctx || this.muted || !this.bgmEnabled || !this.bgmPlaying) return;
    if (this.ctx.state === 'suspended') return;

    const bpm = this.climaxMode ? 158 : 148;
    const stepDur = 60 / bpm / 4; // 16th note

    while (this._nextNoteTime < this.ctx.currentTime + 0.12) {
      this._scheduleStep(this._currentStep, this._nextNoteTime, stepDur);
      this._nextNoteTime += stepDur;
      this._currentStep = (this._currentStep + 1) % 128;
    }
  }

  _scheduleStep(step, time, stepDur) {
    const stepInBar = step % 16;
    const beatIndex = Math.floor(step / 4); // 0..31

    // 1) Driving Rock Drum Kit
    if (stepInBar === 0 || stepInBar === 6 || stepInBar === 8 || stepInBar === 10) {
      this._playBgmKick(time);
    }
    const isFillBar = step >= 60 && step < 64 || step >= 124;
    if (stepInBar === 4 || stepInBar === 12 || (isFillBar && step % 2 === 0)) {
      this._playBgmSnare(time, isFillBar ? 0.038 : 0.048);
    } else if (step % 2 === 0) {
      this._playBgmHat(time, stepInBar % 4 === 2 ? 0.022 : 0.012);
    }

    // 2) Driving 8th-Note Bassline (with octave jump energy!)
    if (step % 2 === 0) {
      const rootMidi = BASS_ROOTS[beatIndex];
      const noteMidi = step % 4 === 2 ? rootMidi + 12 : rootMidi;
      this._playBgmBass(time, mtof(noteMidi), stepDur * 1.75);
    }

    // 3) Heroic Sports Anime Lead Melody
    const mel = MELODY_MAP.get(step);
    if (mel) {
      this._playBgmLead(time, mtof(mel.note), stepDur * mel.len * 0.92);
    }
  }

  _playBgmKick(time) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.08);
    gain.gain.setValueAtTime(0.11, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.09);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(time);
    osc.stop(time + 0.095);
  }

  _playBgmSnare(time, vol = 0.048) {
    if (!this.noiseBuffer) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(950, time);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.09);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(time);
    noise.stop(time + 0.095);
  }

  _playBgmHat(time, vol = 0.014) {
    if (!this.noiseBuffer) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6200, time);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.035);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(time);
    noise.stop(time + 0.04);
  }

  _playBgmBass(time, freq, dur) {
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, time);
    filter.frequency.exponentialRampToValueAtTime(220, time + dur);
    gain.gain.setValueAtTime(0.052, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(time);
    osc.stop(time + dur + 0.01);
  }

  _playBgmLead(time, freq, dur) {
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'square';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 1.003, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.038, time + 0.015);
    gain.gain.setValueAtTime(0.032, time + Math.max(0.02, dur - 0.03));
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.01);
    osc2.stop(time + dur + 0.01);
  }

  // ==========================================================================
  // Court & Stadium Sound Effects
  // ==========================================================================
  playUiClick() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(940, now + 0.045);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  playWhistle(longWhistle = false) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const dur = longWhistle ? 0.54 : 0.26;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const mainGain = this.ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(2780, now);
    osc2.frequency.setValueAtTime(2940, now);

    lfo.frequency.setValueAtTime(38, now);
    lfoGain.gain.setValueAtTime(85, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);
    lfoGain.connect(osc2.frequency);

    mainGain.gain.setValueAtTime(0.001, now);
    mainGain.gain.linearRampToValueAtTime(0.15, now + 0.025);
    mainGain.gain.setValueAtTime(0.14, now + dur - 0.06);
    mainGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc1.connect(mainGain);
    osc2.connect(mainGain);
    mainGain.connect(this.ctx.destination);

    lfo.start(now);
    osc1.start(now);
    osc2.start(now);
    lfo.stop(now + dur);
    osc1.stop(now + dur);
    osc2.stop(now + dur);
  }

  playReceive() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(84, now + 0.11);

    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playSetterToss() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    // Soft leather touch + uplifting harmonic set chime!
    this.playReceive();
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(523.25, now); // C5
    osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.12); // G5
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playSpike(heavy = false) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = heavy ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(heavy ? 325 : 275, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + (heavy ? 0.24 : 0.15));

    oscGain.gain.setValueAtTime(heavy ? 0.36 : 0.27, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.25 : 0.16));

    osc.connect(oscGain);
    oscGain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);

    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(heavy ? 1700 : 1350, now);
      filter.Q.setValueAtTime(1.3, now);

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(heavy ? 0.34 : 0.23, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.ctx.destination);
      noise.start(now);
      noise.stop(now + 0.15);
    }
  }

  playBlockShutout() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    // Thunderous dual-impact wall shutout!
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc1.type = 'square';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(210, now);
    osc1.frequency.exponentialRampToValueAtTime(48, now + 0.26);
    osc2.frequency.setValueAtTime(140, now);
    osc2.frequency.exponentialRampToValueAtTime(36, now + 0.28);

    gain.gain.setValueAtTime(0.34, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.29);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.ctx.destination);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.3);
    osc2.stop(now + 0.3);
    this.playCrowdGasp();
  }

  playBlockOneTouch() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(175, now + 0.09);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playFeint() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(410, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.08);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playSneakerSqueak() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const base = 1850 + Math.random() * 350;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.linearRampToValueAtTime(base + 520, now + 0.045);
    osc.frequency.exponentialRampToValueAtTime(base - 250, now + 0.09);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.052, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playDiveSlide() {
    if (this.muted) return;
    this.init();
    if (!this.ctx || !this.noiseBuffer) return;

    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.22);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
    noise.stop(now + 0.24);
  }

  playNetHit() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.11);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playFloorSlam(heavy = false) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 168 : 135, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.22);
    gain.gain.setValueAtTime(heavy ? 0.37 : 0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playCrowdGasp() {
    if (this.muted) return;
    this.init();
    if (!this.ctx || !this.noiseBuffer) return;

    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.linearRampToValueAtTime(920, now + 0.18);
    filter.Q.setValueAtTime(1.6, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
    noise.stop(now + 0.45);
  }

  playCrowdCheer() {
    if (this.muted) return;
    this.init();
    if (!this.ctx || !this.noiseBuffer) return;

    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(740, now);
    filter.frequency.linearRampToValueAtTime(1260, now + 0.4);
    filter.Q.setValueAtTime(0.82, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
    noise.stop(now + 1.1);
  }
}
