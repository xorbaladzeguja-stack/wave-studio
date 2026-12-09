import { createDefaultAtmosphereConfig } from '../effects/atmosphere';
import { createDefaultOverlayFilterConfig } from '../effects/overlayFilter';
import type { AudioToolsConfig, ExportFps, GlobalEffects, Layer, PreviewQuality } from '../types/visualizer';
import { createDefaultLyricsConfig } from './lyricsEngine';
import { createDefaultSlideshowConfig, hydrateSlideMedia } from './slideshowEngine';

const DB_NAME = 'wave_studio_db';
const DB_VERSION = 2;
const STORE_NAME = 'projects';
const AUTOSAVE_STORE = 'autosave';
const AUTOSAVE_KEY = 'current_draft';
const LS_KEY = 'wave_studio_projects_v1';
const DRAFT_KEY = 'wave_studio_autosave_v1';

export interface StoredAudio {
  buffer: ArrayBuffer;
  type: string;
  name: string;
}

export interface SerializedProject {
  layers: Omit<Layer, '_img' | '_p'>[];
  fx: GlobalEffects;
  uid: number;
  aspectRatio?: string;
  exportFps?: ExportFps;
  audioTools?: AudioToolsConfig;
  audioData?: StoredAudio | null;
}

export interface AutosaveDraft {
  layers: Omit<Layer, '_img' | '_p'>[];
  fx: GlobalEffects;
  uid: number;
  aspectRatio: string;
  exportFps?: ExportFps;
  previewQuality?: PreviewQuality;
  audioTools?: AudioToolsConfig;
  trackName?: string;
  audioData?: StoredAudio | null;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
      if (!db.objectStoreNames.contains(AUTOSAVE_STORE)) {
        db.createObjectStore(AUTOSAVE_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbOp<T>(
  storeName: string,
  mode: 'get' | 'put' | 'del' | 'keys',
  key?: string,
  val?: unknown
): Promise<T> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode === 'put' || mode === 'del' ? 'readwrite' : 'readonly');
    const store = tx.objectStore(storeName);
    const req =
      mode === 'get'
        ? store.get(key!)
        : mode === 'put'
          ? store.put(val, key!)
          : mode === 'del'
            ? store.delete(key!)
            : store.getAllKeys();
    req.onsuccess = () => resolve(req.result as T);
    req.onerror = () => reject(req.error);
  });
}

function readLocalProjects(): Record<string, SerializedProject> {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, SerializedProject>) : {};
  } catch {
    return {};
  }
}

function writeLocalProjects(map: Record<string, SerializedProject>): void {
  localStorage.setItem(LS_KEY, JSON.stringify(map));
}

/**
 * Strips live DOM elements (_img, _p, _video) before persistence.
 * Set includeSlideBlobs=true for IndexedDB so video slides persist across reloads.
 */
export function serializeLayers(
  layers: Layer[],
  includeSlideBlobs = false
): Omit<Layer, '_img' | '_p'>[] {
  return layers.map(({ _img, _p, slideshow, ...rest }) => {
    const cleanSlideshow = slideshow
      ? {
          ...slideshow,
          slides: slideshow.slides.map(({ _img: _si, _video: _sv, _mediaBlob, ...sRest }) => ({
            ...sRest,
            ...(includeSlideBlobs && _mediaBlob ? { _mediaBlob } : {}),
          })),
        }
      : undefined;
    return {
      ...rest,
      ...(cleanSlideshow ? { slideshow: cleanSlideshow } : {}),
    };
  });
}

export function hydrateLayers(rawLayers: Partial<Layer>[]): Layer[] {
  return rawLayers.map((raw) => {
    const layer = {
      vis: true,
      kf: [],
      x: 0.5,
      y: 0.5,
      w: 0.8,
      h: 0.4,
      rot: 0,
      op: 1,
      s: 1,
      sens: 1,
      color: '#00f0ff',
      color2: '#ff2d75',
      blend: 'source-over',
      text: 'WAVE',
      size: 52,
      glow: 0.6,
      beatPulse: 0.4,
      mode: 'out',
      spin: 0.25,
      ring: 5,
      beatZoom: 0.9,
      showPlayer: true,
      audioSource: 'full',
      colorMode: 'gradient',
      smoothness: 0.55,
      intensity: 1,
      attack: 0.72,
      release: 0.28,
      paletteId: 'custom',
      hueDrift: 0,
      bgContrast: 0.35,
      bloomIntensity: 0.8,
      bgMode: raw.src ? 'image' : 'gradient',
      gradAngle: 135,
      blur: 0,
      dim: 0.2,
      shake: 0,
      zoom: 0,
      ...raw,
    } as Layer;

    if (layer.type === 'lyrics' && !layer.lyrics) {
      layer.lyrics = createDefaultLyricsConfig();
    }
    if (layer.type === 'atmosphere') {
      layer.atmosphere = createDefaultAtmosphereConfig(layer.atmosphere);
    }
    if (layer.type === 'overlay') {
      layer.overlay = createDefaultOverlayFilterConfig(layer.overlay);
    }
    if (layer.type === 'bg') {
      if (!layer.slideshow) {
        layer.slideshow = createDefaultSlideshowConfig();
      } else {
        layer.slideshow = {
          ...createDefaultSlideshowConfig(),
          ...layer.slideshow,
          slides: (layer.slideshow.slides || []).map((s) => hydrateSlideMedia(s)),
        };
      }
    }

    if (layer.src) {
      const img = new Image();
      img.src = layer.src;
      layer._img = img;
    }
    return layer;
  });
}

export async function saveProjectToIDB(
  name: string,
  project: Omit<SerializedProject, 'audioData'>,
  audioBlob?: Blob | null,
  audioName?: string
): Promise<void> {
  let audioData: StoredAudio | null = null;
  if (audioBlob) {
    try {
      const buffer = await audioBlob.arrayBuffer();
      audioData = {
        buffer,
        type: audioBlob.type || 'audio/mpeg',
        name: audioName || (audioBlob instanceof File ? audioBlob.name : 'audio'),
      };
    } catch {
      audioData = null;
    }
  }

  try {
    await idbOp(STORE_NAME, 'put', name, { ...project, audioData });
    return;
  } catch {
    try {
      await idbOp(STORE_NAME, 'put', name, { ...project, audioData: null });
      return;
    } catch {
      const map = readLocalProjects();
      map[name] = { ...project, audioData: null };
      writeLocalProjects(map);
    }
  }
}

export async function listProjectsFromIDB(): Promise<string[]> {
  const names = new Set<string>();
  try {
    const keys = await idbOp<IDBValidKey[]>(STORE_NAME, 'keys');
    keys.forEach((k) => names.add(String(k)));
  } catch {
    // Ignore IDB failure
  }
  Object.keys(readLocalProjects()).forEach((k) => names.add(k));
  return Array.from(names);
}

export async function loadProjectFromIDB(name: string): Promise<SerializedProject | undefined> {
  try {
    const res = await idbOp<SerializedProject | undefined>(STORE_NAME, 'get', name);
    if (res) return res;
  } catch {
    // Fallback to localStorage
  }
  const map = readLocalProjects();
  return map[name];
}

export async function deleteProjectFromIDB(name: string): Promise<void> {
  try {
    await idbOp(STORE_NAME, 'del', name);
  } catch {
    // Ignore IDB failure
  }
  try {
    const map = readLocalProjects();
    if (name in map) {
      delete map[name];
      writeLocalProjects(map);
    }
  } catch {
    // Ignore localStorage failure
  }
}

export function downloadBlob(blob: Blob, filename: string): string {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return url;
}

export function saveAutosaveDraft(draft: AutosaveDraft): void {
  try {
    const slim: AutosaveDraft = {
      ...draft,
      audioData: undefined,
      layers: draft.layers.map((l) => {
        const cleanSlides = l.slideshow
          ? {
              ...l.slideshow,
              slides: l.slideshow.slides.map((s) => ({
                ...s,
                _mediaBlob: undefined,
                src: s.src && s.src.length > 80_000 ? '' : s.src,
              })),
            }
          : undefined;
        return {
          ...l,
          src: l.src && l.src.length > 100_000 ? undefined : l.src,
          ...(cleanSlides ? { slideshow: cleanSlides } : {}),
        };
      }),
    };
    localStorage.setItem(DRAFT_KEY, JSON.stringify(slim));
  } catch {
    // Ignore storage quota
  }
}

export function loadAutosaveDraft(): AutosaveDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AutosaveDraft;
    if (!Array.isArray(parsed.layers) || parsed.layers.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Full-fidelity IndexedDB autosave (keeps lyrics, slideshow images/videos, audio, and settings).
 */
export async function saveAutosaveToIDB(
  layers: Layer[],
  fx: GlobalEffects,
  uid: number,
  aspectRatio: string,
  audioBlob?: Blob | null,
  trackName?: string,
  audioTools?: AudioToolsConfig,
  exportFps?: ExportFps,
  previewQuality?: PreviewQuality
): Promise<void> {
  const serialized = serializeLayers(layers, true);
  saveAutosaveDraft({ layers: serialized, fx, uid, aspectRatio, trackName, audioTools, exportFps, previewQuality });

  let audioData: StoredAudio | null = null;
  if (audioBlob) {
    try {
      const buffer = await audioBlob.arrayBuffer();
      audioData = {
        buffer,
        type: audioBlob.type || 'audio/mpeg',
        name: trackName || 'audio',
      };
    } catch {
      audioData = null;
    }
  }

  try {
    await idbOp(AUTOSAVE_STORE, 'put', AUTOSAVE_KEY, {
      layers: serialized,
      fx,
      uid,
      aspectRatio,
      exportFps,
      previewQuality,
      audioTools,
      trackName,
      audioData,
    } satisfies AutosaveDraft);
  } catch {
    try {
      await idbOp(AUTOSAVE_STORE, 'put', AUTOSAVE_KEY, {
        layers: serialized,
        fx,
        uid,
        aspectRatio,
        exportFps,
        previewQuality,
        audioTools,
        trackName,
        audioData: null,
      } satisfies AutosaveDraft);
    } catch {
      // Fallback already saved in localStorage
    }
  }
}

export async function loadAutosaveFromIDB(): Promise<AutosaveDraft | null> {
  try {
    const res = await idbOp<AutosaveDraft | undefined>(AUTOSAVE_STORE, 'get', AUTOSAVE_KEY);
    if (res && Array.isArray(res.layers) && res.layers.length > 0) {
      return res;
    }
  } catch {
    // Fallback to localStorage draft
  }
  return loadAutosaveDraft();
}
