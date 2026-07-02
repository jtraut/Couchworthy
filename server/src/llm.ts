// LLM relay for Phase 2. The user's own API key is passed per-request from the
// client (BYO-key model) — it's never stored server-side. This module builds the
// prompt-parsing and "why this fits" prompts and calls the chosen provider via
// its official SDK. The deterministic parser on the client remains the fallback
// whenever there's no key or a call fails.

import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import type { Provider, ParsedQuery, BlurbTitle, Era } from './types.js';
import { httpError } from './types.js';

// TMDB movie genres (id → name), mirrored from the client so the model can map
// moods to ids directly.
const MOVIE_GENRES: Record<number, string> = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Science Fiction',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
};

const GENRE_LINES = Object.entries(MOVIE_GENRES)
  .map(([id, name]) => `${id} = ${name}`)
  .join(', ');

// Per the claude-api guidance: default to the most capable model; the user can
// pick a cheaper one (Sonnet/Haiku) from the UI.
const DEFAULT_MODELS: Record<Provider, string> = {
  anthropic: 'claude-opus-4-8',
  openai: 'gpt-4o',
};

interface CompleteArgs {
  provider?: Provider;
  apiKey?: string;
  model?: string;
  system: string;
  user: string;
}

async function complete({ provider = 'anthropic', apiKey, model, system, user }: CompleteArgs): Promise<string> {
  if (!apiKey) {
    throw httpError('No API key provided', 400);
  }
  const chosen = model || DEFAULT_MODELS[provider] || DEFAULT_MODELS.anthropic;

  if (provider === 'openai') {
    const client = new OpenAI({ apiKey });
    const resp = await client.chat.completions.create({
      model: chosen,
      max_tokens: 1024,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    });
    return resp.choices?.[0]?.message?.content ?? '';
  }

  // Default: Anthropic. Trivial single-shot task — no thinking config needed
  // (adaptive thinking is off by default on Opus 4.8) and 1024 tokens is plenty.
  const client = new Anthropic({ apiKey });
  const resp = await client.messages.create({
    model: chosen,
    max_tokens: 1024,
    system,
    messages: [{ role: 'user', content: user }],
  });
  return resp.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('');
}

// Tolerant JSON extraction — strips code fences and grabs the first {...} or [...].
function extractJSON(text: string): unknown {
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1] : text;

  for (const [open, close] of [
    ['{', '}'],
    ['[', ']'],
  ] as const) {
    const start = body.indexOf(open);
    const end = body.lastIndexOf(close);
    if (start !== -1 && end !== -1 && end > start) {
      try {
        return JSON.parse(body.slice(start, end + 1));
      } catch {
        /* try next shape */
      }
    }
  }
  return null;
}

const toIdArray = (v: unknown): number[] =>
  Array.isArray(v) ? v.map(Number).filter((n) => Number.isFinite(n)) : [];

export interface ParseArgs {
  provider?: Provider;
  apiKey?: string;
  model?: string;
  prompt: string;
}

/**
 * Prompt → structured discovery filters. Returns the same shape as the
 * deterministic parsePrompt so downstream code is untouched.
 */
export async function parsePromptLLM({ provider, apiKey, model, prompt }: ParseArgs): Promise<ParsedQuery> {
  const system = `You convert a person's casual "what should we watch tonight" request into structured movie-discovery filters.
Available TMDB genres (id = name): ${GENRE_LINES}.
Return ONLY a JSON object with exactly these keys:
- "genres": array of TMDB genre ids the request is asking for (may be empty)
- "excludeGenres": array of TMDB genre ids to avoid (may be empty)
- "maxRuntime": integer maximum runtime in minutes, or null
- "era": {"gte": "YYYY-MM-DD" or null, "lte": "YYYY-MM-DD" or null}, or null
Infer sensibly (e.g. "not too scary" → exclude Horror; "under 2 hours" → 120; "90s" → 1990-01-01..1999-12-31).
No prose, no code fences.`;

  const text = await complete({ provider, apiKey, model, system, user: prompt });
  const parsed = extractJSON(text) as Record<string, unknown> | null;
  if (!parsed) {
    throw httpError('Could not parse the LLM response', 502);
  }

  const rt = Number(parsed.maxRuntime);
  const rawEra = parsed.era as { gte?: string; lte?: string } | null | undefined;
  const era: Era | null =
    rawEra && (rawEra.gte || rawEra.lte)
      ? { gte: rawEra.gte || undefined, lte: rawEra.lte || undefined }
      : null;

  return {
    genres: toIdArray(parsed.genres),
    excludeGenres: toIdArray(parsed.excludeGenres),
    maxRuntime: Number.isFinite(rt) && rt > 0 ? rt : null,
    era,
    notes: [],
    text: prompt,
    source: 'llm',
  };
}

export interface BlurbsArgs {
  provider?: Provider;
  apiKey?: string;
  model?: string;
  prompt: string;
  titles: BlurbTitle[];
}

/**
 * "Why this fits" one-liners for the Top picks. Returns { [id]: reason }.
 */
export async function writeBlurbsLLM({
  provider,
  apiKey,
  model,
  prompt,
  titles,
}: BlurbsArgs): Promise<Record<string, string>> {
  const list = (titles || [])
    .slice(0, 3)
    .map(
      (t) =>
        `- id ${t.id}: "${t.title}" (${t.year || 'n/a'})${
          t.overview ? ` — ${String(t.overview).slice(0, 200)}` : ''
        }`,
    )
    .join('\n');

  const system = `You explain why each movie fits a viewer's request. For each title write ONE short reason (max 15 words), specific and warm, no spoilers. Return ONLY a JSON object mapping the id (as a string) to its reason. No prose, no code fences.`;
  const user = `Request: "${prompt}"\nTitles:\n${list}`;

  const text = await complete({ provider, apiKey, model, system, user });
  const parsed = (extractJSON(text) as Record<string, unknown>) || {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(parsed)) {
    if (typeof v === 'string' && v.trim()) out[k] = v.trim();
  }
  return out;
}
