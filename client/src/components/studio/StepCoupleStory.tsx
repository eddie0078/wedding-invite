import { Calendar, Clock, Feather, Globe, Heart, Sparkles } from 'lucide-react';
import type { ManageInvitation, UpdateInvitationInput } from '@wedding/shared';

interface StepCoupleStoryProps {
  invitation: ManageInvitation;
  onPatch: (patch: UpdateInvitationInput) => void;
}

const COMMON_TIMEZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Europe/Rome',
  'Asia/Tokyo',
  'Asia/Singapore',
  'Asia/Kolkata',
  'Australia/Sydney',
  'UTC',
];

export default function StepCoupleStory({ invitation, onPatch }: StepCoupleStoryProps) {
  const autoMonogram = `${(invitation.partner1Name || 'E').trim().charAt(0).toUpperCase()}&${(
    invitation.partner2Name || 'M'
  )
    .trim()
    .charAt(0)
    .toUpperCase()}`;

  const displayMonogram = invitation.monogram.trim() || autoMonogram;

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#C5A059]">
          Chapter I
        </p>
        <h2
          className="mt-1 text-3xl font-medium text-[#2C2420]"
          style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
        >
          Couple &amp; Story
        </h2>
        <p className="mt-1.5 text-sm text-[#6E625B]">
          Set the opening title card, wedding date, and editorial voice for your invitation film.
        </p>
      </div>

      {/* Partner Names & Monogram Preview */}
      <div className="rounded-2xl border border-[#C5A059]/25 bg-white p-5 sm:p-6 shadow-[0_6px_24px_-16px_rgba(44,36,32,0.16)] space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium uppercase tracking-[0.14em] text-[#6E625B] mb-1.5">
              Partner 1 Name
            </label>
            <input
              type="text"
              value={invitation.partner1Name}
              onChange={(e) => onPatch({ partner1Name: e.target.value })}
              placeholder="Elena"
              maxLength={80}
              className="w-full rounded-xl border border-[#2C2420]/15 bg-[#FAF7F2]/60 px-3.5 py-2.5 text-sm text-[#2C2420] placeholder:text-[#6E625B]/50 focus:border-[#C5A059] focus:bg-white focus:outline-none transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-medium uppercase tracking-[0.14em] text-[#6E625B] mb-1.5">
              Partner 2 Name
            </label>
            <input
              type="text"
              value={invitation.partner2Name}
              onChange={(e) => onPatch({ partner2Name: e.target.value })}
              placeholder="Marcus"
              maxLength={80}
              className="w-full rounded-xl border border-[#2C2420]/15 bg-[#FAF7F2]/60 px-3.5 py-2.5 text-sm text-[#2C2420] placeholder:text-[#6E625B]/50 focus:border-[#C5A059] focus:bg-white focus:outline-none transition-colors"
            />
          </div>
        </div>

        {/* Monogram Row */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-3 border-t border-[#C5A059]/15">
          <div className="flex items-center gap-4 flex-1">
            <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-[#C5A059]/60 bg-[#FAF7F2] shadow-inner">
              <div className="absolute inset-1 rounded-full border border-[#C5A059]/30" />
              <span
                className="text-xl font-medium tracking-[0.08em] text-[#2C2420]"
                style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
              >
                {displayMonogram}
              </span>
            </div>
            <div className="flex-1">
              <label className="block text-xs font-medium uppercase tracking-[0.14em] text-[#6E625B] mb-1">
                Wax Seal Monogram
              </label>
              <input
                type="text"
                value={invitation.monogram}
                onChange={(e) => onPatch({ monogram: e.target.value })}
                placeholder={autoMonogram}
                maxLength={16}
                className="w-full max-w-[180px] rounded-xl border border-[#2C2420]/15 bg-[#FAF7F2]/60 px-3 py-2 text-sm text-[#2C2420] placeholder:text-[#6E625B]/50 focus:border-[#C5A059] focus:bg-white focus:outline-none transition-colors"
              />
              <p className="mt-1 text-xs text-[#6E625B]">
                Embossed on the opening wax seal and formal invitation card.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Date, Time & Timezone */}
      <div className="rounded-2xl border border-[#C5A059]/25 bg-white p-5 sm:p-6 shadow-[0_6px_24px_-16px_rgba(44,36,32,0.16)] space-y-4">
        <div className="flex items-center gap-2 text-sm font-medium text-[#2C2420]">
          <Calendar className="w-4 h-4 text-[#C5A059]" />
          <span>Celebration Date &amp; Time</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium uppercase tracking-[0.14em] text-[#6E625B] mb-1.5">
              Wedding Date
            </label>
            <input
              type="date"
              value={invitation.weddingDate}
              onChange={(e) => onPatch({ weddingDate: e.target.value })}
              className="w-full rounded-xl border border-[#2C2420]/15 bg-[#FAF7F2]/60 px-3.5 py-2.5 text-sm text-[#2C2420] focus:border-[#C5A059] focus:bg-white focus:outline-none transition-colors"
            />
          </div>

          <div>
            <label className="flex items-center gap-1 text-xs font-medium uppercase tracking-[0.14em] text-[#6E625B] mb-1.5">
              <Clock className="w-3.5 h-3.5 text-[#C5A059]" />
              <span>Start Time</span>
            </label>
            <input
              type="text"
              value={invitation.weddingTime}
              onChange={(e) => onPatch({ weddingTime: e.target.value })}
              placeholder="4:30 PM"
              maxLength={40}
              className="w-full rounded-xl border border-[#2C2420]/15 bg-[#FAF7F2]/60 px-3.5 py-2.5 text-sm text-[#2C2420] placeholder:text-[#6E625B]/50 focus:border-[#C5A059] focus:bg-white focus:outline-none transition-colors"
            />
          </div>

          <div>
            <label className="flex items-center gap-1 text-xs font-medium uppercase tracking-[0.14em] text-[#6E625B] mb-1.5">
              <Globe className="w-3.5 h-3.5 text-[#C5A059]" />
              <span>Timezone</span>
            </label>
            <select
              value={invitation.timezone || 'America/New_York'}
              onChange={(e) => onPatch({ timezone: e.target.value })}
              className="w-full rounded-xl border border-[#2C2420]/15 bg-[#FAF7F2]/60 px-3 py-2.5 text-sm text-[#2C2420] focus:border-[#C5A059] focus:bg-white focus:outline-none transition-colors"
            >
              {(invitation.timezone && !COMMON_TIMEZONES.includes(invitation.timezone)
                ? [invitation.timezone, ...COMMON_TIMEZONES]
                : COMMON_TIMEZONES
              ).map((tz) => (
                <option key={tz} value={tz}>
                  {tz.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Editorial Wording */}
      <div className="rounded-2xl border border-[#C5A059]/25 bg-white p-5 sm:p-6 shadow-[0_6px_24px_-16px_rgba(44,36,32,0.16)] space-y-4">
        <div className="flex items-center gap-2 text-sm font-medium text-[#2C2420]">
          <Feather className="w-4 h-4 text-[#C5A059]" />
          <span>Opening Wording &amp; Story Note</span>
        </div>

        <div>
          <label className="block text-xs font-medium uppercase tracking-[0.14em] text-[#6E625B] mb-1.5">
            Host Line
          </label>
          <input
            type="text"
            value={invitation.hostLine}
            onChange={(e) => onPatch({ hostLine: e.target.value })}
            placeholder="Together with their families"
            maxLength={140}
            className="w-full rounded-xl border border-[#2C2420]/15 bg-[#FAF7F2]/60 px-3.5 py-2.5 text-sm text-[#2C2420] placeholder:text-[#6E625B]/50 focus:border-[#C5A059] focus:bg-white focus:outline-none transition-colors"
          />
        </div>

        <div>
          <label className="flex items-center gap-1 text-xs font-medium uppercase tracking-[0.14em] text-[#6E625B] mb-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#C5A059]" />
            <span>Tagline or Poetic Quote</span>
          </label>
          <input
            type="text"
            value={invitation.tagline}
            onChange={(e) => onPatch({ tagline: e.target.value })}
            placeholder="Two hearts, one golden autumn evening"
            maxLength={200}
            className="w-full rounded-xl border border-[#2C2420]/15 bg-[#FAF7F2]/60 px-3.5 py-2.5 text-sm text-[#2C2420] placeholder:text-[#6E625B]/50 focus:border-[#C5A059] focus:bg-white focus:outline-none transition-colors"
          />
        </div>

        <div>
          <label className="flex items-center gap-1 text-xs font-medium uppercase tracking-[0.14em] text-[#6E625B] mb-1.5">
            <Heart className="w-3.5 h-3.5 text-[#C5A059]" />
            <span>Personal Note for Guests</span>
          </label>
          <textarea
            rows={4}
            value={invitation.storyNote}
            onChange={(e) => onPatch({ storyNote: e.target.value })}
            placeholder="Share a warm welcome message, how you met, or what this celebration means to you..."
            maxLength={1000}
            className="w-full rounded-xl border border-[#2C2420]/15 bg-[#FAF7F2]/60 px-3.5 py-2.5 text-sm text-[#2C2420] placeholder:text-[#6E625B]/50 focus:border-[#C5A059] focus:bg-white focus:outline-none transition-colors resize-none"
          />
          <div className="mt-1 flex justify-end text-[11px] text-[#6E625B]">
            {invitation.storyNote.length} / 1000
          </div>
        </div>
      </div>
    </div>
  );
}
