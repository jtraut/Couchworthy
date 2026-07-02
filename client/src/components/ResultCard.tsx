import AvailabilityBadges from './AvailabilityBadges';
import { posterUrl, titleOf, yearOf } from '../lib/format';
import type { TmdbTitle, WatchProviders } from '../lib/types';

interface ResultCardProps {
  item: TmdbTitle;
  providers?: WatchProviders;
  showRentBuy?: boolean;
  onSeen: (item: TmdbTitle) => void;
  onNotInterested: (item: TmdbTitle) => void;
  onSave: (item: TmdbTitle) => void;
  saved?: boolean;
  blurb?: string;
  featured?: boolean;
}

// One recommendation. `featured` renders the larger Top-3 treatment.
export default function ResultCard({
  item,
  providers,
  showRentBuy,
  onSeen,
  onNotInterested,
  onSave,
  saved,
  blurb,
  featured,
}: ResultCardProps) {
  const poster = posterUrl(item.poster_path, featured ? 'w500' : 'w342');
  const year = yearOf(item);
  const rating = item.vote_average ? item.vote_average.toFixed(1) : null;

  return (
    <div
      className={`group flex flex-col overflow-hidden rounded-xl border border-couch-border bg-couch-card transition hover:border-couch-accent/40 ${
        featured ? 'sm:flex-row' : ''
      }`}
    >
      <div className={`relative shrink-0 bg-couch-surface ${featured ? 'sm:w-40' : ''}`}>
        {poster ? (
          <img
            src={poster}
            alt={titleOf(item)}
            loading="lazy"
            className={`h-full w-full object-cover ${featured ? 'aspect-[2/3] sm:h-full' : 'aspect-[2/3]'}`}
          />
        ) : (
          <div className="flex aspect-[2/3] items-center justify-center text-slate-600">No poster</div>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3">
        <div>
          <h3 className="font-semibold leading-tight">
            {titleOf(item)} {year && <span className="font-normal text-slate-400">({year})</span>}
          </h3>
          {rating && <p className="text-xs text-slate-500">★ {rating} TMDB</p>}
        </div>

        {/* "Why this fits" (LLM) takes the spotlight on featured cards; the
            overview stays as secondary context. */}
        {featured && blurb && <p className="text-sm font-medium text-couch-accent">“{blurb}”</p>}
        {featured && item.overview && (
          <p className="line-clamp-3 text-sm text-slate-400">{item.overview}</p>
        )}

        <div className="mt-auto pt-1">
          <AvailabilityBadges providers={providers} showRentBuy={showRentBuy} />
        </div>

        <div className="flex gap-1.5 pt-1">
          <button
            onClick={() => onSeen(item)}
            className="flex-1 rounded-md border border-couch-border px-2 py-1 text-xs text-slate-300 hover:bg-couch-surface"
            title="Mark as seen — hides it from future picks"
          >
            ✓ Seen
          </button>
          <button
            onClick={() => onSave(item)}
            aria-pressed={saved}
            className={`flex-1 rounded-md border px-2 py-1 text-xs transition ${
              saved
                ? 'border-couch-accent bg-couch-accent/15 text-couch-accent'
                : 'border-couch-border text-slate-300 hover:bg-couch-surface'
            }`}
            title={saved ? 'Saved — click to remove from your list' : 'Save for later'}
          >
            {saved ? '★ Saved' : '☆ Save'}
          </button>
          <button
            onClick={() => onNotInterested(item)}
            className="flex-1 rounded-md border border-couch-border px-2 py-1 text-xs text-slate-300 hover:bg-couch-surface"
            title="Not interested — hides it from future picks"
          >
            👎 Not for me
          </button>
        </div>
      </div>
    </div>
  );
}
