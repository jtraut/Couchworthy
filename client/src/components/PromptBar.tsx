import { useState } from 'react';

const EXAMPLES = [
  'something funny but not dumb, under 2 hours',
  'a tense thriller from the 90s',
  'feel-good animated movie for family night',
  'scary but nothing too gory',
];

interface PromptBarProps {
  onSubmit: (text: string) => void;
  loading: boolean;
}

// The one prompt box, front and center (spec §6).
export default function PromptBar({ onSubmit, loading }: PromptBarProps) {
  const [value, setValue] = useState('');

  const submit = (text?: string) => {
    const t = (text ?? value).trim();
    onSubmit(t);
  };

  return (
    <div className="space-y-3">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex flex-col gap-2 sm:flex-row"
      >
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="What are you in the mood for?"
          className="flex-1 rounded-lg border border-couch-border bg-couch-surface px-4 py-3 text-base outline-none placeholder:text-slate-500 focus:border-couch-accent/60"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-couch-accent px-5 py-3 font-semibold text-couch-bg transition hover:brightness-110 disabled:opacity-50"
        >
          {loading ? 'Finding…' : 'Find picks'}
        </button>
      </form>

      <div className="flex flex-wrap gap-2">
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            onClick={() => {
              setValue(ex);
              submit(ex);
            }}
            className="rounded-full border border-couch-border px-3 py-1 text-xs text-slate-400 hover:border-couch-accent/40 hover:text-slate-200"
          >
            {ex}
          </button>
        ))}
      </div>
    </div>
  );
}
