import { useEffect, useMemo, useState } from 'react';
import PromptBar from './components/PromptBar.jsx';
import Results from './components/Results.jsx';
import SettingsDrawer from './components/SettingsDrawer.jsx';
import { recommend } from './lib/recommend.js';
import { fetchHealth, fetchDetails } from './lib/api.js';
import { titleOf } from './lib/format.js';
import {
  loadProfile,
  saveProfile,
  loadInteractions,
  saveInteraction,
} from './lib/storage.js';

// Best-effort region default from the browser locale (e.g. "en-US" → "US").
function localeRegion() {
  const region = new Intl.Locale(navigator.language || 'en-US').region;
  return region || 'US';
}

export default function App() {
  const [profile, setProfile] = useState(() => {
    const p = loadProfile();
    // Only override the default region on a brand-new profile.
    if (!localStorage.getItem('couchworthy:profile')) p.region = localeRegion();
    return p;
  });
  const [interactions, setInteractions] = useState(() => loadInteractions());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [tmdbConfigured, setTmdbConfigured] = useState(true);

  // Persist profile changes.
  useEffect(() => {
    saveProfile(profile);
  }, [profile]);

  // Surface a friendly warning if the server has no TMDB key yet.
  useEffect(() => {
    fetchHealth()
      .then((h) => setTmdbConfigured(h.tmdbConfigured))
      .catch(() => setTmdbConfigured(false));
  }, []);

  const noServices = profile.subscriptions.length === 0;

  const runSearch = async (prompt) => {
    if (noServices) {
      setSettingsOpen(true);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await recommend({ prompt, profile, interactions });
      setResult(res);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const markStatus = async (item, status) => {
    const mediaType = result?.mediaType || 'movie';

    // Snapshot what we already have in hand (genre_ids + title) so the future
    // insights dashboard has data without re-fetching. Optimistic + synchronous.
    setInteractions(
      saveInteraction({
        titleId: item.id,
        mediaType,
        status,
        genreIds: item.genre_ids || [],
        title: titleOf(item),
      }),
    );

    // Immediately drop it from the current view so the list stays honest.
    setResult((prev) =>
      prev
        ? {
            ...prev,
            top: prev.top.filter((t) => t.id !== item.id),
            bonus: prev.bonus.filter((t) => t.id !== item.id),
          }
        : prev,
    );

    // Only "watched" needs runtime (for hours-spent insights). Fetch it lazily
    // and merge; failures leave the record intact with runtime unset.
    if (status === 'watched') {
      try {
        const details = await fetchDetails(mediaType, item.id);
        setInteractions(
          saveInteraction({
            titleId: item.id,
            mediaType,
            runtime: details.runtime,
            genreIds: details.genreIds?.length ? details.genreIds : item.genre_ids || [],
          }),
        );
      } catch {
        // Keep the record we already saved; runtime stays null.
      }
    }
  };

  const seenCount = useMemo(() => Object.keys(interactions).length, [interactions]);

  return (
    <div className="min-h-screen">
      <header className="border-b border-couch-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-2">
            <img src="/couch.svg" alt="" className="h-8 w-8" />
            <div>
              <h1 className="text-lg font-bold leading-none">Couchworthy</h1>
              <p className="text-xs text-slate-500">what should we watch tonight?</p>
            </div>
          </div>
          <button
            onClick={() => setSettingsOpen(true)}
            className="rounded-lg border border-couch-border px-3 py-2 text-sm text-slate-300 hover:bg-couch-surface"
          >
            ⚙ Settings
            {noServices && <span className="ml-1 text-couch-accent">•</span>}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
        {!tmdbConfigured && (
          <Banner tone="warn">
            The server has no TMDB key yet. Copy <code>server/.env.example</code> to{' '}
            <code>server/.env</code>, add a free key from themoviedb.org, and restart the proxy.
          </Banner>
        )}

        {noServices && tmdbConfigured && (
          <Banner tone="info">
            First things first —{' '}
            <button className="underline" onClick={() => setSettingsOpen(true)}>
              pick your streaming services
            </button>{' '}
            so we only recommend what you can actually watch.
          </Banner>
        )}

        <PromptBar onSubmit={runSearch} loading={loading} />

        {error && <Banner tone="error">{error}</Banner>}

        <Results
          result={result}
          showRentBuy={profile.settings.showRentBuy}
          onSeen={(item) => markStatus(item, 'watched')}
          onNotInterested={(item) => markStatus(item, 'not_interested')}
        />

        {!result && !loading && (
          <p className="text-center text-sm text-slate-600">
            Describe a mood above and get a tight, watchable set of picks.
            {seenCount > 0 && ` (${seenCount} titles hidden from your history.)`}
          </p>
        )}
      </main>

      <footer className="mx-auto max-w-6xl px-4 py-8 text-center text-xs text-slate-600">
        Streaming data by{' '}
        <a href="https://www.themoviedb.org/" className="underline" target="_blank" rel="noreferrer">
          TMDB
        </a>{' '}
        and{' '}
        <a href="https://www.justwatch.com/" className="underline" target="_blank" rel="noreferrer">
          JustWatch
        </a>
        . This product uses the TMDB API but is not endorsed or certified by TMDB.
      </footer>

      <SettingsDrawer
        open={settingsOpen}
        profile={profile}
        onClose={() => setSettingsOpen(false)}
        onChange={setProfile}
      />
    </div>
  );
}

function Banner({ tone, children }) {
  const tones = {
    warn: 'border-couch-accent/40 bg-couch-accent/10 text-couch-accent',
    info: 'border-couch-accent2/40 bg-couch-accent2/10 text-slate-200',
    error: 'border-red-500/40 bg-red-500/10 text-red-300',
  };
  return <div className={`rounded-lg border px-4 py-3 text-sm ${tones[tone]}`}>{children}</div>;
}
