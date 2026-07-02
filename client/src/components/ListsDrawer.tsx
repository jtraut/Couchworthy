import { posterUrl } from '../lib/format';
import { MOVIE_GENRES } from '../lib/genres';
import type { Interaction, InteractionStatus } from '../lib/types';

export interface ListTab {
  key: string;
  label: string;
  items: Interaction[];
  empty: string;
}

interface ListsDrawerProps {
  open: boolean;
  tabs: ListTab[];
  active: string;
  onSelect: (key: string) => void;
  onClose: () => void;
  onRemove: (rec: Interaction) => void; // deletes the record → un-blacklists / un-saves
  onMarkSeen: (rec: Interaction) => void; // only offered on saved (watchlist) rows
}

// The "Remove" button reads differently per list: for the blacklists it's the
// undo path ("no longer hidden — can be recommended again").
function removeLabel(status: InteractionStatus): string {
  return status === 'watchlist' ? 'Remove' : 'Un-hide';
}
function removeTitle(status: InteractionStatus): string {
  if (status === 'watchlist') return 'Remove from Saved';
  if (status === 'watched') return 'Remove from Seen — it can be recommended again';
  return 'No longer "not for me" — it can be recommended again';
}

const genreText = (rec: Interaction): string =>
  (rec.genreIds || [])
    .map((id) => MOVIE_GENRES[id])
    .filter(Boolean)
    .slice(0, 2)
    .join(' · ');

// Tabbed view of the user's saved + blacklisted titles, browsable from the
// header. Renders from the snapshot stored on each record (title/poster/year/
// genres) so it needs no extra fetches; every row is removable so a mis-click or
// changed mind is easy to undo.
export default function ListsDrawer({
  open,
  tabs,
  active,
  onSelect,
  onClose,
  onRemove,
  onMarkSeen,
}: ListsDrawerProps) {
  if (!open) return null;
  const current = tabs.find((t) => t.key === active) ?? tabs[0];
  const items = current?.items ?? [];

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <aside className="relative z-50 flex h-full w-full max-w-md flex-col overflow-y-auto bg-couch-surface p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Your lists</h2>
          <button onClick={onClose} className="rounded-md px-2 py-1 text-slate-400 hover:bg-couch-card">
            ✕
          </button>
        </div>

        {/* Tabs */}
        <div className="mb-4 flex gap-1 rounded-lg border border-couch-border bg-couch-card p-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => onSelect(t.key)}
              className={`flex-1 rounded-md px-2 py-1.5 text-xs font-medium transition ${
                active === t.key
                  ? 'bg-couch-accent/15 text-couch-accent'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.label} <span className="opacity-70">{t.items.length}</span>
            </button>
          ))}
        </div>

        {items.length === 0 ? (
          <p className="mt-8 text-center text-sm text-slate-500">{current?.empty}</p>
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
                      {rec.status === 'watchlist' && (
                        <button
                          onClick={() => onMarkSeen(rec)}
                          className="rounded-md border border-couch-border px-2 py-1 text-xs text-slate-300 hover:bg-couch-surface"
                          title="Mark as seen"
                        >
                          ✓ Seen it
                        </button>
                      )}
                      <button
                        onClick={() => onRemove(rec)}
                        className="rounded-md border border-couch-border px-2 py-1 text-xs text-slate-400 hover:bg-couch-surface"
                        title={removeTitle(rec.status)}
                      >
                        {removeLabel(rec.status)}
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
