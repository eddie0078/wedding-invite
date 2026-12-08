import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Film, RefreshCw } from 'lucide-react';
import type { PublicInvitation } from '@wedding/shared';
import { api, ApiError } from '../lib/api';
import { WeddingMoviePlayer } from '../components/player';

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; invitation: PublicInvitation }
  | { status: 'not-found' }
  | { status: 'error'; message: string };

export default function InvitePage() {
  const { slug } = useParams<{ slug: string }>();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!slug) {
      setState({ status: 'not-found' });
      return;
    }

    let cancelled = false;
    setState({ status: 'loading' });

    api
      .getPublicInvitation(slug)
      .then((invitation) => {
        if (cancelled) return;
        setState({ status: 'ready', invitation });
        document.title = `${invitation.partner1Name} & ${invitation.partner2Name} — Wedding Invitation`;
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) {
          setState({ status: 'not-found' });
        } else {
          setState({
            status: 'error',
            message: err instanceof Error ? err.message : 'Unable to load this invitation.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [slug, retryCount]);

  if (state.status === 'loading') {
    return (
      <main className="min-h-[100dvh] bg-[#0E0C0B] text-[#F4EFE6] flex flex-col items-center justify-center p-8 text-center">
        <div className="relative flex flex-col items-center gap-6">
          <div className="h-20 w-20 rounded-full border border-[#C5A059]/35 flex items-center justify-center animate-pulse">
            <Film className="h-7 w-7 text-[#C5A059]/80" />
          </div>
          <div className="space-y-2.5 flex flex-col items-center">
            <div className="h-2.5 w-32 rounded-full bg-white/10 animate-pulse" />
            <div className="h-7 w-60 rounded-full bg-white/10 animate-pulse" />
            <div className="h-2.5 w-40 rounded-full bg-white/10 animate-pulse" />
          </div>
          <p className="text-xs uppercase tracking-[0.28em] text-[#A7A095]">
            Preparing Your Invitation
          </p>
        </div>
      </main>
    );
  }

  if (state.status === 'not-found') {
    return (
      <main className="min-h-[100dvh] bg-[#0E0C0B] text-[#F4EFE6] flex flex-col items-center justify-center p-8 text-center">
        <div className="max-w-md space-y-5">
          <p className="text-xs uppercase tracking-[0.3em] text-[#C5A059]">404 · Not Found</p>
          <h1
            className="text-4xl sm:text-5xl font-normal"
            style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
          >
            Invitation Not Found
          </h1>
          <p className="text-sm text-[#A7A095] leading-relaxed">
            We couldn&apos;t find a wedding invitation at{' '}
            <span className="text-[#F4EFE6]">/invite/{slug}</span>. Please check the link from your
            hosts or create your own cinematic invitation.
          </p>
          <div className="pt-2">
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-full border border-[#C5A059]/50 px-6 py-2.5 text-xs uppercase tracking-[0.2em] text-[#FAF6EE] transition-colors hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#C5A059]" />
              <span>Return Home</span>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (state.status === 'error') {
    return (
      <main className="min-h-[100dvh] bg-[#0E0C0B] text-[#F4EFE6] flex flex-col items-center justify-center p-8 text-center">
        <div className="max-w-md space-y-5">
          <p className="text-xs uppercase tracking-[0.3em] text-[#C5A059]">Connection Issue</p>
          <h1
            className="text-4xl font-normal"
            style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
          >
            Couldn&apos;t Load Invitation
          </h1>
          <p className="text-sm text-[#A7A095] leading-relaxed">{state.message}</p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setRetryCount((n) => n + 1)}
              className="inline-flex items-center gap-2 rounded-full bg-[#C5A059] px-6 py-2.5 text-xs uppercase tracking-[0.2em] font-medium text-[#0E0C0B] transition-opacity hover:opacity-90 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Try Again</span>
            </button>
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-2.5 text-xs uppercase tracking-[0.2em] text-[#FAF6EE] hover:bg-white/10"
            >
              <span>Home</span>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return <WeddingMoviePlayer invitation={state.invitation} />;
}
