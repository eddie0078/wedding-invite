import { useState } from 'react';
import {
  ExternalLink,
  Film,
  Monitor,
  Music,
  RotateCcw,
  Smartphone,
  Sparkles,
  VolumeX,
} from 'lucide-react';
import { getAudioPreset, getTheme } from '@wedding/shared';
import type { PublicInvitation } from '@wedding/shared';
import { WeddingMoviePlayer } from '../player';

export interface StudioPreviewFrameProps {
  invitation: PublicInvitation;
  aspect: 'mobile' | 'desktop';
  onAspectChange: (a: 'mobile' | 'desktop') => void;
  onFlushBeforeOpen?: () => Promise<void> | void;
}

export default function StudioPreviewFrame({
  invitation,
  aspect,
  onAspectChange,
  onFlushBeforeOpen,
}: StudioPreviewFrameProps) {
  const [resetCount, setResetCount] = useState(0);
  const theme = getTheme(invitation.themeId);
  const slides = invitation.slides;

  const audioPreset =
    invitation.audioMode === 'preset' ? getAudioPreset(invitation.audioPresetId) : null;
  const audioLabel =
    invitation.audioMode === 'none'
      ? 'Silent'
      : invitation.audioMode === 'custom'
        ? invitation.audioOriginalName || 'Custom Soundtrack'
        : audioPreset?.title || 'Piano Reverie';

  const previewUrl = `/invite/${encodeURIComponent(invitation.slug)}`;

  return (
    <div className="flex flex-col h-full">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#C5A059]/25">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-2 w-2 rounded-full bg-[#C5A059] animate-pulse" />
          <span className="text-xs font-medium tracking-[0.16em] uppercase text-[#6E625B]">
            Live Cinema Preview
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Aspect Ratio Toggle */}
          <div
            className="inline-flex items-center rounded-full bg-[#F1ECE2] p-0.5 border border-[#C5A059]/25"
            role="group"
            aria-label="Preview aspect ratio"
          >
            <button
              type="button"
              onClick={() => onAspectChange('mobile')}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                aspect === 'mobile'
                  ? 'bg-[#2C2420] text-[#FAF7F2] shadow-xs'
                  : 'text-[#6E625B] hover:text-[#2C2420]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>9:16</span>
            </button>
            <button
              type="button"
              onClick={() => onAspectChange('desktop')}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                aspect === 'desktop'
                  ? 'bg-[#2C2420] text-[#FAF7F2] shadow-xs'
                  : 'text-[#6E625B] hover:text-[#2C2420]'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>16:9</span>
            </button>
          </div>

          {/* Reset Preview to Act 0 */}
          <button
            type="button"
            onClick={() => setResetCount((c) => c + 1)}
            title="Reset preview to opening seal"
            className="inline-flex items-center gap-1 rounded-full border border-[#2C2420]/15 bg-white px-2.5 py-1.5 text-xs font-medium text-[#6E625B] hover:border-[#C5A059] hover:text-[#2C2420] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Reset</span>
          </button>

          <a
            href={previewUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={async (e) => {
              if (!onFlushBeforeOpen) return;
              e.preventDefault();
              const win = window.open('', '_blank');
              await onFlushBeforeOpen();
              if (win) {
                win.opener = null;
                win.location.href = previewUrl;
              } else {
                window.open(previewUrl, '_blank', 'noopener,noreferrer');
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#C5A059]/45 bg-white px-3 py-1.5 text-xs font-medium text-[#2C2420] hover:border-[#C5A059] hover:bg-[#FAF7F2] transition-colors"
          >
            <span>Open Full Movie</span>
            <ExternalLink className="w-3.5 h-3.5 text-[#C5A059]" />
          </a>
        </div>
      </div>

      {/* Stage Area */}
      <div className="flex-1 flex flex-col items-center justify-center py-5 min-h-[440px]">
        <div
          className={`relative overflow-hidden transition-all duration-500 shadow-[0_24px_60px_-20px_rgba(44,36,32,0.34)] ${
            aspect === 'mobile'
              ? 'w-[290px] aspect-[9/16] rounded-[34px] border-[6px] border-[#2C2420]'
              : 'w-full aspect-[16/9] rounded-2xl border border-[#C5A059]/40'
          }`}
          style={{ backgroundColor: theme.palette.bg }}
        >
          <WeddingMoviePlayer
            key={`${invitation.id}-${resetCount}`}
            invitation={invitation}
            previewMode
          />
        </div>

        {/* Theme & Status Footer */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs text-[#6E625B]">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 border border-[#C5A059]/25">
            <Sparkles className="w-3.5 h-3.5 text-[#C5A059]" />
            <span>{theme.name}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 border border-[#C5A059]/25">
            <Film className="w-3.5 h-3.5 text-[#C5A059]" />
            <span>
              {slides.length} {slides.length === 1 ? 'photo' : 'photos'} •{' '}
              {((invitation.slideDurationMs || 5500) / 1000).toFixed(1)}s
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 border border-[#C5A059]/25 max-w-[170px] truncate">
            {invitation.audioMode === 'none' ? (
              <VolumeX className="w-3.5 h-3.5 text-[#6E625B] shrink-0" />
            ) : (
              <Music className="w-3.5 h-3.5 text-[#C5A059] shrink-0" />
            )}
            <span className="truncate">{audioLabel}</span>
          </span>
        </div>
      </div>
    </div>
  );
}
