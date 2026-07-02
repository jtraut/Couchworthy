import { posterUrl } from '../lib/format';
import { MOVIE_GENRES } from '../lib/genres';
import type { Interaction } from '../lib/types';

interface SavedDrawerProps {
  open: boolean;
  items: Interaction[];
  onClose: () => void;
  onRemove: (rec: Interaction) => void;
  onSeen: (rec: Interaction) => void;
}

// "Save for later" list, browsable from the header. Renders from the snapshot
// stored on each watchlist record (title/poster/year/genres) so it works with
// no extra fetches.
export default function SavedDrawer({ open, items, onClose, onRemove, onSeen }: SavedDrawerProps) {
  if (!open) return null;

  const genreText = (rec: Interaction) =>
    (rec.genreIds || [])
      .map((id) => MOVIE_GENRES[id])
      .filter(Boolean)
      .slice(0, 2)
      .join(' · ');

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <aside className="relative z-50 flex h-full w-full max-w-md flex-col overflow-y-auto bg-couch-surface p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">
            Saved for later <span className="text-sm font-normal text-slate-500">({items.length})</span>
          </h2>
          <button onClick={onClose} className="rounded-md px-2 py-1 text-slate-400 hover:bg-couch-card">
            ✕
          </button>
        </div>

        {items.length === 0 ? (
          <p className="mt-8 text-center text-sm text-slate-500">
            Nothing saved yet. Hit <span className="text-couch-accent">☆ Save</span> on any pick and it
            lands here.
          </p>
        ) : (
          <ul className="space-y-3">
            {items.map((rec) => {
              const poster = posterUrl(rec.posterPath, 'w154');
              return (
                <li
                  key={`${rec.mediaType}:${rec.titleId}`}
                  className="flex gap-3 rounded-lg border border-couch-border bg-couch-card p-2"
                >
                  <div className="h-24 w-16 shrink-0 overflow-hidden rounded bg-couch-surface">
                    {poster ? (
                      <img src={poster} alt={rec.title || ''} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[10px] text-slate-600">
                        No poster
                      </div>
                    )}
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col">
                    <p className="truncate font-medium">
                      {rec.title || 'Untitled'}{' '}
                      {rec.year && <span className="font-normal text-slate-400">({rec.year})</span>}
                    </p>
                    {genreText(rec) && <p className="text-xs text-slate-500">{genreText(rec)}</p>}

                    <div className="mt-auto flex gap-2 pt-2">
                      <button
                        onClick={() => onSeen(rec)}
                        className="rounded-md border border-couch-border px-2 py-1 text-xs text-slate-300 hover:bg-couch-surface"
                        title="Mark as seen"
                      >
                        ✓ Seen it
                      </button>
                      <button
                        onClick={() => onRemove(rec)}
                        className="rounded-md border border-couch-border px-2 py-1 text-xs text-slate-400 hover:bg-couch-surface"
                        title="Remove from saved"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </aside>
    </div>
  );
}
