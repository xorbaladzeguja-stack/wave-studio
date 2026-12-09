import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4Target } from 'mp4-muxer';
import { Muxer as WebmMuxer, ArrayBufferTarget as WebmTarget } from 'webm-muxer';
import type { AudioToolsConfig, ExportFps, GlobalEffects, Layer } from '../types/visualizer';
import { AudioAnalyzer } from './audioAnalyzer';
import { processAudioForExport } from './audioProcessing';
import { renderScene, resetTrailBuffer } from './canvasRenderer';
import { syncSlideshowVideos } from './slideshowEngine';

const FFT_SIZE = 2048;
const HALF_FFT = FFT_SIZE / 2;

const BLACKMAN = new Float32Array(FFT_SIZE);
for (let i = 0; i < FFT_SIZE; i++) {
  const alpha = 0.16;
  const a0 = (1 - alpha) / 2;
  const a1 = 0.5;
  const a2 = alpha / 2;
  BLACKMAN[i] =
    a0 -
    a1 * Math.cos((2 * Math.PI * i) / (FFT_SIZE - 1)) +
    a2 * Math.cos((4 * Math.PI * i) / (FFT_SIZE - 1));
}

const BIT_REV = new Uint16Array(FFT_SIZE);
for (let i = 0; i < FFT_SIZE; i++) {
  let x = i;
  let y = 0;
  for (let b = 0; b < 11; b++) {
    y = (y << 1) | (x & 1);
    x >>= 1;
  }
  BIT_REV[i] = y;
}

const COS_TABLE = new Float32Array(HALF_FFT);
const SIN_TABLE = new Float32Array(HALF_FFT);
for (let i = 0; i < HALF_FFT; i++) {
  const angle = (-2 * Math.PI * i) / FFT_SIZE;
  COS_TABLE[i] = Math.cos(angle);
  SIN_TABLE[i] = Math.sin(angle);
}

class OfflineAnalyser {
  private re = new Float32Array(FFT_SIZE);
  private im = new Float32Array(FFT_SIZE);
  private prevMag = new Float32Array(HALF_FFT);
  readonly fd = new Uint8Array(HALF_FFT);
  readonly td = new Uint8Array(FFT_SIZE);

  compute(monoPcm: Float32Array, sampleIndex: number): void {
    const len = monoPcm.length;
    const start = Math.max(0, sampleIndex - FFT_SIZE);

    for (let i = 0; i < FFT_SIZE; i++) {
      const idx = start + i;
      const sample = idx < len ? monoPcm[idx] : 0;
      this.td[i] = Math.max(0, Math.min(255, Math.round((sample + 1) * 127.5)));
      const rev = BIT_REV[i];
      this.re[rev] = sample * BLACKMAN[i];
      this.im[rev] = 0;
    }

    for (let size = 2; size <= FFT_SIZE; size <<= 1) {
      const half = size >> 1;
      const step = FFT_SIZE / size;
      for (let i = 0; i < FFT_SIZE; i += size) {
        for (let j = 0; j < half; j++) {
          const k = j * step;
          const wr = COS_TABLE[k];
          const wi = SIN_TABLE[k];
          const evenIdx = i + j;
          const oddIdx = evenIdx + half;
          const tr = wr * this.re[oddIdx] - wi * this.im[oddIdx];
          const ti = wr * this.im[oddIdx] + wi * this.re[oddIdx];
          this.re[oddIdx] = this.re[evenIdx] - tr;
          this.im[oddIdx] = this.im[evenIdx] - ti;
          this.re[evenIdx] += tr;
          this.im[evenIdx] += ti;
        }
      }
    }

    const smoothing = 0.82;
    const minDb = -100;
    const maxDb = -30;
    const invRange = 255 / (maxDb - minDb);

    for (let k = 0; k < HALF_FFT; k++) {
      const mag = Math.hypot(this.re[k], this.im[k]) / FFT_SIZE;
      const smoothed = smoothing * this.prevMag[k] + (1 - smoothing) * mag;
      this.prevMag[k] = smoothed;
      const db = 20 * Math.log10(Math.max(smoothed, 1e-7));
      this.fd[k] = Math.max(0, Math.min(255, Math.round((db - minDb) * invRange)));
    }
  }
}

async function resampleAudioBuffer(
  buffer: AudioBuffer,
  targetRate: number
): Promise<AudioBuffer> {
  if (buffer.sampleRate === targetRate) return buffer;
  const channels = Math.min(2, buffer.numberOfChannels);
  const length = Math.ceil(buffer.duration * targetRate);
  const offline = new OfflineAudioContext(channels, length, targetRate);
  const src = offline.createBufferSource();
  src.buffer = buffer;
  src.connect(offline.destination);
  src.start(0);
  return offline.startRendering();
}

interface CodecSelection {
  container: 'mp4' | 'webm';
  videoCodec: string;
  muxerVideoCodec: string;
  audioCodec: string;
  muxerAudioCodec: string;
  sampleRate: number;
  fps: number;
  bitrate: number;
}

async function detectCodecs(
  width: number,
  height: number,
  preferredFps: ExportFps = 60
): Promise<CodecSelection | null> {
  if (
    typeof VideoEncoder === 'undefined' ||
    typeof AudioEncoder === 'undefined' ||
    typeof VideoFrame === 'undefined' ||
    typeof AudioData === 'undefined'
  ) {
    return null;
  }

  const fpsProfiles: [number, number][] =
    preferredFps === 30
      ? [
          [30, 10_000_000],
          [60, 14_000_000],
        ]
      : [
          [60, 14_000_000],
          [30, 10_000_000],
        ];

  const mp4VideoCandidates = ['avc1.64002a', 'avc1.4d002a', 'avc1.640028', 'avc1.42E01F'];
  for (const [fps, bitrate] of fpsProfiles) {
    for (const vc of mp4VideoCandidates) {
      try {
        const vSupport = await VideoEncoder.isConfigSupported({
          codec: vc,
          width,
          height,
          bitrate,
          framerate: fps,
        });
        if (!vSupport.supported) continue;

        const aSupport = await AudioEncoder.isConfigSupported({
          codec: 'mp4a.40.2',
          numberOfChannels: 2,
          sampleRate: 48000,
          bitrate: 256_000,
        });
        if (aSupport.supported) {
          return {
            container: 'mp4',
            videoCodec: vc,
            muxerVideoCodec: 'avc',
            audioCodec: 'mp4a.40.2',
            muxerAudioCodec: 'aac',
            sampleRate: 48000,
            fps,
            bitrate,
          };
        }
      } catch {
        // Try next codec
      }
    }
  }

  const webmVideoCandidates: [string, string][] = [
    ['vp09.00.40.08', 'V_VP9'],
    ['vp09.00.10.08', 'V_VP9'],
    ['vp8', 'V_VP8'],
  ];
  for (const [fps, bitrate] of fpsProfiles) {
    for (const [vc, muxVc] of webmVideoCandidates) {
      try {
        const vSupport = await VideoEncoder.isConfigSupported({
          codec: vc,
          width,
          height,
          bitrate,
          framerate: fps,
        });
        if (!vSupport.supported) continue;

        const aSupport = await AudioEncoder.isConfigSupported({
          codec: 'opus',
          numberOfChannels: 2,
          sampleRate: 48000,
          bitrate: 192_000,
        });
        if (aSupport.supported) {
          return {
            container: 'webm',
            videoCodec: vc,
            muxerVideoCodec: muxVc,
            audioCodec: 'opus',
            muxerAudioCodec: 'A_OPUS',
            sampleRate: 48000,
            fps,
            bitrate,
          };
        }
      } catch {
        // Try next codec
      }
    }
  }

  return null;
}

export interface OfflineExportOptions {
  audioBlob: Blob;
  width: number;
  height: number;
  exportFps?: ExportFps;
  audioTools?: AudioToolsConfig;
  layers: Layer[];
  fx: GlobalEffects;
  signal: AbortSignal;
  onProgress: (ratio: number) => void;
}

export interface OfflineExportResult {
  blob: Blob;
  filename: string;
}

export async function exportVideoOffline(
  opts: OfflineExportOptions
): Promise<OfflineExportResult | null> {
  const { audioBlob, width, height, exportFps: requestedFps = 60, audioTools, layers, fx, signal, onProgress } = opts;
  const W = width % 2 === 0 ? width : width - 1;
  const H = height % 2 === 0 ? height : height - 1;

  const codecs = await detectCodecs(W, H, requestedFps);
  if (!codecs) return null;

  const rawBytes = await audioBlob.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const tempAc = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await tempAc.decodeAudioData(rawBytes);
  } finally {
    await tempAc.close().catch(() => {});
  }

  if (signal.aborted) throw new DOMException('Aborted', 'AbortError');

  const audioBuffer = await resampleAudioBuffer(decoded, codecs.sampleRate);
  const fullDuration = audioBuffer.duration;
  const sampleRate = audioBuffer.sampleRate;

  // Apply Audio Tools: Trim [start, end], Fade In/Out, and -14 LUFS Normalization + Limiter
  const processed = processAudioForExport(audioBuffer, audioTools);
  const { ch0, ch1, duration, numFrames, trimStartOffset } = processed;

  const monoPcm = new Float32Array(numFrames);
  for (let i = 0; i < numFrames; i++) {
    monoPcm[i] = 0.5 * (ch0[i] + ch1[i]);
  }

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const clonedLayers: Layer[] = layers.map((l) => ({
    ...l,
    _p: l.type === 'particles' || l.type === 'particleSpectrum' ? [] : undefined,
  }));

  let encoderError: Error | null = null;
  const mp4Target = codecs.container === 'mp4' ? new Mp4Target() : null;
  const webmTarget = codecs.container === 'webm' ? new WebmTarget() : null;

  const mp4Muxer = mp4Target
    ? new Mp4Muxer({
        target: mp4Target,
        video: {
          codec: codecs.muxerVideoCodec as 'avc',
          width: W,
          height: H,
        },
        audio: {
          codec: codecs.muxerAudioCodec as 'aac',
          numberOfChannels: 2,
          sampleRate,
        },
        fastStart: 'in-memory',
      })
    : null;

  const webmMuxer = webmTarget
    ? new WebmMuxer({
        target: webmTarget,
        video: {
          codec: codecs.muxerVideoCodec,
          width: W,
          height: H,
        },
        audio: {
          codec: codecs.muxerAudioCodec,
          numberOfChannels: 2,
          sampleRate,
        },
      })
    : null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      mp4Muxer?.addVideoChunk(chunk, meta);
      webmMuxer?.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });

  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => {
      mp4Muxer?.addAudioChunk(chunk, meta);
      webmMuxer?.addAudioChunk(chunk, meta);
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });

  const exportFps = codecs.fps;

  videoEncoder.configure({
    codec: codecs.videoCodec,
    width: W,
    height: H,
    bitrate: codecs.bitrate,
    framerate: exportFps,
  });

  audioEncoder.configure({
    codec: codecs.audioCodec,
    numberOfChannels: 2,
    sampleRate,
    bitrate: codecs.container === 'mp4' ? 256_000 : 192_000,
  });

  try {
    const audioChunkFrames = 4096;
    for (let offset = 0; offset < numFrames; offset += audioChunkFrames) {
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      if (encoderError) throw encoderError;

      const count = Math.min(audioChunkFrames, numFrames - offset);
      const planar = new Float32Array(count * 2);
      planar.set(ch0.subarray(offset, offset + count), 0);
      planar.set(ch1.subarray(offset, offset + count), count);

      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate,
        numberOfFrames: count,
        numberOfChannels: 2,
        timestamp: Math.round((offset / sampleRate) * 1_000_000),
        data: planar,
      });
      audioEncoder.encode(audioData);
      audioData.close();

      if (audioEncoder.encodeQueueSize > 24) {
        await audioEncoder.flush();
      }
    }
    await audioEncoder.flush();

    const totalVideoFrames = Math.max(1, Math.ceil(duration * exportFps));
    const analyser = new OfflineAnalyser();
    const exportAnalyzer = new AudioAnalyzer();
    resetTrailBuffer();

    const hasVideoSlides = clonedLayers.some(
      (l) =>
        l.type === 'bg' &&
        l.bgMode === 'slideshow' &&
        l.slideshow?.slides.some((s) => s.mediaType === 'video')
    );

    for (let f = 0; f < totalVideoFrames; f++) {
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      if (encoderError) throw encoderError;

      const localT = f / exportFps;
      const sceneT = trimStartOffset + localT;
      const sampleIdx = Math.min(numFrames - 1, Math.floor(localT * sampleRate));
      analyser.compute(monoPcm, sampleIdx);

      if (hasVideoSlides) {
        await syncSlideshowVideos(clonedLayers, sceneT, false, true);
      }

      renderScene(ctx, W, H, sceneT, clonedLayers, fx, analyser.fd, analyser.td, {
        currentTime: sceneT,
        duration: fullDuration,
        isPlaying: true,
        analyzer: exportAnalyzer,
        qualityScale: 1,
        sampleRate,
        fftSize: FFT_SIZE,
      });

      const frame = new VideoFrame(canvas, {
        timestamp: Math.round((f / exportFps) * 1_000_000),
        duration: Math.round(1_000_000 / exportFps),
      });
      videoEncoder.encode(frame, { keyFrame: f % (exportFps * 2) === 0 });
      frame.close();

      if (videoEncoder.encodeQueueSize > 10) {
        await videoEncoder.flush();
      }

      if (f % 8 === 0 || f === totalVideoFrames - 1) {
        onProgress((f + 1) / totalVideoFrames);
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    await videoEncoder.flush();
    if (encoderError) throw encoderError;

    mp4Muxer?.finalize();
    webmMuxer?.finalize();

    const buffer = mp4Target ? mp4Target.buffer : webmTarget!.buffer;
    const mime = codecs.container === 'mp4' ? 'video/mp4' : 'video/webm';
    const filename = `wave-studio.${codecs.container}`;
    return {
      blob: new Blob([buffer], { type: mime }),
      filename,
    };
  } finally {
    try {
      if (videoEncoder.state !== 'closed') videoEncoder.close();
    } catch {
      // Ignore close error
    }
    try {
      if (audioEncoder.state !== 'closed') audioEncoder.close();
    } catch {
      // Ignore close error
    }
    resetTrailBuffer();
    canvas.width = 1;
    canvas.height = 1;
  }
}
