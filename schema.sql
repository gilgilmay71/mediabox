-- ============================================
-- MEDIABOX — Schema completo de Supabase
-- Proyecto: vrguerpylegaaodwrqlf
-- ============================================

-- ─────────────────────────────────────────
-- 1. USUARIOS / ADMIN
-- ─────────────────────────────────────────
create table if not exists public.admin_users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  role text default 'admin',
  created_at timestamptz default now()
);

-- ─────────────────────────────────────────
-- 2. CONFIGURACIÓN GLOBAL DE LA APP
-- ─────────────────────────────────────────
create table if not exists public.app_settings (
  key text primary key,
  value text,
  description text,
  updated_at timestamptz default now()
);

insert into public.app_settings (key, value, description) values
  ('app_name', 'MediaBox', 'Nombre de la app'),
  ('app_version', '1.0.0', 'Versión actual'),
  ('tmdb_api_key', '', 'API Key de TMDB'),
  ('rd_api_key', '', 'API Key de Real-Debrid'),
  ('default_language', 'es', 'Idioma por defecto'),
  ('default_region', 'ES', 'Región por defecto'),
  ('stremio_url', 'https://api.strem.io', 'URL base de Stremio'),
  ('admin_pin', '1234', 'PIN para acceder al panel admin'),
  ('maintenance_mode', 'false', 'Modo mantenimiento')
on conflict (key) do nothing;

-- ─────────────────────────────────────────
-- 3. LISTAS M3U / IPTV
-- ─────────────────────────────────────────
create table if not exists public.playlists (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text default 'm3u', -- m3u | xtream
  url text,
  username text,
  password text,
  server_url text,
  is_active boolean default true,
  last_synced timestamptz,
  channel_count int default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

insert into public.playlists (name, type, url, is_active) values
  ('IPTV España (iptv-org)', 'm3u', 'https://iptv-org.github.io/iptv/countries/es.m3u', true)
on conflict do nothing;

-- ─────────────────────────────────────────
-- 4. CANALES DE TV
-- ─────────────────────────────────────────
create table if not exists public.channels (
  id uuid primary key default gen_random_uuid(),
  playlist_id uuid references public.playlists(id) on delete cascade,
  name text not null,
  logo_url text,
  group_title text,
  stream_url text not null,
  epg_id text,
  is_favorite boolean default false,
  created_at timestamptz default now()
);

-- ─────────────────────────────────────────
-- 5. WATCHLIST (ver más tarde)
-- ─────────────────────────────────────────
create table if not exists public.watchlist (
  id uuid primary key default gen_random_uuid(),
  tmdb_id int not null,
  media_type text not null, -- movie | tv
  title text not null,
  poster_path text,
  overview text,
  vote_average numeric(3,1),
  added_at timestamptz default now()
);

-- ─────────────────────────────────────────
-- 6. HISTORIAL DE REPRODUCCIÓN
-- ─────────────────────────────────────────
create table if not exists public.watch_history (
  id uuid primary key default gen_random_uuid(),
  tmdb_id int,
  media_type text, -- movie | tv | channel
  title text not null,
  poster_path text,
  season int,
  episode int,
  progress_seconds int default 0,
  duration_seconds int,
  watched_at timestamptz default now()
);

-- ─────────────────────────────────────────
-- 7. CONTROL REMOTO (realtime)
-- ─────────────────────────────────────────
create table if not exists public.remote_control (
  id uuid primary key default gen_random_uuid(),
  device_id text not null,
  command text not null, -- play | pause | stop | seek | volume | navigate
  payload jsonb default '{}',
  executed boolean default false,
  created_at timestamptz default now()
);

-- ─────────────────────────────────────────
-- 8. DISPOSITIVOS REGISTRADOS
-- ─────────────────────────────────────────
create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  device_id text unique not null,
  name text not null, -- "TV Salón", "Móvil", "PC"
  type text default 'tv', -- tv | mobile | pc
  last_seen timestamptz default now(),
  is_online boolean default false,
  current_content jsonb default '{}'
);

-- ─────────────────────────────────────────
-- 9. NOTAS DEL PROYECTO (gestor)
-- ─────────────────────────────────────────
create table if not exists public.project_notes (
  id uuid primary key default gen_random_uuid(),
  content text not null,
  created_at timestamptz default now()
);

-- ─────────────────────────────────────────
-- 10. TAREAS DEL PROYECTO (gestor)
-- ─────────────────────────────────────────
create table if not exists public.project_tasks (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phase text not null,
  status text default 'pending', -- pending | progress | done
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

insert into public.project_tasks (name, phase, status) values
  ('Instalar Expo + React Native', 'Fase 1 — MVP', 'pending'),
  ('Configurar Supabase (tablas)', 'Fase 1 — MVP', 'pending'),
  ('Pantalla Home con cards', 'Fase 1 — MVP', 'pending'),
  ('Sección IPTV con M3U', 'Fase 1 — MVP', 'pending'),
  ('Conectar TMDB API', 'Fase 1 — MVP', 'pending'),
  ('Integrar Real-Debrid + Stremio', 'Fase 1 — MVP', 'pending'),
  ('Sección YouTube', 'Fase 2 — Multimedia', 'pending'),
  ('Sección Música', 'Fase 2 — Multimedia', 'pending'),
  ('Sección Podcast', 'Fase 2 — Multimedia', 'pending'),
  ('Panel Admin oculto', 'Fase 3 — Admin', 'pending'),
  ('Control remoto en tiempo real', 'Fase 3 — Admin', 'pending'),
  ('Gestión M3U desde admin', 'Fase 3 — Admin', 'pending')
on conflict do nothing;

-- ─────────────────────────────────────────
-- 11. CREDENCIALES DEL PROYECTO (gestor)
-- ─────────────────────────────────────────
create table if not exists public.project_credentials (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  value text,
  created_at timestamptz default now()
);

insert into public.project_credentials (name, value) values
  ('Supabase URL', 'https://vrguerpylegaaodwrqlf.supabase.co'),
  ('Supabase Anon Key', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'),
  ('TMDB API Key', '(pendiente — tmdb.org)'),
  ('Real-Debrid API Key', '(pendiente — real-debrid.com/apitoken)'),
  ('GitHub Repo', '(pendiente — crear repo)')
on conflict do nothing;

-- ─────────────────────────────────────────
-- REALTIME — habilitar para control remoto
-- ─────────────────────────────────────────
alter publication supabase_realtime add table public.remote_control;
alter publication supabase_realtime add table public.devices;

-- ─────────────────────────────────────────
-- RLS — Row Level Security (básico)
-- ─────────────────────────────────────────
alter table public.app_settings enable row level security;
alter table public.playlists enable row level security;
alter table public.watchlist enable row level security;
alter table public.watch_history enable row level security;
alter table public.remote_control enable row level security;
alter table public.devices enable row level security;
alter table public.project_tasks enable row level security;
alter table public.project_notes enable row level security;
alter table public.project_credentials enable row level security;

-- Políticas abiertas para uso personal (sin auth de usuarios)
create policy "allow_all_app_settings" on public.app_settings for all using (true);
create policy "allow_all_playlists" on public.playlists for all using (true);
create policy "allow_all_watchlist" on public.watchlist for all using (true);
create policy "allow_all_watch_history" on public.watch_history for all using (true);
create policy "allow_all_remote_control" on public.remote_control for all using (true);
create policy "allow_all_devices" on public.devices for all using (true);
create policy "allow_all_project_tasks" on public.project_tasks for all using (true);
create policy "allow_all_project_notes" on public.project_notes for all using (true);
create policy "allow_all_project_credentials" on public.project_credentials for all using (true);
create policy "allow_all_channels" on public.channels for all using (true);

