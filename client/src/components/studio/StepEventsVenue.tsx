import { CalendarClock, MapPin, Plus, Shirt, Sparkles, Trash2 } from 'lucide-react';
import type { ManageInvitation, ScheduleEvent, UpdateInvitationInput } from '@wedding/shared';

interface StepEventsVenueProps {
  invitation: ManageInvitation;
  onPatch: (patch: UpdateInvitationInput) => void;
}

const PRESET_TITLES = ['Ceremony', 'Cocktail Hour', 'Reception & Dinner', 'Welcome Drinks'];

function createEmptyEvent(index: number, defaultVenue: string): ScheduleEvent {
  return {
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: PRESET_TITLES[index] || 'Celebration Event',
    time: index === 0 ? '4:30 PM' : index === 1 ? '5:30 PM' : '7:00 PM',
    venueName: defaultVenue || '',
    notes: '',
  };
}

export default function StepEventsVenue({ invitation, onPatch }: StepEventsVenueProps) {
  const schedule = invitation.schedule ?? [];

  const handleEventChange = (id: string, field: keyof ScheduleEvent, value: string) => {
    const next = schedule.map((ev) => (ev.id === id ? { ...ev, [field]: value } : ev));
    onPatch({ schedule: next });
  };

  const handleAddEvent = () => {
    if (schedule.length >= 6) return;
    const next = [...schedule, createEmptyEvent(schedule.length, invitation.venueName)];
    onPatch({ schedule: next });
  };

  const handleRemoveEvent = (id: string) => {
    const next = schedule.filter((ev) => ev.id !== id);
    onPatch({ schedule: next });
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#C5A059]">
          Chapter II
        </p>
        <h2
          className="mt-1 text-3xl font-medium text-[#2C2420]"
          style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
        >
          Events &amp; Venue
        </h2>
        <p className="mt-1.5 text-sm text-[#6E625B]">
          Give guests effortless access to your venue, Google Maps directions, dress code, and
          day-of timeline.
        </p>
      </div>

      {/* Primary Venue Details */}
      <div className="rounded-2xl border border-[#C5A059]/25 bg-white p-5 sm:p-6 shadow-[0_6px_24px_-16px_rgba(44,36,32,0.16)] space-y-4">
        <div className="flex items-center gap-2 text-sm font-medium text-[#2C2420]">
          <MapPin className="w-4 h-4 text-[#C5A059]" />
          <span>Primary Venue</span>
        </div>

        <div>
          <label className="block text-xs font-medium uppercase tracking-[0.14em] text-[#6E625B] mb-1.5">
            Venue Name
          </label>
          <input
            type="text"
            value={invitation.venueName}
            onChange={(e) => onPatch({ venueName: e.target.value })}
            placeholder="Villa Aurelia Conservatory"
            maxLength={160}
            className="w-full rounded-xl border border-[#2C2420]/15 bg-[#FAF7F2]/60 px-3.5 py-2.5 text-sm text-[#2C2420] placeholder:text-[#6E625B]/50 focus:border-[#C5A059] focus:bg-white focus:outline-none transition-colors"
          />
        </div>

        <div>
          <label className="block text-xs font-medium uppercase tracking-[0.14em] text-[#6E625B] mb-1.5">
            Street Address
          </label>
          <input
            type="text"
            value={invitation.venueAddress}
            onChange={(e) => onPatch({ venueAddress: e.target.value })}
            placeholder="142 Cypress Ridge Road, Napa Valley, CA 94558"
            maxLength={300}
            className="w-full rounded-xl border border-[#2C2420]/15 bg-[#FAF7F2]/60 px-3.5 py-2.5 text-sm text-[#2C2420] placeholder:text-[#6E625B]/50 focus:border-[#C5A059] focus:bg-white focus:outline-none transition-colors"
          />
        </div>

        <div>
          <label className="block text-xs font-medium uppercase tracking-[0.14em] text-[#6E625B] mb-1.5">
            Google Maps Link
          </label>
          <input
            type="url"
            value={invitation.venueMapUrl}
            onChange={(e) => onPatch({ venueMapUrl: e.target.value })}
            placeholder="https://maps.google.com/?q=..."
            maxLength={500}
            className="w-full rounded-xl border border-[#2C2420]/15 bg-[#FAF7F2]/60 px-3.5 py-2.5 text-sm text-[#2C2420] placeholder:text-[#6E625B]/50 focus:border-[#C5A059] focus:bg-white focus:outline-none transition-colors"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#C5A059]/15">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-[#6E625B] mb-1.5">
              <Shirt className="w-3.5 h-3.5 text-[#C5A059]" />
              <span>Dress Code</span>
            </label>
            <input
              type="text"
              value={invitation.dressCode}
              onChange={(e) => onPatch({ dressCode: e.target.value })}
              placeholder="Black-Tie Optional / Garden Formal"
              maxLength={120}
              className="w-full rounded-xl border border-[#2C2420]/15 bg-[#FAF7F2]/60 px-3.5 py-2.5 text-sm text-[#2C2420] placeholder:text-[#6E625B]/50 focus:border-[#C5A059] focus:bg-white focus:outline-none transition-colors"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-[#6E625B] mb-1.5">
              <CalendarClock className="w-3.5 h-3.5 text-[#C5A059]" />
              <span>RSVP Deadline</span>
            </label>
            <input
              type="text"
              value={invitation.rsvpDeadline}
              onChange={(e) => onPatch({ rsvpDeadline: e.target.value })}
              placeholder="August 15, 2026"
              maxLength={60}
              className="w-full rounded-xl border border-[#2C2420]/15 bg-[#FAF7F2]/60 px-3.5 py-2.5 text-sm text-[#2C2420] placeholder:text-[#6E625B]/50 focus:border-[#C5A059] focus:bg-white focus:outline-none transition-colors"
            />
          </div>
        </div>
      </div>

      {/* Dynamic Event Schedule */}
      <div className="rounded-2xl border border-[#C5A059]/25 bg-white p-5 sm:p-6 shadow-[0_6px_24px_-16px_rgba(44,36,32,0.16)] space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-[#2C2420]">
              <Sparkles className="w-4 h-4 text-[#C5A059]" />
              <span>Order of Events</span>
            </div>
            <p className="text-xs text-[#6E625B] mt-0.5">
              Add 1–3 key moments (e.g., Ceremony, Cocktail Hour, Reception).
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddEvent}
            disabled={schedule.length >= 6}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#C5A059]/60 bg-[#FAF7F2] px-3.5 py-1.5 text-xs font-medium text-[#2C2420] hover:bg-[#C5A059]/15 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#C5A059]" />
            <span>Add Event</span>
          </button>
        </div>

        {schedule.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#C5A059]/40 bg-[#FAF7F2]/60 p-6 text-center">
            <p className="text-sm text-[#6E625B]">No schedule items yet.</p>
            <button
              type="button"
              onClick={handleAddEvent}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#2C2420] px-4 py-2 text-xs font-medium text-[#FAF7F2] hover:bg-[#3f342f] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add First Event</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {schedule.map((ev, idx) => (
              <div
                key={ev.id}
                className="rounded-xl border border-[#2C2420]/10 bg-[#FAF7F2]/55 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-[#C5A059]">
                    Event {idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveEvent(ev.id)}
                    aria-label={`Remove ${ev.title || 'event'}`}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[#6E625B] hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-[#6E625B] mb-1">
                      Event Title
                    </label>
                    <input
                      type="text"
                      value={ev.title}
                      onChange={(e) => handleEventChange(ev.id, 'title', e.target.value)}
                      placeholder="Ceremony"
                      maxLength={80}
                      className="w-full rounded-lg border border-[#2C2420]/15 bg-white px-3 py-2 text-sm text-[#2C2420] focus:border-[#C5A059] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6E625B] mb-1">
                      Time
                    </label>
                    <input
                      type="text"
                      value={ev.time}
                      onChange={(e) => handleEventChange(ev.id, 'time', e.target.value)}
                      placeholder="4:30 PM"
                      maxLength={40}
                      className="w-full rounded-lg border border-[#2C2420]/15 bg-white px-3 py-2 text-sm text-[#2C2420] focus:border-[#C5A059] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#6E625B] mb-1">
                      Location / Space
                    </label>
                    <input
                      type="text"
                      value={ev.venueName}
                      onChange={(e) => handleEventChange(ev.id, 'venueName', e.target.value)}
                      placeholder="The Olive Grove Terrace"
                      maxLength={120}
                      className="w-full rounded-lg border border-[#2C2420]/15 bg-white px-3 py-2 text-sm text-[#2C2420] focus:border-[#C5A059] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6E625B] mb-1">
                      Guest Note (Optional)
                    </label>
                    <input
                      type="text"
                      value={ev.notes ?? ''}
                      onChange={(e) => handleEventChange(ev.id, 'notes', e.target.value)}
                      placeholder="Shuttles depart at 4:00 PM"
                      maxLength={300}
                      className="w-full rounded-lg border border-[#2C2420]/15 bg-white px-3 py-2 text-sm text-[#2C2420] focus:border-[#C5A059] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
