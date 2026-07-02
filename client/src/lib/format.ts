// TMDB image base + tiny presentation helpers.

const IMG_BASE = 'https://image.tmdb.org/t/p';

export function posterUrl(path: string | null | undefined, size = 'w342'): string | null {
  return path ? `${IMG_BASE}/${size}${path}` : null;
}

export function titleOf(item: { title?: string; name?: string | null }): string {
  return item.title || item.name || 'Untitled';
}

export function yearOf(item: { release_date?: string; first_air_date?: string }): string {
  const date = item.release_date || item.first_air_date || '';
  return date ? date.slice(0, 4) : '';
}

export function runtimeLabel(minutes: number | null | undefined): string {
  if (!minutes) return '';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h${m ? ` ${m}m` : ''}` : `${m}m`;
}
