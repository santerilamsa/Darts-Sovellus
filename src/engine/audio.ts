/** @file Synthesizes dart, bust and celebration sounds with the Web Audio API. Code provenance requires author verification. */

/**
 * Web Audio API synthesizer for realistic darts sound effects
  @remarks Code provenance requires author verification. */

class SoundController {
  private ctx: AudioContext | null = null;
  public enabled: boolean = true;

  /** Creates or resumes the audio context when sound playback needs it.  @remarks Code provenance requires author verification. */
  private initCtx() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  // Soft board thud on single sector
  playDartHit(isDouble = false, isTriple = false, isBull = false) {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      // Pitch and sound character depending on ring
      if (isBull) {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, now); // D5
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.15); // A5

        gain.gain.setValueAtTime(0.35, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.35);
      } else if (isTriple) {
        // [AI] Pehmeä kaksisävelinen kilahdus. Aiempi kolmioaalto alkoi suoraan täydellä voimakkuudella,
        // mikä kuulosti särinältä; siniaalto ja lyhyt nousu (12 ms) poistavat naksahduksen.
        const overtone = this.ctx.createOscillator();
        const overtoneGain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(659.25, now); // E5
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.08); // A5
        overtone.type = 'sine';
        overtone.frequency.setValueAtTime(1318.51, now + 0.06); // E6

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.22, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        overtoneGain.gain.setValueAtTime(0.0001, now + 0.06);
        overtoneGain.gain.exponentialRampToValueAtTime(0.07, now + 0.075);
        overtoneGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

        osc.connect(gain);
        overtone.connect(overtoneGain);
        gain.connect(this.ctx.destination);
        overtoneGain.connect(this.ctx.destination);
        osc.start(now);
        overtone.start(now + 0.06);
        osc.stop(now + 0.3);
        overtone.stop(now + 0.3);
      } else if (isDouble) {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(329.63, now); // E4
        osc.frequency.exponentialRampToValueAtTime(493.88, now + 0.1); // B4

        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.2);
      } else {
        // Standard wooden thud
        osc.type = 'sine';
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.exponentialRampToValueAtTime(40, now + 0.08);

        gain.gain.setValueAtTime(0.4, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.1);
      }
    } catch {
      // AudioContext policy fallback
    }
  }

  // Bust buzzer
  playBust() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      // [AI] Pehmeä laskeva "wah-wah"-ääni. Aiempi dissonoiva sahalaita alkoi täydellä voimalla ja särähti korvaan;
      // siniaalto, lyhyt nousu ja matala voimakkuus pitävät äänen miellyttävänä mutta selvästi virheenä.
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(311.13, now); // Eb4
      osc.frequency.setValueAtTime(311.13, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(207.65, now + 0.18); // Ab3
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.16, now + 0.02);
      gain.gain.setValueAtTime(0.16, now + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    } catch {
      // AudioContext policy
    }
  }

  // Leg / Match win fanfare
  playWinFanfare() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;

      const notes = [261.63, 329.63, 392.00, 523.25]; // C4, E4, G4, C5
      const now = this.ctx.currentTime;

      notes.forEach((freq, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const startTime = now + idx * 0.12;
        const duration = idx === notes.length - 1 ? 0.6 : 0.2;

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, startTime);

        gain.gain.setValueAtTime(0.3, startTime);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(startTime);
        osc.stop(startTime + duration);
      });
    } catch {
      // fallback
    }
  }

  // 180 Call celebration fanfare
  play180Call() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      // Staccato arpeggio followed by sustained triumph chord
      const arpeggio = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
      arpeggio.forEach((freq, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const startTime = now + idx * 0.07;

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, startTime);

        gain.gain.setValueAtTime(0.28, startTime);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.35);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(startTime);
        osc.stop(startTime + 0.35);
      });

      // Sustained power chord at the climax
      const chordTime = now + 0.28;
      const chordFreqs = [523.25, 659.25, 1046.50, 1318.51];
      chordFreqs.forEach((freq) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, chordTime);

        gain.gain.setValueAtTime(0.18, chordTime);
        gain.gain.exponentialRampToValueAtTime(0.001, chordTime + 0.7);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(chordTime);
        osc.stop(chordTime + 0.7);
      });
    } catch {
      // fallback
    }
  }
}

export const sounds = new SoundController();
