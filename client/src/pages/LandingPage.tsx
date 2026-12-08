import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  Film,
  KeyRound,
  Music,
  Play,
  Share2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { THEME_LIST } from '@wedding/shared';
import {
  getRecentStudios,
  parseStudioEditLink,
  type SavedStudioEntry,
} from '../components/studio/studioStorage';

export default function LandingPage() {
  const navigate = useNavigate();
  const [manageOpen, setManageOpen] = useState(false);
  const [pasteLink, setPasteLink] = useState('');
  const [manualSlug, setManualSlug] = useState('');
  const [manualToken, setManualToken] = useState('');
  const [manageError, setManageError] = useState<string | null>(null);
  const [recentStudios] = useState<SavedStudioEntry[]>(() => getRecentStudios());

  useEffect(() => {
    if (!manageOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setManageOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [manageOpen]);

  const handleOpenExisting = (e: React.FormEvent) => {
    e.preventDefault();
    setManageError(null);

    if (pasteLink.trim()) {
      const parsed = parseStudioEditLink(pasteLink);
      if (parsed) {
        navigate(`/studio/${encodeURIComponent(parsed.slug)}?token=${encodeURIComponent(parsed.token)}`);
        return;
      }
      setManageError(
        'Could not find a studio slug and token in that link. Paste the full /studio/... ?token=... URL or enter them below.',
      );
      return;
    }

    const slug = manualSlug.trim().toLowerCase();
    const token = manualToken.trim();
    if (!slug || !token) {
      setManageError('Please paste your private edit link, or enter both your slug and edit token.');
      return;
    }

    navigate(`/studio/${encodeURIComponent(slug)}?token=${encodeURIComponent(token)}`);
  };

  return (
    <div
      className="min-h-screen bg-[#FAF7F2] text-[#2C2420] theme-linen-texture"
      style={{ fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif" }}
    >
      {/* Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#C5A059]/20 bg-[#FAF7F2]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <Link to="/" className="flex items-center gap-2.5 group">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#C5A059]/60 bg-white text-[#C5A059] shadow-2xs">
              <Sparkles className="w-4 h-4" />
            </span>
            <span
              className="text-2xl font-medium tracking-[0.04em] text-[#2C2420]"
              style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
            >
              Lumière
            </span>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-4">
            <Link
              to="/invite/demo-elena-marcus"
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium tracking-wide text-[#6E625B] hover:text-[#2C2420] transition-colors"
            >
              <Play className="w-3.5 h-3.5 text-[#C5A059]" />
              <span>Watch Sample</span>
            </Link>

            <button
              type="button"
              onClick={() => setManageOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#C5A059]/45 bg-white px-3.5 py-2 text-xs font-medium text-[#2C2420] hover:border-[#C5A059] hover:bg-[#FAF7F2] transition-colors cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#C5A059]" />
              <span>Manage Existing</span>
            </button>

            <Link
              to="/create"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#2C2420] px-4 py-2 text-xs font-medium text-[#FAF7F2] hover:bg-[#3f342f] transition-colors shadow-xs"
            >
              <span>Create Movie</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#C5A059]" />
            </Link>
          </nav>
        </div>
      </header>

      {/* Editorial Hero */}
      <main>
        <section className="relative overflow-hidden">
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-5 py-16 sm:px-8 lg:grid-cols-12 lg:py-24">
            {/* Left Editorial Copy */}
            <div className="lg:col-span-7 space-y-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#C5A059]/40 bg-white/90 px-4 py-1.5 text-[11px] font-medium uppercase tracking-[0.2em] text-[#6E625B] shadow-2xs">
                <Film className="w-3.5 h-3.5 text-[#C5A059]" />
                <span>Bespoke Wedding Cinema Atelier</span>
              </div>

              <h1
                className="text-5xl font-medium leading-[1.06] tracking-tight text-[#2C2420] sm:text-6xl lg:text-[68px]"
                style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
              >
                Turn your pre-wedding portraits into a{' '}
                <em className="font-normal italic text-[#9A7835]">cinematic</em> invitation.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-[#6E625B] sm:text-lg">
                Pair your favorite photographs with romantic music, fluid Ken Burns motion, and a
                tactile letterpress finale complete with live countdown, maps, calendar invite, and
                effortless guest RSVPs.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link
                  to="/create"
                  className="inline-flex items-center gap-2.5 rounded-full bg-[#2C2420] px-7 py-3.5 text-sm font-medium text-[#FAF7F2] shadow-[0_14px_30px_-14px_rgba(44,36,32,0.55)] hover:bg-[#3f342f] transition-all"
                >
                  <span>Create Your Wedding Movie</span>
                  <ArrowRight className="w-4 h-4 text-[#C5A059]" />
                </Link>

                <Link
                  to="/invite/demo-elena-marcus"
                  className="inline-flex items-center gap-2 rounded-full border border-[#C5A059]/55 bg-white px-6 py-3.5 text-sm font-medium text-[#2C2420] hover:border-[#C5A059] hover:bg-[#FAF7F2] transition-colors"
                >
                  <Play className="w-4 h-4 fill-[#C5A059] text-[#C5A059]" />
                  <span>Watch Sample Movie</span>
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-[#6E625B]">
                <span>No guest app required</span>
                <span className="text-[#C5A059]">•</span>
                <span>WhatsApp &amp; iMessage ready</span>
                <span className="text-[#C5A059]">•</span>
                <span>Built-in RSVPs &amp; QR print kit</span>
              </div>
            </div>

            {/* Right Stylized Cinema Mockup */}
            <div className="lg:col-span-5 flex justify-center">
              <div className="relative">
                {/* Soft Champagne Aura */}
                <div
                  className="pointer-events-none absolute -inset-8 rounded-full opacity-55 blur-3xl"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(197,160,89,0.28) 0%, rgba(250,247,242,0) 70%)',
                  }}
                />

                {/* Phone Cinema Frame */}
                <div className="relative w-[290px] sm:w-[310px] aspect-[9/16] rounded-[40px] border-[7px] border-[#2C2420] bg-[#161311] shadow-[0_32px_70px_-24px_rgba(44,36,32,0.55)] overflow-hidden">
                  {/* Ambient Editorial Backdrop */}
                  <div
                    className="absolute inset-0 ambient-breathe"
                    style={{
                      background:
                        'radial-gradient(circle at 50% 24%, rgba(212,175,55,0.28) 0%, rgba(44,36,32,0.88) 54%, #120F0D 100%)',
                    }}
                  />
                  <div className="absolute inset-0 film-grain-overlay opacity-30" />
                  <div className="absolute inset-0 light-leak-overlay opacity-45" />

                  {/* Inner Gold Hairline */}
                  <div className="absolute inset-3.5 rounded-[28px] border border-[#C5A059]/40 pointer-events-none" />

                  {/* Segmented Story Progress */}
                  <div className="relative z-10 flex gap-1.5 px-6 pt-5">
                    <div className="h-[2px] flex-1 rounded-full bg-white" />
                    <div className="h-[2px] flex-1 rounded-full bg-white/80" />
                    <div className="h-[2px] flex-1 rounded-full bg-white/30" />
                    <div className="h-[2px] flex-1 rounded-full bg-white/30" />
                  </div>

                  {/* Mockup Content */}
                  <div className="relative z-10 flex h-[calc(100%-26px)] flex-col items-center justify-between px-7 py-8 text-center text-[#FAF7F2]">
                    <div className="space-y-2">
                      <p className="text-[10px] uppercase tracking-[0.26em] text-[#D8BC83]">
                        Together with their families
                      </p>
                      <h2
                        className="text-4xl font-normal leading-tight"
                        style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                      >
                        Elena
                        <span className="block text-xl italic text-[#C5A059] my-0.5">&amp;</span>
                        Marcus
                      </h2>
                    </div>

                    {/* Wax Seal CTA Preview */}
                    <Link
                      to="/invite/demo-elena-marcus"
                      className="group flex flex-col items-center gap-3"
                    >
                      <div className="relative flex h-20 w-20 items-center justify-center rounded-full border border-[#C5A059]/80 bg-[#C5A059]/20 backdrop-blur-sm shadow-[0_0_30px_rgba(197,160,89,0.3)] group-hover:scale-105 transition-transform">
                        <div className="absolute inset-1.5 rounded-full border border-[#FAF7F2]/35" />
                        <span
                          className="text-xl tracking-[0.12em] text-[#FAF7F2]"
                          style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                        >
                          E&amp;M
                        </span>
                      </div>
                      <span className="rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-[11px] tracking-[0.14em] uppercase backdrop-blur-xs group-hover:bg-white/20 transition-colors">
                        Tap to Watch Demo
                      </span>
                    </Link>

                    <div className="space-y-1">
                      <p className="text-[11px] uppercase tracking-[0.2em] text-[#FAF7F2]/85">
                        October 18, 2026
                      </p>
                      <p className="text-[11px] text-[#FAF7F2]/65">
                        Villa Aurelia • Napa Valley
                      </p>
                      <div className="pt-2 inline-flex items-center gap-1.5 text-[10px] text-[#D8BC83]">
                        <Music className="w-3 h-3" />
                        <span>Piano Reverie • Sound On</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3-Step Process Showcase */}
        <section className="border-y border-[#C5A059]/20 bg-white/75 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="text-center max-w-2xl mx-auto">
              <p className="text-xs font-medium uppercase tracking-[0.22em] text-[#C5A059]">
                Effortless Creation
              </p>
              <h2
                className="mt-2 text-3xl sm:text-4xl font-medium text-[#2C2420]"
                style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
              >
                From Pre-Wedding Shoot to Premiere in Minutes
              </h2>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
              {[
                {
                  step: '01',
                  icon: Upload,
                  title: 'Upload Pre-Wedding Photos',
                  desc: 'Drop in your favorite engagement portraits, arrange your filmstrip, and tap to anchor focal points so every face stays framed.',
                },
                {
                  step: '02',
                  icon: Music,
                  title: 'Add Your Soundtrack & Theme',
                  desc: 'Choose a curated editorial theme and romantic score—or upload your own song and cue it straight to the chorus.',
                },
                {
                  step: '03',
                  icon: Share2,
                  title: 'Share Your Cinema Link',
                  desc: 'Publish to a custom URL with a print-ready QR code, WhatsApp share kit, calendar invite, and live RSVP guest dashboard.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="rounded-2xl border border-[#C5A059]/25 bg-[#FAF7F2]/60 p-6 sm:p-7 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[#C5A059]/40 bg-white text-[#C5A059]">
                        <Icon className="w-5 h-5" />
                      </span>
                      <span
                        className="text-3xl font-light text-[#C5A059]/55"
                        style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                      >
                        {item.step}
                      </span>
                    </div>
                    <h3
                      className="text-2xl font-medium text-[#2C2420]"
                      style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                    >
                      {item.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-[#6E625B]">{item.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4 Editorial Theme Swatches */}
        <section className="py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.22em] text-[#C5A059]">
                  Art Direction
                </p>
                <h2
                  className="mt-1.5 text-3xl sm:text-4xl font-medium text-[#2C2420]"
                  style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                >
                  Four Signature Wedding Aesthetics
                </h2>
              </div>
              <Link
                to="/create"
                className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#2C2420] hover:text-[#C5A059] transition-colors"
              >
                <span>Try all themes in Studio</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#C5A059]" />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {THEME_LIST.map((theme) => (
                <Link
                  key={theme.id}
                  to="/create"
                  className="group rounded-2xl border border-[#C5A059]/25 bg-white p-4 shadow-[0_8px_24px_-18px_rgba(44,36,32,0.2)] hover:border-[#C5A059] hover:-translate-y-0.5 transition-all"
                >
                  <div
                    className={`relative h-32 rounded-xl overflow-hidden flex flex-col items-center justify-center px-3 text-center ${theme.cardStyle.textureClass}`}
                    style={{
                      backgroundColor: theme.palette.bg,
                      border: theme.cardStyle.borderStyle,
                    }}
                  >
                    <span
                      className="text-[9px] uppercase tracking-[0.22em]"
                      style={{ color: theme.palette.accent, fontFamily: theme.fonts.body }}
                    >
                      {theme.tagline}
                    </span>
                    <span
                      className="mt-1 text-2xl"
                      style={{ color: theme.palette.text, fontFamily: theme.fonts.display }}
                    >
                      Elena &amp; Marcus
                    </span>
                    <div className="mt-3 flex items-center gap-1.5">
                      {[theme.palette.bg, theme.palette.text, theme.palette.accent].map(
                        (hex, idx) => (
                          <span
                            key={idx}
                            className="h-3.5 w-3.5 rounded-full border border-white/70 shadow-2xs"
                            style={{ backgroundColor: hex }}
                          />
                        ),
                      )}
                    </div>
                  </div>

                  <div className="mt-3.5">
                    <h3 className="text-sm font-semibold text-[#2C2420] group-hover:text-[#9A7835] transition-colors">
                      {theme.name}
                    </h3>
                    <p className="mt-1 text-xs text-[#6E625B] leading-relaxed">
                      {theme.description}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#C5A059]/20 bg-white/70 py-8">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-4 px-5 sm:px-8 text-xs text-[#6E625B]">
          <div className="flex items-center gap-2">
            <span
              className="text-lg font-medium text-[#2C2420]"
              style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
            >
              Lumière
            </span>
            <span>— Cinematic Wedding Invitation Studio</span>
          </div>
          <div className="flex items-center gap-5">
            <Link to="/invite/demo-elena-marcus" className="hover:text-[#2C2420] transition-colors">
              Sample Movie
            </Link>
            <button
              type="button"
              onClick={() => setManageOpen(true)}
              className="hover:text-[#2C2420] transition-colors cursor-pointer"
            >
              Manage Existing Invite
            </button>
            <Link to="/create" className="font-medium text-[#2C2420] hover:text-[#C5A059]">
              Start Creating →
            </Link>
          </div>
        </div>
      </footer>

      {/* Manage Existing Invite Modal Drawer */}
      {manageOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C2420]/50 p-4 backdrop-blur-xs"
          onClick={() => setManageOpen(false)}
        >
          <div
            className="relative w-full max-w-lg rounded-3xl border border-[#C5A059]/40 bg-[#FAF7F2] p-6 sm:p-8 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setManageOpen(false)}
              aria-label="Close modal"
              className="absolute right-5 top-5 flex h-8 w-8 items-center justify-center rounded-full border border-[#2C2420]/10 bg-white text-[#6E625B] hover:text-[#2C2420] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.2em] text-[#C5A059]">
              <KeyRound className="w-3.5 h-3.5" />
              <span>Returning Couples</span>
            </div>
            <h2
              className="mt-1 text-3xl font-medium text-[#2C2420]"
              style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
            >
              Manage Existing Invitation
            </h2>
            <p className="mt-1 text-xs text-[#6E625B]">
              Paste your private studio edit link or enter your URL slug and edit token to resume
              editing or view guest RSVPs.
            </p>

            {/* Saved Recent Drafts */}
            {recentStudios.length > 0 && (
              <div className="mt-5 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-[#6E625B]">
                  <Clock className="w-3.5 h-3.5 text-[#C5A059]" />
                  <span>Saved on This Device</span>
                </div>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {recentStudios.map((item) => (
                    <button
                      key={item.slug}
                      type="button"
                      onClick={() =>
                        navigate(
                          `/studio/${encodeURIComponent(item.slug)}?token=${encodeURIComponent(
                            item.editToken,
                          )}`,
                        )
                      }
                      className="flex w-full items-center justify-between rounded-xl border border-[#C5A059]/30 bg-white px-3.5 py-2.5 text-left hover:border-[#C5A059] transition-colors cursor-pointer"
                    >
                      <div>
                        <div className="text-xs font-semibold text-[#2C2420]">
                          {item.partner1Name} &amp; {item.partner2Name}
                        </div>
                        <div className="text-[11px] font-mono text-[#6E625B]">/invite/{item.slug}</div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-[#C5A059]" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleOpenExisting} className="mt-5 space-y-4">
              <div>
                <label className="block text-[11px] font-medium uppercase tracking-[0.14em] text-[#6E625B] mb-1.5">
                  Paste Private Edit Link
                </label>
                <input
                  type="text"
                  value={pasteLink}
                  onChange={(e) => setPasteLink(e.target.value)}
                  placeholder="https://.../studio/elena-marcus?token=..."
                  className="w-full rounded-xl border border-[#2C2420]/15 bg-white px-3.5 py-2.5 text-xs text-[#2C2420] placeholder:text-[#6E625B]/50 focus:border-[#C5A059] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-3 text-[11px] uppercase tracking-[0.16em] text-[#6E625B]">
                <span className="h-px flex-1 bg-[#C5A059]/25" />
                <span>or enter manually</span>
                <span className="h-px flex-1 bg-[#C5A059]/25" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#6E625B] mb-1">
                    Invitation Slug
                  </label>
                  <input
                    type="text"
                    value={manualSlug}
                    onChange={(e) => setManualSlug(e.target.value)}
                    placeholder="elena-marcus"
                    className="w-full rounded-xl border border-[#2C2420]/15 bg-white px-3 py-2 text-xs text-[#2C2420] focus:border-[#C5A059] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6E625B] mb-1">
                    Private Edit Token
                  </label>
                  <input
                    type="password"
                    value={manualToken}
                    onChange={(e) => setManualToken(e.target.value)}
                    placeholder="Paste secret token"
                    className="w-full rounded-xl border border-[#2C2420]/15 bg-white px-3 py-2 text-xs text-[#2C2420] focus:border-[#C5A059] focus:outline-none"
                  />
                </div>
              </div>

              {manageError && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {manageError}
                </p>
              )}

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#2C2420] px-5 py-3 text-xs font-medium text-[#FAF7F2] hover:bg-[#3f342f] transition-colors cursor-pointer"
              >
                <span>Open Creator Studio</span>
                <ArrowRight className="w-4 h-4 text-[#C5A059]" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
