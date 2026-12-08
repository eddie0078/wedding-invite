import { useEffect, useRef, useState } from 'react';
import {
  Crown,
  Loader2,
  Music,
  Pause,
  Play,
  Scissors,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AUDIO_PRESETS } from '@wedding/shared';
import type {
  AudioMode,
  AudioPresetId,
  ManageInvitation,
  UpdateInvitationInput,
} from '@wedding/shared';
import { ApiError, api } from '../../lib/api';

interface StepSoundtrackProps {
  invitation: ManageInvitation;
  editToken: string;
  isPro: boolean;
  onRequireUpgrade: (reason: string) => void;
  onPatch: (patch: UpdateInvitationInput) => void;
  onAudioUploaded: (data: {
    audioMode: AudioMode;
    audioUrl: string | null;
    audioOriginalName: string | null;
    audioStartSec: number;
  }) => void;
}

function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export default function StepSoundtrack({
  invitation,
  editToken,
  isPro,
  onRequireUpgrade,
  onPatch,
  onAudioUploaded,
}: StepSoundtrackProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const loadedUrlRef = useRef<string | null>(null);
  const metadataListenerRef = useRef<(() => void) | null>(null);
  const [playingUrl, setPlayingUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearMetadataListener = () => {
    const el = audioRef.current;
    if (el && metadataListenerRef.current) {
      el.removeEventListener('loadedmetadata', metadataListenerRef.current);
      metadataListenerRef.current = null;
    }
  };

  useEffect(() => {
    const el = audioRef.current;
    if (el) {
      el.volume = Math.min(1, Math.max(0, invitation.audioVolume));
    }
  }, [invitation.audioVolume]);

  useEffect(() => {
    return () => {
      clearMetadataListener();
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  const stopPreview = () => {
    clearMetadataListener();
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setPlayingUrl(null);
  };

  const togglePlay = (url: string, startSec = 0, forceSeek = false) => {
    const el = audioRef.current;
    if (!el) return;

    if (!forceSeek && playingUrl === url && !el.paused) {
      el.pause();
      setPlayingUrl(null);
      return;
    }

    const safeStart = Math.max(0, startSec);
    const seekToStart = () => {
      try {
        const dur = el.duration;
        if (Number.isFinite(dur) && dur > 1) {
          el.currentTime = Math.min(safeStart, Math.max(0, dur - 0.5));
        } else {
          el.currentTime = safeStart;
        }
      } catch {
        // Ignore seek errors on unbuffered streams
      }
    };

    const isSameUrl = loadedUrlRef.current === url;
    if (!isSameUrl) {
      clearMetadataListener();
      loadedUrlRef.current = url;
      el.src = url;
      el.load();
    }

    el.volume = Math.min(1, Math.max(0, invitation.audioVolume));

    if (safeStart > 0 || (isSameUrl && forceSeek)) {
      if (isSameUrl && el.readyState >= 1) {
        seekToStart();
      } else {
        clearMetadataListener();
        const onLoaded = () => {
          seekToStart();
          clearMetadataListener();
        };
        metadataListenerRef.current = onLoaded;
        el.addEventListener('loadedmetadata', onLoaded);
      }
    }

    el.play()
      .then(() => setPlayingUrl(url))
      .catch(() => setPlayingUrl(null));
  };

  const handleModeChange = (mode: AudioMode) => {
    stopPreview();
    if (mode === 'preset') {
      onPatch({
        audioMode: 'preset',
        audioPresetId: invitation.audioPresetId || 'piano-reverie',
      });
    } else if (mode === 'none') {
      onPatch({ audioMode: 'none' });
    } else {
      onPatch({ audioMode: 'custom' });
    }
  };

  const handlePresetSelect = (presetId: AudioPresetId) => {
    onPatch({
      audioMode: 'preset',
      audioPresetId: presetId,
    });
  };

  const handleAudioFile = async (file: File) => {
    if (!isPro) {
      onRequireUpgrade('Upgrade to Pro to upload your own MP3/WAV soundtrack');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setUploading(true);
    setError(null);
    stopPreview();
    try {
      const res = await api.uploadAudio(invitation.slug, editToken, file);
      onAudioUploaded({
        audioMode: res.audioMode,
        audioUrl: res.audioUrl,
        audioOriginalName: res.audioOriginalName,
        audioStartSec: res.audioStartSec,
      });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 402 || err.code === 'SUBSCRIPTION_REQUIRED')) {
        onRequireUpgrade('Upgrade to Pro to upload your own MP3/WAV soundtrack');
        return;
      }

      const isPayloadTooLarge =
        (err instanceof ApiError && err.status === 413) ||
        (err instanceof Error && /413|payload too large|entity too large/i.test(err.message));

      if (isPayloadTooLarge) {
        setError(
          'This audio file is too large for Vercel Hobby’s 4.5 MB upload limit. Please try an MP3 under 4 MB, or choose one of the 4 built-in romantic tracks.',
        );
      } else {
        setError(err instanceof Error ? err.message : 'Failed to upload soundtrack.');
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteAudio = async () => {
    setRemoving(true);
    setError(null);
    stopPreview();
    try {
      const res = await api.deleteAudio(invitation.slug, editToken);
      onAudioUploaded({
        audioMode: res.audioMode,
        audioUrl: null,
        audioOriginalName: null,
        audioStartSec: 0,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove audio.');
    } finally {
      setRemoving(false);
    }
  };

  const activePreset = AUDIO_PRESETS.find((p) => p.id === invitation.audioPresetId);
  const hasCustomAudio = Boolean(invitation.audioUrl && !invitation.audioUrl.startsWith('/audio/'));
  const maxStartSec = invitation.audioMode === 'preset' ? (activePreset?.durationSec ?? 20) - 2 : 180;
  const activePreviewUrl =
    invitation.audioMode === 'preset'
      ? activePreset?.url ?? null
      : invitation.audioMode === 'custom'
        ? hasCustomAudio
          ? invitation.audioUrl
          : null
        : null;

  return (
    <div className="space-y-8">
      <audio ref={audioRef} onEnded={() => setPlayingUrl(null)} className="hidden" />

      <div>
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#C5A059]">
          Chapter IV
        </p>
        <h2
          className="mt-1 text-3xl font-medium text-[#2C2420]"
          style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
        >
          Soundtrack
        </h2>
        <p className="mt-1.5 text-sm text-[#6E625B]">
          Score your wedding film with a curated romantic composition or upload your own song and
          cue it straight to the chorus.
        </p>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-3 gap-2.5 rounded-2xl border border-[#C5A059]/25 bg-white p-2 shadow-[0_6px_24px_-16px_rgba(44,36,32,0.16)]">
        {(
          [
            { id: 'preset', label: 'Built-in Tracks', icon: Music },
            { id: 'custom', label: 'Custom Upload', icon: Upload },
            { id: 'none', label: 'Silent', icon: VolumeX },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = invitation.audioMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleModeChange(tab.id)}
              className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium transition-all cursor-pointer ${
                active
                  ? 'bg-[#2C2420] text-[#FAF7F2] shadow-xs'
                  : 'text-[#6E625B] hover:bg-[#FAF7F2] hover:text-[#2C2420]'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#C5A059]' : ''}`} />
              <span>{tab.label}</span>
              {tab.id === 'custom' && !isPro && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#C5A059]/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#C5A059]">
                  <Crown className="w-2.5 h-2.5" />
                  Pro
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Built-in Tracks */}
      {invitation.audioMode === 'preset' && (
        <div className="space-y-3">
          {AUDIO_PRESETS.map((preset) => {
            const selected = invitation.audioPresetId === preset.id;
            const isPlaying = playingUrl === preset.url;
            return (
              <div
                key={preset.id}
                onClick={() => handlePresetSelect(preset.id)}
                className={`flex items-center justify-between gap-4 rounded-2xl border p-4 transition-all cursor-pointer ${
                  selected
                    ? 'border-[#C5A059] bg-white shadow-[0_10px_28px_-18px_rgba(197,160,89,0.55)] ring-1 ring-[#C5A059]/35'
                    : 'border-[#2C2420]/12 bg-white/80 hover:border-[#C5A059]/50'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePresetSelect(preset.id);
                      togglePlay(preset.url, selected ? invitation.audioStartSec : 0);
                    }}
                    aria-label={isPlaying ? `Pause ${preset.title}` : `Play ${preset.title}`}
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                      isPlaying
                        ? 'border-[#C5A059] bg-[#C5A059] text-white'
                        : 'border-[#C5A059]/45 bg-[#FAF7F2] text-[#2C2420] hover:bg-[#C5A059]/15'
                    }`}
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4" />
                    ) : (
                      <Play className="w-4 h-4 ml-0.5" />
                    )}
                  </button>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-[#2C2420] truncate">
                        {preset.title}
                      </span>
                      <span className="rounded-full bg-[#FAF7F2] border border-[#C5A059]/30 px-2 py-0.5 text-[10px] font-medium text-[#6E625B]">
                        {preset.mood}
                      </span>
                    </div>
                    <p className="text-xs text-[#6E625B] truncate mt-0.5">{preset.subtitle}</p>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <span className="text-[11px] font-mono text-[#6E625B]">
                    {formatSeconds(preset.durationSec)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Custom Upload */}
      {invitation.audioMode === 'custom' && (
        <div className="rounded-2xl border border-[#C5A059]/25 bg-white p-6 space-y-4 shadow-[0_6px_24px_-16px_rgba(44,36,32,0.16)]">
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/mpeg,audio/mp4,audio/wav,audio/x-m4a,audio/ogg,.mp3,.m4a,.wav,.ogg"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleAudioFile(file);
            }}
            className="hidden"
          />

          {hasCustomAudio ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-[#C5A059]/35 bg-[#FAF7F2]/80 p-4">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() =>
                    togglePlay(invitation.audioUrl as string, invitation.audioStartSec)
                  }
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#2C2420] text-[#FAF7F2] hover:bg-[#3f342f] transition-colors cursor-pointer"
                >
                  {playingUrl === invitation.audioUrl ? (
                    <Pause className="w-4 h-4 text-[#C5A059]" />
                  ) : (
                    <Play className="w-4 h-4 ml-0.5 text-[#C5A059]" />
                  )}
                </button>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#2C2420] truncate">
                    {invitation.audioOriginalName || 'Custom Wedding Song'}
                  </p>
                  <p className="text-xs text-[#6E625B]">Ready for seamless loop &amp; fade-in</p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => {
                    if (!isPro) {
                      onRequireUpgrade('Upgrade to Pro to upload your own MP3/WAV soundtrack');
                      return;
                    }
                    fileInputRef.current?.click();
                  }}
                  className="rounded-full border border-[#2C2420]/15 bg-white px-3 py-1.5 text-xs font-medium text-[#2C2420] hover:border-[#C5A059] transition-colors cursor-pointer"
                >
                  Replace
                </button>
                <button
                  type="button"
                  disabled={removing}
                  onClick={() => void handleDeleteAudio()}
                  className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {removing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>Remove</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border-2 border-dashed border-[#C5A059]/40 bg-[#FAF7F2]/50 p-7 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-white border border-[#C5A059]/35 text-[#C5A059]">
                {uploading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Music className="w-5 h-5" />
                )}
              </div>
              <div className="mt-3 flex items-center justify-center gap-2">
                <h3
                  className="text-xl font-medium text-[#2C2420]"
                  style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                >
                  {uploading ? 'Uploading Soundtrack...' : 'Upload Your Song'}
                </h3>
                {!isPro && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#C5A059]/40 bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#C5A059]">
                    <Crown className="w-2.5 h-2.5" />
                    Pro
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-[#6E625B]">
                MP3, M4A, WAV, or OGG • Under 4 MB recommended on Vercel Hobby (max 12 MB
                self-hosted) • Auto fade-in when guests open your seal
              </p>
              <button
                type="button"
                disabled={uploading}
                onClick={() => {
                  if (!isPro) {
                    onRequireUpgrade('Upgrade to Pro to upload your own MP3/WAV soundtrack');
                    return;
                  }
                  fileInputRef.current?.click();
                }}
                className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#2C2420] px-5 py-2.5 text-xs font-medium text-[#FAF7F2] hover:bg-[#3f342f] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#C5A059]" />
                <span>{isPro ? 'Choose Audio File' : 'Unlock Custom Song Upload'}</span>
              </button>
            </div>
          )}

          {error && (
            <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
        </div>
      )}

      {/* Silent Note */}
      {invitation.audioMode === 'none' && (
        <div className="rounded-2xl border border-[#C5A059]/25 bg-white p-6 text-center">
          <VolumeX className="w-6 h-6 text-[#6E625B] mx-auto" />
          <p className="mt-2 text-sm text-[#2C2420] font-medium">Silent Cinema Mode</p>
          <p className="mt-1 text-xs text-[#6E625B]">
            Your invitation movie will open gracefully without background music.
          </p>
        </div>
      )}

      {/* Trim & Volume Controls */}
      {invitation.audioMode !== 'none' && (
        <div className="rounded-2xl border border-[#C5A059]/25 bg-white p-5 sm:p-6 shadow-[0_6px_24px_-16px_rgba(44,36,32,0.16)] space-y-5">
          {/* Start-Time Trim */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-[#6E625B]">
                <Scissors className="w-3.5 h-3.5 text-[#C5A059]" />
                <span>Start-Time Cue (Jump to Chorus)</span>
              </label>
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-[#FAF7F2] border border-[#C5A059]/30 px-2 py-0.5 text-xs font-mono text-[#2C2420]">
                  {formatSeconds(invitation.audioStartSec)}
                </span>
                {activePreviewUrl && (
                  <button
                    type="button"
                    onClick={() => togglePlay(activePreviewUrl, invitation.audioStartSec, true)}
                    className="text-[11px] font-medium text-[#C5A059] hover:text-[#2C2420] underline underline-offset-2 cursor-pointer"
                  >
                    Test cue
                  </button>
                )}
              </div>
            </div>

            <input
              type="range"
              min={0}
              max={Math.max(10, maxStartSec)}
              step={1}
              value={Math.min(invitation.audioStartSec, Math.max(10, maxStartSec))}
              onChange={(e) => onPatch({ audioStartSec: Number(e.target.value) })}
              className="w-full accent-[#C5A059] cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-[#6E625B] mt-1">
              <span>0:00</span>
              <span>{formatSeconds(Math.max(10, maxStartSec))}</span>
            </div>
          </div>

          {/* Volume */}
          <div className="pt-4 border-t border-[#C5A059]/15">
            <div className="flex items-center justify-between mb-2">
              <label className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-[#6E625B]">
                <Volume2 className="w-3.5 h-3.5 text-[#C5A059]" />
                <span>Playback Volume</span>
              </label>
              <span className="rounded-md bg-[#FAF7F2] border border-[#C5A059]/30 px-2 py-0.5 text-xs font-mono text-[#2C2420]">
                {Math.round(invitation.audioVolume * 100)}%
              </span>
            </div>

            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={invitation.audioVolume}
              onChange={(e) => onPatch({ audioVolume: Number(e.target.value) })}
              className="w-full accent-[#C5A059] cursor-pointer"
            />
          </div>
        </div>
      )}
    </div>
  );
}
