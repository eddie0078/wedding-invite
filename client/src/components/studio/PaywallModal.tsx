import { useEffect, useState } from 'react';
import {
  Check,
  Crown,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { BillingStatusResponse, CreateCheckoutInput } from '@wedding/shared';
import { api } from '../../lib/api';

interface PaywallModalProps {
  open: boolean;
  onClose: () => void;
  slug: string;
  editToken: string;
  billing: BillingStatusResponse | null;
  reason?: string | null;
}

const PRO_FEATURES = [
  'Publish live shareable link & QR code',
  'Up to 20 HD pre-wedding photos',
  'Custom MP3/WAV music upload & chorus cue',
  'All 4 cinematic themes (incl. Midnight Cinema & Super 8)',
  'Full RSVP dashboard & CSV export',
];

const PAYMENT_BADGES = [
  'MTN Mobile Money',
  'Telecel Cash',
  'AT Money',
  'Visa / Mastercard',
];

export default function PaywallModal({
  open,
  onClose,
  slug,
  editToken,
  billing,
  reason,
}: PaywallModalProps) {
  const [billingType, setBillingType] =
    useState<CreateCheckoutInput['billingType']>('subscription');
  const [email, setEmail] = useState(billing?.customerEmail ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setError(null);
      if (billing?.customerEmail && !email) {
        setEmail(billing.customerEmail);
      }
    }
  }, [open, billing?.customerEmail, email]);

  if (!open) return null;

  const displayPrice = billing?.displayPrice || 'GHS 300 / mo ($20)';

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address for your Paystack receipt.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await api.createBillingCheckout(slug, editToken, {
        email: trimmedEmail,
        billingType,
      });
      window.location.href = res.authorizationUrl;
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not initialize Paystack checkout. Please try again.',
      );
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C2420]/60 p-4 backdrop-blur-xs overflow-y-auto"
      onClick={() => {
        if (!submitting) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="paywall-modal-title"
    >
      <div
        className="relative my-auto w-full max-w-lg overflow-hidden rounded-3xl border border-[#C5A059]/45 bg-[#FAF7F2] text-[#2C2420] shadow-[0_32px_80px_-20px_rgba(20,14,10,0.55)]"
        style={{ fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Editorial Header */}
        <div className="relative border-b border-[#C5A059]/25 bg-white px-6 pt-6 pb-5 sm:px-8">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close upgrade modal"
            className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full border border-[#2C2420]/12 bg-[#FAF7F2] text-[#6E625B] hover:border-[#C5A059] hover:text-[#2C2420] disabled:opacity-40 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#C5A059]/40 bg-[#FAF7F2] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#C5A059]">
            <Crown className="w-3 h-3" />
            <span>Lumière Pro</span>
          </div>

          <h2
            id="paywall-modal-title"
            className="mt-3 text-3xl font-medium leading-tight text-[#2C2420]"
            style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
          >
            Unlock Your Wedding Movie
          </h2>

          {reason && (
            <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-amber-50 border border-amber-200/80 px-2.5 py-1 text-xs font-medium text-amber-900">
              <Sparkles className="w-3.5 h-3.5 text-[#C5A059] shrink-0" />
              <span>{reason}</span>
            </p>
          )}

          {/* Pricing Display */}
          <div className="mt-4 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <span
              className="text-3xl font-semibold text-[#2C2420]"
              style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
            >
              $20 / month
            </span>
            <span className="text-xs font-medium text-[#6E625B]">({displayPrice})</span>
          </div>
        </div>

        {/* Body */}
        <form onSubmit={(e) => void handleCheckout(e)} className="px-6 py-5 sm:px-8 space-y-5">
          {/* Billing Type Toggle */}
          <div>
            <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#C5A059]/30 bg-white p-1.5">
              <button
                type="button"
                onClick={() => setBillingType('subscription')}
                className={`rounded-xl px-3 py-2 text-left transition-all cursor-pointer ${
                  billingType === 'subscription'
                    ? 'bg-[#2C2420] text-[#FAF7F2] shadow-xs'
                    : 'text-[#6E625B] hover:bg-[#FAF7F2] hover:text-[#2C2420]'
                }`}
              >
                <div className="text-xs font-semibold">Monthly Subscription</div>
                <div
                  className={`text-[11px] mt-0.5 ${
                    billingType === 'subscription' ? 'text-[#C5A059]' : 'text-[#6E625B]'
                  }`}
                >
                  $20/mo • Cancel anytime
                </div>
              </button>

              <button
                type="button"
                onClick={() => setBillingType('one_time')}
                className={`rounded-xl px-3 py-2 text-left transition-all cursor-pointer ${
                  billingType === 'one_time'
                    ? 'bg-[#2C2420] text-[#FAF7F2] shadow-xs'
                    : 'text-[#6E625B] hover:bg-[#FAF7F2] hover:text-[#2C2420]'
                }`}
              >
                <div className="text-xs font-semibold">1-Month Pass (One-Time)</div>
                <div
                  className={`text-[11px] mt-0.5 ${
                    billingType === 'one_time' ? 'text-[#C5A059]' : 'text-[#6E625B]'
                  }`}
                >
                  $20 once • No auto-renewal
                </div>
              </button>
            </div>
          </div>

          {/* Feature Checklist */}
          <div className="rounded-2xl border border-[#C5A059]/25 bg-white p-4 space-y-2.5">
            {PRO_FEATURES.map((feat) => (
              <div key={feat} className="flex items-start gap-2.5 text-xs text-[#2C2420]">
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#C5A059]/15 text-[#C5A059]">
                  <Check className="w-3 h-3" />
                </span>
                <span>{feat}</span>
              </div>
            ))}
          </div>

          {/* Email Input */}
          <div>
            <label
              htmlFor="paywall-email"
              className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6E625B] mb-1.5"
            >
              Email Address for Receipt &amp; Management
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#C5A059] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="paywall-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#2C2420]/15 bg-white pl-10 pr-3.5 py-2.5 text-sm text-[#2C2420] placeholder:text-[#6E625B]/55 focus:border-[#C5A059] focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          {/* Pay with Paystack CTA */}
          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#2C2420] py-3.5 px-6 text-sm font-medium text-[#FAF7F2] hover:bg-[#3f342f] disabled:opacity-60 transition-colors shadow-[0_12px_28px_-10px_rgba(44,36,32,0.5)] cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[#C5A059]" />
                <span>Redirecting to Paystack...</span>
              </>
            ) : (
              <>
                <Lock className="w-4 h-4 text-[#C5A059]" />
                <span>Pay with Paystack</span>
              </>
            )}
          </button>

          {/* Ghana Payment Badges */}
          <div className="space-y-2 pt-1 text-center">
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {PAYMENT_BADGES.map((badge) => (
                <span
                  key={badge}
                  className="rounded-full border border-[#C5A059]/30 bg-white px-2.5 py-0.5 text-[10px] font-medium text-[#6E625B]"
                >
                  {badge}
                </span>
              ))}
            </div>
            <p className="inline-flex items-center justify-center gap-1 text-[11px] text-[#6E625B]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#C5A059]" />
              <span>Secured by Paystack Ghana</span>
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
