import { FeaturedItem } from '../types';

interface TmdbResult {
  id: number;
  title?: string;
  name?: string;
  backdrop_path?: string;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  media_type?: string;
  overview?: string;
}

/**
 * Optional TMDB trending backdrops fetcher matching TmdbTrending.fetch(apiKey).
 * Only called when the user supplies their own TMDB API key in Settings.
 */
export async function fetchTmdbTrending(apiKey: string): Promise<FeaturedItem[]> {
  const key = apiKey.trim();
  if (!key) return [];
  try {
    const res = await fetch(
      `https://api.themoviedb.org/3/trending/all/day?api_key=${encodeURIComponent(key)}`
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: TmdbResult[] };
    const results = data.results ?? [];
    return results
      .filter((o) => Boolean(o.backdrop_path))
      .slice(0, 10)
      .map((o) => {
        const title = o.title || o.name || 'Trending';
        const year = (o.release_date || o.first_air_date || '').slice(0, 4);
        const rating = typeof o.vote_average === 'number' ? o.vote_average : 0;
        const kind = o.media_type === 'tv' ? 'TV Show' : 'Movie';
        const parts: string[] = [];
        if (rating > 0) parts.push(`★ ${rating.toFixed(1)}`);
        if (year) parts.push(year);
        parts.push(kind);
        return {
          id: `tmdb-${o.id}`,
          title,
          subtitle: parts.join('  ·  '),
          description: (o.overview || '').slice(0, 180),
          posterUrl: `https://image.tmdb.org/t/p/w1280${o.backdrop_path}`,
          startSeconds: 0,
          isTmdb: true,
        };
      });
  } catch {
    return [];
  }
}
