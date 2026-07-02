import type { WatchProviders } from '../lib/types';

// Renders "available on X" labels from a title's watch-provider record.
// flatrate = subscription streaming; rent/buy shown as a clearly-separated tier.

interface AvailabilityBadgesProps {
  providers?: WatchProviders;
  showRentBuy?: boolean;
}

export default function AvailabilityBadges({ providers, showRentBuy }: AvailabilityBadgesProps) {
  if (!providers) return null;
  const flatrate = providers.flatrate || [];
  const rentBuy = showRentBuy ? [...(providers.rent || []), ...(providers.buy || [])] : [];

  // De-dupe rent/buy by provider id.
  const rentBuyUnique = Array.from(new Map(rentBuy.map((p) => [p.provider_id, p])).values());

  if (!flatrate.length && !rentBuyUnique.length) {
    return <p className="text-xs text-slate-500">Not on your services</p>;
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {flatrate.map((p) => (
        <span
          key={`f-${p.provider_id}`}
          className="rounded-full bg-couch-accent2/15 px-2 py-0.5 text-xs font-medium text-couch-accent2 ring-1 ring-couch-accent2/30"
        >
          {p.provider_name}
        </span>
      ))}
      {rentBuyUnique.map((p) => (
        <span
          key={`rb-${p.provider_id}`}
          className="rounded-full bg-slate-700/40 px-2 py-0.5 text-xs text-slate-300 ring-1 ring-slate-600/40"
          title="Rent or buy"
        >
          {p.provider_name} $
        </span>
      ))}
    </div>
  );
}
