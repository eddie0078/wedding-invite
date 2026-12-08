import { useRef, useState } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Crosshair,
  Crown,
  Film,
  GripVertical,
  ImagePlus,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { PRO_GATING } from '@wedding/shared';
import type {
  ManageInvitation,
  MotionPreset,
  Slide,
  UpdateInvitationInput,
} from '@wedding/shared';
import { ApiError, api, PartialSlideUploadError } from '../../lib/api';

const IMAGE_EXTENSION_RE = /\.(jpe?g|png|webp|heic|heif|gif|avif)$/i;

function isSupportedImageFile(file: File): boolean {
  return file.type.startsWith('image/') || IMAGE_EXTENSION_RE.test(file.name);
}

interface StepPhotoReelProps {
  invitation: ManageInvitation;
  editToken: string;
  isPro: boolean;
  onRequireUpgrade: (reason: string) => void;
  onPatch: (patch: UpdateInvitationInput) => void;
  onSlidesChange: (slides: Slide[], persistReorder?: boolean) => void;
}

const PACING_OPTIONS = [
  { label: 'Fast', desc: '3.5s / photo', ms: 3500 },
  { label: 'Cinematic', desc: '5.5s / photo', ms: 5500 },
  { label: 'Slow', desc: '7.0s / photo', ms: 7000 },
];

const MOTION_OPTIONS: { value: MotionPreset; label: string }[] = [
  { value: 'auto', label: 'Auto (Alternating)' },
  { value: 'zoom-in', label: 'Slow Zoom In' },
  { value: 'zoom-out', label: 'Slow Zoom Out' },
  { value: 'pan-left', label: 'Drift Pan Left' },
  { value: 'pan-right', label: 'Drift Pan Right' },
];

interface SortableSlideRowProps {
  slide: Slide;
  index: number;
  deleting: boolean;
  onUpdateSlide: (id: string, patch: Partial<Slide>) => void;
  onDeleteSlide: (id: string) => void;
}

function SortableSlideRow({
  slide,
  index,
  deleting,
  onUpdateSlide,
  onDeleteSlide,
}: SortableSlideRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: slide.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 30 : undefined,
  };

  const handleFocalClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    onUpdateSlide(slide.id, {
      focalX: Number(x.toFixed(3)),
      focalY: Number(y.toFixed(3)),
    });
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`rounded-2xl border bg-white p-4 transition-shadow ${
        isDragging
          ? 'border-[#C5A059] shadow-[0_18px_40px_-14px_rgba(44,36,32,0.28)]'
          : 'border-[#C5A059]/25 shadow-[0_4px_18px_-14px_rgba(44,36,32,0.18)]'
      }`}
    >
      <div className="flex flex-col sm:flex-row gap-4">
        {/* Drag Handle + Interactive Focal-Point Thumbnail */}
        <div className="flex items-start gap-2.5 shrink-0">
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Reorder slide ${index + 1}`}
            className="mt-1 flex h-8 w-7 items-center justify-center rounded-lg border border-[#2C2420]/10 bg-[#FAF7F2] text-[#6E625B] hover:border-[#C5A059] hover:text-[#2C2420] cursor-grab active:cursor-grabbing"
          >
            <GripVertical className="w-4 h-4" />
          </button>

          <div className="space-y-1.5">
            <div
              onClick={handleFocalClick}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onUpdateSlide(slide.id, { focalX: 0.5, focalY: 0.5 });
                }
              }}
              title="Click anywhere on the photo to set the focal point"
              className="group relative w-36 h-28 sm:w-40 sm:h-28 overflow-hidden rounded-xl border border-[#C5A059]/35 bg-[#2C2420]/5 cursor-crosshair select-none"
            >
              <img
                src={slide.imageThumbUrl || slide.imageFullUrl}
                alt={slide.caption || `Slide ${index + 1}`}
                draggable={false}
                className="w-full h-full object-cover"
                style={{
                  objectPosition: `${Math.round(slide.focalX * 100)}% ${Math.round(
                    slide.focalY * 100,
                  )}%`,
                }}
              />
              {/* Slide Index Badge */}
              <span className="absolute top-1.5 left-1.5 rounded-full bg-[#2C2420]/75 px-2 py-0.5 text-[10px] font-medium text-[#FAF7F2] backdrop-blur-xs">
                #{index + 1}
              </span>

              {/* Gold Focal-Point Crosshair */}
              <div
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-150"
                style={{
                  left: `${slide.focalX * 100}%`,
                  top: `${slide.focalY * 100}%`,
                }}
              >
                <div className="relative flex h-6 w-6 items-center justify-center">
                  <span className="absolute inset-0 rounded-full border-2 border-[#C5A059] bg-[#C5A059]/20 shadow-[0_0_0_2px_rgba(0,0,0,0.45)]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-[#FAF7F2] shadow-xs" />
                </div>
              </div>

              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent px-2 py-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <p className="flex items-center gap-1 text-[10px] text-white">
                  <Crosshair className="w-3 h-3 text-[#C5A059]" />
                  <span>Tap to set focal point</span>
                </p>
              </div>
            </div>
            <p className="text-[10px] text-[#6E625B] flex items-center gap-1">
              <Crosshair className="w-3 h-3 text-[#C5A059]" />
              <span>
                Focus: {Math.round(slide.focalX * 100)}%, {Math.round(slide.focalY * 100)}%
              </span>
            </p>
          </div>
        </div>

        {/* Slide Metadata Controls */}
        <div className="flex-1 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1">
              <label className="block text-[11px] font-medium text-[#6E625B] mb-1">
                Story Caption
              </label>
              <input
                type="text"
                value={slide.caption}
                onChange={(e) => onUpdateSlide(slide.id, { caption: e.target.value })}
                placeholder="Where our golden hour began..."
                maxLength={200}
                className="w-full rounded-lg border border-[#2C2420]/15 bg-[#FAF7F2]/60 px-3 py-1.5 text-sm text-[#2C2420] placeholder:text-[#6E625B]/50 focus:border-[#C5A059] focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => onDeleteSlide(slide.id)}
              disabled={deleting}
              aria-label={`Delete slide ${index + 1}`}
              className="mt-5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-[#6E625B] hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-40 transition-colors cursor-pointer"
            >
              {deleting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#6E625B] mb-1">
                Date / Location Stamp
              </label>
              <input
                type="text"
                value={slide.dateLabel}
                onChange={(e) => onUpdateSlide(slide.id, { dateLabel: e.target.value })}
                placeholder="Lake Como • Autumn 2025"
                maxLength={60}
                className="w-full rounded-lg border border-[#2C2420]/15 bg-[#FAF7F2]/60 px-3 py-1.5 text-xs text-[#2C2420] placeholder:text-[#6E625B]/50 focus:border-[#C5A059] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6E625B] mb-1">
                Ken Burns Motion
              </label>
              <select
                value={slide.motionPreset}
                onChange={(e) =>
                  onUpdateSlide(slide.id, { motionPreset: e.target.value as MotionPreset })
                }
                className="w-full rounded-lg border border-[#2C2420]/15 bg-[#FAF7F2]/60 px-2.5 py-1.5 text-xs text-[#2C2420] focus:border-[#C5A059] focus:bg-white focus:outline-none"
              >
                {MOTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function StepPhotoReel({
  invitation,
  editToken,
  isPro,
  onRequireUpgrade,
  onPatch,
  onSlidesChange,
}: StepPhotoReelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const reachedFreeLimit = !isPro && invitation.slides.length >= PRO_GATING.FREE_MAX_SLIDES;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter(isSupportedImageFile);
    if (files.length === 0) {
      setUploadError('Please choose JPG, PNG, WebP, HEIC, GIF, or AVIF image files.');
      return;
    }

    if (!isPro && invitation.slides.length + files.length > PRO_GATING.FREE_MAX_SLIDES) {
      onRequireUpgrade(
        `Free drafts include ${PRO_GATING.FREE_MAX_SLIDES} photos — Upgrade for up to ${PRO_GATING.PRO_MAX_SLIDES} photos`,
      );
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    setUploading(true);
    setUploadError(null);
    try {
      const res = await api.uploadSlides(invitation.slug, editToken, files);
      onSlidesChange(res.slides, false);
    } catch (err) {
      if (err instanceof PartialSlideUploadError && err.slides.length > 0) {
        onSlidesChange(err.slides, false);
      }
      const isPaywallError =
        (err instanceof ApiError && (err.status === 402 || err.code === 'SUBSCRIPTION_REQUIRED')) ||
        (err instanceof PartialSlideUploadError &&
          err.lastError instanceof ApiError &&
          (err.lastError.status === 402 || err.lastError.code === 'SUBSCRIPTION_REQUIRED'));

      if (isPaywallError) {
        onRequireUpgrade(
          `Free drafts include ${PRO_GATING.FREE_MAX_SLIDES} photos — Upgrade for up to ${PRO_GATING.PRO_MAX_SLIDES} photos`,
        );
      } else {
        setUploadError(err instanceof Error ? err.message : 'Failed to upload photos.');
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files?.length) {
      void handleFiles(e.dataTransfer.files);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = invitation.slides.findIndex((s) => s.id === active.id);
    const newIndex = invitation.slides.findIndex((s) => s.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(invitation.slides, oldIndex, newIndex).map((slide, idx) => ({
      ...slide,
      sortOrder: idx,
    }));
    onSlidesChange(reordered, true);
  };

  const handleUpdateSlide = (id: string, patch: Partial<Slide>) => {
    const next = invitation.slides.map((s) => (s.id === id ? { ...s, ...patch } : s));
    onSlidesChange(next, true);
  };

  const handleDeleteSlide = async (id: string) => {
    setDeletingId(id);
    setUploadError(null);
    try {
      const res = await api.deleteSlide(invitation.slug, editToken, id);
      onSlidesChange(res.slides, false);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not delete slide.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#C5A059]">
          Chapter III
        </p>
        <h2
          className="mt-1 text-3xl font-medium text-[#2C2420]"
          style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
        >
          Pre-Wedding Photo Reel
        </h2>
        <p className="mt-1.5 text-sm text-[#6E625B]">
          Upload 5–15 favorite portraits. Drag to sequence your filmstrip and tap any thumbnail to
          anchor the focal point so faces are never cropped.
        </p>
      </div>

      {reachedFreeLimit && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#C5A059]/45 bg-[#FDF9F0] px-4 py-3">
          <div className="flex items-center gap-2.5 text-xs text-[#2C2420]">
            <Crown className="w-4 h-4 text-[#C5A059] shrink-0" />
            <span>
              Free drafts include {PRO_GATING.FREE_MAX_SLIDES} photos — Upgrade for up to{' '}
              {PRO_GATING.PRO_MAX_SLIDES} photos
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              onRequireUpgrade(
                `Free drafts include ${PRO_GATING.FREE_MAX_SLIDES} photos — Upgrade for up to ${PRO_GATING.PRO_MAX_SLIDES} photos`,
              )
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#2C2420] px-4 py-1.5 text-xs font-medium text-[#FAF7F2] hover:bg-[#3f342f] transition-colors cursor-pointer shrink-0"
          >
            <Sparkles className="w-3 h-3 text-[#C5A059]" />
            <span>Upgrade</span>
          </button>
        </div>
      )}

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        className={`relative rounded-2xl border-2 border-dashed p-7 text-center transition-all ${
          isDragOver
            ? 'border-[#C5A059] bg-[#C5A059]/10'
            : 'border-[#C5A059]/40 bg-white hover:border-[#C5A059]/75'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/gif,image/avif,.jpg,.jpeg,.png,.webp,.heic,.heif,.gif,.avif"
          onChange={(e) => {
            if (e.target.files?.length) {
              void handleFiles(e.target.files);
            }
          }}
          className="hidden"
        />

        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FAF7F2] border border-[#C5A059]/35 text-[#C5A059]">
          {uploading ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <ImagePlus className="w-5 h-5" />
          )}
        </div>

        <h3
          className="mt-3 text-xl font-medium text-[#2C2420]"
          style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
        >
          {uploading ? 'Optimizing & Developing Your Photos...' : 'Drop Pre-Wedding Photos Here'}
        </h3>
        <p className="mt-1 text-xs text-[#6E625B]">
          JPG, PNG, or WebP • Up to {isPro ? PRO_GATING.PRO_MAX_SLIDES : PRO_GATING.FREE_MAX_SLIDES}{' '}
          photos {isPro ? 'recommended' : 'on Free Draft'} • Auto-optimized for cinema playback
        </p>

        <button
          type="button"
          disabled={uploading}
          onClick={() => {
            if (reachedFreeLimit) {
              onRequireUpgrade(
                `Free drafts include ${PRO_GATING.FREE_MAX_SLIDES} photos — Upgrade for up to ${PRO_GATING.PRO_MAX_SLIDES} photos`,
              );
              return;
            }
            fileInputRef.current?.click();
          }}
          className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#2C2420] px-5 py-2.5 text-xs font-medium tracking-wide text-[#FAF7F2] hover:bg-[#3f342f] disabled:opacity-50 transition-colors cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5 text-[#C5A059]" />
          <span>{uploading ? 'Uploading...' : 'Select Photos'}</span>
        </button>

        {uploadError && (
          <p className="mt-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 inline-block">
            {uploadError}
          </p>
        )}
      </div>

      {/* Pacing Selector */}
      <div className="rounded-2xl border border-[#C5A059]/25 bg-white p-5 shadow-[0_6px_24px_-16px_rgba(44,36,32,0.16)]">
        <div className="flex items-center gap-2 text-sm font-medium text-[#2C2420] mb-3">
          <Film className="w-4 h-4 text-[#C5A059]" />
          <span>Montage Pacing</span>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {PACING_OPTIONS.map((opt) => {
            const active = invitation.slideDurationMs === opt.ms;
            return (
              <button
                key={opt.ms}
                type="button"
                onClick={() => onPatch({ slideDurationMs: opt.ms })}
                className={`rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-[#C5A059] bg-[#FAF7F2] shadow-xs ring-1 ring-[#C5A059]/40'
                    : 'border-[#2C2420]/12 bg-white hover:border-[#C5A059]/50'
                }`}
              >
                <div className="text-xs font-semibold text-[#2C2420]">{opt.label}</div>
                <div className="text-[11px] text-[#6E625B] mt-0.5">{opt.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sortable Filmstrip */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-medium text-[#2C2420]">
            <Sparkles className="w-4 h-4 text-[#C5A059]" />
            <span>
              Filmstrip Order ({invitation.slides.length}{' '}
              {invitation.slides.length === 1 ? 'Photo' : 'Photos'})
            </span>
          </div>
          {invitation.slides.length > 1 && (
            <span className="text-xs text-[#6E625B]">Drag handles to reorder</span>
          )}
        </div>

        {invitation.slides.length === 0 ? (
          <div className="rounded-2xl border border-[#C5A059]/20 bg-white/70 p-8 text-center">
            <p className="text-sm text-[#6E625B]">
              Your filmstrip is empty. Upload photos above to craft your pre-wedding montage.
            </p>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={invitation.slides.map((s) => s.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-3">
                {invitation.slides.map((slide, idx) => (
                  <SortableSlideRow
                    key={slide.id}
                    slide={slide}
                    index={idx}
                    deleting={deletingId === slide.id}
                    onUpdateSlide={handleUpdateSlide}
                    onDeleteSlide={handleDeleteSlide}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>
    </div>
  );
}
