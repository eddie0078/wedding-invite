import { Check, Crown, Film, Palette, Sparkles, SunMedium } from 'lucide-react';
import { PRO_GATING, THEME_LIST } from '@wedding/shared';
import type {
  ManageInvitation,
  ThemeConfig,
  TransitionStyle,
  UpdateInvitationInput,
} from '@wedding/shared';

interface StepThemeMotionProps {
  invitation: ManageInvitation;
  isPro: boolean;
  onRequireUpgrade: (reason: string) => void;
  onPatch: (patch: UpdateInvitationInput) => void;
}

const TRANSITION_OPTIONS: {
  id: TransitionStyle;
  label: string;
  desc: string;
}[] = [
  {
    id: 'crossfade',
    label: 'Silky Crossfade',
    desc: 'Romantic overlapping dissolve between frames.',
  },
  {
    id: 'dip-to-black',
    label: 'Dip to Black',
    desc: 'Dramatic theatrical cut inspired by 35mm cinema.',
  },
  {
    id: 'blur-dissolve',
    label: 'Soft Blur Dissolve',
    desc: 'Dreamy out-of-focus transition with organic flow.',
  },
];

export default function StepThemeMotion({
  invitation,
  isPro,
  onRequireUpgrade,
  onPatch,
}: StepThemeMotionProps) {
  const handleSelectTheme = (theme: ThemeConfig) => {
    const isProTheme = PRO_GATING.PRO_THEME_IDS.includes(theme.id);
    if (isProTheme && !isPro) {
      onRequireUpgrade(`Upgrade to Pro to unlock the ${theme.name} theme`);
      return;
    }
    onPatch({
      themeId: theme.id,
      transitionStyle: theme.defaultTransition,
      filmGrain: theme.defaultFilmGrain,
      lightLeak: theme.defaultLightLeak,
    });
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#C5A059]">
          Chapter V
        </p>
        <h2
          className="mt-1 text-3xl font-medium text-[#2C2420]"
          style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
        >
          Visual Theme &amp; Motion
        </h2>
        <p className="mt-1.5 text-sm text-[#6E625B]">
          Select an art direction for your film, typography, transitions, and analog texture
          overlays.
        </p>
      </div>

      {/* 4 Theme Cards */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-[#2C2420]">
          <Palette className="w-4 h-4 text-[#C5A059]" />
          <span>Curated Atelier Themes</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {THEME_LIST.map((theme) => {
            const active = invitation.themeId === theme.id;
            const isProTheme = PRO_GATING.PRO_THEME_IDS.includes(theme.id);
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => handleSelectTheme(theme)}
                className={`group relative flex flex-col rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-[#C5A059] bg-white shadow-[0_14px_32px_-18px_rgba(197,160,89,0.65)] ring-1 ring-[#C5A059]/45'
                    : 'border-[#2C2420]/12 bg-white hover:border-[#C5A059]/55'
                }`}
              >
                {/* Mini Theme Specimen Banner */}
                <div
                  className={`relative w-full h-24 rounded-xl overflow-hidden mb-3.5 flex flex-col items-center justify-center px-3 text-center ${theme.cardStyle.textureClass}`}
                  style={{
                    backgroundColor: theme.palette.bg,
                    border: theme.cardStyle.borderStyle,
                  }}
                >
                  <span
                    className="text-[10px] uppercase tracking-[0.2em]"
                    style={{ color: theme.palette.accent, fontFamily: theme.fonts.body }}
                  >
                    {theme.tagline}
                  </span>
                  <span
                    className="mt-1 text-2xl leading-none"
                    style={{ color: theme.palette.text, fontFamily: theme.fonts.display }}
                  >
                    {invitation.partner1Name || 'Elena'} &amp; {invitation.partner2Name || 'Marcus'}
                  </span>

                  {/* Swatches */}
                  <div className="absolute bottom-2 right-2 flex items-center gap-1">
                    {[theme.palette.bg, theme.palette.text, theme.palette.accent].map(
                      (swatch, i) => (
                        <span
                          key={i}
                          className="h-3.5 w-3.5 rounded-full border border-white/60 shadow-xs"
                          style={{ backgroundColor: swatch }}
                        />
                      ),
                    )}
                  </div>

                  {active ? (
                    <span className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#C5A059] text-white shadow-xs">
                      <Check className="w-3 h-3" />
                    </span>
                  ) : isProTheme && !isPro ? (
                    <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-[#2C2420]/85 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#C5A059] backdrop-blur-xs">
                      <Crown className="w-2.5 h-2.5" />
                      Pro
                    </span>
                  ) : null}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#2C2420]">{theme.name}</h3>
                  {isProTheme && (
                    <span className="inline-flex items-center gap-0.5 rounded-full border border-[#C5A059]/40 bg-[#FAF7F2] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#C5A059]">
                      <Crown className="w-2.5 h-2.5" />
                      Pro
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-[#6E625B] leading-relaxed">{theme.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Transition Picker */}
      <div className="rounded-2xl border border-[#C5A059]/25 bg-white p-5 sm:p-6 shadow-[0_6px_24px_-16px_rgba(44,36,32,0.16)] space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-[#2C2420]">
          <Sparkles className="w-4 h-4 text-[#C5A059]" />
          <span>Slide Transition Style</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {TRANSITION_OPTIONS.map((opt) => {
            const active = invitation.transitionStyle === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onPatch({ transitionStyle: opt.id })}
                className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-[#C5A059] bg-[#FAF7F2] ring-1 ring-[#C5A059]/40'
                    : 'border-[#2C2420]/12 bg-white hover:border-[#C5A059]/50'
                }`}
              >
                <div className="text-xs font-semibold text-[#2C2420]">{opt.label}</div>
                <p className="mt-1 text-[11px] text-[#6E625B] leading-snug">{opt.desc}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Analog Overlays */}
      <div className="rounded-2xl border border-[#C5A059]/25 bg-white p-5 sm:p-6 shadow-[0_6px_24px_-16px_rgba(44,36,32,0.16)] space-y-4">
        <div className="flex items-center gap-2 text-sm font-medium text-[#2C2420]">
          <Film className="w-4 h-4 text-[#C5A059]" />
          <span>Cinematic Texture Overlays</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex items-center justify-between gap-3 rounded-xl border border-[#2C2420]/10 bg-[#FAF7F2]/60 p-3.5 cursor-pointer hover:border-[#C5A059]/50 transition-colors">
            <div>
              <div className="text-xs font-semibold text-[#2C2420]">35mm Film Grain</div>
              <p className="text-[11px] text-[#6E625B]">Subtle analog cinema texture</p>
            </div>
            <input
              type="checkbox"
              checked={invitation.filmGrain}
              onChange={(e) => onPatch({ filmGrain: e.target.checked })}
              className="h-4 w-4 accent-[#C5A059] cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between gap-3 rounded-xl border border-[#2C2420]/10 bg-[#FAF7F2]/60 p-3.5 cursor-pointer hover:border-[#C5A059]/50 transition-colors">
            <div className="flex items-start gap-2">
              <SunMedium className="w-4 h-4 text-[#C5A059] mt-0.5 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-[#2C2420]">Warm Light Leak</div>
                <p className="text-[11px] text-[#6E625B]">Soft golden Super 8 lens flare</p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={invitation.lightLeak}
              onChange={(e) => onPatch({ lightLeak: e.target.checked })}
              className="h-4 w-4 accent-[#C5A059] cursor-pointer"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
