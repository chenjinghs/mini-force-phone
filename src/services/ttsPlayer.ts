import { AgentProfile } from '../types';

/**
 * Plays TTS audio blobs with per-agent Web Audio acoustic character shaping
 * (distinct pitch/formant & EQ per squad member so Volt, Sammy, Max, and Lucy
 * sound unmistakably distinct!), with seamless <audio> and SpeechSynthesis fallbacks.
 */
class TtsPlayer {
  private audioCtx: AudioContext | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private currentUrl: string | null = null;
  private activeResolve: (() => void) | null = null;

  private ensureAudioCtx(): AudioContext | null {
    const AudioCtxClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxClass) return null;
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      this.audioCtx = new AudioCtxClass();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  private ensureAudioEl(): HTMLAudioElement {
    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.preload = 'auto';
      this.audioEl.setAttribute('playsinline', 'true');
    }
    return this.audioEl;
  }

  /** Call inside a user click/tap gesture to unlock mobile audio playback. */
  unlock(): void {
    this.ensureAudioCtx();
    const audio = this.ensureAudioEl();
    const silentWav =
      'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
    audio.src = silentWav;
    audio.volume = 0.01;
    audio
      .play()
      .then(() => {
        audio.pause();
        audio.volume = 1.0;
      })
      .catch(() => {
        audio.volume = 1.0;
      });
  }

  stop(): void {
    if (this.activeSource) {
      this.activeSource.onended = null;
      try {
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // ignore already stopped
      }
      this.activeSource = null;
    }
    if (this.audioEl) {
      this.audioEl.onended = null;
      this.audioEl.onerror = null;
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
    }
    if (this.currentUrl) {
      URL.revokeObjectURL(this.currentUrl);
      this.currentUrl = null;
    }
    if (typeof window.speechSynthesis !== 'undefined') {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    if (this.activeResolve) {
      const done = this.activeResolve;
      this.activeResolve = null;
      done();
    }
  }

  async playBlob(blob: Blob, agent?: AgentProfile): Promise<void> {
    this.stop();

    // Prefer Web Audio decoding so we can apply exact per-agent pitch/formant & EQ shaping
    const ctx = this.ensureAudioCtx();
    if (ctx && agent) {
      try {
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        const rawBuf = await blob.arrayBuffer();
        const decoded = await ctx.decodeAudioData(rawBuf.slice(0));

        return await new Promise<void>((resolve) => {
          const source = ctx.createBufferSource();
          source.buffer = decoded;
          source.playbackRate.value = agent.voiceStyle.playbackRate;

          // 2-band gentle character EQ (low-shelf warmth + high-mid presence)
          const bass = ctx.createBiquadFilter();
          bass.type = 'lowshelf';
          bass.frequency.value = 220;
          bass.gain.value = agent.voiceStyle.bassDb;

          const presence = ctx.createBiquadFilter();
          presence.type = 'peaking';
          presence.frequency.value = 3000;
          presence.Q.value = 1.1;
          presence.gain.value = agent.voiceStyle.presenceDb;

          source.connect(bass);
          bass.connect(presence);
          presence.connect(ctx.destination);

          this.activeSource = source;
          this.activeResolve = resolve;

          source.onended = () => {
            if (this.activeSource === source) {
              this.activeSource = null;
            }
            if (this.activeResolve === resolve) {
              this.activeResolve = null;
            }
            try {
              source.disconnect();
              bass.disconnect();
              presence.disconnect();
            } catch {
              // ignore
            }
            resolve();
          };

          source.start(0);
        });
      } catch {
        // Fall back to standard <audio> element below
      }
    }

    return new Promise((resolve, reject) => {
      const audio = this.ensureAudioEl();
      const url = URL.createObjectURL(blob);
      this.currentUrl = url;
      this.activeResolve = resolve;

      const cleanup = () => {
        audio.onended = null;
        audio.onerror = null;
        if (this.currentUrl === url) {
          URL.revokeObjectURL(url);
          this.currentUrl = null;
        }
        this.activeResolve = null;
      };

      audio.onended = () => {
        cleanup();
        resolve();
      };
      audio.onerror = () => {
        cleanup();
        reject(new Error('音频播放失败'));
      };

      audio.volume = 1.0;
      audio.src = url;
      if (agent) {
        const audioWithPitch = audio as HTMLAudioElement & {
          preservesPitch?: boolean;
          webkitPreservesPitch?: boolean;
        };
        audioWithPitch.preservesPitch = false;
        audioWithPitch.webkitPreservesPitch = false;
        audio.playbackRate = agent.voiceStyle.playbackRate;
      } else {
        audio.playbackRate = 1.0;
      }
      audio.play().catch((err) => {
        cleanup();
        reject(err);
      });
    });
  }

  speakWithBrowser(text: string, agent: AgentProfile): Promise<void> {
    this.stop();
    return new Promise((resolve) => {
      if (typeof window.speechSynthesis === 'undefined') {
        globalThis.setTimeout(resolve, Math.min(4000, text.length * 140));
        return;
      }

      this.activeResolve = resolve;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'zh-CN';
      utterance.pitch = agent.webSpeech.pitch;
      utterance.rate = agent.webSpeech.rate;

      const voices = window.speechSynthesis.getVoices();
      const zhVoice =
        voices.find((v) => v.lang.toLowerCase().includes('zh-cn')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('zh'));
      if (zhVoice) {
        utterance.voice = zhVoice;
      }

      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        this.activeResolve = null;
        resolve();
      };

      utterance.onend = done;
      utterance.onerror = done;

      window.setTimeout(done, Math.max(3500, text.length * 260));
      window.speechSynthesis.speak(utterance);
    });
  }
}

export const ttsPlayer = new TtsPlayer();
