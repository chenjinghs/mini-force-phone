/**
 * 16kHz Mono 16-bit PCM WAV recorder with real-time RMS meter and VAD silence auto-stop.
 * Produces standard .wav files accepted directly by Zhipu GLM-ASR, SiliconFlow SenseVoice, and Whisper,
 * avoiding Android/iOS MediaRecorder codec inconsistencies.
 */

export interface VadRecorderCallbacks {
  onLevel: (level: number) => void; // 0..1 normalized audio level
  onSpeechStart?: () => void;
  onAutoStop: (wavBlob: Blob) => void;
  onSilenceTimeout: () => void;
  onError: (message: string) => void;
}

export interface VadOptions {
  silenceMs?: number;
  sensitivity?: 'high' | 'medium' | 'low';
  maxDurationMs?: number;
  noSpeechTimeoutMs?: number;
}

function downsampleBuffer(
  chunks: Float32Array[],
  inputSampleRate: number,
  targetSampleRate: number
): Int16Array {
  const totalLength = chunks.reduce((acc, c) => acc + c.length, 0);
  const merged = new Float32Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }

  if (inputSampleRate === targetSampleRate) {
    const out = new Int16Array(merged.length);
    for (let i = 0; i < merged.length; i++) {
      const s = Math.max(-1, Math.min(1, merged[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }

  const ratio = inputSampleRate / targetSampleRate;
  const newLength = Math.max(1, Math.round(merged.length / ratio));
  const result = new Int16Array(newLength);

  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < merged.length; i++) {
      accum += merged[i];
      count++;
    }
    const sample = count > 0 ? accum / count : 0;
    const clamped = Math.max(-1, Math.min(1, sample));
    result[offsetResult] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }

  return result;
}

function encodeWav(samples: Int16Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // 16-bit
  writeString(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    view.setInt16(offset, samples[i], true);
    offset += 2;
  }

  return new Blob([view], { type: 'audio/wav' });
}

export class WavVadRecorder {
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private silentGain: GainNode | null = null;

  private isRecording = false;
  private generation = 0;
  private chunks: Float32Array[] = [];
  private callbacks: VadRecorderCallbacks | null = null;

  private speechDetected = false;
  private speechStartTime = 0;
  private lastVoiceTime = 0;
  private recordStartTime = 0;
  private silenceMs = 1500;
  private baseThreshold = 0.022;
  private threshold = 0.022;
  private calibrationSum = 0;
  private calibrationFrames = 0;
  private calibrationDone = false;
  private maxDurationMs = 14000;
  private noSpeechTimeoutMs = 10000;

  async ensurePermission(): Promise<boolean> {
    if (this.stream && this.stream.active) {
      return true;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('当前浏览器不支持麦克风录音，请使用 HTTPS 或 Android Chrome 打开。');
    }
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    return true;
  }

  async start(callbacks: VadRecorderCallbacks, options: VadOptions = {}): Promise<void> {
    this.stopInternal(false);
    const myGen = ++this.generation;

    try {
      await this.ensurePermission();
    } catch (err) {
      if (this.generation !== myGen) return;
      callbacks.onError(
        err instanceof Error ? err.message : '无法访问麦克风，请检查手机浏览器麦克风权限。'
      );
      return;
    }

    if (this.generation !== myGen || !this.stream) {
      return;
    }

    const AudioCtxClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      this.audioCtx = new AudioCtxClass();
    }
    if (this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume();
    }
    if (this.generation !== myGen || !this.stream || !this.audioCtx) {
      return;
    }

    this.callbacks = callbacks;
    this.chunks = [];
    this.speechDetected = false;
    this.speechStartTime = 0;
    this.recordStartTime = performance.now();
    this.lastVoiceTime = this.recordStartTime;

    this.silenceMs = options.silenceMs ?? 1500;
    this.maxDurationMs = options.maxDurationMs ?? 14000;
    this.noSpeechTimeoutMs = options.noSpeechTimeoutMs ?? 10000;
    this.baseThreshold =
      options.sensitivity === 'high' ? 0.014 : options.sensitivity === 'low' ? 0.036 : 0.022;
    this.threshold = this.baseThreshold;
    this.calibrationSum = 0;
    this.calibrationFrames = 0;
    this.calibrationDone = false;

    this.sourceNode = this.audioCtx.createMediaStreamSource(this.stream);
    this.processorNode = this.audioCtx.createScriptProcessor(4096, 1, 1);
    this.silentGain = this.audioCtx.createGain();
    this.silentGain.gain.value = 0;

    this.isRecording = true;

    this.processorNode.onaudioprocess = (event) => {
      if (!this.isRecording) return;
      const input = event.inputBuffer.getChannelData(0);
      const copy = new Float32Array(input.length);
      copy.set(input);
      this.chunks.push(copy);

      // Compute RMS energy
      let sum = 0;
      for (let i = 0; i < input.length; i++) {
        sum += input[i] * input[i];
      }
      const rms = Math.sqrt(sum / input.length);
      const normalizedLevel = Math.min(1, rms * 8.5);
      this.callbacks?.onLevel(normalizedLevel);

      const now = performance.now();
      const elapsed = now - this.recordStartTime;

      // Dynamic ambient noise floor calibration during the first ~220ms
      // Prevents TV or running bathroom faucet noise from keeping VAD stuck open
      if (!this.calibrationDone) {
        if (elapsed < 220) {
          this.calibrationSum += rms;
          this.calibrationFrames += 1;
        } else {
          const ambientRms =
            this.calibrationFrames > 0 ? this.calibrationSum / this.calibrationFrames : 0;
          const adaptive = Math.min(0.085, ambientRms * 2.15 + 0.008);
          this.threshold = Math.max(this.baseThreshold, adaptive);
          this.calibrationDone = true;
        }
      }

      if (rms >= this.threshold) {
        if (!this.speechDetected) {
          this.speechDetected = true;
          this.speechStartTime = now;
          this.callbacks?.onSpeechStart?.();
        }
        this.lastVoiceTime = now;
      }
      if (this.speechDetected) {
        const spokenMs = now - this.speechStartTime;
        const silentFor = now - this.lastVoiceTime;
        if ((spokenMs >= 350 && silentFor >= this.silenceMs) || elapsed >= this.maxDurationMs) {
          const blob = this.finishAndEncode();
          if (blob) {
            this.callbacks?.onAutoStop(blob);
          }
        }
      } else if (elapsed >= this.noSpeechTimeoutMs) {
        this.stopInternal(false);
        this.callbacks?.onSilenceTimeout();
      }
    };

    this.sourceNode.connect(this.processorNode);
    this.processorNode.connect(this.silentGain);
    this.silentGain.connect(this.audioCtx.destination);
  }

  /** Manually finishes current recording immediately (for the big "我说完了" button). */
  stopAndGetBlob(): Blob | null {
    if (!this.isRecording) return null;
    return this.finishAndEncode();
  }

  cancel(): void {
    this.generation += 1;
    this.stopInternal(false);
  }

  /** Releases mic hardware completely when the call ends. */
  release(): void {
    this.generation += 1;
    this.stopInternal(false);
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }

  private finishAndEncode(): Blob | null {
    const sampleRate = this.audioCtx?.sampleRate || 48000;
    const recordedChunks = this.chunks;
    this.stopInternal(false);

    if (recordedChunks.length === 0) return null;
    const pcm16 = downsampleBuffer(recordedChunks, sampleRate, 16000);
    if (pcm16.length < 1600) return null; // < 0.1s too short
    return encodeWav(pcm16, 16000);
  }

  private stopInternal(resetCallbacks: boolean): void {
    this.isRecording = false;
    this.chunks = [];
    if (this.processorNode) {
      this.processorNode.onaudioprocess = null;
      try {
        this.processorNode.disconnect();
      } catch {
        // ignore
      }
      this.processorNode = null;
    }
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // ignore
      }
      this.sourceNode = null;
    }
    if (this.silentGain) {
      try {
        this.silentGain.disconnect();
      } catch {
        // ignore
      }
      this.silentGain = null;
    }
    if (resetCallbacks) {
      this.callbacks = null;
    }
  }
}

export const wavRecorder = new WavVadRecorder();
