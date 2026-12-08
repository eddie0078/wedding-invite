import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Heart, Minus, Plus, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { PublicInvitation, RsvpAttending, ThemeConfig } from '@wedding/shared';
import { api, ApiError } from '../../lib/api';

export interface RsvpModalProps {
  open: boolean;
  invitation: PublicInvitation;
  theme: ThemeConfig;
  previewMode?: boolean;
  onClose: () => void;
}

const ATTENDING_OPTIONS: { value: RsvpAttending; label: string; sublabel: string }[] = [
  { value: 'yes', label: 'Joyfully Accepts', sublabel: 'We will be there!' },
  { value: 'maybe', label: 'Tentative', sublabel: 'Hoping to make it' },
  { value: 'no', label: 'Regretfully Declines', sublabel: 'Celebrating from afar' },
];

export function RsvpModal({
  open,
  invitation,
  theme,
  previewMode = false,
  onClose,
}: RsvpModalProps) {
  const [guestName, setGuestName] = useState('');
  const [email, setEmail] = useState('');
  const [attending, setAttending] = useState<RsvpAttending>('yes');
  const [partySize, setPartySize] = useState(1);
  const [dietaryNotes, setDietaryNotes] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleClose = useCallback(() => {
    onClose();
    window.setTimeout(() => {
      if (submitted) {
        setSubmitted(false);
        setGuestName('');
        setEmail('');
        setAttending('yes');
        setPartySize(1);
        setDietaryNotes('');
        setMessage('');
        setError(null);
      }
    }, 300);
  }, [onClose, submitted]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleClose]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = guestName.trim();
    if (!trimmedName) {
      setError('Please enter your name.');
      return;
    }

    const trimmedEmail = email.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (previewMode) {
      setSubmitted(true);
      return;
    }

    setSubmitting(true);
    try {
      await api.submitRsvp(invitation.slug, {
        guestName: trimmedName,
        email: trimmedEmail,
        attending,
        partySize: attending === 'no' ? 1 : partySize,
        dietaryNotes: dietaryNotes.trim(),
        message: message.trim(),
      });
      setSubmitted(true);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to send your RSVP right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const inputStyle: React.CSSProperties = {
    backgroundColor: theme.isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.025)',
    borderColor: theme.palette.border,
    color: theme.palette.text,
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="rsvp-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className={`${
            previewMode ? 'absolute' : 'fixed'
          } inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm overflow-y-auto`}
          onClick={(e) => {
            if (e.target === e.currentTarget) handleClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="rsvp-modal-title"
            className="relative w-full max-w-lg rounded-md shadow-2xl overflow-hidden my-auto max-h-[90%] flex flex-col"
            style={{
              backgroundColor: theme.palette.surface,
              color: theme.palette.text,
              border: theme.cardStyle.borderStyle,
              fontFamily: theme.fonts.body,
            }}
          >
            {/* Header */}
            <div
              className="flex items-center justify-between px-6 py-4 border-b"
              style={{ borderColor: theme.palette.border }}
            >
              <div>
                <p
                  className="text-[10px] uppercase tracking-[0.26em]"
                  style={{ color: theme.palette.accent }}
                >
                  Kindly Reply
                </p>
                <h2
                  id="rsvp-modal-title"
                  className="text-2xl font-normal"
                  style={{ fontFamily: theme.fonts.display }}
                >
                  RSVP for {invitation.partner1Name} &amp; {invitation.partner2Name}
                </h2>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close RSVP dialog"
                className="flex h-8 w-8 items-center justify-center rounded-full transition-opacity hover:opacity-75 cursor-pointer"
                style={{ color: theme.palette.textMuted }}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="overflow-y-auto px-6 py-5">
              {submitted ? (
                <motion.div
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="flex flex-col items-center text-center py-6 gap-4"
                >
                  <div
                    className="flex h-16 w-16 items-center justify-center rounded-full"
                    style={{
                      backgroundColor: theme.palette.accentSoft,
                      color: theme.palette.accent,
                    }}
                  >
                    {attending === 'yes' ? (
                      <Heart className="h-8 w-8 fill-current" />
                    ) : (
                      <Check className="h-8 w-8" />
                    )}
                  </div>
                  <h3
                    className="text-3xl font-normal"
                    style={{ fontFamily: theme.fonts.display }}
                  >
                    Thank You, {guestName.trim() || 'Dear Guest'}!
                  </h3>
                  <p className="text-sm max-w-sm leading-relaxed" style={{ color: theme.palette.textMuted }}>
                    {attending === 'yes'
                      ? `Your response is confirmed for ${partySize} ${
                          partySize === 1 ? 'guest' : 'guests'
                        }. ${invitation.partner1Name} & ${invitation.partner2Name} cannot wait to celebrate with you.`
                      : attending === 'maybe'
                        ? `We have noted your tentative response. ${invitation.partner1Name} & ${invitation.partner2Name} hope to celebrate with you!`
                        : `Thank you for letting us know. ${invitation.partner1Name} & ${invitation.partner2Name} will miss you dearly!`}
                  </p>
                  {previewMode && (
                    <p
                      className="rounded-full px-3 py-1 text-[11px] tracking-wide"
                      style={{
                        backgroundColor: theme.palette.accentSoft,
                        color: theme.palette.accent,
                      }}
                    >
                      Preview mode — RSVP was not sent to the server
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={handleClose}
                    className="mt-2 rounded-full px-7 py-2.5 text-xs uppercase tracking-[0.2em] font-medium transition-opacity hover:opacity-90 cursor-pointer"
                    style={{
                      backgroundColor: theme.palette.accent,
                      color: theme.isDark ? '#0D0D10' : '#FFFFFF',
                    }}
                  >
                    Back to Invitation
                  </button>
                </motion.div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Guest Name & Email */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs uppercase tracking-[0.14em] mb-1.5" style={{ color: theme.palette.textMuted }}>
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder="e.g. Clara Bennett"
                        maxLength={120}
                        className="w-full rounded border px-3 py-2 text-sm focus:outline-none"
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label className="block text-xs uppercase tracking-[0.14em] mb-1.5" style={{ color: theme.palette.textMuted }}>
                        Email (Optional)
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="clara@example.com"
                        maxLength={160}
                        className="w-full rounded border px-3 py-2 text-sm focus:outline-none"
                        style={inputStyle}
                      />
                    </div>
                  </div>

                  {/* Attendance Selection */}
                  <div>
                    <span className="block text-xs uppercase tracking-[0.14em] mb-2" style={{ color: theme.palette.textMuted }}>
                      Will you be attending? *
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {ATTENDING_OPTIONS.map((opt) => {
                        const selected = attending === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setAttending(opt.value)}
                            className="flex flex-col items-center justify-center rounded border px-3 py-2.5 text-center transition-all cursor-pointer"
                            style={{
                              borderColor: selected ? theme.palette.accent : theme.palette.border,
                              backgroundColor: selected ? theme.palette.accentSoft : 'transparent',
                            }}
                          >
                            <span className="text-xs font-medium">{opt.label}</span>
                            <span className="text-[10px] mt-0.5" style={{ color: theme.palette.textMuted }}>
                              {opt.sublabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Party Size */}
                  {attending !== 'no' && (
                    <div className="flex items-center justify-between rounded border px-3.5 py-2.5" style={{ borderColor: theme.palette.border }}>
                      <div>
                        <p className="text-xs uppercase tracking-[0.14em]" style={{ color: theme.palette.textMuted }}>
                          Party Size
                        </p>
                        <p className="text-xs mt-0.5" style={{ color: theme.palette.textMuted }}>
                          Total guests in your party
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setPartySize((n) => Math.max(1, n - 1))}
                          aria-label="Decrease party size"
                          className="flex h-8 w-8 items-center justify-center rounded-full border cursor-pointer"
                          style={{ borderColor: theme.palette.border }}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-6 text-center text-sm font-medium">{partySize}</span>
                        <button
                          type="button"
                          onClick={() => setPartySize((n) => Math.min(12, n + 1))}
                          aria-label="Increase party size"
                          className="flex h-8 w-8 items-center justify-center rounded-full border cursor-pointer"
                          style={{ borderColor: theme.palette.border }}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Dietary Notes */}
                  {attending !== 'no' && (
                    <div>
                      <label className="block text-xs uppercase tracking-[0.14em] mb-1.5" style={{ color: theme.palette.textMuted }}>
                        Dietary Notes (Optional)
                      </label>
                      <input
                        type="text"
                        value={dietaryNotes}
                        onChange={(e) => setDietaryNotes(e.target.value)}
                        placeholder="Vegetarian, gluten-free, allergies..."
                        maxLength={300}
                        className="w-full rounded border px-3 py-2 text-sm focus:outline-none"
                        style={inputStyle}
                      />
                    </div>
                  )}

                  {/* Guest Wish */}
                  <div>
                    <label className="block text-xs uppercase tracking-[0.14em] mb-1.5" style={{ color: theme.palette.textMuted }}>
                      Leave a Wish for the Couple (Optional)
                    </label>
                    <textarea
                      rows={3}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Write a note or blessing for the newlyweds..."
                      maxLength={600}
                      className="w-full rounded border px-3 py-2 text-sm focus:outline-none resize-none"
                      style={inputStyle}
                    />
                  </div>

                  {error && (
                    <p
                      className={`rounded border px-3 py-2 text-xs ${
                        theme.isDark
                          ? 'border-red-400/40 bg-red-500/10 text-red-400'
                          : 'border-red-300 bg-red-50 text-red-700'
                      }`}
                    >
                      {error}
                    </p>
                  )}

                  <div className="pt-1 flex items-center justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={handleClose}
                      className="rounded-full border px-5 py-2.5 text-xs uppercase tracking-[0.16em] transition-opacity hover:opacity-80 cursor-pointer"
                      style={{ borderColor: theme.palette.border, color: theme.palette.textMuted }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="rounded-full px-6 py-2.5 text-xs uppercase tracking-[0.2em] font-medium transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
                      style={{
                        backgroundColor: theme.palette.accent,
                        color: theme.isDark ? '#0D0D10' : '#FFFFFF',
                      }}
                    >
                      {submitting ? 'Sending...' : 'Send RSVP'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
