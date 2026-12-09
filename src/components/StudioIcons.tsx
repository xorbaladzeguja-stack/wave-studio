import React from 'react';
import type { LayerType } from '../types/visualizer';

interface IconProps {
  className?: string;
  active?: boolean;
}

/** Custom Wave Studio Brand Emblem (concentric ring + 3-bar pulse) */
export const WaveBrandIcon: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1.5" />
    <circle
      cx="12"
      cy="12"
      r="7"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeDasharray="18 6"
      strokeLinecap="round"
    />
    <path
      d="M8.5 13.5V10.5M12 15.5V8.5M15.5 13V11"
      stroke="#ff2d75"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

export const CleanViewIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M3 12C5.2 7.8 8.3 6 12 6C15.7 6 18.8 7.8 21 12C18.8 16.2 15.7 18 12 18C8.3 18 5.2 16.2 3 12Z"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="12" r="2.75" stroke="currentColor" strokeWidth="1.75" />
    <path d="M4.5 19.5L19.5 4.5" stroke="#ff2d75" strokeWidth="1.9" strokeLinecap="round" />
  </svg>
);

export const PresetStackIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="3.5" y="3.5" width="7" height="7" rx="2" stroke="currentColor" strokeWidth="1.75" />
    <rect
      x="13.5"
      y="3.5"
      width="7"
      height="7"
      rx="2"
      fill="currentColor"
      fillOpacity="0.18"
      stroke="currentColor"
      strokeWidth="1.75"
    />
    <rect x="3.5" y="13.5" width="7" height="7" rx="2" stroke="currentColor" strokeWidth="1.75" />
    <path
      d="M17 13.75V20.25M13.75 17H20.25"
      stroke="#ff2d75"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

export const ExportVideoIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4 14.5V17.5C4 18.88 5.12 20 6.5 20H17.5C18.88 20 20 18.88 20 17.5V14.5"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
    />
    <path
      d="M12 4V14.5M12 14.5L8 10.5M12 14.5L16 10.5"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const NavLayersIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', active }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 3.5L20.5 8L12 12.5L3.5 8L12 3.5Z"
      fill={active ? 'currentColor' : 'none'}
      fillOpacity={active ? 0.22 : 0}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path
      d="M3.5 12.2L12 16.7L20.5 12.2"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M3.5 16.4L12 20.9L20.5 16.4"
      stroke={active ? '#ff2d75' : 'currentColor'}
      strokeOpacity={active ? 1 : 0.72}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const NavTuneIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', active }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M5 4V20M12 4V20M19 4V20" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.75" strokeLinecap="round" />
    <circle
      cx="5"
      cy="9"
      r="2.4"
      fill={active ? 'currentColor' : '#0d0d14'}
      stroke="currentColor"
      strokeWidth="1.8"
    />
    <circle
      cx="12"
      cy="15"
      r="2.4"
      fill={active ? '#ff2d75' : '#0d0d14'}
      stroke={active ? '#ff2d75' : 'currentColor'}
      strokeWidth="1.8"
    />
    <circle
      cx="19"
      cy="10"
      r="2.4"
      fill={active ? 'currentColor' : '#0d0d14'}
      stroke="currentColor"
      strokeWidth="1.8"
    />
  </svg>
);

export const NavLyricsIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', active }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4.5 6.5H14.5M4.5 11.5H11.5M4.5 16.5H9.5"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
    />
    <path
      d="M15.5 16.5V8.5L20 7.2V14.8"
      stroke={active ? '#ff2d75' : 'currentColor'}
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle
      cx="13.5"
      cy="17"
      r="2.2"
      fill={active ? 'currentColor' : 'none'}
      fillOpacity={active ? 0.25 : 0}
      stroke={active ? '#ff2d75' : 'currentColor'}
      strokeWidth="1.8"
    />
  </svg>
);

export const NavEffectsIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', active }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 3L14.6 9.4L21 12L14.6 14.6L12 21L9.4 14.6L3 12L9.4 9.4L12 3Z"
      fill={active ? 'currentColor' : 'none'}
      fillOpacity={active ? 0.2 : 0}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <circle cx="18.5" cy="5.5" r="1.4" fill={active ? '#ff2d75' : 'currentColor'} />
  </svg>
);

export const NavStudioMoreIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', active }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect
      x="3.75"
      y="3.75"
      width="7"
      height="7"
      rx="2.2"
      fill={active ? 'currentColor' : 'none'}
      fillOpacity={active ? 0.22 : 0}
      stroke="currentColor"
      strokeWidth="1.8"
    />
    <rect x="13.25" y="3.75" width="7" height="7" rx="2.2" stroke="currentColor" strokeWidth="1.8" />
    <rect x="3.75" y="13.25" width="7" height="7" rx="2.2" stroke="currentColor" strokeWidth="1.8" />
    <rect
      x="13.25"
      y="13.25"
      width="7"
      height="7"
      rx="3.5"
      fill={active ? '#ff2d75' : 'none'}
      fillOpacity={active ? 0.28 : 0}
      stroke={active ? '#ff2d75' : 'currentColor'}
      strokeWidth="1.8"
    />
  </svg>
);

export const NavSlidesIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', active }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect
      x="3.5"
      y="5"
      width="15"
      height="12"
      rx="2.5"
      fill={active ? 'currentColor' : 'none'}
      fillOpacity={active ? 0.18 : 0}
      stroke="currentColor"
      strokeWidth="1.8"
    />
    <path
      d="M6.5 14L10 10.5L12.8 13.2L15 11.2L17.5 14"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M7.5 20H18.5C19.88 20 21 18.88 21 17.5V8.5"
      stroke={active ? '#ff2d75' : 'currentColor'}
      strokeOpacity={active ? 1 : 0.6}
      strokeWidth="1.75"
      strokeLinecap="round"
    />
  </svg>
);

export const NavAudioIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', active }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4 14V10M8 17.5V6.5M12 20V4M16 16.5V7.5M20 14V10"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
    {active && <circle cx="12" cy="4" r="1.4" fill="#ff2d75" />}
  </svg>
);

export const NavTimelineIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', active }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="3.5" y="7" width="8.5" height="3.5" rx="1.4" stroke="currentColor" strokeWidth="1.65" />
    <rect
      x="8.5"
      y="13.5"
      width="11.5"
      height="3.5"
      rx="1.4"
      fill={active ? 'currentColor' : 'none'}
      fillOpacity={active ? 0.22 : 0}
      stroke="currentColor"
      strokeWidth="1.65"
    />
    <path d="M13 4V20" stroke={active ? '#ff2d75' : 'currentColor'} strokeWidth="1.9" strokeLinecap="round" />
    <circle cx="13" cy="4.2" r="1.6" fill={active ? '#ff2d75' : 'currentColor'} />
  </svg>
);

export const NavProjectIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', active }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect
      x="3.5"
      y="4.5"
      width="17"
      height="15"
      rx="3"
      fill={active ? 'currentColor' : 'none'}
      fillOpacity={active ? 0.16 : 0}
      stroke="currentColor"
      strokeWidth="1.8"
    />
    <path
      d="M10 9.5L15.5 12L10 14.5V9.5Z"
      fill={active ? '#ff2d75' : 'currentColor'}
      stroke={active ? '#ff2d75' : 'currentColor'}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
  </svg>
);

export const AudioDiscFolderIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M3.5 7.5C3.5 6.4 4.4 5.5 5.5 5.5H9.6L11.4 7.5H18.5C19.6 7.5 20.5 8.4 20.5 9.5V17.5C20.5 18.6 19.6 19.5 18.5 19.5H5.5C4.4 19.5 3.5 18.6 3.5 17.5V7.5Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path
      d="M12.5 15.2V10.8L16 10V13.8"
      stroke="#ff2d75"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="11.3" cy="15.3" r="1.4" fill="#ff2d75" />
  </svg>
);

export const DemoPulseIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4 13H7L9.5 6.5L13 17.5L15.8 10.5L17.6 13H20"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const StudioPlayIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M7.5 5.4C7.5 4.55 8.42 4.02 9.15 4.45L19.15 10.45C19.86 10.88 19.86 11.92 19.15 12.35L9.15 18.35C8.42 18.78 7.5 18.25 7.5 17.4V5.4Z" />
  </svg>
);

export const StudioPauseIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <rect x="6.5" y="5" width="4" height="14" rx="1.4" />
    <rect x="13.5" y="5" width="4" height="14" rx="1.4" />
  </svg>
);

export const LogoBadgeIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
    <circle cx="12" cy="12" r="4" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.6" />
  </svg>
);

export const HeartWaveIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 19.5C12 19.5 4.5 14.8 4.5 9.4C4.5 6.9 6.4 5 8.8 5C10.3 5 11.4 5.8 12 6.8C12.6 5.8 13.7 5 15.2 5C17.6 5 19.5 6.9 19.5 9.4C19.5 14.8 12 19.5 12 19.5Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
  </svg>
);

export const MountainPeakIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M3 17.5L8.5 9L12.5 14.5L15.5 10.5L21 17.5H3Z"
      fill="currentColor"
      fillOpacity="0.18"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
  </svg>
);

export const ParticlesFieldIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="7" cy="8" r="2" fill="currentColor" />
    <circle cx="16.5" cy="7" r="1.5" fill="#ff2d75" />
    <circle cx="12.5" cy="12.5" r="2.3" stroke="currentColor" strokeWidth="1.6" />
    <circle cx="6.5" cy="16.5" r="1.4" fill="#ff2d75" />
    <circle cx="17.5" cy="16.5" r="1.9" fill="currentColor" />
  </svg>
);

export const RingSpectrumIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="5.5" stroke="currentColor" strokeWidth="1.8" />
    <path
      d="M12 3V5.2M12 18.8V21M3 12H5.2M18.8 12H21M5.6 5.6L7.2 7.2M16.8 16.8L18.4 18.4M18.4 5.6L16.8 7.2M7.2 16.8L5.6 18.4"
      stroke="#ff2d75"
      strokeWidth="1.75"
      strokeLinecap="round"
    />
  </svg>
);

export const LayerTypeIcon: React.FC<{ type: LayerType; className?: string }> = ({
  type,
  className = 'w-4 h-4',
}) => {
  switch (type) {
    case 'circle':
    case 'ringSpectrum':
    case 'shockwavePulse':
    case 'neonTunnel':
    case 'tunnel3D':
    case 'geometricMandala':
      return <RingSpectrumIcon className={className} />;
    case 'mountain':
    case 'mountainLines':
    case 'terrainWave3D':
      return <MountainPeakIcon className={className} />;
    case 'heart':
      return <HeartWaveIcon className={className} />;
    case 'particles':
    case 'particleSpectrum':
    case 'particleBurst':
    case 'particleStorm':
    case 'atmosphere':
      return <ParticlesFieldIcon className={className} />;
    case 'lyrics':
    case 'text':
      return <NavLyricsIcon className={className} />;
    case 'logo':
      return <LogoBadgeIcon className={className} />;
    case 'image':
    case 'bg':
      return <NavSlidesIcon className={className} />;
    case 'overlay':
    case 'chromaticSplit':
    case 'glitchScanlines':
    case 'bassShakeZoom':
    case 'vocalAura':
    case 'liquidBlob':
    case 'metaballBlobs':
    case 'auroraWave':
      return <NavEffectsIcon className={className} />;
    default:
      return <NavAudioIcon className={className} />;
  }
};
