import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ─────────────────────────────────────────
// CLIENTE
// ─────────────────────────────────────────
const SUPABASE_URL      = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage:          AsyncStorage,
    autoRefreshToken: true,
    persistSession:   true,
  },
  realtime: {
    params: { eventsPerSecond: 10 },
  },
});

// ─────────────────────────────────────────
// DEVICE ID — identificador único del dispositivo
// Se genera una sola vez y se persiste en AsyncStorage
// ─────────────────────────────────────────
export async function getDeviceId() {
  let id = await AsyncStorage.getItem('mediabox_device_id');
  if (!id) {
    id = 'mb_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now();
    await AsyncStorage.setItem('mediabox_device_id', id);
  }
  return id;
}

// ─────────────────────────────────────────
// USER STATE — sincronización cross-device
// Guarda dónde estaba el usuario al salir
// ─────────────────────────────────────────
export const userStateDB = {
  // Registra/actualiza el dispositivo y su estado
  upsert: async (deviceId, data = {}) =>
    supabase.from('user_state').upsert(
      { device_id: deviceId, last_seen: new Date().toISOString(), is_online: true, ...data },
      { onConflict: 'device_id' }
    ),

  // Obtiene el estado guardado de este dispositivo
  get: (deviceId) =>
    supabase.from('user_state').select('*').eq('device_id', deviceId).single(),

  // Marca el dispositivo como offline al cerrar la app
  setOffline: (deviceId) =>
    supabase.from('user_state').update({
      is_online: false,
      last_seen: new Date().toISOString(),
    }).eq('device_id', deviceId),

  // Lista todos los dispositivos (para el panel admin)
  getAllDevices: () =>
    supabase.from('user_state').select('*').order('last_seen', { ascending: false }),
};

// ─────────────────────────────────────────
// APP SETTINGS
// ─────────────────────────────────────────
export const settingsDB = {
  getAll: () =>
    supabase.from('app_settings').select('*'),

  get: (key) =>
    supabase.from('app_settings').select('value').eq('key', key).single(),

  set: (key, value) =>
    supabase.from('app_settings').update({
      value,
      updated_at: new Date().toISOString(),
    }).eq('key', key),

  // Carga todas las settings en un objeto { key: value }
  asMap: async () => {
    const { data } = await supabase.from('app_settings').select('key, value');
    return Object.fromEntries((data || []).map(r => [r.key, r.value]));
  },
};

// ─────────────────────────────────────────
// PLAYLISTS M3U / IPTV
// ─────────────────────────────────────────
export const playlistsDB = {
  getAll: () =>
    supabase.from('playlists').select('*').eq('is_active', true).order('created_at'),

  add: (item) =>
    supabase.from('playlists').insert(item).select().single(),

  update: (id, data) =>
    supabase.from('playlists').update({ ...data, updated_at: new Date().toISOString() }).eq('id', id),

  remove: (id) =>
    supabase.from('playlists').delete().eq('id', id),

  // Marca cuándo se sincronizó y cuántos canales tiene
  markSynced: (id, channelCount) =>
    supabase.from('playlists').update({
      last_synced:   new Date().toISOString(),
      channel_count: channelCount,
      updated_at:    new Date().toISOString(),
    }).eq('id', id),
};

// ─────────────────────────────────────────
// CANALES DE TV
// ─────────────────────────────────────────
export const channelsDB = {
  getByPlaylist: (playlistId) =>
    supabase.from('channels').select('*').eq('playlist_id', playlistId).order('sort_order'),

  getFavorites: (deviceId) =>
    supabase
      .from('channel_favorites')
      .select('channel_id, channels(*)')
      .eq('device_id', deviceId),

  toggleFavorite: async (channelId, deviceId) => {
    const { data } = await supabase
      .from('channel_favorites')
      .select('id')
      .eq('channel_id', channelId)
      .eq('device_id', deviceId);

    if (data && data.length > 0) {
      return supabase.from('channel_favorites').delete()
        .eq('channel_id', channelId).eq('device_id', deviceId);
    }
    return supabase.from('channel_favorites').insert({ channel_id: channelId, device_id: deviceId });
  },

  // Inserta canales en bloque tras parsear M3U
  bulkInsert: (channels) =>
    supabase.from('channels').insert(channels),

  // Borra todos los canales de una playlist (antes de re-sincronizar)
  clearByPlaylist: (playlistId) =>
    supabase.from('channels').delete().eq('playlist_id', playlistId),
};

// ─────────────────────────────────────────
// WATCHLIST
// ─────────────────────────────────────────
export const watchlistDB = {
  getAll: () =>
    supabase.from('watchlist').select('*').order('added_at', { ascending: false }),

  add: (item) =>
    supabase.from('watchlist').insert(item),

  remove: (tmdbId, mediaType) =>
    supabase.from('watchlist').delete().eq('tmdb_id', tmdbId).eq('media_type', mediaType),

  has: async (tmdbId, mediaType) => {
    const { data } = await supabase
      .from('watchlist').select('id')
      .eq('tmdb_id', tmdbId).eq('media_type', mediaType);
    return !!(data && data.length > 0);
  },
};

// ─────────────────────────────────────────
// HISTORIAL DE REPRODUCCIÓN
// ─────────────────────────────────────────
export const historyDB = {
  getAll: (limit = 20) =>
    supabase.from('watch_history').select('*')
      .order('watched_at', { ascending: false }).limit(limit),

  getByDevice: (deviceId, limit = 20) =>
    supabase.from('watch_history').select('*')
      .eq('device_id', deviceId)
      .order('watched_at', { ascending: false }).limit(limit),

  add: (item) =>
    supabase.from('watch_history').insert(item).select().single(),

  updateProgress: (id, progressSeconds, completed = false) =>
    supabase.from('watch_history').update({
      progress_seconds: progressSeconds,
      completed,
    }).eq('id', id),

  // Obtiene el progreso de un título específico
  getProgress: async (tmdbId, mediaType, season, episode) => {
    let query = supabase.from('watch_history').select('*')
      .eq('tmdb_id', tmdbId).eq('media_type', mediaType);
    if (season)  query = query.eq('season', season);
    if (episode) query = query.eq('episode', episode);
    const { data } = await query.order('watched_at', { ascending: false }).limit(1);
    return data?.[0] || null;
  },
};

// ─────────────────────────────────────────
// PODCAST
// ─────────────────────────────────────────
export const podcastDB = {
  getSubs: () =>
    supabase.from('podcast_subscriptions').select('*')
      .eq('is_active', true).order('added_at'),

  subscribe: (feed) =>
    supabase.from('podcast_subscriptions').upsert(feed, { onConflict: 'feed_url' }),

  unsubscribe: (feedUrl) =>
    supabase.from('podcast_subscriptions').update({ is_active: false }).eq('feed_url', feedUrl),

  getProgress: (feedUrl, episodeGuid) =>
    supabase.from('podcast_progress').select('*')
      .eq('feed_url', feedUrl).eq('episode_guid', episodeGuid).single(),

  saveProgress: (data) =>
    supabase.from('podcast_progress').upsert(
      { ...data, updated_at: new Date().toISOString() },
      { onConflict: 'feed_url,episode_guid' }
    ),
};

// ─────────────────────────────────────────
// CONTROL REMOTO — Realtime
// ─────────────────────────────────────────
export const remoteDB = {
  // Envía un comando a un dispositivo
  send: (deviceId, command, payload = {}) =>
    supabase.from('remote_control').insert({ device_id: deviceId, command, payload }),

  // Escucha comandos entrantes en tiempo real
  listen: (deviceId, callback) =>
    supabase
      .channel('remote-' + deviceId)
      .on('postgres_changes', {
        event:  'INSERT',
        schema: 'public',
        table:  'remote_control',
        filter: `device_id=eq.${deviceId}`,
      }, (payload) => callback(payload.new))
      .subscribe(),

  // Marca un comando como ejecutado
  markExecuted: (id) =>
    supabase.from('remote_control').update({ executed: true }).eq('id', id),
};

// ─────────────────────────────────────────
// REALTIME — Escucha cambios en user_state
// Útil para ver otros dispositivos online
// ─────────────────────────────────────────
export const presenceDB = {
  listenDevices: (callback) =>
    supabase
      .channel('presence-devices')
      .on('postgres_changes', {
        event:  '*',
        schema: 'public',
        table:  'user_state',
      }, (payload) => callback(payload))
      .subscribe(),
};
