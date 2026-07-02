// Shared server-side types.

export type Provider = 'anthropic' | 'openai';

export interface Era {
  gte?: string;
  lte?: string;
}

// Structured discovery filters — mirrors the client's ParsedQuery so the LLM
// parse result drops straight into the existing pipeline.
export interface ParsedQuery {
  genres: number[];
  excludeGenres: number[];
  maxRuntime: number | null;
  era: Era | null;
  notes: string[];
  text: string;
  source?: string;
}

export interface BlurbTitle {
  id: number;
  title: string;
  year?: string;
  overview?: string;
}

// Error carrying an HTTP status for the Express error middleware.
export interface AppError extends Error {
  status?: number;
  tmdb?: unknown;
}

export function httpError(message: string, status: number): AppError {
  const err = new Error(message) as AppError;
  err.status = status;
  return err;
}
