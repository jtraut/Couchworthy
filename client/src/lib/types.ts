// Shared domain types for the client. These mirror the data model in
// Couchworthy-spec.md §5 and the shapes the proxy returns.

export type Provider = 'anthropic' | 'openai';
export type MediaType = 'movie' | 'tv';
export type InteractionStatus = 'watched' | 'not_interested' | 'watchlist';

export interface Era {
  gte?: string;
  lte?: string;
}

export interface ParsedQuery {
  genres: number[];
  excludeGenres: number[];
  maxRuntime: number | null;
  era: Era | null;
  notes: string[];
  text: string;
  source?: string;
}

export interface Settings {
  includeWatched: boolean;
  contentTypes: MediaType[];
  showRentBuy: boolean;
}

export interface LLMConfig {
  provider: Provider;
  apiKey: string;
  model: string;
}

export interface TasteVector {
  genres: Record<string, number>;
  keywords: Record<string, number>;
  people: Record<string, number>;
  runtimePref: { mean: number; tolerance: number } | null;
}

export interface Profile {
  region: string;
  subscriptions: number[]; // TMDB provider ids
  settings: Settings;
  llm: LLMConfig;
  tasteVector: TasteVector;
}

export interface Interaction {
  titleId: number;
  mediaType: MediaType;
  status: InteractionStatus;
  rating?: number | null;
  ratedAt?: string | null;
  source?: string;
  updatedAt?: string;
  // Snapshotted metadata (for the future insights dashboard + the saved list).
  genreIds?: number[];
  runtime?: number | null;
  title?: string | null;
  posterPath?: string | null;
  year?: string | null;
}

export type Interactions = Record<string, Interaction>;

// A TMDB discover/search result — only the fields the app touches.
export interface TmdbTitle {
  id: number;
  title?: string;
  name?: string;
  overview?: string;
  poster_path?: string | null;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  genre_ids?: number[];
  media_type?: MediaType;
}

export interface ProviderInfo {
  provider_id: number;
  provider_name: string;
  logo_path?: string | null;
  display_priority?: number;
}

export interface WatchProviders {
  flatrate?: ProviderInfo[];
  rent?: ProviderInfo[];
  buy?: ProviderInfo[];
}

export interface TitleDetails {
  id: number;
  runtime: number | null;
  genreIds: number[];
  title: string | null;
  year: string | null;
}

export interface RecommendResult {
  query: ParsedQuery;
  top: TmdbTitle[];
  bonus: TmdbTitle[];
  availability: Record<number, WatchProviders>;
  blurbs: Record<number, string>;
  mediaType: MediaType;
}
