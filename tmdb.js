const API_KEY = process.env.EXPO_PUBLIC_TMDB_API_KEY;
const BASE    = 'https://api.themoviedb.org/3';
const IMG     = 'https://image.tmdb.org/t/p';

const get = async (path, params = {}) => {
  const query = new URLSearchParams({ api_key: API_KEY, language: 'es-ES', ...params });
  const res   = await fetch(`${BASE}${path}?${query}`);
  if (!res.ok) throw new Error(`TMDB ${res.status}: ${path}`);
  return res.json();
};

export const tmdb = {
  // Listas
  trending:  (type = 'all')    => get(`/trending/${type}/week`),
  popular:   (type = 'movie')  => get(`/${type}/popular`),
  topRated:  (type = 'movie')  => get(`/${type}/top_rated`),
  upcoming:  ()                => get('/movie/upcoming'),
  nowPlaying:()                => get('/movie/now_playing'),
  onAir:     ()                => get('/tv/on_the_air'),
  airingToday:()               => get('/tv/airing_today'),

  // Géneros
  genres: (type = 'movie')     => get(`/genre/${type}/list`),

  // Por género
  byGenre: (type, genreId, page = 1) =>
    get(`/discover/${type}`, { with_genres: genreId, page }),

  // Búsqueda
  search: (query, page = 1)    => get('/search/multi', { query, page }),
  searchMovie: (query)         => get('/search/movie', { query }),
  searchTv: (query)            => get('/search/tv',    { query }),

  // Detalle completo
  detail: (type, id)           =>
    get(`/${type}/${id}`, { append_to_response: 'videos,credits,similar,recommendations' }),

  // Temporada de serie
  season: (seriesId, season)   =>
    get(`/tv/${seriesId}/season/${season}`),

  // Imágenes
  img:         (path, size = 'w342') => path ? `${IMG}/${size}${path}` : null,
  imgOriginal: (path)                => path ? `${IMG}/original${path}` : null,
  imgW500:     (path)                => path ? `${IMG}/w500${path}` : null,
  imgW780:     (path)                => path ? `${IMG}/w780${path}` : null,

  // Trailer YouTube (primer video de tipo Trailer)
  trailer: (videos = []) =>
    videos.find(v => v.type === 'Trailer' && v.site === 'YouTube')?.key || null,
};
