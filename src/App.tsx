import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  CleanViewIcon,
  ExportVideoIcon,
  NavAudioIcon,
  NavEffectsIcon,
  NavLayersIcon,
  NavLyricsIcon,
  NavProjectIcon,
  NavSlidesIcon,
  NavStudioMoreIcon,
  NavTimelineIcon,
  NavTuneIcon,
} from './components/StudioIcons';
import { AudioToolsTab } from './components/AudioToolsTab';
import { BackgroundTab } from './components/BackgroundTab';
import { EffectsTab } from './components/EffectsTab';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InspectorTab } from './components/InspectorTab';
import { LayersTab } from './components/LayersTab';
import { LyricsTab } from './components/LyricsTab';
import { MusicPlayer } from './components/MusicPlayer';
import { PreviewStage } from './components/PreviewStage';
import { ProjectTab } from './components/ProjectTab';
import { TimelineTab } from './components/TimelineTab';
import { TopBar } from './components/TopBar';
import { ASPECT_RATIOS, createLayer, DEFAULT_FX, LAYER_LABELS, PRESETS } from './constants/presets';
import { EFFECT_PALETTE_LIBRARY } from './effects/colorUtils';
import { isModularEffect } from './effects/registry';
import type {
  AspectRatioKey,
  AudioToolsConfig,
  CanvasHitRegions,
  EffectPaletteId,
  ExportFps,
  GlobalEffects,
  Layer,
  LayerType,
  PreviewQuality,
} from './types/visualizer';

type NavTab =
  | 'layers'
  | 'lyrics'
  | 'background'
  | 'audio'
  | 'timeline'
  | 'inspector'
  | 'effects'
  | 'project';
import {
  AdaptivePerformanceMonitor,
  AudioAnalyzer,
  populateIdleAudioArrays,
} from './utils/audioAnalyzer';
import {
  acquireWakeLock,
  computeLiveFadeGain,
  DEFAULT_AUDIO_TOOLS,
  extractAudioPeaks,
  resolveTrimBounds,
  type WakeLockHandle,
} from './utils/audioProcessing';
import {
  formatTime,
  interpolateProps,
  loadResizedImageDataUrl,
  renderScene,
  resetTrailBuffer,
} from './utils/canvasRenderer';
import { generateDemoBeatBlob } from './utils/demoBeat';
import { exportVideoOffline } from './utils/offlineVideoExport';
import { disposeSlideResources, syncSlideshowVideos } from './utils/slideshowEngine';
import {
  deleteProjectFromIDB,
  downloadBlob,
  hydrateLayers,
  listProjectsFromIDB,
  loadAutosaveDraft,
  loadAutosaveFromIDB,
  loadProjectFromIDB,
  saveAutosaveDraft,
  saveAutosaveToIDB,
  saveProjectToIDB,
  serializeLayers,
} from './utils/storage';

const INITIAL_UID_START = 100;

function AppInner() {
  const uidRef = useRef(INITIAL_UID_START);
  const nextId = useCallback(() => {
    uidRef.current += 1;
    return uidRef.current;
  }, []);

  const initialProject = useMemo(() => {
    const draft = loadAutosaveDraft();
    if (draft) {
      uidRef.current = Math.max(INITIAL_UID_START, draft.uid || INITIAL_UID_START);
      return {
        layers: hydrateLayers(draft.layers),
        fx: { ...DEFAULT_FX, ...draft.fx },
        aspectRatio: (
          draft.aspectRatio in ASPECT_RATIOS ? draft.aspectRatio : '16:9'
        ) as AspectRatioKey,
        exportFps: (draft.exportFps === 30 ? 30 : 60) as ExportFps,
        previewQuality: (
          draft.previewQuality === 'auto' ||
          draft.previewQuality === 'low' ||
          draft.previewQuality === 'medium' ||
          draft.previewQuality === 'high'
            ? draft.previewQuality
            : 'auto'
        ) as PreviewQuality,
        audioTools: { ...DEFAULT_AUDIO_TOOLS, ...(draft.audioTools || {}) },
      };
    }
    const built = PRESETS['NCS Circle'].build(() => {
      uidRef.current += 1;
      return uidRef.current;
    });
    return {
      layers: built,
      fx: { ...DEFAULT_FX },
      aspectRatio: '16:9' as AspectRatioKey,
      exportFps: 60 as ExportFps,
      previewQuality: 'auto' as PreviewQuality,
      audioTools: { ...DEFAULT_AUDIO_TOOLS },
    };
  }, []);

  const [layers, setLayers] = useState<Layer[]>(initialProject.layers);
  const [fx, setFx] = useState<GlobalEffects>(initialProject.fx);
  const [aspectRatio, setAspectRatio] = useState<AspectRatioKey>(initialProject.aspectRatio);
  const [exportFps, setExportFps] = useState<ExportFps>(initialProject.exportFps);
  const [previewQuality, setPreviewQuality] = useState<PreviewQuality>(initialProject.previewQuality);
  const [audioTools, setAudioTools] = useState<AudioToolsConfig>(initialProject.audioTools);
  const [waveformPeaks, setWaveformPeaks] = useState<number[]>([]);
  const [bpmInfo, setBpmInfo] = useState({ bpm: 0, confidence: 0, kick: false });
  const [selectedId, setSelectedId] = useState<number | null>(() => {
    const first =
      initialProject.layers.find((l) =>
        [
          'particleStorm',
          'tunnel3D',
          'metaballBlobs',
          'auroraWave',
          'geometricMandala',
          'terrainWave3D',
          'logo',
          'circle',
          'mountain',
          'mountainLines',
          'equalizer',
          'particleSpectrum',
          'heart',
          'spectrum',
          'ribbon',
        ].includes(l.type)
      ) || initialProject.layers[0];
    return first?.id ?? null;
  });
  const [activeTab, setActiveTab] = useState<NavTab>('layers');
  const [studioSheetOpen, setStudioSheetOpen] = useState(false);
  const [hideUI, setHideUI] = useState(false);

  // Audio playback state
  const [hasAudio, setHasAudio] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isGeneratingDemo, setIsGeneratingDemo] = useState(false);
  const [trackName, setTrackName] = useState('აირჩიე მუსიკა ან დემო');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // Export & Persistence state
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<number | null>(null);
  const [lastExport, setLastExport] = useState<{ url: string; filename: string } | null>(null);
  const [savedNames, setSavedNames] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // Refs for real-time 60fps canvas loop
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const layersRef = useRef(layers);
  const fxRef = useRef(fx);
  const aspectRatioRef = useRef(aspectRatio);
  const exportFpsRef = useRef(exportFps);
  const previewQualityRef = useRef(previewQuality);
  const audioToolsRef = useRef(audioTools);
  const isPlayingRef = useRef(isPlaying);
  const hasAudioRef = useRef(hasAudio);
  const autoScaleStepRef = useRef(1);

  const hitRegionsRef = useRef<CanvasHitRegions>({
    progressBar: null,
    rewindBtn: null,
    playBtn: null,
    forwardBtn: null,
  });

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const audioBlobRef = useRef<Blob | null>(null);
  const trackNameRef = useRef(trackName);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const freqDataRef = useRef<Uint8Array<ArrayBuffer>>(
    new Uint8Array(new ArrayBuffer(1024))
  );
  const timeDataRef = useRef<Uint8Array<ArrayBuffer>>(
    new Uint8Array(new ArrayBuffer(2048)).fill(128) as Uint8Array<ArrayBuffer>
  );

  const exportAbortRef = useRef<AbortController | null>(null);
  const wakeLockRef = useRef<WakeLockHandle | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const frameDirtyRef = useRef(true);
  const toastTimerRef = useRef<number | null>(null);
  const lastUiSyncRef = useRef(0);
  const liveAnalyzerRef = useRef(new AudioAnalyzer());
  const perfMonitorRef = useRef(new AdaptivePerformanceMonitor());
  const selectedIdRef = useRef<number | null>(selectedId);
  selectedIdRef.current = selectedId;

  layersRef.current = layers;
  fxRef.current = fx;
  aspectRatioRef.current = aspectRatio;
  exportFpsRef.current = exportFps;
  previewQualityRef.current = previewQuality;
  audioToolsRef.current = audioTools;
  isPlayingRef.current = isPlaying;
  hasAudioRef.current = hasAudio;
  trackNameRef.current = trackName;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  const refreshSavedProjects = useCallback(async () => {
    const names = await listProjectsFromIDB();
    setSavedNames(names);
  }, []);

  const idbHydratedRef = useRef(false);

  useEffect(() => {
    refreshSavedProjects();
  }, [refreshSavedProjects]);

  // Keep full-fidelity autosave (lyrics, slides, images/videos, audio, audioTools, exportFps) synced in IndexedDB
  useEffect(() => {
    if (!idbHydratedRef.current) return;
    const timer = window.setTimeout(() => {
      saveAutosaveToIDB(
        layers,
        fx,
        uidRef.current,
        aspectRatio,
        audioBlobRef.current,
        trackNameRef.current,
        audioTools,
        exportFps,
        previewQuality
      );
    }, 650);
    return () => window.clearTimeout(timer);
  }, [layers, fx, aspectRatio, hasAudio, trackName, audioTools, exportFps, previewQuality]);

  // Create shared HTMLAudioElement once
  useEffect(() => {
    const audio = new Audio();
    audio.crossOrigin = 'anonymous';
    audio.preload = 'metadata';

    const onLoadedMeta = () => {
      setDuration(audio.duration || 0);
      frameDirtyRef.current = true;
    };
    const onTimeUpdate = () => {
      if (!isPlayingRef.current) {
        setCurrentTime(audio.currentTime || 0);
        frameDirtyRef.current = true;
      }
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => setIsPlaying(false);
    const onError = () => {
      setIsPlaying(false);
      showToast('აუდიო ფაილის გახსნა ვერ მოხერხდა');
    };

    audio.addEventListener('loadedmetadata', onLoadedMeta);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    audioRef.current = audio;

    return () => {
      audio.pause();
      audio.removeEventListener('loadedmetadata', onLoadedMeta);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [showToast]);

  const initAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audioCtxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const src = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.82;
      const gainNode = ctx.createGain();
      src.connect(analyser);
      analyser.connect(gainNode);
      gainNode.connect(ctx.destination);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      gainNodeRef.current = gainNode;
      freqDataRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      timeDataRef.current = new Uint8Array(new ArrayBuffer(analyser.fftSize)).fill(
        128
      ) as Uint8Array<ArrayBuffer>;
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
  }, []);

  // Releasing canvas GPU memory & suspending audio before Android/iOS opens external picker
  const handleBeforePickFile = useCallback(() => {
    saveAutosaveToIDB(
      layersRef.current,
      fxRef.current,
      uidRef.current,
      aspectRatioRef.current,
      audioBlobRef.current,
      trackNameRef.current,
      audioToolsRef.current,
      exportFpsRef.current,
      previewQualityRef.current
    );
    const au = audioRef.current;
    if (au && !au.paused) {
      au.pause();
    }
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state === 'running') {
      audioCtxRef.current.suspend().catch(() => {});
    }
    const c = canvasRef.current;
    if (c && window.innerWidth < 768) {
      c.width = 1;
      c.height = 1;
    }
  }, []);

  // Render on-demand when paused with loaded audio, or continuously in idle/playing mode
  const scheduleRender = useCallback(() => {
    if (rafIdRef.current !== null) return;
    const step = (now: number) => {
      rafIdRef.current = null;
      const canvas = canvasRef.current;
      const isIdle = !hasAudioRef.current;
      const isAnimating = isPlayingRef.current || isIdle;

      if (canvas) {
        const ratio = ASPECT_RATIOS[aspectRatioRef.current];
        const pq = previewQualityRef.current;
        const perfScale = isAnimating ? perfMonitorRef.current.tick(now) : 1;

        let previewScale = 1;
        if (pq === 'low') {
          previewScale = 0.44;
        } else if (pq === 'medium') {
          previewScale = 0.72;
        } else if (pq === 'high') {
          previewScale = 1;
        } else {
          // Auto quality with hysteresis: drop down cleanly below 45 FPS, recover gently
          let tier = autoScaleStepRef.current;
          if (perfScale < 0.54) tier = 0.48;
          else if (perfScale < 0.68 && tier > 0.64) tier = 0.64;
          else if (perfScale < 0.84 && tier > 0.82) tier = 0.82;
          else if (perfScale > 0.94) tier = 1;
          else if (perfScale > 0.78 && tier < 0.82) tier = 0.82;
          else if (perfScale > 0.62 && tier < 0.64) tier = 0.64;
          autoScaleStepRef.current = tier;
          previewScale = tier;
        }

        const qualityScale =
          pq === 'low'
            ? Math.min(perfScale, 0.58)
            : pq === 'medium'
              ? Math.min(perfScale, 0.84)
              : perfScale;

        const targetW = Math.max(2, Math.round(ratio.w * previewScale));
        const targetH = Math.max(2, Math.round(ratio.h * previewScale));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
          frameDirtyRef.current = true;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const analyser = analyserRef.current;
          const fd = freqDataRef.current;
          const td = timeDataRef.current;

          if (analyser) {
            const activeLayer = layersRef.current.find((l) => l.id === selectedIdRef.current);
            if (activeLayer && typeof activeLayer.smoothness === 'number') {
              const targetSmooth = Math.max(0.35, Math.min(0.94, 0.52 + activeLayer.smoothness * 0.44));
              if (Math.abs(analyser.smoothingTimeConstant - targetSmooth) > 0.02) {
                analyser.smoothingTimeConstant = targetSmooth;
              }
            }
          }

          if (analyser && isPlayingRef.current) {
            analyser.getByteFrequencyData(fd);
            analyser.getByteTimeDomainData(td);
          } else if (isIdle) {
            populateIdleAudioArrays(fd, td, now * 0.001);
          } else {
            fd.fill(0);
            td.fill(128);
          }

          const au = audioRef.current;
          let t = isIdle ? now * 0.001 : au && !Number.isNaN(au.currentTime) ? au.currentTime : 0;
          const dur = isIdle ? 0 : au && !Number.isNaN(au.duration) ? au.duration : 0;

          // Live Trim bounds & smooth Fade In/Out gain envelope
          const at = audioToolsRef.current;
          if (!isIdle && au && dur > 0) {
            const { start, end } = resolveTrimBounds(dur, at);
            if (isPlayingRef.current && end > start && t >= end) {
              au.pause();
              au.currentTime = start;
              t = start;
              setCurrentTime(start);
            }
            if (gainNodeRef.current) {
              gainNodeRef.current.gain.value = computeLiveFadeGain(
                t,
                start,
                end,
                at.fadeIn,
                at.fadeOut
              );
            }
          } else if (gainNodeRef.current) {
            gainNodeRef.current.gain.value = 1;
          }

          syncSlideshowVideos(layersRef.current, t, isPlayingRef.current, false);

          ctx.save();
          ctx.scale(previewScale, previewScale);
          renderScene(ctx, ratio.w, ratio.h, t, layersRef.current, fxRef.current, fd, td, {
            currentTime: t,
            duration: dur,
            isPlaying: isAnimating,
            outHits: hitRegionsRef.current,
            analyzer: liveAnalyzerRef.current,
            qualityScale,
            sampleRate: audioCtxRef.current?.sampleRate || 48000,
            fftSize: analyser?.fftSize || 2048,
          });
          ctx.restore();
          frameDirtyRef.current = false;

          if (isPlayingRef.current && now - lastUiSyncRef.current > 85) {
            lastUiSyncRef.current = now;
            setCurrentTime(t);
            const st = liveAnalyzerRef.current.state;
            setBpmInfo((prev) =>
              prev.bpm === st.bpm &&
              prev.kick === st.kick &&
              Math.abs(prev.confidence - st.beatConfidence) < 0.08
                ? prev
                : { bpm: st.bpm, confidence: st.beatConfidence, kick: st.kick }
            );
          }
        }
      }

      if (
        document.visibilityState === 'visible' &&
        (isPlayingRef.current || isIdle || frameDirtyRef.current)
      ) {
        rafIdRef.current = requestAnimationFrame(step);
      }
    };
    rafIdRef.current = requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    frameDirtyRef.current = true;
    scheduleRender();
  }, [layers, fx, aspectRatio, isPlaying, hasAudio, hideUI, scheduleRender]);

  // Restore full IndexedDB autosave (including slides, videos, lyrics, audio, audioTools, exportFps) on first load
  useEffect(() => {
    let active = true;
    loadAutosaveFromIDB()
      .then((draft) => {
        if (!active) return;
        if (draft && Array.isArray(draft.layers) && draft.layers.length > 0) {
          uidRef.current = Math.max(INITIAL_UID_START, draft.uid || INITIAL_UID_START);
          const hydrated = hydrateLayers(draft.layers);
          setLayers(hydrated);
          setFx({ ...DEFAULT_FX, ...draft.fx });
          if (draft.aspectRatio && draft.aspectRatio in ASPECT_RATIOS) {
            setAspectRatio(draft.aspectRatio as AspectRatioKey);
          }
          if (draft.exportFps === 30 || draft.exportFps === 60) {
            setExportFps(draft.exportFps);
          }
          if (
            draft.previewQuality === 'auto' ||
            draft.previewQuality === 'low' ||
            draft.previewQuality === 'medium' ||
            draft.previewQuality === 'high'
          ) {
            setPreviewQuality(draft.previewQuality);
          }
          if (draft.audioTools) {
            setAudioTools({ ...DEFAULT_AUDIO_TOOLS, ...draft.audioTools });
          }
          if (draft.audioData?.buffer && !audioBlobRef.current) {
            const blob = new Blob([draft.audioData.buffer], {
              type: draft.audioData.type || 'audio/mpeg',
            });
            const audio = audioRef.current;
            if (audio) {
              if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
              const url = URL.createObjectURL(blob);
              audioUrlRef.current = url;
              audioBlobRef.current = blob;
              audio.src = url;
              setTrackName(draft.trackName || draft.audioData.name || 'აუდიო ფაილი');
              setHasAudio(true);
              extractAudioPeaks(blob, 96)
                .then((res) => {
                  if (active) setWaveformPeaks(res.peaks);
                })
                .catch(() => {});
            }
          }
        }
      })
      .finally(() => {
        idbHydratedRef.current = true;
      });
    return () => {
      active = false;
      layersRef.current.forEach((l) => {
        l.slideshow?.slides.forEach((s) => disposeSlideResources(s));
      });
    };
  }, []);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        perfMonitorRef.current.reset();
        frameDirtyRef.current = true;
        scheduleRender();
      }
    };
    const onResize = () => {
      frameDirtyRef.current = true;
      scheduleRender();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('resize', onResize);
      if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current);
    };
  }, [scheduleRender]);

  const loadAudioBlob = useCallback(
    (blob: Blob, displayName: string, resetPlayback = true, resetTrim = false) => {
      const audio = audioRef.current;
      if (!audio) return;
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      const url = URL.createObjectURL(blob);
      audioUrlRef.current = url;
      audioBlobRef.current = blob;
      audio.src = url;
      if (resetPlayback) {
        audio.currentTime = 0;
        setCurrentTime(0);
      }
      if (resetTrim) {
        setAudioTools((prev) => ({ ...prev, trimStart: 0, trimEnd: 0 }));
      }
      setDuration(0);
      setTrackName(displayName);
      setHasAudio(true);
      setIsPlaying(false);
      setBpmInfo({ bpm: 0, confidence: 0, kick: false });
      frameDirtyRef.current = true;
      scheduleRender();

      extractAudioPeaks(blob, 96)
        .then((res) => setWaveformPeaks(res.peaks))
        .catch(() => setWaveformPeaks([]));
    },
    [scheduleRender]
  );

  const handleSelectAudioFile = useCallback(
    (file: File) => {
      loadAudioBlob(file, file.name.replace(/\.[^.]+$/, '') || 'აუდიო ფაილი', true, true);
      showToast('მუსიკა აიტვირთა');
    },
    [loadAudioBlob, showToast]
  );

  const handleLoadDemoBeat = useCallback(async () => {
    if (isGeneratingDemo) return;
    setIsGeneratingDemo(true);
    try {
      const wavBlob = await generateDemoBeatBlob();
      loadAudioBlob(wavBlob, 'Demo Beat (120 BPM)', true, true);
      initAudio();
      const au = audioRef.current;
      if (au) {
        await au.play();
      }
      showToast('ჩაშენებული დემო ჩართულია');
    } catch {
      showToast('დემო ბიტის შექმნა ვერ მოხერხდა');
    } finally {
      setIsGeneratingDemo(false);
    }
  }, [initAudio, isGeneratingDemo, loadAudioBlob, showToast]);

  const handleTogglePlay = useCallback(async () => {
    const au = audioRef.current;
    if (!au || !hasAudio) {
      showToast('ჯერ აირჩიე მუსიკა ან დემო ბიტი');
      return;
    }
    initAudio();
    if (au.paused) {
      try {
        if (au.duration > 0) {
          const { start, end } = resolveTrimBounds(au.duration, audioToolsRef.current);
          if (au.currentTime < start || (end > start && au.currentTime >= end - 0.05)) {
            au.currentTime = start;
            setCurrentTime(start);
          }
        }
        await au.play();
      } catch {
        showToast('დაკვრის დაწყება ვერ მოხერხდა');
      }
    } else {
      au.pause();
    }
  }, [hasAudio, initAudio, showToast]);

  const handleSeek = useCallback(
    (t: number) => {
      const au = audioRef.current;
      if (au && hasAudio && au.duration) {
        const clamped = Math.max(0, Math.min(au.duration, t));
        au.currentTime = clamped;
        setCurrentTime(clamped);
        syncSlideshowVideos(layersRef.current, clamped, false, false);
      } else {
        const clamped = Math.max(0, t);
        setCurrentTime(clamped);
        syncSlideshowVideos(layersRef.current, clamped, false, false);
      }
      frameDirtyRef.current = true;
      scheduleRender();
    },
    [hasAudio, scheduleRender]
  );

  const handleSeekRatio = useCallback(
    (ratio: number) => {
      const au = audioRef.current;
      if (!au || !hasAudio || !au.duration) return;
      const clamped = Math.max(0, Math.min(1, ratio)) * au.duration;
      au.currentTime = clamped;
      setCurrentTime(clamped);
      syncSlideshowVideos(layersRef.current, clamped, false, false);
      frameDirtyRef.current = true;
      scheduleRender();
    },
    [hasAudio, scheduleRender]
  );

  const handleSeekBy = useCallback(
    (delta: number) => {
      const au = audioRef.current;
      if (!au || !hasAudio || !au.duration) return;
      const clamped = Math.max(0, Math.min(au.duration, au.currentTime + delta));
      au.currentTime = clamped;
      setCurrentTime(clamped);
      syncSlideshowVideos(layersRef.current, clamped, false, false);
      frameDirtyRef.current = true;
      scheduleRender();
    },
    [hasAudio, scheduleRender]
  );

  // Keyboard shortcuts: H toggles Hide UI, Escape exits Hide UI, Space toggles Play/Pause
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) return;

      if (e.key === 'h' || e.key === 'H' || e.key === 'ჰ') {
        e.preventDefault();
        setHideUI((prev) => {
          const next = !prev;
          if (next) showToast('UI დამალულია — დააჭირე H ან Esc');
          return next;
        });
      } else if (e.key === 'Escape') {
        if (hideUI) setHideUI(false);
        if (studioSheetOpen) setStudioSheetOpen(false);
      } else if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, hideUI, showToast, studioSheetOpen]);

  // Layer Mutations
  const updateLayer = useCallback((id: number, patch: Partial<Layer>) => {
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }, []);

  const handleChangeLayerType = useCallback(
    (id: number, newType: LayerType) => {
      setLayers((prev) =>
        prev.map((l) => {
          if (l.id !== id || l.type === newType) return l;
          const rebuilt = createLayer(l.id, newType, {
            vis: l.vis,
            kf: l.kf,
            x: l.x,
            y: l.y,
            op: l.op,
            rot: l.rot,
            s: l.s,
            sens: l.sens,
          });
          // Keep user's custom colors except when moving to/from monochrome mountain defaults
          const keepColor =
            newType !== 'mountain' &&
            newType !== 'mountainLines' &&
            l.type !== 'mountain' &&
            l.type !== 'mountainLines';
          return {
            ...rebuilt,
            ...(keepColor ? { color: l.color, color2: l.color2 } : {}),
            _p: undefined,
          };
        })
      );
      showToast(`ვიზუალიზერი: ${LAYER_LABELS[newType]}`);
    },
    [showToast]
  );

  const setTransformProp = useCallback(
    (id: number, prop: 'x' | 'y' | 'op' | 'rot' | 's', value: number) => {
      const t = audioRef.current?.currentTime || 0;
      setLayers((prev) =>
        prev.map((l) => {
          if (l.id !== id) return l;
          if (l.kf.length > 0) {
            const existingIdx = l.kf.findIndex((k) => Math.abs(k.t - t) < 0.08);
            const nextKf = [...l.kf];
            if (existingIdx >= 0) {
              nextKf[existingIdx] = { ...nextKf[existingIdx], [prop]: value };
            } else {
              const cur = interpolateProps(l, t);
              nextKf.push({
                t: Number(t.toFixed(2)),
                x: cur.x,
                y: cur.y,
                op: cur.op,
                rot: cur.rot,
                s: cur.s,
                [prop]: value,
              });
              nextKf.sort((a, b) => a.t - b.t);
            }
            return { ...l, [prop]: value, kf: nextKf };
          }
          return { ...l, [prop]: value };
        })
      );
    },
    []
  );

  const handleToggleVisibility = useCallback((id: number) => {
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, vis: l.vis === false } : l)));
  }, []);

  const handleMoveLayer = useCallback((id: number, direction: 1 | -1) => {
    setLayers((prev) => {
      const idx = prev.findIndex((l) => l.id === id);
      if (idx < 0) return prev;
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
      return next;
    });
  }, []);

  const handleDeleteLayer = useCallback(
    (id: number) => {
      setLayers((prev) => {
        const removing = prev.find((l) => l.id === id);
        removing?.slideshow?.slides.forEach((s) => disposeSlideResources(s));
        const next = prev.filter((l) => l.id !== id);
        if (selectedId === id) {
          setSelectedId(next[next.length - 1]?.id ?? null);
        }
        return next;
      });
    },
    [selectedId]
  );

  const handleAddLayer = useCallback(
    (type: LayerType) => {
      const nonMixUtility = new Set<LayerType>([
        'bg',
        'lyrics',
        'logo',
        'text',
        'image',
        'overlay',
        'bassShakeZoom',
        'chromaticSplit',
        'glitchScanlines',
      ]);
      const hasExistingVisualizer = layersRef.current.some(
        (l) => l.vis !== false && !nonMixUtility.has(l.type)
      );
      const nl = createLayer(
        nextId(),
        type,
        !nonMixUtility.has(type) && hasExistingVisualizer ? { blend: 'screen' } : {}
      );
      setLayers((prev) => (type === 'bg' ? [nl, ...prev] : [...prev, nl]));
      setSelectedId(nl.id);
      if (type === 'bg') {
        setActiveTab('background');
      } else if (type === 'lyrics') {
        setActiveTab('lyrics');
      } else if (
        type === 'logo' ||
        type === 'text' ||
        type === 'image' ||
        type === 'mountain' ||
        type === 'mountainLines' ||
        isModularEffect(type)
      ) {
        setActiveTab('inspector');
      }
    },
    [nextId]
  );

  const handleApplyGlobalPalette = useCallback(
    (paletteId: Exclude<EffectPaletteId, 'custom'>) => {
      const pal = EFFECT_PALETTE_LIBRARY[paletteId];
      if (!pal) return;
      setLayers((prev) =>
        prev.map((l) => {
          if (l.type === 'bg' || l.type === 'overlay' || l.type === 'image') return l;
          if (l.type === 'lyrics' && l.lyrics) {
            return {
              ...l,
              color2: pal.colors[0],
              lyrics: { ...l.lyrics, highlightColor: pal.colors[0] },
            };
          }
          return {
            ...l,
            paletteId,
            colorMode: 'palette',
            color: pal.colors[0],
            color2: pal.colors[1],
            ...(l.atmosphere ? { atmosphere: { ...l.atmosphere, color: pal.colors[0], color2: pal.colors[1] } } : {}),
          };
        })
      );
      setFx((prev) => ({ ...prev, tintColor: pal.colors[0] }));
      showToast(`პალიტრა: ${pal.label}`);
    },
    [showToast]
  );

  const handleEnsureBgLayer = useCallback((): Layer => {
    const existing = layersRef.current.find((l) => l.type === 'bg');
    if (existing) return existing;
    const nl = createLayer(nextId(), 'bg');
    setLayers((prev) => [nl, ...prev]);
    return nl;
  }, [nextId]);

  const handleEnsureLyricsLayer = useCallback((): Layer => {
    const existing = layersRef.current.find((l) => l.type === 'lyrics');
    if (existing) return existing;
    const nl = createLayer(nextId(), 'lyrics');
    setLayers((prev) => [...prev, nl]);
    setSelectedId(nl.id);
    return nl;
  }, [nextId]);

  const uploadImageFileToLayer = useCallback(
    async (layerId: number, file: File, successMsg: string) => {
      try {
        const dataUrl = await loadResizedImageDataUrl(file, 2048);
        const img = new Image();
        img.onload = () => {
          setLayers((prev) =>
            prev.map((l) =>
              l.id === layerId
                ? {
                    ...l,
                    src: dataUrl,
                    _img: img,
                    vis: true,
                    ...(l.type === 'bg' ? { bgMode: 'image' as const, shake: 0, zoom: 0 } : {}),
                  }
                : l
            )
          );
          frameDirtyRef.current = true;
          scheduleRender();
          showToast(successMsg);
        };
        img.onerror = () => showToast('სურათის წაკითხვა ვერ მოხერხდა');
        img.src = dataUrl;
      } catch {
        showToast('სურათის დამუშავება ვერ მოხერხდა');
      }
    },
    [scheduleRender, showToast]
  );

  const handleUploadLogoFile = useCallback(
    (file: File) => {
      let target = layersRef.current.find((l) => l.type === 'logo');
      if (!target) {
        target = createLayer(nextId(), 'logo');
        setLayers((prev) => [...prev, target!]);
      }
      setSelectedId(target.id);
      uploadImageFileToLayer(target.id, file, 'ცენტრალური ლოგო განახლდა');
    },
    [nextId, uploadImageFileToLayer]
  );

  const handleUploadBannerFile = useCallback(
    (file: File) => {
      const bg = handleEnsureBgLayer();
      setSelectedId(bg.id);
      uploadImageFileToLayer(bg.id, file, 'ფონის ბანერი აიტვირთა');
    },
    [handleEnsureBgLayer, uploadImageFileToLayer]
  );

  const handleUploadLayerImageFile = useCallback(
    (layerId: number, file: File) => {
      uploadImageFileToLayer(layerId, file, 'სურათი განახლდა');
    },
    [uploadImageFileToLayer]
  );

  const handleAddKeyframe = useCallback(
    (id: number) => {
      const t = audioRef.current?.currentTime || 0;
      setLayers((prev) =>
        prev.map((l) => {
          if (l.id !== id) return l;
          const cur = interpolateProps(l, t);
          const nextKf = l.kf.filter((k) => Math.abs(k.t - t) >= 0.08);
          nextKf.push({
            t: Number(t.toFixed(2)),
            x: cur.x,
            y: cur.y,
            op: cur.op,
            rot: cur.rot,
            s: cur.s,
          });
          nextKf.sort((a, b) => a.t - b.t);
          return { ...l, kf: nextKf };
        })
      );
      showToast(`კადრი დაემატა (${formatTime(t)})`);
    },
    [showToast]
  );

  const handleClearKeyframes = useCallback(
    (id: number) => {
      updateLayer(id, { kf: [] });
      showToast('ქიფრეიმები გასუფთავდა');
    },
    [showToast, updateLayer]
  );

  const handleCanvasDrag = useCallback(
    (nx: number, ny: number) => {
      if (selectedId === null) return;
      const sel = layersRef.current.find((l) => l.id === selectedId);
      if (!sel || sel.type === 'bg') return;
      setTransformProp(selectedId, 'x', Number(nx.toFixed(3)));
      setTransformProp(selectedId, 'y', Number(ny.toFixed(3)));
    },
    [selectedId, setTransformProp]
  );

  const handleApplyPreset = useCallback(
    (name: string) => {
      const preset = PRESETS[name];
      if (!preset) return;
      resetTrailBuffer();
      layersRef.current.forEach((l) => {
        l.slideshow?.slides.forEach((s) => disposeSlideResources(s));
      });
      const built = preset.build(nextId);
      setLayers(built);
      setFx({ ...DEFAULT_FX, ...(preset.fx || {}) });
      const focus =
        built.find((l) =>
          [
            'particleStorm',
            'tunnel3D',
            'metaballBlobs',
            'auroraWave',
            'geometricMandala',
            'terrainWave3D',
            'mountain',
            'mountainLines',
            'equalizer',
            'particleSpectrum',
            'logo',
            'circle',
            'heart',
            'spectrum',
            'ribbon',
            'lyrics',
          ].includes(l.type)
        ) || built[0];
      setSelectedId(focus?.id ?? null);
      showToast(`პრესეტი: ${name}`);
    },
    [nextId, showToast]
  );

  // Project Save / Load
  const handleSaveProject = useCallback(
    async (name: string) => {
      await saveProjectToIDB(
        name,
        {
          layers: serializeLayers(layers, true),
          fx,
          uid: uidRef.current,
          aspectRatio,
          exportFps,
          audioTools,
        },
        audioBlobRef.current,
        trackNameRef.current
      );
      await refreshSavedProjects();
      showToast(`პროექტი „${name}“ შენახულია`);
    },
    [aspectRatio, audioTools, exportFps, fx, layers, refreshSavedProjects, showToast]
  );

  const handleLoadProject = useCallback(
    async (name: string) => {
      const data = await loadProjectFromIDB(name);
      if (!data) {
        showToast('პროექტი ვერ მოიძებნა');
        return;
      }
      layersRef.current.forEach((l) => {
        l.slideshow?.slides.forEach((s) => disposeSlideResources(s));
      });
      uidRef.current = Math.max(uidRef.current, data.uid || INITIAL_UID_START);
      const hydrated = hydrateLayers(data.layers);
      setLayers(hydrated);
      setFx({ ...DEFAULT_FX, ...data.fx });
      if (data.aspectRatio && data.aspectRatio in ASPECT_RATIOS) {
        setAspectRatio(data.aspectRatio as AspectRatioKey);
      }
      if (data.exportFps === 30 || data.exportFps === 60) {
        setExportFps(data.exportFps);
      }
      setAudioTools({ ...DEFAULT_AUDIO_TOOLS, ...(data.audioTools || {}) });
      setSelectedId(hydrated[hydrated.length - 1]?.id ?? null);
      if (data.audioData?.buffer) {
        const blob = new Blob([data.audioData.buffer], {
          type: data.audioData.type || 'audio/mpeg',
        });
        loadAudioBlob(blob, data.audioData.name || name);
      }
      showToast(`პროექტი „${name}“ გაიხსნა`);
    },
    [loadAudioBlob, showToast]
  );

  const handleDeleteProject = useCallback(
    async (name: string) => {
      await deleteProjectFromIDB(name);
      await refreshSavedProjects();
      showToast(`„${name}“ წაიშალა`);
    },
    [refreshSavedProjects, showToast]
  );

  const handleExportJsonFile = useCallback(() => {
    const json = JSON.stringify({ layers: serializeLayers(layers), fx, uid: uidRef.current }, null, 2);
    downloadBlob(new Blob([json], { type: 'application/json' }), 'wave-studio-project.json');
    showToast('JSON ფაილი შეინახა');
  }, [fx, layers, showToast]);

  const handleImportJsonFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const data = JSON.parse(text) as { layers: Partial<Layer>[]; fx?: GlobalEffects; uid?: number };
        uidRef.current = Math.max(uidRef.current, data.uid || INITIAL_UID_START);
        const hydrated = hydrateLayers(data.layers || []);
        setLayers(hydrated);
        setFx({ ...DEFAULT_FX, ...(data.fx || {}) });
        setSelectedId(hydrated[hydrated.length - 1]?.id ?? null);
        showToast('პროექტი ჩაიტვირთა');
      } catch {
        showToast('JSON ფაილის წაკითხვა ვერ მოხერხდა');
      }
    },
    [showToast]
  );

  // Image & Video Export
  const handleExportPng = useCallback(() => {
    const ratio = ASPECT_RATIOS[aspectRatio];
    const off = document.createElement('canvas');
    off.width = ratio.w;
    off.height = ratio.h;
    const ctx = off.getContext('2d');
    if (!ctx) return;
    const au = audioRef.current;
    renderScene(
      ctx,
      ratio.w,
      ratio.h,
      au?.currentTime || 0,
      layersRef.current,
      fxRef.current,
      freqDataRef.current,
      timeDataRef.current,
      {
        currentTime: au?.currentTime || 0,
        duration: au?.duration || 0,
        isPlaying: false,
      }
    );
    off.toBlob((blob) => {
      if (blob) {
        downloadBlob(blob, `wave-studio-${aspectRatio.replace(':', 'x')}.png`);
        showToast('PNG კადრი შეინახა');
      }
    }, 'image/png');
  }, [aspectRatio, showToast]);

  const handleStopExport = useCallback(() => {
    exportAbortRef.current?.abort();
    if (mediaRecRef.current && mediaRecRef.current.state !== 'inactive') {
      mediaRecRef.current.stop();
    }
  }, []);

  const handleExportVideo = useCallback(async () => {
    if (isExporting) return;
    const ratio = ASPECT_RATIOS[aspectRatio];
    const au = audioRef.current;

    // Acquire Screen Wake Lock so Android/iOS doesn't sleep mid-render
    wakeLockRef.current = await acquireWakeLock();

    if (audioBlobRef.current) {
      const controller = new AbortController();
      exportAbortRef.current = controller;
      setIsExporting(true);
      setExportProgress(0);
      if (au && !au.paused) au.pause();
      showToast(`ვიდეოს რენდერი დაიწყო (${exportFpsRef.current} FPS)...`);

      try {
        const res = await exportVideoOffline({
          audioBlob: audioBlobRef.current,
          width: ratio.w,
          height: ratio.h,
          exportFps: exportFpsRef.current,
          audioTools: audioToolsRef.current,
          layers: layersRef.current,
          fx: fxRef.current,
          signal: controller.signal,
          onProgress: (p) => setExportProgress(Math.round(p * 100)),
        });
        if (res) {
          const url = downloadBlob(res.blob, res.filename);
          setLastExport({ url, filename: res.filename });
          showToast('ვიდეო მზადაა!');
          setIsExporting(false);
          setExportProgress(null);
          await wakeLockRef.current?.release();
          wakeLockRef.current = null;
          return;
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') {
          showToast('ექსპორტი გაუქმდა');
          setIsExporting(false);
          setExportProgress(null);
          await wakeLockRef.current?.release();
          wakeLockRef.current = null;
          return;
        }
      }
    }

    // Fallback: Live Canvas MediaRecorder
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined') {
      showToast('ბრაუზერს ვიდეოს ჩაწერა არ შეუძლია');
      setIsExporting(false);
      setExportProgress(null);
      await wakeLockRef.current?.release();
      wakeLockRef.current = null;
      return;
    }

    try {
      initAudio();
      const stream = canvas.captureStream(exportFpsRef.current);
      const mimeTypes = [
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ];
      const mimeType = mimeTypes.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
      const chunks: BlobPart[] = [];
      const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 14_000_000 });
      mediaRecRef.current = rec;
      setIsExporting(true);
      setExportProgress(null);

      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = () => {
        const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(chunks, { type: mimeType });
        const filename = `wave-studio-${Date.now()}.${ext}`;
        const url = downloadBlob(blob, filename);
        setLastExport({ url, filename });
        setIsExporting(false);
        setExportProgress(null);
        void wakeLockRef.current?.release();
        wakeLockRef.current = null;
        showToast('ვიდეო ჩაიწერა!');
      };

      rec.start(500);
      if (au && hasAudio && au.paused) {
        au.play().catch(() => {});
      }
      showToast('მიმდინარეობს ჩაწერა — დაასრულე „შეჩერება“-თი');
    } catch {
      setIsExporting(false);
      setExportProgress(null);
      await wakeLockRef.current?.release();
      wakeLockRef.current = null;
      showToast('ჩაწერის დაწყება ვერ მოხერხდა');
    }
  }, [aspectRatio, hasAudio, initAudio, isExporting, showToast]);

  const bgLayer = useMemo(() => layers.find((l) => l.type === 'bg'), [layers]);
  const lyricsLayer = useMemo(() => layers.find((l) => l.type === 'lyrics'), [layers]);
  const selectedLayer = useMemo(
    () => layers.find((l) => l.id === selectedId),
    [layers, selectedId]
  );
  const activePaletteId = useMemo<EffectPaletteId | undefined>(() => {
    const match = layers.find(
      (l) => l.vis !== false && l.type !== 'bg' && l.type !== 'overlay' && l.paletteId && l.paletteId !== 'custom'
    );
    return match?.paletteId;
  }, [layers]);

  const navItems: { key: NavTab; label: string; renderIcon: (active: boolean) => React.ReactNode }[] = [
    { key: 'layers', label: 'ფენები', renderIcon: (a) => <NavLayersIcon className="w-5 h-5" active={a} /> },
    { key: 'inspector', label: 'პარამეტრი', renderIcon: (a) => <NavTuneIcon className="w-5 h-5" active={a} /> },
    { key: 'lyrics', label: 'ლირიკა', renderIcon: (a) => <NavLyricsIcon className="w-5 h-5" active={a} /> },
    { key: 'effects', label: 'ეფექტი', renderIcon: (a) => <NavEffectsIcon className="w-5 h-5" active={a} /> },
    { key: 'background', label: 'სლაიდები', renderIcon: (a) => <NavSlidesIcon className="w-5 h-5" active={a} /> },
    { key: 'audio', label: 'აუდიო', renderIcon: (a) => <NavAudioIcon className="w-5 h-5" active={a} /> },
    { key: 'timeline', label: 'თაიმლაინი', renderIcon: (a) => <NavTimelineIcon className="w-5 h-5" active={a} /> },
    { key: 'project', label: 'პროექტი', renderIcon: (a) => <NavProjectIcon className="w-5 h-5" active={a} /> },
  ];

  const isSecondaryStudioTab =
    activeTab === 'background' ||
    activeTab === 'audio' ||
    activeTab === 'timeline' ||
    activeTab === 'project';

  const mobilePrimaryTabs: { key: NavTab; label: string; renderIcon: (active: boolean) => React.ReactNode }[] = [
    { key: 'layers', label: 'ფენები', renderIcon: (a) => <NavLayersIcon className="w-5 h-5" active={a} /> },
    { key: 'inspector', label: 'პარამეტრი', renderIcon: (a) => <NavTuneIcon className="w-5 h-5" active={a} /> },
    { key: 'lyrics', label: 'ლირიკა', renderIcon: (a) => <NavLyricsIcon className="w-5 h-5" active={a} /> },
    { key: 'effects', label: 'ეფექტი', renderIcon: (a) => <NavEffectsIcon className="w-5 h-5" active={a} /> },
  ];

  const slideCount = bgLayer?.slideshow?.slides.length || 0;
  const lyricsCount = lyricsLayer?.lyrics?.lines.length || 0;

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-[#0a0a0e] text-[#f2f0fa] overflow-hidden select-none">
      {!hideUI && (
        <TopBar
          isExporting={isExporting}
          exportProgress={exportProgress}
          exportFps={exportFps}
          onApplyPreset={handleApplyPreset}
          onExportVideo={handleExportVideo}
          onStopExport={handleStopExport}
          onExportPng={handleExportPng}
          onToggleHideUI={() => {
            setHideUI(true);
            setStudioSheetOpen(false);
            showToast('UI დამალულია — დააჭირე H ან Esc');
          }}
        />
      )}

      <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(410px,480px)]">
        <div className="shrink-0 flex flex-col lg:min-h-0 lg:border-r lg:border-[#1f1e2e]">
          <PreviewStage
            canvasRef={canvasRef}
            aspectRatio={aspectRatio}
            onChangeAspectRatio={setAspectRatio}
            previewQuality={previewQuality}
            onChangePreviewQuality={(q) => {
              setPreviewQuality(q);
              frameDirtyRef.current = true;
            }}
            canDragSelected={Boolean(selectedLayer && selectedLayer.type !== 'bg')}
            isExporting={isExporting}
            exportProgress={exportProgress}
            isPlaying={isPlaying}
            hideUI={hideUI}
            hitRegionsRef={hitRegionsRef}
            onSeekRatio={handleSeekRatio}
            onSeekBy={handleSeekBy}
            onTogglePlay={handleTogglePlay}
            onCanvasDrag={handleCanvasDrag}
            onCanvasDragEnd={() => {}}
          />

          {!hideUI && (
            <MusicPlayer
              isPlaying={isPlaying}
              hasAudio={hasAudio}
              trackName={trackName}
              currentTime={currentTime}
              duration={duration}
              bpm={bpmInfo.bpm}
              keyframes={selectedLayer?.kf || []}
              isGeneratingDemo={isGeneratingDemo}
              onTogglePlay={handleTogglePlay}
              onSeek={handleSeek}
              onSelectAudioFile={handleSelectAudioFile}
              onLoadDemoBeat={handleLoadDemoBeat}
              onBeforePickFile={handleBeforePickFile}
            />
          )}
        </div>

        {!hideUI && (
          <div className="flex-1 min-h-0 flex flex-col">
            <main className="flex-1 min-h-0 overflow-y-auto avee-scroll px-3 py-3 max-w-5xl w-full mx-auto">
              {activeTab === 'layers' && (
              <LayersTab
                layers={layers}
                selectedId={selectedId}
                activePaletteId={activePaletteId}
                onSelectLayer={(id) => {
                  setSelectedId(id);
                  const target = layers.find((l) => l.id === id);
                  if (target?.type === 'bg') {
                    setActiveTab('background');
                  } else if (target?.type === 'lyrics') {
                    setActiveTab('lyrics');
                  } else {
                    setActiveTab('inspector');
                  }
                }}
                onUpdateLayer={updateLayer}
                onApplyGlobalPalette={handleApplyGlobalPalette}
                onToggleVisibility={handleToggleVisibility}
                onMoveLayer={handleMoveLayer}
                onDeleteLayer={handleDeleteLayer}
                onAddLayer={handleAddLayer}
                onApplyPreset={handleApplyPreset}
                onUploadLogoFile={handleUploadLogoFile}
                onUploadBannerFile={handleUploadBannerFile}
                onBeforePickFile={handleBeforePickFile}
              />
            )}

            {activeTab === 'lyrics' && (
              <LyricsTab
                lyricsLayer={lyricsLayer}
                currentTime={currentTime}
                duration={duration}
                isPlaying={isPlaying}
                onEnsureLyricsLayer={handleEnsureLyricsLayer}
                onUpdateLayer={updateLayer}
                onSeek={handleSeek}
                onTogglePlay={handleTogglePlay}
                onBeforePickFile={handleBeforePickFile}
                onShowToast={showToast}
              />
            )}

            {activeTab === 'background' && (
              <BackgroundTab
                bgLayer={bgLayer}
                duration={duration}
                onEnsureBgLayer={handleEnsureBgLayer}
                onUpdateLayer={updateLayer}
                onUploadBannerFile={handleUploadBannerFile}
                onBeforePickFile={handleBeforePickFile}
                onShowToast={showToast}
              />
            )}

            {activeTab === 'audio' && (
              <AudioToolsTab
                hasAudio={hasAudio}
                trackName={trackName}
                currentTime={currentTime}
                duration={duration}
                bpm={bpmInfo.bpm}
                beatConfidence={bpmInfo.confidence}
                isKickActive={bpmInfo.kick}
                waveformPeaks={waveformPeaks}
                audioTools={audioTools}
                onChangeAudioTools={(patch) => setAudioTools((prev) => ({ ...prev, ...patch }))}
                onSeek={handleSeek}
              />
            )}

            {activeTab === 'timeline' && (
              <TimelineTab
                currentTime={currentTime}
                duration={duration}
                isPlaying={isPlaying}
                bgLayer={bgLayer}
                lyricsLayer={lyricsLayer}
                onSeek={handleSeek}
                onTogglePlay={handleTogglePlay}
                onUpdateLayer={updateLayer}
                onOpenLyricsTab={() => setActiveTab('lyrics')}
                onOpenBackgroundTab={() => {
                  const bg = handleEnsureBgLayer();
                  updateLayer(bg.id, { bgMode: 'slideshow', vis: true });
                  setActiveTab('background');
                }}
              />
            )}

            {activeTab === 'inspector' && (
              <InspectorTab
                layer={selectedLayer}
                currentTime={currentTime}
                duration={duration}
                onUpdateLayer={updateLayer}
                onChangeLayerType={handleChangeLayerType}
                onSetTransformProp={setTransformProp}
                onUploadLayerImageFile={handleUploadLayerImageFile}
                onUploadBannerFile={handleUploadBannerFile}
                onBeforePickFile={handleBeforePickFile}
                onAddKeyframe={handleAddKeyframe}
                onClearKeyframes={handleClearKeyframes}
                onAddTextLayer={() => handleAddLayer('text')}
                onEnsureBgLayer={handleEnsureBgLayer}
                onOpenLyricsTab={() => setActiveTab('lyrics')}
                onShowToast={showToast}
              />
            )}

            {activeTab === 'effects' && (
              <EffectsTab
                fx={fx}
                activePaletteId={activePaletteId}
                onApplyGlobalPalette={handleApplyGlobalPalette}
                onChangeFx={(key, val) => setFx((prev) => ({ ...prev, [key]: val }))}
                onApplyPresetFx={(presetFx) => setFx({ ...DEFAULT_FX, ...presetFx })}
              />
            )}

            {activeTab === 'project' && (
              <ProjectTab
                savedNames={savedNames}
                aspectRatio={aspectRatio}
                onChangeAspectRatio={setAspectRatio}
                exportFps={exportFps}
                onChangeExportFps={setExportFps}
                normalizeLufs={audioTools.normalizeLufs}
                isExporting={isExporting}
                exportProgress={exportProgress}
                lastExport={lastExport}
                onApplyPreset={handleApplyPreset}
                onSaveProject={handleSaveProject}
                onLoadProject={handleLoadProject}
                onDeleteProject={handleDeleteProject}
                onExportPng={handleExportPng}
                onExportJsonFile={handleExportJsonFile}
                onImportJsonFile={handleImportJsonFile}
                onExportVideo={handleExportVideo}
                onStopExport={handleStopExport}
                onBeforePickFile={handleBeforePickFile}
              />
            )}
            </main>

            {/* Mobile Fixed 5-Slot Thumb Dock (< md): 100% visible without horizontal scroll */}
            <nav
              aria-label="მობილურის ქვედა მენიუ"
              className="md:hidden shrink-0 bg-[#0d0d14]/95 backdrop-blur-md border-t border-[#1f1e2e] px-1.5 pt-1 pb-safe grid grid-cols-5 gap-1"
            >
              {mobilePrimaryTabs.map((item) => {
                const active = !studioSheetOpen && activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setStudioSheetOpen(false);
                      setActiveTab(item.key);
                    }}
                    className={`min-h-[50px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-all active:scale-95 ${
                      active
                        ? 'bg-[#191928] text-[#00f0ff] border border-[#00f0ff]/40 shadow-[0_0_12px_rgba(0,240,255,0.16)]'
                        : 'text-[#8c88a6] hover:text-[#e6e3f5] border border-transparent'
                    }`}
                  >
                    {item.renderIcon(active)}
                    <span className="whitespace-nowrap truncate max-w-full px-0.5">{item.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setStudioSheetOpen((open) => !open)}
                aria-expanded={studioSheetOpen}
                className={`min-h-[50px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-all active:scale-95 ${
                  studioSheetOpen || isSecondaryStudioTab
                    ? 'bg-[#191928] text-[#00f0ff] border border-[#00f0ff]/40 shadow-[0_0_12px_rgba(0,240,255,0.16)]'
                    : 'text-[#8c88a6] hover:text-[#e6e3f5] border border-transparent'
                }`}
              >
                <NavStudioMoreIcon className="w-5 h-5" active={studioSheetOpen || isSecondaryStudioTab} />
                <span className="whitespace-nowrap truncate max-w-full px-0.5">სტუდია</span>
              </button>
            </nav>

            {/* Tablet & Desktop Full 8-Tab Studio Bar (>= md) */}
            <nav
              aria-label="სტუდიის ქვედა პანელი"
              className="hidden md:grid md:grid-cols-8 shrink-0 bg-[#0d0d14]/95 backdrop-blur-md border-t border-[#1f1e2e] px-1.5 py-1 gap-1"
            >
              {navItems.map((item) => {
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setActiveTab(item.key)}
                    className={`min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-[#191928] text-[#00f0ff] border border-[#00f0ff]/40 shadow-[0_0_12px_rgba(0,240,255,0.16)]'
                        : 'text-[#8c88a6] hover:text-[#e6e3f5] border border-transparent'
                    }`}
                  >
                    {item.renderIcon(active)}
                    <span className="whitespace-nowrap px-0.5">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        )}
      </div>

      {/* Mobile Slide-Up Studio Bottom Sheet (< md) */}
      {!hideUI && studioSheetOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end">
          <div
            onClick={() => setStudioSheetOpen(false)}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-label="სტუდიის დამატებითი ინსტრუმენტები"
            className="relative z-10 rounded-t-3xl bg-[#11111a] border-t border-[#28273c] px-4 pt-2 pb-safe shadow-2xl studio-sheet-enter"
          >
            <div className="w-10 h-1.5 bg-[#34334b] rounded-full mx-auto my-2" />

            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-bold text-[#f2f0fa]">სტუდიის ინსტრუმენტები</h2>
              <button
                type="button"
                onClick={() => setStudioSheetOpen(false)}
                aria-label="დახურვა"
                className="w-11 h-11 rounded-xl bg-[#181826] border border-[#2a2940] text-[#b8b4d1] flex items-center justify-center active:scale-95 transition-transform"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 mb-3">
              {(
                [
                  {
                    key: 'background' as NavTab,
                    title: 'სლაიდები / ფონი',
                    meta: slideCount > 0 ? `${slideCount} სლაიდი` : 'ფონი და ბანერი',
                    icon: (a: boolean) => <NavSlidesIcon className="w-6 h-6" active={a} />,
                  },
                  {
                    key: 'audio' as NavTab,
                    title: 'აუდიო & BPM',
                    meta: bpmInfo.bpm > 0 ? `${bpmInfo.bpm} BPM · Trim` : 'მოჭრა და ბიტი',
                    icon: (a: boolean) => <NavAudioIcon className="w-6 h-6" active={a} />,
                  },
                  {
                    key: 'timeline' as NavTab,
                    title: 'თაიმლაინი',
                    meta: `${lyricsCount} ლირიკა · კადრები`,
                    icon: (a: boolean) => <NavTimelineIcon className="w-6 h-6" active={a} />,
                  },
                  {
                    key: 'project' as NavTab,
                    title: 'პროექტი & MP4',
                    meta: `${aspectRatio} · ${exportFps} FPS`,
                    icon: (a: boolean) => <NavProjectIcon className="w-6 h-6" active={a} />,
                  },
                ] as const
              ).map((tool) => {
                const isActive = activeTab === tool.key;
                return (
                  <button
                    key={tool.key}
                    type="button"
                    onClick={() => {
                      setActiveTab(tool.key);
                      setStudioSheetOpen(false);
                    }}
                    className={`min-h-[76px] p-3 rounded-2xl border text-left flex items-center gap-3 active:scale-[0.98] transition-all ${
                      isActive
                        ? 'bg-[#19192b] border-[#00f0ff]/60 text-[#00f0ff] shadow-[0_0_16px_rgba(0,240,255,0.16)]'
                        : 'bg-[#161623] border-[#26253a] text-[#e6e3f5] hover:border-[#373552]'
                    }`}
                  >
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                        isActive ? 'bg-[#00f0ff]/15 text-[#00f0ff]' : 'bg-[#1e1e30] text-[#00f0ff]'
                      }`}
                    >
                      {tool.icon(isActive)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[#f2f0fa] truncate">{tool.title}</div>
                      <div className="text-[11px] font-mono-num text-[#8c88a6] truncate mt-0.5">
                        {tool.meta}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-2 pb-2">
              <button
                type="button"
                onClick={() => {
                  setStudioSheetOpen(false);
                  setHideUI(true);
                  showToast('UI დამალულია — დააჭირე H ან Esc');
                }}
                className="min-h-[44px] px-2 rounded-xl bg-[#181826] border border-[#2a2940] text-[11px] font-semibold text-[#d8d4eb] inline-flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
              >
                <CleanViewIcon className="w-4 h-4 text-[#8c88a6] shrink-0" />
                <span className="truncate">დამალვა</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStudioSheetOpen(false);
                  handleExportPng();
                }}
                className="min-h-[44px] px-2 rounded-xl bg-[#181826] border border-[#2a2940] text-[11px] font-semibold text-[#00f0ff] inline-flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
              >
                <NavSlidesIcon className="w-4 h-4 shrink-0" />
                <span className="truncate">PNG კადრი</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStudioSheetOpen(false);
                  handleExportVideo();
                }}
                className="min-h-[44px] px-2 rounded-xl bg-[#ff2d75] text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 shadow-[0_0_12px_rgba(255,45,117,0.35)] active:scale-95 transition-transform"
              >
                <ExportVideoIcon className="w-4 h-4 shrink-0" />
                <span className="truncate">MP4 ({exportFps}fps)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-16 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-xl bg-[#151522]/95 border border-[#00f0ff]/50 text-xs font-semibold text-[#f2f0fa] shadow-[0_0_20px_rgba(0,240,255,0.28)] pointer-events-none whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppInner />
    </ErrorBoundary>
  );
}
