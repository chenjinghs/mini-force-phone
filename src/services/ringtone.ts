/**
 * Synthesizes futuristic M-03G secret communicator ringtones & sound effects using Web Audio API,
 * plus Android vibration patterns — zero external audio file dependencies.
 */

class SoundEngine {
  private ctx: AudioContext | null = null;
  private ringTimer: number | null = null;
  private isRinging = false;

  unlock(): void {
    const AudioCtxClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxClass) return;
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioCtxClass();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private playTone(
    freq: number,
    startOffset: number,
    duration: number,
    volume = 0.18,
    type: OscillatorType = 'triangle'
  ): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime + startOffset;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private safeVibrate(pattern: number | number[]): void {
    if (!('vibrate' in navigator)) return;
    const activation = (navigator as unknown as { userActivation?: { hasBeenActive?: boolean } })
      .userActivation;
    if (activation && activation.hasBeenActive === false) return;
    try {
      navigator.vibrate(pattern);
    } catch {
      // ignore on unsupported devices
    }
  }

  startRingtone(vibrateEnabled: boolean): void {
    this.stopRingtone();
    this.unlock();
    this.isRinging = true;

    const triggerPulse = () => {
      if (!this.isRinging) return;
      // Heroic M-03G comm chime: bright ascending 4-note heroic motif
      this.playTone(587.33, 0.0, 0.16, 0.2, 'triangle'); // D5
      this.playTone(783.99, 0.14, 0.16, 0.22, 'triangle'); // G5
      this.playTone(987.77, 0.28, 0.18, 0.22, 'sine'); // B5
      this.playTone(1174.66, 0.44, 0.34, 0.24, 'triangle'); // D6
      // Second echo pulse
      this.playTone(987.77, 0.9, 0.14, 0.15, 'sine');
      this.playTone(1174.66, 1.04, 0.28, 0.18, 'triangle');

      if (vibrateEnabled) {
        this.safeVibrate([300, 180, 300, 500]);
      }
    };

    triggerPulse();
    this.ringTimer = window.setInterval(triggerPulse, 2100);
  }

  stopRingtone(): void {
    this.isRinging = false;
    if (this.ringTimer !== null) {
      window.clearInterval(this.ringTimer);
      this.ringTimer = null;
    }
    this.safeVibrate(0);
  }

  playPickupCue(): void {
    this.unlock();
    this.playTone(659.25, 0.0, 0.1, 0.18, 'sine');
    this.playTone(987.77, 0.09, 0.18, 0.2, 'sine');
    this.safeVibrate(50);
  }

  playListeningCue(): void {
    this.unlock();
    this.playTone(880, 0.0, 0.08, 0.1, 'sine');
    this.playTone(1174.66, 0.08, 0.1, 0.1, 'sine');
  }

  playHangupCue(): void {
    this.unlock();
    this.playTone(659.25, 0.0, 0.12, 0.16, 'sine');
    this.playTone(440, 0.12, 0.24, 0.16, 'sine');
    this.safeVibrate([40, 60, 40]);
  }
}

export const soundEngine = new SoundEngine();
