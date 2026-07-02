// TMDB's movie genre ids are stable, so we ship them statically to power the
// deterministic prompt parser without an extra round-trip. (The server also
// exposes /api/genres if you want the live list for TV.)

export const MOVIE_GENRES: Record<number, string> = {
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
  10770: 'TV Movie',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
};

export const GENRE_NAME_TO_ID: Record<string, number> = Object.fromEntries(
  Object.entries(MOVIE_GENRES).map(([id, name]) => [name.toLowerCase(), Number(id)]),
);
