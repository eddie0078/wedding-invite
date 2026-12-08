import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Globe,
  KeyRound,
  Loader2,
  MessageCircle,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Users,
  XCircle,
} from 'lucide-react';
import type { ManageInvitation, Rsvp, UpdateInvitationInput } from '@wedding/shared';
import { ApiError, api } from '../../lib/api';

interface StepPublishShareProps {
  invitation: ManageInvitation;
  editToken: string;
  isPro: boolean;
  onRequireUpgrade: (reason: string) => void;
  onPatch: (patch: UpdateInvitationInput) => void;
  onSlugCommitted: (newSlug: string) => Promise<void>;
  onRefreshManage: () => Promise<void>;
}

function csvEscape(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export default function StepPublishShare({
  invitation,
  editToken,
  isPro,
  onRequireUpgrade,
  onPatch,
  onSlugCommitted,
  onRefreshManage,
}: StepPublishShareProps) {
  const [slugDraft, setSlugDraft] = useState(invitation.slug);
  const [slugStatus, setSlugStatus] = useState<
    'idle' | 'checking' | 'available' | 'taken' | 'invalid'
  >('idle');
  const [savingSlug, setSavingSlug] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'yes' | 'no' | 'maybe'>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  useEffect(() => {
    setSlugDraft(invitation.slug);
    setSlugStatus('idle');
  }, [invitation.slug]);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const guestUrl = `${origin}/invite/${encodeURIComponent(invitation.slug)}`;
  const privateEditUrl = `${origin}/studio/${encodeURIComponent(invitation.slug)}?token=${encodeURIComponent(editToken)}`;

  // Generate QR code whenever guestUrl changes
  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(guestUrl, {
      width: 320,
      margin: 2,
      color: {
        dark: '#2C2420',
        light: '#FAF7F2',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [guestUrl]);

  // Debounced slug availability check
  useEffect(() => {
    const normalized = slugDraft.trim().toLowerCase();
    if (!normalized || normalized === invitation.slug) {
      setSlugStatus('idle');
      return;
    }

    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalized) || normalized.length < 3) {
      setSlugStatus('invalid');
      return;
    }

    setSlugStatus('checking');
    const timer = window.setTimeout(() => {
      api
        .checkSlugAvailability(normalized)
        .then((res) => {
          setSlugStatus(res.available ? 'available' : 'taken');
        })
        .catch(() => {
          setSlugStatus('idle');
        });
    }, 360);

    return () => window.clearTimeout(timer);
  }, [slugDraft, invitation.slug]);

  const handleApplySlug = async () => {
    const normalized = slugDraft.trim().toLowerCase();
    if (!normalized || normalized === invitation.slug || slugStatus !== 'available') return;
    setSavingSlug(true);
    try {
      await onSlugCommitted(normalized);
      setSlugStatus('idle');
    } catch (err) {
      if (err instanceof ApiError && (err.status === 402 || err.code === 'SUBSCRIPTION_REQUIRED')) {
        onRequireUpgrade(err.message);
      }
    } finally {
      setSavingSlug(false);
    }
  };

  const copyText = async (key: string, text: string) => {
    const markCopied = () => {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2200);
    };

    try {
      await navigator.clipboard.writeText(text);
      markCopied();
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        if (document.execCommand('copy')) {
          markCopied();
        }
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  const coupleNames = `${invitation.partner1Name} & ${invitation.partner2Name}`;
  const shareMessage = `You're invited to celebrate the wedding of ${coupleNames}! Tap to watch our wedding invitation movie & RSVP: ${guestUrl}`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareMessage)}`;

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `${invitation.slug}-wedding-qr.png`;
    link.click();
  };

  const handleRefreshRsvps = async () => {
    setRefreshing(true);
    setRefreshError(null);
    try {
      await onRefreshManage();
    } catch (err) {
      if (err instanceof ApiError && (err.status === 402 || err.code === 'SUBSCRIPTION_REQUIRED')) {
        onRequireUpgrade(err.message);
      } else {
        setRefreshError(
          err instanceof Error ? err.message : 'Unable to refresh RSVPs. Please try again.',
        );
      }
    } finally {
      setRefreshing(false);
    }
  };

  const filteredRsvps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invitation.rsvps.filter((rsvp: Rsvp) => {
      if (filterStatus !== 'all' && rsvp.attending !== filterStatus) return false;
      if (!q) return true;
      return (
        rsvp.guestName.toLowerCase().includes(q) ||
        rsvp.email.toLowerCase().includes(q) ||
        rsvp.dietaryNotes.toLowerCase().includes(q) ||
        rsvp.message.toLowerCase().includes(q)
      );
    });
  }, [invitation.rsvps, searchQuery, filterStatus]);

  const handleExportCsv = () => {
    if (!isPro) {
      onRequireUpgrade('Upgrade to Pro to export your guest RSVP list to CSV');
      return;
    }
    const headers = [
      'Guest Name',
      'Email',
      'Status',
      'Party Size',
      'Dietary Notes',
      'Wish / Message',
      'Submitted At',
    ];
    const rows = invitation.rsvps.map((r) => [
      csvEscape(r.guestName),
      csvEscape(r.email),
      csvEscape(r.attending),
      csvEscape(r.partySize),
      csvEscape(r.dietaryNotes),
      csvEscape(r.message),
      csvEscape(r.createdAt),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${invitation.slug}-rsvps.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isPublished = invitation.status === 'published';

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#C5A059]">
          Chapter VI
        </p>
        <h2
          className="mt-1 text-3xl font-medium text-[#2C2420]"
          style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
        >
          Publish, Share &amp; RSVPs
        </h2>
        <p className="mt-1.5 text-sm text-[#6E625B]">
          Claim your custom invitation URL, share your cinema link &amp; QR code with guests, and
          track RSVPs in real time.
        </p>
      </div>

      {/* Publish Toggle + Custom Slug */}
      <div className="rounded-2xl border border-[#C5A059]/30 bg-white p-5 sm:p-6 shadow-[0_6px_24px_-16px_rgba(44,36,32,0.16)] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                isPublished
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-[#FAF7F2] text-[#C5A059] border border-[#C5A059]/35'
              }`}
            >
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-[#2C2420]">
                  {isPublished ? 'Invitation is Live' : 'Draft Mode'}
                </h3>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                    isPublished
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {isPublished ? 'Published' : 'Draft'}
                </span>
              </div>
              <p className="text-xs text-[#6E625B] mt-0.5">
                {isPublished
                  ? 'Guests can watch your movie and submit RSVPs at your link below.'
                  : 'Publish whenever you are ready to share with friends and family.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!isPublished && !isPro) {
                onRequireUpgrade('Upgrade to Pro to publish your live wedding invitation link');
                return;
              }
              onPatch({ status: isPublished ? 'draft' : 'published' });
            }}
            className={`inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-xs font-medium transition-colors cursor-pointer shrink-0 ${
              isPublished
                ? 'border border-[#2C2420]/20 bg-white text-[#2C2420] hover:bg-[#FAF7F2]'
                : 'bg-[#2C2420] text-[#FAF7F2] hover:bg-[#3f342f]'
            }`}
          >
            <Send className="w-3.5 h-3.5 text-[#C5A059]" />
            <span>{isPublished ? 'Unpublish to Draft' : 'Publish Invitation'}</span>
          </button>
        </div>

        {/* Custom URL Slug */}
        <div className="pt-4 border-t border-[#C5A059]/15 space-y-2">
          <label className="block text-xs font-medium uppercase tracking-[0.14em] text-[#6E625B]">
            Custom Invitation URL
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex flex-1 items-center rounded-xl border border-[#2C2420]/15 bg-[#FAF7F2]/60 px-3 focus-within:border-[#C5A059] focus-within:bg-white">
              <span className="text-xs text-[#6E625B] select-none shrink-0">/invite/</span>
              <input
                type="text"
                value={slugDraft}
                onChange={(e) =>
                  setSlugDraft(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))
                }
                placeholder="elena-and-marcus"
                maxLength={64}
                className="w-full bg-transparent py-2.5 pl-1 text-sm font-medium text-[#2C2420] focus:outline-none"
              />
            </div>

            <button
              type="button"
              disabled={slugStatus !== 'available' || savingSlug}
              onClick={() => void handleApplySlug()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#C5A059] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#b58f48] disabled:opacity-40 transition-colors cursor-pointer shrink-0"
            >
              {savingSlug ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              <span>Update URL</span>
            </button>
          </div>

          <div className="min-h-[18px] text-xs">
            {slugStatus === 'checking' && (
              <span className="inline-flex items-center gap-1 text-[#6E625B]">
                <Loader2 className="w-3 h-3 animate-spin" /> Checking availability...
              </span>
            )}
            {slugStatus === 'available' && (
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" /> Available! Click “Update URL” to claim it.
              </span>
            )}
            {slugStatus === 'taken' && (
              <span className="inline-flex items-center gap-1 text-red-700">
                <XCircle className="w-3.5 h-3.5" /> This URL is already taken. Try adding your year.
              </span>
            )}
            {slugStatus === 'invalid' && (
              <span className="text-amber-700">
                Use at least 3 lowercase letters, numbers, or single hyphens.
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Share Kit & QR Code */}
      <div className="rounded-2xl border border-[#C5A059]/25 bg-white p-5 sm:p-6 shadow-[0_6px_24px_-16px_rgba(44,36,32,0.16)]">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-6 items-start">
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[#2C2420]">Guest Share Kit</h3>
              <p className="text-xs text-[#6E625B] mt-0.5">
                Send via WhatsApp, iMessage, email, or print the QR code on paper stationery.
              </p>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-[#2C2420]/12 bg-[#FAF7F2] px-3 py-2">
              <span className="flex-1 truncate text-xs font-mono text-[#2C2420]">{guestUrl}</span>
              <button
                type="button"
                onClick={() => void copyText('guest', guestUrl)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#2C2420] px-3 py-1.5 text-xs font-medium text-[#FAF7F2] hover:bg-[#3f342f] transition-colors cursor-pointer shrink-0"
              >
                {copiedKey === 'guest' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#C5A059]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#C5A059]" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-700/20 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-900 hover:bg-emerald-100 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Share on WhatsApp</span>
              </a>

              <button
                type="button"
                onClick={() => void copyText('sms', shareMessage)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#C5A059]/40 bg-[#FAF7F2] px-3.5 py-2 text-xs font-medium text-[#2C2420] hover:bg-[#C5A059]/15 transition-colors cursor-pointer"
              >
                {copiedKey === 'sms' ? (
                  <Check className="w-3.5 h-3.5 text-[#C5A059]" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[#C5A059]" />
                )}
                <span>{copiedKey === 'sms' ? 'Message Copied' : 'Copy SMS / Note'}</span>
              </button>

              <a
                href={guestUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#2C2420]/15 bg-white px-3.5 py-2 text-xs font-medium text-[#2C2420] hover:border-[#C5A059] transition-colors"
              >
                <span>Open Guest View</span>
                <ExternalLink className="w-3.5 h-3.5 text-[#C5A059]" />
              </a>
            </div>
          </div>

          {/* QR Code */}
          <div className="flex flex-col items-center rounded-2xl border border-[#C5A059]/30 bg-[#FAF7F2] p-4 min-w-[156px]">
            <div className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-[0.14em] text-[#6E625B] mb-2">
              <QrCode className="w-3.5 h-3.5 text-[#C5A059]" />
              <span>Print QR</span>
            </div>
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="Wedding Invitation QR Code"
                className="w-28 h-28 rounded-lg border border-[#C5A059]/25 bg-[#FAF7F2]"
              />
            ) : (
              <div className="w-28 h-28 rounded-lg bg-white/70 flex items-center justify-center">
                <Loader2 className="w-5 h-5 animate-spin text-[#C5A059]" />
              </div>
            )}
            <button
              type="button"
              disabled={!qrDataUrl}
              onClick={handleDownloadQr}
              className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-[#2C2420] hover:text-[#C5A059] transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PNG</span>
            </button>
          </div>
        </div>
      </div>

      {/* Private Edit Link Box */}
      <div className="rounded-2xl border border-amber-300/60 bg-[#FDF9F0] p-5 space-y-3">
        <div className="flex items-start gap-2.5">
          <KeyRound className="w-4 h-4 text-[#C5A059] mt-0.5 shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-[#2C2420]">Private Studio Edit Link</h3>
            <p className="text-xs text-[#6E625B] mt-0.5 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>
                Keep this link private—anyone with it can edit your invitation or view guest RSVPs.
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-[#C5A059]/30 bg-white px-3 py-2">
          <span className="flex-1 truncate text-xs font-mono text-[#6E625B]">
            {privateEditUrl}
          </span>
          <button
            type="button"
            onClick={() => void copyText('edit', privateEditUrl)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#C5A059]/45 bg-[#FAF7F2] px-3 py-1.5 text-xs font-medium text-[#2C2420] hover:bg-[#C5A059]/15 transition-colors cursor-pointer shrink-0"
          >
            {copiedKey === 'edit' ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#C5A059]" />
                <span>Saved</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[#C5A059]" />
                <span>Copy Edit Link</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* RSVP Dashboard */}
      <div className="rounded-2xl border border-[#C5A059]/25 bg-white p-5 sm:p-6 shadow-[0_6px_24px_-16px_rgba(44,36,32,0.16)] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#C5A059]" />
            <h3 className="text-base font-semibold text-[#2C2420]">RSVP Guest Dashboard</h3>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRefreshRsvps()}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#2C2420]/15 bg-[#FAF7F2] px-3 py-1.5 text-xs font-medium text-[#2C2420] hover:border-[#C5A059] transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#C5A059] ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={isPro && invitation.rsvps.length === 0}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#2C2420] px-3.5 py-1.5 text-xs font-medium text-[#FAF7F2] hover:bg-[#3f342f] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#C5A059]" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {refreshError && (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {refreshError}
          </p>
        )}

        {/* Summary Stat Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            {
              label: 'Total Guests',
              value: invitation.rsvpSummary.totalGuestsAttending,
              accent: 'text-[#2C2420]',
            },
            {
              label: 'Attending',
              value: invitation.rsvpSummary.attendingYes,
              accent: 'text-emerald-700',
            },
            {
              label: 'Maybe',
              value: invitation.rsvpSummary.attendingMaybe,
              accent: 'text-amber-700',
            },
            {
              label: 'Declined',
              value: invitation.rsvpSummary.attendingNo,
              accent: 'text-[#6E625B]',
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-[#C5A059]/20 bg-[#FAF7F2]/75 px-3.5 py-3"
            >
              <div className="text-[11px] uppercase tracking-[0.12em] text-[#6E625B]">
                {stat.label}
              </div>
              <div
                className={`mt-1 text-2xl font-semibold ${stat.accent}`}
                style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
              >
                {stat.value}
              </div>
            </div>
          ))}
        </div>

        {/* Search & Filter */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#6E625B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search guests, dietary notes, or wishes..."
              className="w-full rounded-xl border border-[#2C2420]/15 bg-[#FAF7F2]/60 pl-9 pr-3 py-2 text-xs text-[#2C2420] placeholder:text-[#6E625B]/60 focus:border-[#C5A059] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="inline-flex rounded-xl border border-[#2C2420]/12 bg-[#FAF7F2] p-0.5 self-start">
            {(['all', 'yes', 'maybe', 'no'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setFilterStatus(status)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                  filterStatus === status
                    ? 'bg-white text-[#2C2420] shadow-xs'
                    : 'text-[#6E625B] hover:text-[#2C2420]'
                }`}
              >
                {status === 'yes' ? 'Attending' : status === 'no' ? 'Declined' : status}
              </button>
            ))}
          </div>
        </div>

        {/* Guest Table */}
        {filteredRsvps.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#C5A059]/35 bg-[#FAF7F2]/50 p-7 text-center text-xs text-[#6E625B]">
            {invitation.rsvps.length === 0
              ? 'No RSVPs yet. Once guests respond on your invitation page, their responses and wishes will appear here.'
              : 'No guest responses match your search filter.'}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#2C2420]/10">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF7F2] text-[10px] uppercase tracking-[0.14em] text-[#6E625B] border-b border-[#2C2420]/10">
                <tr>
                  <th className="px-3.5 py-2.5 font-semibold">Guest</th>
                  <th className="px-3.5 py-2.5 font-semibold">Status</th>
                  <th className="px-3.5 py-2.5 font-semibold">Party</th>
                  <th className="px-3.5 py-2.5 font-semibold">Dietary Notes</th>
                  <th className="px-3.5 py-2.5 font-semibold">Wish</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2C2420]/8 bg-white">
                {filteredRsvps.map((rsvp) => (
                  <tr key={rsvp.id} className="hover:bg-[#FAF7F2]/50">
                    <td className="px-3.5 py-3 align-top">
                      <div className="font-medium text-[#2C2420]">{rsvp.guestName}</div>
                      {rsvp.email && (
                        <div className="text-[11px] text-[#6E625B]">{rsvp.email}</div>
                      )}
                    </td>
                    <td className="px-3.5 py-3 align-top">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                          rsvp.attending === 'yes'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : rsvp.attending === 'maybe'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-stone-100 text-stone-600 border border-stone-200'
                        }`}
                      >
                        {rsvp.attending === 'yes'
                          ? 'Attending'
                          : rsvp.attending === 'maybe'
                            ? 'Maybe'
                            : 'Declined'}
                      </span>
                    </td>
                    <td className="px-3.5 py-3 align-top font-medium text-[#2C2420]">
                      {rsvp.attending === 'no' ? '—' : rsvp.partySize}
                    </td>
                    <td className="px-3.5 py-3 align-top text-[#6E625B] max-w-[160px]">
                      {rsvp.dietaryNotes || '—'}
                    </td>
                    <td className="px-3.5 py-3 align-top text-[#2C2420]/85 italic max-w-[220px]">
                      {rsvp.message ? `“${rsvp.message}”` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
