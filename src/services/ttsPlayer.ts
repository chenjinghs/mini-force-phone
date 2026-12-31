import { AgentProfile } from '../types';

/**
 * Plays TTS audio blobs with mobile autoplay unlock, plus clean fallback to
 * browser SpeechSynthesis when in Demo mode or if remote TTS fails.
 */
class TtsPlayer {
  private audioEl: HTMLAudioElement | null = null;
  private currentUrl: string | null = null;
  private activeResolve: (() => void) | null = null;

  private ensureAudioEl(): HTMLAudioElement {
    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.preload = 'auto';
      // Required for smooth inline playback on mobile browsers
      this.audioEl.setAttribute('playsinline', 'true');
    }
    return this.audioEl;
  }

  /** Call inside a user click/tap gesture to unlock mobile audio playback. */
  unlock(): void {
    const audio = this.ensureAudioEl();
    // Play a tiny silent wav data URI to unlock autoplay permission on Android/iOS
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
    if ('speechSynthesis' in window) {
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

  playBlob(blob: Blob): Promise<void> {
    this.stop();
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

      // Safety timeout in case Android speechSynthesis fails to fire onend
      window.setTimeout(done, Math.max(3500, text.length * 260));
      window.speechSynthesis.speak(utterance);
    });
  }
}

export const ttsPlayer = new TtsPlayer();
