import { useState, useEffect, useCallback } from 'react';
import { tmdb } from '../lib/tmdb';
import { watchlistDB, historyDB } from '../lib/supabase';

/**
 * useTmdb
 * Hook centralizado para películas y series.
 * Carga trending, popular, top_rated y búsqueda.
 * Sincroniza watchlist e historial con Supabase.
 *
 * @param {'movie'|'tv'} type
 */
export function useTmdb(type = 'movie') {
  const [trending,  setTrending]  = useState([]);
  const [popular,   setPopular]   = useState([]);
  const [topRated,  setTopRated]  = useState([]);
  const [genres,    setGenres]    = useState([]);
  const [loading,   setLoading]   = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const [t, p, r, g] = await Promise.all([
          tmdb.trending(type),
          tmdb.popular(type),
          tmdb.topRated(type),
          tmdb.genres(type),
        ]);
        if (cancelled) return;
        setTrending(t.results  || []);
        setPopular(p.results   || []);
        setTopRated(r.results  || []);
        setGenres(g.genres     || []);
      } catch (e) {
        console.warn('useTmdb error:', e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [type]);

  // Búsqueda
  const search = useCallback(async (query) => {
    if (!query.trim()) return [];
    const res = await tmdb.search(query);
    return (res.results || []).filter(i => i.media_type === type || !i.media_type);
  }, [type]);

  // Detalle completo (para DetailScreen)
  const getDetail = useCallback((id) => tmdb.detail(type, id), [type]);

  // Watchlist
  const toggleWatchlist = useCallback(async (item) => {
    const inList = await watchlistDB.has(item.id, type);
    if (inList) {
      await watchlistDB.remove(item.id, type);
      return false;
    }
    await watchlistDB.add({
      tmdb_id:      item.id,
      media_type:   type,
      title:        item.title || item.name,
      poster_path:  item.poster_path,
      overview:     item.overview,
      vote_average: item.vote_average,
    });
    return true;
  }, [type]);

  return { trending, popular, topRated, genres, loading, search, getDetail, toggleWatchlist };
}

/**
 * useTmdbDetail
 * Carga el detalle completo de un título.
 */
export function useTmdbDetail(type, id) {
  const [detail,      setDetail]      = useState(null);
  const [inWatchlist, setInWatchlist] = useState(false);
  const [progress,    setProgress]    = useState(null);
  const [loading,     setLoading]     = useState(true);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const [det, inList, prog] = await Promise.all([
          tmdb.detail(type, id),
          watchlistDB.has(id, type),
          historyDB.getProgress(id, type),
        ]);
        if (cancelled) return;
        setDetail(det);
        setInWatchlist(inList);
        setProgress(prog);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [type, id]);

  const toggleWatchlist = useCallback(async () => {
    if (!detail) return;
    if (inWatchlist) {
      await watchlistDB.remove(detail.id, type);
      setInWatchlist(false);
    } else {
      await watchlistDB.add({
        tmdb_id:      detail.id,
        media_type:   type,
        title:        detail.title || detail.name,
        poster_path:  detail.poster_path,
        overview:     detail.overview,
        vote_average: detail.vote_average,
      });
      setInWatchlist(true);
    }
  }, [detail, inWatchlist, type]);

  return { detail, inWatchlist, progress, loading, toggleWatchlist };
}
