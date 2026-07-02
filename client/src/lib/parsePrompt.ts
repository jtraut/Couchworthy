import { GENRE_NAME_TO_ID } from './genres';
import type { ParsedQuery, Era } from './types';

// Deterministic, keyword-based prompt → filters. Phase 1 fallback used whenever
// there's no LLM key (or the LLM call fails). Maps mood words to TMDB genres,
// parses runtime phrases, and picks up era hints.

// Casual mood words → TMDB genre ids. Kept small and legible on purpose.
const MOOD_TO_GENRE: Record<string, number> = {
  funny: 35,
  comedy: 35,
  comedies: 35,
  laugh: 35,
  hilarious: 35,
  scary: 27,
  horror: 27,
  spooky: 27,
  frightening: 27,
  romantic: 10749,
  romance: 10749,
  'rom-com': 35,
  action: 28,
  'action-packed': 28,
  adventure: 12,
  thriller: 53,
  thrilling: 53,
  tense: 53,
  suspenseful: 53,
  mystery: 9648,
  crime: 80,
  drama: 18,
  dramatic: 18,
  'sci-fi': 878,
  scifi: 878,
  'science fiction': 878,
  fantasy: 14,
  animated: 16,
  animation: 16,
  documentary: 99,
  documentaries: 99,
  family: 10751,
  'feel-good': 35,
  western: 37,
  war: 10752,
  historical: 36,
  history: 36,
  musical: 10402,
};

interface Negation {
  re: RegExp;
  note?: string;
  excludeGenre?: number;
}

// Phrases that signal the user wants to EXCLUDE a genre / tone.
const NEGATIONS: Negation[] = [
  { re: /\bnot\s+(too\s+)?(dumb|stupid|silly|cheesy)\b/i, note: 'smart' },
  { re: /\bnothing\s+scary\b/i, excludeGenre: 27 },
  { re: /\bno\s+horror\b/i, excludeGenre: 27 },
  { re: /\bnot\s+sad\b/i, excludeGenre: 18 },
  { re: /\bnothing\s+heavy\b/i, excludeGenre: 18 },
];

function parseRuntime(text: string): number | null {
  // "under 2 hours", "less than 90 min", "under 90 minutes", "sub-2hr"
  const hourMatch = text.match(/(?:under|less than|below|sub[-\s]?|<)\s*(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/i);
  if (hourMatch) return Math.round(parseFloat(hourMatch[1]) * 60);

  const minMatch = text.match(/(?:under|less than|below|<)\s*(\d+)\s*(?:minutes?|mins?|min)\b/i);
  if (minMatch) return parseInt(minMatch[1], 10);

  if (/\bshort\b|\bquick\b/i.test(text)) return 100;
  return null;
}

function parseEra(text: string): Era | null {
  // "90s", "1990s", "from the 80s", "recent", "new", "classic", "old"
  const decade = text.match(/\b(?:19|20)?(\d0)s\b/);
  if (decade) {
    const d = parseInt(decade[1], 10); // e.g. "90" -> 90
    const century = d >= 30 && d <= 99 ? 1900 : 2000; // rough: 30s–90s => 1900s
    const start = century + d;
    return { gte: `${start}-01-01`, lte: `${start + 9}-12-31` };
  }
  if (/\brecent\b|\bnew\b|\blatest\b/i.test(text)) {
    const year = new Date().getFullYear() - 3;
    return { gte: `${year}-01-01` };
  }
  if (/\bclassic\b|\bold\b|\bvintage\b/i.test(text)) {
    return { lte: '1990-12-31' };
  }
  return null;
}

export function parsePrompt(raw: string): ParsedQuery {
  const text = (raw || '').trim();
  const lower = text.toLowerCase();

  const genres = new Set<number>();
  const excludeGenres = new Set<number>();
  const notes: string[] = [];

  // Direct genre names ("comedy", "thriller"…) and mood words.
  for (const [word, id] of Object.entries({ ...GENRE_NAME_TO_ID, ...MOOD_TO_GENRE })) {
    if (new RegExp(`\\b${word.replace(/[-/]/g, '[-\\s]?')}\\b`, 'i').test(lower)) {
      genres.add(id);
    }
  }

  for (const neg of NEGATIONS) {
    if (neg.re.test(text)) {
      if (neg.excludeGenre) excludeGenres.add(neg.excludeGenre);
      if (neg.note) notes.push(neg.note);
    }
  }

  // Don't let an excluded genre also be a positive match.
  for (const id of excludeGenres) genres.delete(id);

  return {
    genres: [...genres],
    excludeGenres: [...excludeGenres],
    maxRuntime: parseRuntime(text),
    era: parseEra(text),
    notes,
    text,
  };
}
