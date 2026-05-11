// ============================================
// MEDIABOX — Cliente Supabase
// Copiar a: src/lib/supabase.js
// ============================================

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://vrguerpylegaaodwrqlf.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZyZ3VlcnB5bGVnYWFvZHdycWxmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg0NTQzOTAsImV4cCI6MjA5NDAzMDM5MH0.DQ3JLRE2BO9RLvd__L90gezM6cSKXVh9Diyp6RcrQhQ';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  realtime: {
    params: { eventsPerSecond: 10 }
  }
});

// ─── Helpers rápidos ──────────────────────

// Watchlist
export const watchlistDB = {
  getAll: () => supabase.from('watchlist').select('*').order('added_at', { ascending: false }),
  add: (item) => supabase.from('watchlist').insert(item),
  remove: (tmdb_id) => supabase.from('watchlist').delete().eq('tmdb_id', tmdb_id),
  has: (tmdb_id) => supabase.from('watchlist').select('id').eq('tmdb_id', tmdb_id).single(),
};

// Historial
export const historyDB = {
  getAll: () => supabase.from('watch_history').select('*').order('watched_at', { ascending: false }).limit(50),
  add: (item) => supabase.from('watch_history').insert(item),
  updateProgress: (id, seconds) => supabase.from('watch_history').update({ progress_seconds: seconds }).eq('id', id),
};

// Playlists IPTV
export const playlistsDB = {
  getAll: () => supabase.from('playlists').select('*').eq('is_active', true),
  add: (item) => supabase.from('playlists').insert(item),
  remove: (id) => supabase.from('playlists').delete().eq('id', id),
  toggle: (id, active) => supabase.from('playlists').update({ is_active: active }).eq('id', id),
};

// Configuración
export const settingsDB = {
  get: (key) => supabase.from('app_settings').select('value').eq('key', key).single(),
  set: (key, value) => supabase.from('app_settings').update({ value, updated_at: new Date().toISOString() }).eq('key', key),
  getAll: () => supabase.from('app_settings').select('*'),
};

// Control remoto (realtime)
export const remoteDB = {
  send: (device_id, command, payload = {}) =>
    supabase.from('remote_control').insert({ device_id, command, payload }),
  listen: (device_id, callback) =>
    supabase.channel('remote')
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'remote_control',
        filter: `device_id=eq.${device_id}`
      }, callback)
      .subscribe(),
};

// Dispositivos
export const devicesDB = {
  register: (device) => supabase.from('devices').upsert(device, { onConflict: 'device_id' }),
  getAll: () => supabase.from('devices').select('*'),
  setOnline: (device_id, online) => supabase.from('devices').update({ is_online: online, last_seen: new Date().toISOString() }).eq('device_id', device_id),
};

// Tareas del proyecto
export const tasksDB = {
  getAll: () => supabase.from('project_tasks').select('*').order('created_at'),
  updateStatus: (id, status) => supabase.from('project_tasks').update({ status, updated_at: new Date().toISOString() }).eq('id', id),
  add: (task) => supabase.from('project_tasks').insert(task),
};

// Notas del proyecto
export const notesDB = {
  getAll: () => supabase.from('project_notes').select('*').order('created_at', { ascending: false }),
  add: (content) => supabase.from('project_notes').insert({ content }),
  remove: (id) => supabase.from('project_notes').delete().eq('id', id),
};
