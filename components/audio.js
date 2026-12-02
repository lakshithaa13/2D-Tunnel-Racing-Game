/**
 * Procedural Web Audio synthesizer for futuristic sound effects.
 * Operates cleanly without external audio files and respects user mute state.
 */
(function (TG) {
  class AudioManager {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      return this.muted;
    }

    toggleMute() {
      return this.setMuted(!this.muted);
    }

    _playTone({ type = "sine", startFreq = 440, endFreq = 440, duration = 0.12, gain = 0.08 }) {
      if (this.muted || !this.ctx) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const vol = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

      vol.gain.setValueAtTime(gain, now);
      vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(vol);
      vol.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + duration);
    }

    playStart() {
      this.unlock();
      this._playTone({ type: "triangle", startFreq: 260, endFreq: 520, duration: 0.14, gain: 0.09 });
      setTimeout(() => {
        this._playTone({ type: "sine", startFreq: 520, endFreq: 880, duration: 0.16, gain: 0.08 });
      }, 70);
    }

    playClick() {
      this.unlock();
      this._playTone({ type: "sine", startFreq: 620, endFreq: 420, duration: 0.06, gain: 0.05 });
    }

    playLocked() {
      this.unlock();
      this._playTone({ type: "triangle", startFreq: 180, endFreq: 115, duration: 0.09, gain: 0.07 });
    }

    playPickup(isShield = false, comboMultiplier = 1) {
      if (isShield) {
        this._playTone({ type: "triangle", startFreq: 480, endFreq: 960, duration: 0.18, gain: 0.09 });
      } else {
        const pitchScale = 1 + Math.min(3, Math.max(0, comboMultiplier - 1)) * 0.14;
        this._playTone({
          type: "sine",
          startFreq: 660 * pitchScale,
          endFreq: 1080 * pitchScale,
          duration: 0.12,
          gain: 0.075,
        });
      }
    }

    playLevelUp() {
      this._playTone({ type: "triangle", startFreq: 523.25, endFreq: 659.25, duration: 0.11, gain: 0.08 });
      setTimeout(() => {
        this._playTone({ type: "sine", startFreq: 659.25, endFreq: 987.77, duration: 0.16, gain: 0.08 });
      }, 75);
    }

    playTransition() {
      this.unlock();
      this._playTone({ type: "sine", startFreq: 240, endFreq: 920, duration: 0.45, gain: 0.09 });
      setTimeout(() => {
        this._playTone({ type: "triangle", startFreq: 480, endFreq: 1180, duration: 0.35, gain: 0.07 });
      }, 120);
    }

    playBoostPad() {
      this._playTone({ type: "sawtooth", startFreq: 220, endFreq: 760, duration: 0.22, gain: 0.06 });
    }

    playHit() {
      this._playTone({ type: "sawtooth", startFreq: 190, endFreq: 52, duration: 0.24, gain: 0.12 });
    }

    playGameOver() {
      this._playTone({ type: "sawtooth", startFreq: 260, endFreq: 60, duration: 0.45, gain: 0.12 });
      setTimeout(() => {
        this._playTone({ type: "triangle", startFreq: 140, endFreq: 45, duration: 0.42, gain: 0.1 });
      }, 110);
    }

    playVictory() {
      this._playTone({ type: "triangle", startFreq: 440, endFreq: 554.37, duration: 0.14, gain: 0.09 });
      setTimeout(() => {
        this._playTone({ type: "triangle", startFreq: 554.37, endFreq: 659.25, duration: 0.16, gain: 0.09 });
      }, 95);
      setTimeout(() => {
        this._playTone({ type: "sine", startFreq: 659.25, endFreq: 880, duration: 0.3, gain: 0.1 });
      }, 190);
    }

    playPrismPickup(comboMultiplier = 1) {
      const pitchScale = 1 + Math.min(3, Math.max(0, comboMultiplier - 1)) * 0.1;
      this._playTone({ type: "sine", startFreq: 659.25 * pitchScale, endFreq: 830.61 * pitchScale, duration: 0.11, gain: 0.08 });
      setTimeout(() => {
        this._playTone({ type: "triangle", startFreq: 830.61 * pitchScale, endFreq: 1174.66 * pitchScale, duration: 0.16, gain: 0.075 });
      }, 55);
      setTimeout(() => {
        this._playTone({ type: "sine", startFreq: 1174.66 * pitchScale, endFreq: 1318.51 * pitchScale, duration: 0.18, gain: 0.065 });
      }, 110);
    }

    playNearMiss() {
      this._playTone({ type: "sine", startFreq: 760, endFreq: 320, duration: 0.11, gain: 0.055 });
    }

    playZoneShift(zoneName = "") {
      const isDark = zoneName === "ECLIPSE" || zoneName === "SHADOW DRIFT";
      this._playTone({
        type: "sine",
        startFreq: isDark ? 420 : 320,
        endFreq: isDark ? 210 : 540,
        duration: 0.24,
        gain: 0.05,
      });
    }

    playFinalVictory() {
      this.unlock();
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        setTimeout(() => {
          this._playTone({
            type: idx === notes.length - 1 ? "sine" : "triangle",
            startFreq: freq,
            endFreq: freq * 1.02,
            duration: idx === notes.length - 1 ? 0.55 : 0.2,
            gain: idx === notes.length - 1 ? 0.11 : 0.085,
          });
          if (idx === notes.length - 1) {
            this._playTone({
              type: "triangle",
              startFreq: 523.25,
              endFreq: 523.25,
              duration: 0.52,
              gain: 0.06,
            });
          }
        }, idx * 115);
      });
    }
  }

  TG.AudioManager = AudioManager;
})(window.TunnelGame);
