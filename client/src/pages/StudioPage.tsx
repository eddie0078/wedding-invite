import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Cloud,
  Crown,
  Eye,
  Heart,
  Image,
  KeyRound,
  Loader2,
  MapPin,
  Music,
  Palette,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AudioMode,
  BillingStatusResponse,
  ManageInvitation,
  Slide,
  UpdateInvitationInput,
} from '@wedding/shared';
import { api, ApiError } from '../lib/api';
import StudioPreviewFrame from '../components/studio/StudioPreviewFrame';
import PaywallModal from '../components/studio/PaywallModal';
import StepCoupleStory from '../components/studio/StepCoupleStory';
import StepEventsVenue from '../components/studio/StepEventsVenue';
import StepPhotoReel from '../components/studio/StepPhotoReel';
import StepSoundtrack from '../components/studio/StepSoundtrack';
import StepThemeMotion from '../components/studio/StepThemeMotion';
import StepPublishShare from '../components/studio/StepPublishShare';
import {
  getRecentStudios,
  parseStudioEditLink,
  saveRecentStudio,
} from '../components/studio/studioStorage';

const WIZARD_STEPS = [
  { id: 0, label: 'Couple & Story', shortLabel: 'Couple', icon: Heart },
  { id: 1, label: 'Events & Venue', shortLabel: 'Events', icon: MapPin },
  { id: 2, label: 'Photo Reel', shortLabel: 'Photos', icon: Image },
  { id: 3, label: 'Soundtrack', shortLabel: 'Audio', icon: Music },
  { id: 4, label: 'Theme & Motion', shortLabel: 'Theme', icon: Palette },
  { id: 5, label: 'Publish & RSVPs', shortLabel: 'Publish', icon: Send },
] as const;

type SaveState = 'saved' | 'dirty' | 'saving' | 'error';

export default function StudioPage() {
  const { slug: paramSlug } = useParams<{ slug: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const isCreateRoute = location.pathname === '/create' || !paramSlug;
  const tokenFromUrl = searchParams.get('token')?.trim() ?? '';

  // Fall back to saved token in localStorage if user navigated to /studio/:slug without ?token=
  const savedMatch = paramSlug
    ? getRecentStudios().find((item) => item.slug === paramSlug)
    : undefined;
  const editToken = tokenFromUrl || savedMatch?.editToken || '';

  const [invitation, setInvitation] = useState<ManageInvitation | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const [tokenInput, setTokenInput] = useState('');

  const [activeStep, setActiveStep] = useState(0);
  const [previewAspect, setPreviewAspect] = useState<'mobile' | 'desktop'>('mobile');
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);

  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);

  const [billing, setBilling] = useState<BillingStatusResponse | null>(null);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [paywallReason, setPaywallReason] = useState<string | null>(null);
  const [proUnlockedBanner, setProUnlockedBanner] = useState(false);
  const [billingVerifyError, setBillingVerifyError] = useState<string | null>(null);

  const creatingRef = useRef(false);
  const verifiedRefRef = useRef<string | null>(null);
  const pendingPatchRef = useRef<UpdateInvitationInput>({});
  const patchTimerRef = useRef<number | null>(null);
  const slideTimerRef = useRef<number | null>(null);
  const latestSlidesRef = useRef<Slide[] | null>(null);
  const activeSlugRef = useRef<string>(paramSlug ?? '');
  const activeTokenRef = useRef<string>(editToken);

  activeSlugRef.current = invitation?.slug ?? paramSlug ?? '';
  activeTokenRef.current = editToken;

  const isPro = !billing?.billingEnabled || billing.isPro;

  const openPaywall = useCallback((reason?: string) => {
    setPaywallReason(reason ?? null);
    setPaywallOpen(true);
  }, []);

  // Initialize fresh draft on /create
  useEffect(() => {
    if (!isCreateRoute) {
      creatingRef.current = false;
      return;
    }
    if (creatingRef.current) return;
    creatingRef.current = true;

    setLoading(true);
    setLoadError(null);

    const nextYear = new Date();
    nextYear.setMonth(nextYear.getMonth() + 6);
    const defaultDate = nextYear.toISOString().slice(0, 10);

    api
      .createInvitation({
        partner1Name: 'Clara',
        partner2Name: 'Julian',
        hostLine: 'Together with their families',
        tagline: 'Two hearts, one timeless evening',
        weddingDate: defaultDate,
        weddingTime: '4:30 PM',
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York',
        venueName: 'The Conservatory Gardens',
        dressCode: 'Formal Attire',
        themeId: 'ivory-gold',
        schedule: [
          {
            id: 'evt-ceremony',
            title: 'Ceremony',
            time: '4:30 PM',
            venueName: 'Garden Pavilion',
          },
          {
            id: 'evt-reception',
            title: 'Dinner & Dancing',
            time: '6:30 PM',
            venueName: 'Grand Ballroom',
          },
        ],
      })
      .then((res) => {
        saveRecentStudio({
          slug: res.slug,
          editToken: res.editToken,
          partner1Name: res.invitation.partner1Name,
          partner2Name: res.invitation.partner2Name,
          updatedAt: new Date().toISOString(),
        });
        setInvitation(res.invitation);
        void api
          .getBillingStatus(res.slug, res.editToken)
          .then((b) => setBilling(b))
          .catch(() => {});
        setLoading(false);
        navigate(
          `/studio/${encodeURIComponent(res.slug)}?token=${encodeURIComponent(res.editToken)}`,
          { replace: true },
        );
      })
      .catch((err) => {
        creatingRef.current = false;
        setLoadError(err instanceof Error ? err.message : 'Unable to create a new draft.');
        setLoading(false);
      });
  }, [isCreateRoute, navigate]);

  // Load existing invitation and billing status on /studio/:slug
  const fetchManageInvitation = useCallback(async (slugToLoad: string, tokenToUse: string) => {
    if (!tokenToUse) {
      setAuthRequired(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    setAuthRequired(false);

    try {
      const [data, billingData] = await Promise.all([
        api.getManageInvitation(slugToLoad, tokenToUse),
        api.getBillingStatus(slugToLoad, tokenToUse).catch(() => null),
      ]);
      setInvitation(data);
      if (billingData) {
        setBilling(billingData);
      }
      saveRecentStudio({
        slug: data.slug,
        editToken: tokenToUse,
        partner1Name: data.partner1Name,
        partner2Name: data.partner2Name,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setAuthRequired(true);
      } else {
        setLoadError(err instanceof Error ? err.message : 'Could not load invitation.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isCreateRoute || !paramSlug) return;
    if (invitation && invitation.slug === paramSlug) {
      setLoading(false);
      return;
    }
    void fetchManageInvitation(paramSlug, editToken);
  }, [isCreateRoute, paramSlug, editToken, invitation, fetchManageInvitation]);

  // Verify Paystack payment on redirect return (?reference=... or ?trxref=...)
  useEffect(() => {
    const paymentRef =
      searchParams.get('reference')?.trim() || searchParams.get('trxref')?.trim() || '';
    const currentSlug = invitation?.slug ?? paramSlug ?? '';
    if (!paymentRef || !currentSlug || !editToken) return;
    if (verifiedRefRef.current === paymentRef) return;
    verifiedRefRef.current = paymentRef;

    setBillingVerifyError(null);
    api
      .verifyBillingPayment(currentSlug, editToken, paymentRef)
      .then((res) => {
        setBilling(res.billing);
        if (res.verified || res.billing.isPro) {
          setProUnlockedBanner(true);
          setPaywallOpen(false);
        }
      })
      .catch((err) => {
        setBillingVerifyError(
          err instanceof Error
            ? err.message
            : 'We could not verify your payment yet. Please refresh in a moment.',
        );
      })
      .finally(() => {
        const nextParams = new URLSearchParams(searchParams);
        nextParams.delete('reference');
        nextParams.delete('trxref');
        setSearchParams(nextParams, { replace: true });
      });
  }, [searchParams, setSearchParams, invitation?.slug, paramSlug, editToken]);

  // Flush pending edits on unmount so navigating away never drops debounced changes
  useEffect(() => {
    return () => {
      if (patchTimerRef.current) {
        window.clearTimeout(patchTimerRef.current);
        patchTimerRef.current = null;
      }
      if (slideTimerRef.current) {
        window.clearTimeout(slideTimerRef.current);
        slideTimerRef.current = null;
      }
      if (Object.keys(pendingPatchRef.current).length > 0) {
        const currentSlug = activeSlugRef.current;
        const currentToken = activeTokenRef.current;
        if (currentSlug && currentToken) {
          const payload = pendingPatchRef.current;
          pendingPatchRef.current = {};
          void api.updateInvitation(currentSlug, currentToken, payload).catch(() => {});
        }
      }
      if (latestSlidesRef.current && latestSlidesRef.current.length > 0) {
        const currentSlug = activeSlugRef.current;
        const currentToken = activeTokenRef.current;
        if (currentSlug && currentToken) {
          const slidesToPersist = latestSlidesRef.current;
          latestSlidesRef.current = null;
          void api
            .reorderSlides(currentSlug, currentToken, {
              slides: slidesToPersist.map((s, idx) => ({
                id: s.id,
                sortOrder: idx,
                focalX: s.focalX,
                focalY: s.focalY,
                caption: s.caption,
                dateLabel: s.dateLabel,
                motionPreset: s.motionPreset,
                durationMs: s.durationMs,
              })),
            })
            .catch(() => {});
        }
      }
    };
  }, []);

  // Flush pending metadata patch to server
  const flushPatch = useCallback(async () => {
    if (patchTimerRef.current) {
      window.clearTimeout(patchTimerRef.current);
      patchTimerRef.current = null;
    }
    const payload = pendingPatchRef.current;
    if (Object.keys(payload).length === 0) return;

    const currentSlug = activeSlugRef.current;
    const currentToken = activeTokenRef.current;
    if (!currentSlug || !currentToken) return;

    pendingPatchRef.current = {};
    setSaveState('saving');
    setSaveError(null);

    try {
      const updated = await api.updateInvitation(currentSlug, currentToken, payload);
      setInvitation((prev) =>
        prev
          ? {
              ...updated,
              // Keep any newer in-flight local edits if user kept typing
              ...pendingPatchRef.current,
              slides: latestSlidesRef.current ?? updated.slides,
            }
          : updated,
      );
      saveRecentStudio({
        slug: updated.slug,
        editToken: currentToken,
        partner1Name: updated.partner1Name,
        partner2Name: updated.partner2Name,
        updatedAt: new Date().toISOString(),
      });
      setSaveState(Object.keys(pendingPatchRef.current).length > 0 ? 'dirty' : 'saved');
    } catch (err) {
      if (err instanceof ApiError && (err.status === 402 || err.code === 'SUBSCRIPTION_REQUIRED')) {
        setSaveState('saved');
        openPaywall(err.message);
        return;
      }
      pendingPatchRef.current = { ...payload, ...pendingPatchRef.current };
      setSaveState('error');
      setSaveError(err instanceof Error ? err.message : 'Failed to save changes.');
    }
  }, [openPaywall]);

  const handlePatch = useCallback(
    (patch: UpdateInvitationInput) => {
      setInvitation((prev) => (prev ? { ...prev, ...patch } : prev));
      pendingPatchRef.current = { ...pendingPatchRef.current, ...patch };
      setSaveState('dirty');
      setSaveError(null);

      if (patchTimerRef.current) window.clearTimeout(patchTimerRef.current);
      patchTimerRef.current = window.setTimeout(() => {
        void flushPatch();
      }, 650);
    },
    [flushPatch],
  );

  // Flush slide order / metadata changes
  const flushSlides = useCallback(async () => {
    if (slideTimerRef.current) {
      window.clearTimeout(slideTimerRef.current);
      slideTimerRef.current = null;
    }
    const slidesToPersist = latestSlidesRef.current;
    if (!slidesToPersist || slidesToPersist.length === 0) return;

    const currentSlug = activeSlugRef.current;
    const currentToken = activeTokenRef.current;
    if (!currentSlug || !currentToken) return;

    latestSlidesRef.current = null;
    setSaveState('saving');
    setSaveError(null);

    try {
      const res = await api.reorderSlides(currentSlug, currentToken, {
        slides: slidesToPersist.map((s, idx) => ({
          id: s.id,
          sortOrder: idx,
          focalX: s.focalX,
          focalY: s.focalY,
          caption: s.caption,
          dateLabel: s.dateLabel,
          motionPreset: s.motionPreset,
          durationMs: s.durationMs,
        })),
      });
      setInvitation((prev) => (prev ? { ...prev, slides: res.slides } : prev));
      setSaveState(
        latestSlidesRef.current || Object.keys(pendingPatchRef.current).length > 0
          ? 'dirty'
          : 'saved',
      );
    } catch (err) {
      if (err instanceof ApiError && (err.status === 402 || err.code === 'SUBSCRIPTION_REQUIRED')) {
        setSaveState('saved');
        openPaywall(err.message);
        return;
      }
      if (!latestSlidesRef.current) {
        latestSlidesRef.current = slidesToPersist;
      }
      setSaveState('error');
      setSaveError(err instanceof Error ? err.message : 'Failed to save slide order.');
    }
  }, [openPaywall]);

  const flushAll = useCallback(async () => {
    await Promise.all([flushPatch(), flushSlides()]);
  }, [flushPatch, flushSlides]);

  const handleSlidesChange = useCallback(
    (slides: Slide[], persistReorder = false) => {
      setInvitation((prev) => (prev ? { ...prev, slides } : prev));
      if (!persistReorder) return;

      latestSlidesRef.current = slides;
      setSaveState('dirty');
      if (slideTimerRef.current) window.clearTimeout(slideTimerRef.current);
      slideTimerRef.current = window.setTimeout(() => {
        void flushSlides();
      }, 650);
    },
    [flushSlides],
  );

  const handleAudioUploaded = useCallback(
    (data: {
      audioMode: AudioMode;
      audioUrl: string | null;
      audioOriginalName: string | null;
      audioStartSec: number;
    }) => {
      setInvitation((prev) => (prev ? { ...prev, ...data } : prev));
      setSaveState('saved');
    },
    [],
  );

  const handleSlugCommitted = useCallback(
    async (newSlug: string) => {
      await flushPatch();
      const prevSlug = activeSlugRef.current;
      const currentToken = activeTokenRef.current;
      if (!prevSlug || !currentToken) return;

      setSaveState('saving');
      setSaveError(null);
      try {
        const updated = await api.updateInvitation(prevSlug, currentToken, { slug: newSlug });
        setInvitation(updated);
        saveRecentStudio(
          {
            slug: updated.slug,
            editToken: currentToken,
            partner1Name: updated.partner1Name,
            partner2Name: updated.partner2Name,
            updatedAt: new Date().toISOString(),
          },
          prevSlug,
        );
        setSaveState('saved');
        navigate(
          `/studio/${encodeURIComponent(updated.slug)}?token=${encodeURIComponent(currentToken)}`,
          { replace: true },
        );
      } catch (err) {
        if (err instanceof ApiError && (err.status === 402 || err.code === 'SUBSCRIPTION_REQUIRED')) {
          setSaveState('saved');
          openPaywall(err.message);
          return;
        }
        setSaveState('error');
        setSaveError(err instanceof Error ? err.message : 'Failed to update URL slug.');
      }
    },
    [flushPatch, navigate, openPaywall],
  );

  const handleRefreshManage = useCallback(async () => {
    const currentSlug = activeSlugRef.current;
    const currentToken = activeTokenRef.current;
    if (!currentSlug || !currentToken) return;
    const data = await api.getManageInvitation(currentSlug, currentToken);
    setInvitation(data);
  }, []);

  const handleUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = tokenInput.trim();
    if (!raw) return;

    const parsed = parseStudioEditLink(raw);
    if (parsed) {
      navigate(
        `/studio/${encodeURIComponent(parsed.slug)}?token=${encodeURIComponent(parsed.token)}`,
        { replace: true },
      );
      return;
    }

    setSearchParams({ token: raw }, { replace: true });
    if (paramSlug) {
      void fetchManageInvitation(paramSlug, raw);
    }
  };

  // Loading Screen
  if (loading) {
    return (
      <div
        className="min-h-screen bg-[#FAF7F2] text-[#2C2420] flex flex-col items-center justify-center p-6 theme-linen-texture"
        style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
      >
        <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#C5A059]/45 bg-white shadow-sm">
          <Loader2 className="w-6 h-6 animate-spin text-[#C5A059]" />
        </div>
        <h1
          className="mt-5 text-3xl font-medium text-[#2C2420]"
          style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
        >
          {isCreateRoute ? 'Preparing Your Wedding Atelier...' : 'Opening Creator Studio...'}
        </h1>
        <p className="mt-1.5 text-xs text-[#6E625B]">
          Setting up your private invitation workspace
        </p>
      </div>
    );
  }

  // Auth Gate Screen (missing or invalid edit token)
  if (authRequired) {
    return (
      <div
        className="min-h-screen bg-[#FAF7F2] text-[#2C2420] flex flex-col items-center justify-center p-6 theme-linen-texture"
        style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
      >
        <div className="w-full max-w-md rounded-3xl border border-[#C5A059]/35 bg-white p-7 sm:p-8 shadow-xl space-y-5">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FAF7F2] border border-[#C5A059]/40 text-[#C5A059]">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h1
              className="text-3xl font-medium text-[#2C2420]"
              style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
            >
              Private Studio Access
            </h1>
            <p className="mt-1 text-xs text-[#6E625B] leading-relaxed">
              Enter the private edit token or paste the full studio link for{' '}
              <span className="font-mono text-[#2C2420]">/invite/{paramSlug}</span>.
            </p>
          </div>

          <form onSubmit={handleUnlockSubmit} className="space-y-4">
            <input
              type="text"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="Paste private edit token or full studio URL"
              className="w-full rounded-xl border border-[#2C2420]/15 bg-[#FAF7F2]/70 px-3.5 py-2.5 text-sm text-[#2C2420] focus:border-[#C5A059] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              className="w-full rounded-full bg-[#2C2420] py-3 text-xs font-medium text-[#FAF7F2] hover:bg-[#3f342f] transition-colors cursor-pointer"
            >
              Unlock Studio
            </button>
          </form>

          <div className="pt-2 text-center">
            <Link to="/" className="text-xs text-[#6E625B] hover:text-[#2C2420]">
              ← Return to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Error Screen
  if (loadError || !invitation) {
    return (
      <div
        className="min-h-screen bg-[#FAF7F2] text-[#2C2420] flex flex-col items-center justify-center p-6 theme-linen-texture"
        style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
      >
        <div className="w-full max-w-md rounded-3xl border border-red-200 bg-white p-7 text-center shadow-lg space-y-4">
          <AlertCircle className="w-8 h-8 text-red-600 mx-auto" />
          <h1
            className="text-2xl font-medium text-[#2C2420]"
            style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
          >
            Unable to Open Studio
          </h1>
          <p className="text-xs text-[#6E625B]">{loadError || 'Invitation not found.'}</p>
          <div className="flex justify-center gap-3 pt-2">
            <Link
              to="/"
              className="rounded-full border border-[#2C2420]/15 px-4 py-2 text-xs font-medium text-[#2C2420] hover:bg-[#FAF7F2]"
            >
              Back Home
            </Link>
            <Link
              to="/create"
              className="rounded-full bg-[#2C2420] px-4 py-2 text-xs font-medium text-[#FAF7F2] hover:bg-[#3f342f]"
            >
              Start Fresh Draft
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-[#FAF7F2] text-[#2C2420] theme-linen-texture flex flex-col"
      style={{ fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif" }}
    >
      {/* Top Studio Header */}
      <header className="sticky top-0 z-30 border-b border-[#C5A059]/25 bg-[#FAF7F2]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#C5A059]/45 bg-white text-[#C5A059] hover:border-[#C5A059] transition-colors"
              title="Back to Lumière Home"
            >
              <Sparkles className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1
                  className="truncate text-lg sm:text-xl font-medium text-[#2C2420]"
                  style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                >
                  {invitation.partner1Name || 'Partner 1'} &amp;{' '}
                  {invitation.partner2Name || 'Partner 2'}
                </h1>
                <span
                  className={`hidden sm:inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                    invitation.status === 'published'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {invitation.status}
                </span>
              </div>
              <p className="text-[11px] font-mono text-[#6E625B] truncate">
                /invite/{invitation.slug}
              </p>
            </div>
          </div>

          {/* Save Status & Quick Actions */}
          <div className="flex items-center gap-2.5 shrink-0">
            {billing?.billingEnabled && !billing.isPro && (
              <button
                type="button"
                onClick={() => openPaywall('Unlock Your Wedding Movie')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#C5A059]/60 bg-[#FDF9F0] px-3 py-1.5 text-xs font-medium text-[#2C2420] hover:bg-[#C5A059]/15 transition-colors cursor-pointer"
              >
                <Crown className="w-3.5 h-3.5 text-[#C5A059]" />
                <span>Free Draft • Upgrade ($20/mo)</span>
              </button>
            )}
            {billing?.billingEnabled && billing.isPro && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                <Crown className="w-3.5 h-3.5 text-emerald-600" />
                <span>Pro Active</span>
              </span>
            )}

            <button
              type="button"
              onClick={() => {
                void flushPatch();
                void flushSlides();
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                saveState === 'error'
                  ? 'border-red-300 bg-red-50 text-red-700'
                  : saveState === 'dirty'
                    ? 'border-[#C5A059] bg-amber-50 text-[#2C2420]'
                    : 'border-[#C5A059]/25 bg-white text-[#6E625B]'
              }`}
              title={saveError || 'Click to save now'}
            >
              {saveState === 'saving' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C5A059]" />
                  <span>Saving...</span>
                </>
              ) : saveState === 'dirty' ? (
                <>
                  <Cloud className="w-3.5 h-3.5 text-[#C5A059]" />
                  <span>Save Changes</span>
                </>
              ) : saveState === 'error' ? (
                <>
                  <AlertCircle className="w-3.5 h-3.5 text-red-600" />
                  <span>Retry Save</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="hidden sm:inline">All Saved</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveStep(5)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#2C2420] px-4 py-1.5 text-xs font-medium text-[#FAF7F2] hover:bg-[#3f342f] transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-[#C5A059]" />
              <span>{invitation.status === 'published' ? 'Share & RSVPs' : 'Publish'}</span>
            </button>
          </div>
        </div>

        {/* 6-Step Horizontal Stepper Bar */}
        <div className="border-t border-[#C5A059]/15 bg-white/70">
          <div className="mx-auto flex max-w-[1440px] items-center gap-1 overflow-x-auto px-4 py-2 sm:px-6">
            {WIZARD_STEPS.map((step) => {
              const Icon = step.icon;
              const active = activeStep === step.id;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setActiveStep(step.id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                    active
                      ? 'bg-[#2C2420] text-[#FAF7F2] shadow-xs'
                      : 'text-[#6E625B] hover:bg-[#FAF7F2] hover:text-[#2C2420]'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#C5A059]' : 'text-[#6E625B]'}`} />
                  <span className="hidden md:inline">
                    {step.id + 1}. {step.label}
                  </span>
                  <span className="md:hidden">
                    {step.id + 1}. {step.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main 2-Pane Split Workspace */}
      <div className="mx-auto w-full max-w-[1440px] flex-1 grid grid-cols-1 lg:grid-cols-12 gap-8 px-4 py-6 sm:px-6 lg:py-8">
        {/* Left Pane: 6-Step Guided Wizard */}
        <section className="lg:col-span-7 xl:col-span-7 pb-24 lg:pb-12">
          {proUnlockedBanner && (
            <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 shadow-xs">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                  <Crown className="w-3.5 h-3.5" />
                </span>
                <div>
                  <span className="font-semibold">Pro Unlocked!</span>{' '}
                  <span>
                    All 20 photo slots, custom music upload, all 4 cinematic themes, and publishing
                    are now active.
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProUnlockedBanner(false)}
                aria-label="Dismiss Pro unlocked banner"
                className="rounded-full p-1 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {billingVerifyError && (
            <div className="mb-5 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{billingVerifyError}</span>
              </div>
              <button
                type="button"
                onClick={() => setBillingVerifyError(null)}
                aria-label="Dismiss payment verification notice"
                className="rounded-full p-1 hover:bg-amber-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {saveError && (
            <div className="mb-5 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{saveError}</span>
            </div>
          )}

          {activeStep === 0 && (
            <StepCoupleStory invitation={invitation} onPatch={handlePatch} />
          )}
          {activeStep === 1 && (
            <StepEventsVenue invitation={invitation} onPatch={handlePatch} />
          )}
          {activeStep === 2 && (
            <StepPhotoReel
              invitation={invitation}
              editToken={editToken}
              isPro={isPro}
              onRequireUpgrade={openPaywall}
              onPatch={handlePatch}
              onSlidesChange={handleSlidesChange}
            />
          )}
          {activeStep === 3 && (
            <StepSoundtrack
              invitation={invitation}
              editToken={editToken}
              isPro={isPro}
              onRequireUpgrade={openPaywall}
              onPatch={handlePatch}
              onAudioUploaded={handleAudioUploaded}
            />
          )}
          {activeStep === 4 && (
            <StepThemeMotion
              invitation={invitation}
              isPro={isPro}
              onRequireUpgrade={openPaywall}
              onPatch={handlePatch}
            />
          )}
          {activeStep === 5 && (
            <StepPublishShare
              invitation={invitation}
              editToken={editToken}
              isPro={isPro}
              onRequireUpgrade={openPaywall}
              onPatch={handlePatch}
              onSlugCommitted={handleSlugCommitted}
              onRefreshManage={handleRefreshManage}
            />
          )}

          {/* Bottom Step Navigation */}
          <div className="mt-10 flex items-center justify-between border-t border-[#C5A059]/25 pt-6">
            <button
              type="button"
              disabled={activeStep === 0}
              onClick={() => setActiveStep((s) => Math.max(0, s - 1))}
              className="inline-flex items-center gap-2 rounded-full border border-[#2C2420]/15 bg-white px-5 py-2.5 text-xs font-medium text-[#2C2420] hover:border-[#C5A059] disabled:opacity-35 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>

            <span className="text-xs text-[#6E625B]">
              Step {activeStep + 1} of {WIZARD_STEPS.length}
            </span>

            {activeStep < WIZARD_STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => setActiveStep((s) => Math.min(WIZARD_STEPS.length - 1, s + 1))}
                className="inline-flex items-center gap-2 rounded-full bg-[#2C2420] px-6 py-2.5 text-xs font-medium text-[#FAF7F2] hover:bg-[#3f342f] transition-colors cursor-pointer"
              >
                <span>Next: {WIZARD_STEPS[activeStep + 1].shortLabel}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#C5A059]" />
              </button>
            ) : (
              <a
                href={`/invite/${encodeURIComponent(invitation.slug)}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={async (e) => {
                  e.preventDefault();
                  const url = `/invite/${encodeURIComponent(invitation.slug)}`;
                  const win = window.open('', '_blank');
                  await flushAll();
                  if (win) {
                    win.opener = null;
                    win.location.href = url;
                  } else {
                    window.open(url, '_blank', 'noopener,noreferrer');
                  }
                }}
                className="inline-flex items-center gap-2 rounded-full bg-[#C5A059] px-6 py-2.5 text-xs font-medium text-white hover:bg-[#b58f48] transition-colors"
              >
                <span>Watch Live Invitation</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </section>

        {/* Right Pane: Sticky Live Preview (Desktop) */}
        <aside className="hidden lg:block lg:col-span-5 xl:col-span-5">
          <div className="sticky top-[124px] rounded-3xl border border-[#C5A059]/30 bg-white/85 p-5 shadow-[0_18px_50px_-28px_rgba(44,36,32,0.28)] backdrop-blur-sm">
            <StudioPreviewFrame
              invitation={invitation}
              aspect={previewAspect}
              onAspectChange={setPreviewAspect}
              onFlushBeforeOpen={flushAll}
            />
          </div>
        </aside>
      </div>

      {/* Mobile Floating Preview Button */}
      <div className="fixed bottom-5 right-5 z-40 lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePreviewOpen(true)}
          className="inline-flex items-center gap-2 rounded-full bg-[#2C2420] px-5 py-3 text-xs font-medium text-[#FAF7F2] shadow-[0_14px_30px_-8px_rgba(44,36,32,0.55)] border border-[#C5A059]/50 cursor-pointer"
        >
          <Eye className="w-4 h-4 text-[#C5A059]" />
          <span>Preview Movie</span>
        </button>
      </div>

      {/* Mobile Preview Drawer */}
      {mobilePreviewOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end bg-[#2C2420]/55 backdrop-blur-xs lg:hidden"
          onClick={() => setMobilePreviewOpen(false)}
        >
          <div
            className="max-h-[92vh] overflow-y-auto rounded-t-3xl border-t border-[#C5A059]/40 bg-[#FAF7F2] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <span
                className="text-xl font-medium text-[#2C2420]"
                style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
              >
                Live Preview
              </span>
              <button
                type="button"
                onClick={() => setMobilePreviewOpen(false)}
                aria-label="Close preview"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2C2420]/15 bg-white text-[#6E625B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <StudioPreviewFrame
              invitation={invitation}
              aspect={previewAspect}
              onAspectChange={setPreviewAspect}
              onFlushBeforeOpen={flushAll}
            />
          </div>
        </div>
      )}

      <PaywallModal
        open={paywallOpen}
        onClose={() => setPaywallOpen(false)}
        slug={invitation.slug}
        editToken={editToken}
        billing={billing}
        reason={paywallReason}
      />
    </div>
  );
}
