import { useEffect, useState } from 'react';
import { fetchProviders } from '../lib/api';
import type { Profile, ProviderInfo, Provider, Settings, LLMConfig } from '../lib/types';

// Common streaming regions. TMDB supports many more (see /api/regions), but a
// short curated list covers the MVP; the default comes from the browser locale.
const REGIONS: [string, string][] = [
  ['US', 'United States'],
  ['GB', 'United Kingdom'],
  ['CA', 'Canada'],
  ['AU', 'Australia'],
  ['IE', 'Ireland'],
  ['DE', 'Germany'],
  ['FR', 'France'],
  ['ES', 'Spain'],
  ['IT', 'Italy'],
  ['NL', 'Netherlands'],
  ['BR', 'Brazil'],
  ['MX', 'Mexico'],
  ['IN', 'India'],
  ['JP', 'Japan'],
];

interface SettingsDrawerProps {
  open: boolean;
  profile: Profile;
  onClose: () => void;
  onChange: (profile: Profile) => void;
}

export default function SettingsDrawer({ open, profile, onClose, onChange }: SettingsDrawerProps) {
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // (Re)load the provider list whenever the region changes.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchProviders(profile.region)
      .then((data) => {
        if (cancelled) return;
        const list = (data.results || [])
          .sort((a, b) => (a.display_priority ?? 999) - (b.display_priority ?? 999))
          .slice(0, 40);
        setProviders(list);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load services');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, profile.region]);

  const toggleProvider = (id: number) => {
    const has = profile.subscriptions.includes(id);
    onChange({
      ...profile,
      subscriptions: has ? profile.subscriptions.filter((p) => p !== id) : [...profile.subscriptions, id],
    });
  };

  const setSetting = (patch: Partial<Settings>) => {
    onChange({ ...profile, settings: { ...profile.settings, ...patch } });
  };

  const llm = profile.llm;
  const setLLM = (patch: Partial<LLMConfig>) => {
    onChange({ ...profile, llm: { ...llm, ...patch } });
  };
  const modelPlaceholder = llm.provider === 'openai' ? 'gpt-4o' : 'claude-opus-4-8';

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <aside className="relative z-50 flex h-full w-full max-w-md flex-col overflow-y-auto bg-couch-surface p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Settings</h2>
          <button onClick={onClose} className="rounded-md px-2 py-1 text-slate-400 hover:bg-couch-card">
            ✕
          </button>
        </div>

        {/* Region */}
        <label className="mb-4 block">
          <span className="mb-1 block text-sm font-medium text-slate-300">Region</span>
          <select
            value={profile.region}
            onChange={(e) => onChange({ ...profile, region: e.target.value })}
            className="w-full rounded-lg border border-couch-border bg-couch-card px-3 py-2 outline-none focus:border-couch-accent/60"
          >
            {REGIONS.map(([code, name]) => (
              <option key={code} value={code}>
                {name} ({code})
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs text-slate-500">Availability differs by country.</span>
        </label>

        {/* AI (optional, BYO key) */}
        <div className="mb-4 rounded-lg border border-couch-border bg-couch-card p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-medium text-slate-300">AI understanding</span>
            <span className="text-xs text-slate-500">optional</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={llm.provider}
              onChange={(e) => setLLM({ provider: e.target.value as Provider })}
              className="rounded-lg border border-couch-border bg-couch-surface px-2 py-2 text-sm outline-none focus:border-couch-accent/60"
            >
              <option value="anthropic">Anthropic (Claude)</option>
              <option value="openai">OpenAI (GPT)</option>
            </select>
            <input
              value={llm.model}
              onChange={(e) => setLLM({ model: e.target.value })}
              placeholder={modelPlaceholder}
              className="rounded-lg border border-couch-border bg-couch-surface px-2 py-2 text-sm outline-none placeholder:text-slate-600 focus:border-couch-accent/60"
            />
          </div>

          <input
            type="password"
            value={llm.apiKey}
            onChange={(e) => setLLM({ apiKey: e.target.value })}
            placeholder="API key"
            autoComplete="off"
            className="mt-2 w-full rounded-lg border border-couch-border bg-couch-surface px-3 py-2 text-sm outline-none placeholder:text-slate-600 focus:border-couch-accent/60"
          />

          <p className="mt-1 text-xs text-slate-500">
            Stored only in this browser. Powers smarter prompt understanding and a “why this fits” line on
            each top pick. Leave blank to use the built-in keyword parser.
          </p>
        </div>

        {/* Toggles */}
        <div className="mb-4 space-y-2">
          <ToggleRow
            label="Include things I've seen"
            checked={profile.settings.includeWatched}
            onChange={(v) => setSetting({ includeWatched: v })}
          />
          <ToggleRow
            label="Also show rent / buy options"
            checked={profile.settings.showRentBuy}
            onChange={(v) => setSetting({ showRentBuy: v })}
          />
        </div>

        {/* Subscriptions */}
        <div className="flex-1">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-medium text-slate-300">Your services</span>
            <span className="text-xs text-slate-500">{profile.subscriptions.length} selected</span>
          </div>

          {loading && <p className="text-sm text-slate-500">Loading services…</p>}
          {error && <p className="text-sm text-red-400">{error}</p>}

          <div className="grid grid-cols-2 gap-2">
            {providers.map((p) => {
              const active = profile.subscriptions.includes(p.provider_id);
              return (
                <button
                  key={p.provider_id}
                  onClick={() => toggleProvider(p.provider_id)}
                  className={`flex items-center gap-2 rounded-lg border px-2 py-2 text-left text-sm transition ${
                    active
                      ? 'border-couch-accent bg-couch-accent/10 text-slate-100'
                      : 'border-couch-border bg-couch-card text-slate-400 hover:border-slate-500'
                  }`}
                >
                  {p.logo_path && (
                    <img src={`https://image.tmdb.org/t/p/w45${p.logo_path}`} alt="" className="h-6 w-6 rounded" />
                  )}
                  <span className="truncate">{p.provider_name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </aside>
    </div>
  );
}

interface ToggleRowProps {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}

function ToggleRow({ label, checked, onChange }: ToggleRowProps) {
  return (
    <label className="flex cursor-pointer items-center justify-between rounded-lg border border-couch-border bg-couch-card px-3 py-2">
      <span className="text-sm text-slate-300">{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 accent-couch-accent"
      />
    </label>
  );
}
