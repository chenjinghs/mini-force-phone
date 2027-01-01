import { AgentId } from '../types';

/**
 * Synthesizes futuristic M-03G secret communicator ringtones, per-agent hero FX,
 * tactile cues, victory fanfare, and lifelike waiting ambience using pure Web Audio API.
 */

class SoundEngine {
  private ctx: AudioContext | null = null;
  private ringTimer: number | null = null;
  private isRinging = false;

  // Thinking ambience state (soft human-like breath + subtle comm radio room tone)
  private ambienceActive = false;
  private ambienceMasterGain: GainNode | null = null;
  private ambienceNoiseSource: AudioBufferSourceNode | null = null;
  private ambienceBreathTimer: number | null = null;
  private ambiencePingTimer: number | null = null;
  private cachedPinkNoise: AudioBuffer | null = null;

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

  private getPinkNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (this.cachedPinkNoise && this.cachedPinkNoise.sampleRate === this.ctx.sampleRate) {
      return this.cachedPinkNoise;
    }
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 3; // 3-second seamless noise buffer
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    // Paul Kellet pink noise filter for warm, organic breath/radio texture
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
      b6 = white * 0.115926;
    }

    this.cachedPinkNoise = buffer;
    return buffer;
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

  /** Signature 0.4s hero entry sound FX tailored to each M-03G squad member. */
  playAgentIntroFx(agentId: AgentId): void {
    this.unlock();
    if (!this.ctx) return;

    if (agentId === 'volt') {
      // Electric lightning rapid ascending zap
      this.playTone(523.25, 0.0, 0.07, 0.16, 'sawtooth');
      this.playTone(783.99, 0.06, 0.07, 0.16, 'sawtooth');
      this.playTone(1174.66, 0.12, 0.08, 0.18, 'triangle');
      this.playTone(1567.98, 0.19, 0.18, 0.2, 'sine');
      this.safeVibrate([40, 30, 60]);
    } else if (agentId === 'sammy') {
      // Sleek tactical sniper radar lock-on triple ping
      this.playTone(987.77, 0.0, 0.07, 0.15, 'sine');
      this.playTone(1318.51, 0.09, 0.07, 0.17, 'sine');
      this.playTone(1760.0, 0.18, 0.2, 0.19, 'triangle');
      this.safeVibrate([35, 35, 45]);
    } else if (agentId === 'lucy') {
      // Sparkling crystal shield shimmer arpeggio
      this.playTone(1046.5, 0.0, 0.11, 0.14, 'sine');
      this.playTone(1318.51, 0.08, 0.11, 0.15, 'sine');
      this.playTone(1567.98, 0.16, 0.12, 0.16, 'sine');
      this.playTone(2093.0, 0.24, 0.22, 0.17, 'triangle');
      this.safeVibrate(45);
    } else {
      // Max: heroic heavy power punch thump + triumphant brassy triad
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.18);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);

      this.playTone(392.0, 0.14, 0.12, 0.18, 'triangle');
      this.playTone(523.25, 0.23, 0.2, 0.2, 'triangle');
      this.safeVibrate([80, 40, 60]);
    }
  }

  /** Joyful victory fanfare played when the child completes a task challenge & earns a star! */
  playVictoryFanfare(): void {
    this.unlock();
    this.playTone(523.25, 0.0, 0.13, 0.2, 'triangle'); // C5
    this.playTone(659.25, 0.12, 0.13, 0.21, 'triangle'); // E5
    this.playTone(783.99, 0.24, 0.13, 0.22, 'triangle'); // G5
    this.playTone(1046.5, 0.37, 0.38, 0.25, 'triangle'); // C6
    this.playTone(1318.51, 0.48, 0.32, 0.18, 'sine'); // E6 sparkle
    this.safeVibrate([70, 50, 70, 50, 140]);
  }

  playListeningCue(): void {
    this.unlock();
    this.playTone(880, 0.0, 0.08, 0.1, 'sine');
    this.playTone(1174.66, 0.08, 0.1, 0.1, 'sine');
  }

  /** Soft walkie-talkie "copy that" cue played right when the child finishes speaking. */
  playReceivedCue(): void {
    this.unlock();
    this.playTone(740, 0.0, 0.06, 0.08, 'sine');
    this.playTone(587.33, 0.065, 0.08, 0.07, 'sine');
  }

  /** Friendly, exciting M-03G HQ urgent-dispatch alert (signals agent has an urgent mission). */
  playUrgentAlertCue(): void {
    this.unlock();
    this.playTone(880, 0.0, 0.1, 0.15, 'triangle');
    this.playTone(1174.66, 0.12, 0.1, 0.16, 'triangle');
    this.playTone(1396.91, 0.24, 0.16, 0.16, 'triangle');
    this.playTone(1174.66, 0.44, 0.12, 0.12, 'sine');
    this.safeVibrate([80, 70, 80]);
  }

  /**
   * Starts a gentle, lifelike waiting soundscape while AI transcribes & generates a reply:
   * - Very subtle warm comm-channel room tone (makes the call feel live, not frozen)
   * - Natural soft human-like breath / thoughtful exhale swells (bandpass formant noise)
   * - Occasional delicate M-03G HQ radar telemetry blips
   */
  startThinkingAmbience(): void {
    if (this.ambienceActive) return;
    this.unlock();
    if (!this.ctx) return;

    const noiseBuffer = this.getPinkNoiseBuffer();
    if (!noiseBuffer) return;

    this.ambienceActive = true;
    const now = this.ctx.currentTime;

    const masterGain = this.ctx.createGain();
    masterGain.gain.setValueAtTime(0.001, now);
    masterGain.gain.linearRampToValueAtTime(1.0, now + 0.18);
    masterGain.connect(this.ctx.destination);
    this.ambienceMasterGain = masterGain;

    // 1. Subtle warm comm-channel room floor (telephone-band filtered pink noise)
    const bedSource = this.ctx.createBufferSource();
    bedSource.buffer = noiseBuffer;
    bedSource.loop = true;

    const bedFilter = this.ctx.createBiquadFilter();
    bedFilter.type = 'bandpass';
    bedFilter.frequency.setValueAtTime(920, now);
    bedFilter.Q.setValueAtTime(0.9, now);

    const bedGain = this.ctx.createGain();
    bedGain.gain.setValueAtTime(0.14, now);

    bedSource.connect(bedFilter);
    bedFilter.connect(bedGain);
    bedGain.connect(masterGain);
    bedSource.start(now);
    this.ambienceNoiseSource = bedSource;

    // 2. Lifelike gentle breathing / thoughtful breath swells every ~1.75s
    const triggerBreath = () => {
      if (!this.ambienceActive || !this.ctx || !this.ambienceMasterGain) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;

      // Two-stage vocal-tract formant shaping for natural soft breath
      const formant = this.ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(520, t);
      formant.frequency.linearRampToValueAtTime(760, t + 0.45);
      formant.frequency.linearRampToValueAtTime(430, t + 1.15);
      formant.Q.setValueAtTime(2.6, t);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.001, t);
      // Soft inhale rise -> gentle pause -> warm exhale fade
      env.gain.linearRampToValueAtTime(0.32, t + 0.36);
      env.gain.linearRampToValueAtTime(0.08, t + 0.62);
      env.gain.linearRampToValueAtTime(0.24, t + 0.88);
      env.gain.exponentialRampToValueAtTime(0.001, t + 1.38);

      src.connect(formant);
      formant.connect(env);
      env.connect(this.ambienceMasterGain);
      src.start(t, Math.random() * 1.2);
      src.stop(t + 1.45);
    };

    // 3. Soft M-03G HQ radar telemetry ping every ~1.5s
    const triggerRadarPing = () => {
      if (!this.ambienceActive || !this.ctx || !this.ambienceMasterGain) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1046.5, t);
      osc.frequency.exponentialRampToValueAtTime(1318.5, t + 0.08);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.032, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

      osc.connect(gain);
      gain.connect(this.ambienceMasterGain);
      osc.start(t);
      osc.stop(t + 0.16);
    };

    triggerBreath();
    this.ambienceBreathTimer = window.setInterval(triggerBreath, 1750);
    this.ambiencePingTimer = window.setInterval(triggerRadarPing, 1450);
  }

  stopThinkingAmbience(): void {
    this.ambienceActive = false;
    if (this.ambienceBreathTimer !== null) {
      window.clearInterval(this.ambienceBreathTimer);
      this.ambienceBreathTimer = null;
    }
    if (this.ambiencePingTimer !== null) {
      window.clearInterval(this.ambiencePingTimer);
      this.ambiencePingTimer = null;
    }

    const master = this.ambienceMasterGain;
    const noiseSrc = this.ambienceNoiseSource;
    this.ambienceMasterGain = null;
    this.ambienceNoiseSource = null;

    if (master && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(Math.max(0.001, master.gain.value), now);
        master.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      } catch {
        // ignore
      }
      window.setTimeout(() => {
        try {
          noiseSrc?.stop();
          noiseSrc?.disconnect();
          master.disconnect();
        } catch {
          // ignore
        }
      }, 150);
    } else if (noiseSrc) {
      try {
        noiseSrc.stop();
        noiseSrc.disconnect();
      } catch {
        // ignore
      }
    }
  }

  playHangupCue(): void {
    this.stopThinkingAmbience();
    this.unlock();
    this.playTone(659.25, 0.0, 0.12, 0.16, 'sine');
    this.playTone(440, 0.12, 0.24, 0.16, 'sine');
    this.safeVibrate([40, 60, 40]);
  }
}

export const soundEngine = new SoundEngine();
