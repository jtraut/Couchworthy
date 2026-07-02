import { useEffect, useMemo, useState, type ReactNode } from 'react';
import PromptBar from './components/PromptBar';
import Results from './components/Results';
import SettingsDrawer from './components/SettingsDrawer';
import ListsDrawer from './components/ListsDrawer';
import { recommend } from './lib/recommend';
import { fetchHealth, fetchDetails } from './lib/api';
import { titleOf, yearOf } from './lib/format';
import {
  loadProfile,
  saveProfile,
  loadInteractions,
  saveInteraction,
  removeInteraction,
  itemsByStatus,
  blacklistKeys,
  interactionKey,
} from './lib/storage';
import type {
  Profile,
  Interactions,
  RecommendResult,
  TmdbTitle,
  MediaType,
  InteractionStatus,
} from './lib/types';

// Best-effort region default from the browser locale (e.g. "en-US" → "US").
function localeRegion(): string {
  const region = new Intl.Locale(navigator.language || 'en-US').region;
  return region || 'US';
}

interface ApplyStatusArgs {
  id: number;
  mediaType: MediaType;
  genreIds?: number[];
  title?: string | null;
  posterPath?: string | null;
  year?: string | null;
  status: InteractionStatus;
}

export default function App() {
  const [profile, setProfile] = useState<Profile>(() => {
    const p = loadProfile();
    // Only override the default region on a brand-new profile.
    if (!localStorage.getItem('couchworthy:profile')) p.region = localeRegion();
    return p;
  });
  const [interactions, setInteractions] = useState<Interactions>(() => loadInteractions());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [listsOpen, setListsOpen] = useState(false);
  const [listsTab, setListsTab] = useState('saved');
  const [result, setResult] = useState<RecommendResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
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

  const runSearch = async (prompt: string) => {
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
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  // Core status writer, shared by result cards and the Saved drawer. Takes a
  // normalized shape so it works whether the trigger is a live result item or a
  // stored watchlist record.
  const applyStatus = async ({ id, mediaType, genreIds, title, posterPath, year, status }: ApplyStatusArgs) => {
    // Snapshot what we already have in hand (genre_ids + title + poster) so the
    // Lists drawer and future insights dashboard have data without re-fetching.
    // Optimistic + synchronous. Undefined fields are preserved by the merge.
    setInteractions(
      saveInteraction({ titleId: id, mediaType, status, genreIds: genreIds || [], title, posterPath, year }),
    );

    // Drop it from the current results view (watched / not-interested blacklist).
    setResult((prev) =>
      prev
        ? {
            ...prev,
            top: prev.top.filter((t) => t.id !== id),
            bonus: prev.bonus.filter((t) => t.id !== id),
          }
        : prev,
    );

    // Only "watched" needs runtime (for hours-spent insights). Fetch it lazily
    // and merge; failures leave the record intact with runtime unset.
    if (status === 'watched') {
      try {
        const details = await fetchDetails(mediaType, id);
        setInteractions(
          saveInteraction({
            titleId: id,
            mediaType,
            runtime: details.runtime,
            genreIds: details.genreIds?.length ? details.genreIds : genreIds || [],
          }),
        );
      } catch {
        // Keep the record we already saved; runtime stays null.
      }
    }
  };

  const markStatus = (item: TmdbTitle, status: InteractionStatus) =>
    applyStatus({
      id: item.id,
      mediaType: result?.mediaType || 'movie',
      genreIds: item.genre_ids || [],
      title: titleOf(item),
      posterPath: item.poster_path || null,
      year: yearOf(item),
      status,
    });

  // "Save for later" toggle — watchlist status doesn't blacklist, so the card
  // stays in view; the button just reflects saved/unsaved.
  const toggleSave = (item: TmdbTitle) => {
    const mediaType = result?.mediaType || 'movie';
    const alreadySaved = interactions[interactionKey(mediaType, item.id)]?.status === 'watchlist';
    if (alreadySaved) {
      setInteractions(removeInteraction(mediaType, item.id));
    } else {
      setInteractions(
        saveInteraction({
          titleId: item.id,
          mediaType,
          status: 'watchlist',
          genreIds: item.genre_ids || [],
          title: titleOf(item),
          posterPath: item.poster_path || null,
          year: yearOf(item),
        }),
      );
    }
  };

  const saved = useMemo(() => itemsByStatus(interactions, 'watchlist'), [interactions]);
  const seen = useMemo(() => itemsByStatus(interactions, 'watched'), [interactions]);
  const notForMe = useMemo(() => itemsByStatus(interactions, 'not_interested'), [interactions]);

  // Saved title ids for the current media type — powers the ★ state on cards.
  const savedIds = useMemo(() => {
    const mediaType = result?.mediaType || 'movie';
    return new Set(saved.filter((r) => r.mediaType === mediaType).map((r) => r.titleId));
  }, [saved, result?.mediaType]);

  // Only watched / not-interested titles are actually hidden from results —
  // saved-for-later (watchlist) items still surface, so don't count them here.
  const hiddenCount = useMemo(
    () => blacklistKeys(interactions, profile.settings.includeWatched).size,
    [interactions, profile.settings.includeWatched],
  );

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
          <div className="flex items-center gap-2">
            <button
              onClick={() => setListsOpen(true)}
              className="rounded-lg border border-couch-border px-3 py-2 text-sm text-slate-300 hover:bg-couch-surface"
            >
              ★ Lists
              {saved.length > 0 && <span className="ml-1 text-couch-accent">{saved.length}</span>}
            </button>
            <button
              onClick={() => setSettingsOpen(true)}
              className="rounded-lg border border-couch-border px-3 py-2 text-sm text-slate-300 hover:bg-couch-surface"
            >
              ⚙ Settings
              {noServices && <span className="ml-1 text-couch-accent">•</span>}
            </button>
          </div>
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
          onSave={toggleSave}
          savedIds={savedIds}
        />

        {!result && !loading && (
          <p className="text-center text-sm text-slate-600">
            Describe a mood above and get a tight, watchable set of picks.
            {hiddenCount > 0 && ` (${hiddenCount} seen / not-for-me titles hidden.)`}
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

      <ListsDrawer
        open={listsOpen}
        active={listsTab}
        onSelect={setListsTab}
        onClose={() => setListsOpen(false)}
        tabs={[
          { key: 'saved', label: 'Saved', items: saved, empty: 'Nothing saved yet. Hit ☆ Save on any pick.' },
          { key: 'seen', label: 'Seen', items: seen, empty: 'Nothing marked seen yet.' },
          {
            key: 'notfor',
            label: 'Not for me',
            items: notForMe,
            empty: 'Nothing marked “not for me” yet.',
          },
        ]}
        onRemove={(rec) => setInteractions(removeInteraction(rec.mediaType, rec.titleId))}
        onMarkSeen={(rec) =>
          applyStatus({
            id: rec.titleId,
            mediaType: rec.mediaType,
            genreIds: rec.genreIds,
            title: rec.title,
            posterPath: rec.posterPath,
            year: rec.year,
            status: 'watched',
          })
        }
      />
    </div>
  );
}

interface BannerProps {
  tone: 'warn' | 'info' | 'error';
  children: ReactNode;
}

function Banner({ tone, children }: BannerProps) {
  const tones: Record<BannerProps['tone'], string> = {
    warn: 'border-couch-accent/40 bg-couch-accent/10 text-couch-accent',
    info: 'border-couch-accent2/40 bg-couch-accent2/10 text-slate-200',
    error: 'border-red-500/40 bg-red-500/10 text-red-300',
  };
  return <div className={`rounded-lg border px-4 py-3 text-sm ${tones[tone]}`}>{children}</div>;
}
