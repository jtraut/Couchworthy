import ResultCard from './ResultCard';
import type { RecommendResult, TmdbTitle } from '../lib/types';

interface ResultsProps {
  result: RecommendResult | null;
  showRentBuy?: boolean;
  onSeen: (item: TmdbTitle) => void;
  onNotInterested: (item: TmdbTitle) => void;
  onSave: (item: TmdbTitle) => void;
  savedIds?: Set<number>;
}

// Top 3 hero row + a Bonus ~10 grid. Anti-scroll by design (spec §6).
export default function Results({ result, showRentBuy, onSeen, onNotInterested, onSave, savedIds }: ResultsProps) {
  if (!result) return null;
  const { top, bonus, availability, blurbs } = result;

  if (!top.length && !bonus.length) {
    return (
      <div className="rounded-xl border border-couch-border bg-couch-card p-6 text-center text-slate-400">
        <p>Nothing matched on your services.</p>
        <p className="mt-1 text-sm text-slate-500">
          Try loosening the prompt, adding more services in Settings, or turning on rent/buy.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {top.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-couch-accent">Top picks</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {top.map((item) => (
              <ResultCard
                key={item.id}
                item={item}
                featured
                providers={availability[item.id]}
                showRentBuy={showRentBuy}
                onSeen={onSeen}
                onNotInterested={onNotInterested}
                onSave={onSave}
                saved={savedIds?.has(item.id)}
                blurb={blurbs[item.id]}
              />
            ))}
          </div>
        </section>
      )}

      {bonus.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">Bonus picks</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {bonus.map((item) => (
              <ResultCard
                key={item.id}
                item={item}
                providers={availability[item.id]}
                showRentBuy={showRentBuy}
                onSeen={onSeen}
                onNotInterested={onNotInterested}
                onSave={onSave}
                saved={savedIds?.has(item.id)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
