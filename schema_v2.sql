-- ============================================================
-- MEDIABOX — Schema Supabase v2
-- Proyecto: vrguerpylegaaodwrqlf
-- Ejecutar en: Supabase → SQL Editor → New query
-- ============================================================
-- INSTRUCCIONES:
--   1. Abre Supabase → SQL Editor
--   2. Pega TODO este archivo
--   3. Ejecuta (Run)
--   Las tablas existentes NO se borran (CREATE IF NOT EXISTS)
-- ============================================================


-- ─────────────────────────────────────────
-- EXTENSIONES
-- ─────────────────────────────────────────
create extension if not exists "uuid-ossp";


-- ─────────────────────────────────────────
-- 1. CONFIGURACIÓN GLOBAL
-- ─────────────────────────────────────────
create table if not exists public.app_settings (
  key         text primary key,
  value       text,
  description text,
  updated_at  timestamptz default now()
);

insert into public.app_settings (key, value, description) values
  ('app_name',        'MediaBox',                    'Nombre de la app'),
  ('app_version',     '2.0.0',                       'Versión actual'),
  ('tmdb_api_key',    '859c50c74824069d61c7fc848a8bd905', 'API Key de TMDB'),
  ('rd_api_key',      '3LB3MTAXCNRBEDF7ZTAOV6R54E6JYRDZN7XDJZTMDOQYCUSGFCZQ', 'API Key de Real-Debrid'),
  ('default_language','es',                          'Idioma por defecto'),
  ('default_region',  'ES',                          'Región por defecto'),
  ('admin_pin',       '1234',                        'PIN panel admin'),
  ('maintenance_mode','false',                       'Modo mantenimiento')
on conflict (key) do update set
  value      = excluded.value,
  updated_at = now();


-- ─────────────────────────────────────────
-- 2. ESTADO DE USUARIO (sincronización cross-device)
-- Guarda qué planeta/sección estaba enfocado,
-- preferencias de idioma, volumen, etc.
-- Una fila por device_id
-- ─────────────────────────────────────────
create table if not exists public.user_state (
  device_id        text primary key,
  device_name      text    not null default 'MediaBox',
  device_type      text    not null default 'tv',   -- tv | mobile | web
  last_section     text    default 'iptv',           -- sección activa al cerrar
  last_focused_idx int     default 0,               -- índice planeta enfocado
  volume           int     default 80,              -- 0-100
  language         text    default 'es',
  subtitles        boolean default true,
  quality          text    default 'auto',          -- auto | 720p | 1080p | 4k
  is_online        boolean default false,
  last_seen        timestamptz default now(),
  current_content  jsonb   default '{}',            -- qué reproduce ahora mismo
  created_at       timestamptz default now()
);


-- ─────────────────────────────────────────
-- 3. LISTAS M3U / IPTV
-- ─────────────────────────────────────────
create table if not exists public.playlists (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  type          text default 'm3u',   -- m3u | xtream
  url           text,
  username      text,
  password      text,
  server_url    text,
  is_active     boolean default true,
  last_synced   timestamptz,
  channel_count int default 0,
  created_at    timestamptz default now(),
  updated_at    timestamptz default now()
);

insert into public.playlists (name, type, url, is_active) values
  ('IPTV España (iptv-org)', 'm3u', 'https://iptv-org.github.io/iptv/countries/es.m3u', true)
on conflict do nothing;


-- ─────────────────────────────────────────
-- 4. CANALES DE TV
-- ─────────────────────────────────────────
create table if not exists public.channels (
  id          uuid primary key default gen_random_uuid(),
  playlist_id uuid references public.playlists(id) on delete cascade,
  name        text not null,
  logo_url    text,
  group_title text,
  stream_url  text not null,
  epg_id      text,
  is_favorite boolean default false,
  sort_order  int default 0,
  created_at  timestamptz default now()
);


-- ─────────────────────────────────────────
-- 5. WATCHLIST
-- ─────────────────────────────────────────
create table if not exists public.watchlist (
  id           uuid primary key default gen_random_uuid(),
  tmdb_id      int  not null,
  media_type   text not null,     -- movie | tv
  title        text not null,
  poster_path  text,
  overview     text,
  vote_average numeric(3,1),
  added_at     timestamptz default now(),
  unique(tmdb_id, media_type)
);


-- ─────────────────────────────────────────
-- 6. HISTORIAL DE REPRODUCCIÓN
-- ─────────────────────────────────────────
create table if not exists public.watch_history (
  id               uuid primary key default gen_random_uuid(),
  tmdb_id          int,
  media_type       text,           -- movie | tv | channel | youtube | podcast
  title            text not null,
  poster_path      text,
  season           int,
  episode          int,
  progress_seconds int  default 0,
  duration_seconds int,
  completed        boolean default false,
  device_id        text,           -- desde qué dispositivo se reprodujo
  watched_at       timestamptz default now()
);


-- ─────────────────────────────────────────
-- 7. FAVORITOS DE CANALES (por device)
-- ─────────────────────────────────────────
create table if not exists public.channel_favorites (
  id         uuid primary key default gen_random_uuid(),
  channel_id uuid references public.channels(id) on delete cascade,
  device_id  text,
  added_at   timestamptz default now(),
  unique(channel_id, device_id)
);


-- ─────────────────────────────────────────
-- 8. CONTROL REMOTO REALTIME
-- ─────────────────────────────────────────
create table if not exists public.remote_control (
  id         uuid primary key default gen_random_uuid(),
  device_id  text not null,
  command    text not null,   -- play|pause|stop|seek|volume|navigate|open
  payload    jsonb default '{}',
  executed   boolean default false,
  created_at timestamptz default now()
);


-- ─────────────────────────────────────────
-- 9. SUSCRIPCIONES PODCAST
-- ─────────────────────────────────────────
create table if not exists public.podcast_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  feed_url   text unique not null,
  title      text not null,
  image_url  text,
  is_active  boolean default true,
  added_at   timestamptz default now()
);


-- ─────────────────────────────────────────
-- 10. PROGRESO PODCAST
-- ─────────────────────────────────────────
create table if not exists public.podcast_progress (
  id               uuid primary key default gen_random_uuid(),
  feed_url         text not null,
  episode_guid     text not null,
  episode_title    text,
  progress_seconds int  default 0,
  duration_seconds int,
  completed        boolean default false,
  updated_at       timestamptz default now(),
  unique(feed_url, episode_guid)
);


-- ─────────────────────────────────────────
-- 11. NOTAS Y TAREAS DEL PROYECTO (gestor interno)
-- ─────────────────────────────────────────
create table if not exists public.project_notes (
  id         uuid primary key default gen_random_uuid(),
  content    text not null,
  created_at timestamptz default now()
);

create table if not exists public.project_tasks (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  phase      text not null,
  status     text default 'pending',   -- pending | progress | done
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

insert into public.project_tasks (name, phase, status) values
  ('app.json isTV + LEANBACK',       'Fase 1 — Base TV',    'done'),
  ('constants.js tokens TV/móvil',   'Fase 1 — Base TV',    'done'),
  ('HomeScreen planetas D-pad',      'Fase 1 — Base TV',    'done'),
  ('useRemote hook D-pad',           'Fase 1 — Base TV',    'done'),
  ('Supabase schema v2',             'Fase 1 — Base TV',    'done'),
  ('supabase.js capa de datos',      'Fase 1 — Base TV',    'done'),
  ('useSupabase hooks',              'Fase 1 — Base TV',    'done'),
  ('IptvScreen + M3U parser',        'Fase 2 — Secciones',  'pending'),
  ('MoviesScreen TMDB grid',         'Fase 2 — Secciones',  'pending'),
  ('SeriesScreen TMDB grid',         'Fase 2 — Secciones',  'pending'),
  ('PlayerScreen ExoPlayer',         'Fase 2 — Secciones',  'pending'),
  ('MusicScreen Spotify/Piped',      'Fase 2 — Secciones',  'pending'),
  ('YoutubeScreen Piped API',        'Fase 2 — Secciones',  'pending'),
  ('PodcastScreen feed RSS',         'Fase 2 — Secciones',  'pending'),
  ('AdminScreen Panel completo',     'Fase 3 — Admin',      'pending'),
  ('Control remoto realtime',        'Fase 3 — Admin',      'pending'),
  ('Sincronización cross-device',    'Fase 3 — Admin',      'pending')
on conflict do nothing;


-- ─────────────────────────────────────────
-- REALTIME — tablas que emiten cambios en vivo
-- ─────────────────────────────────────────
alter publication supabase_realtime add table public.remote_control;
alter publication supabase_realtime add table public.user_state;
alter publication supabase_realtime add table public.watch_history;


-- ─────────────────────────────────────────
-- RLS — Row Level Security
-- Políticas abiertas (app personal, sin auth)
-- ─────────────────────────────────────────
alter table public.app_settings          enable row level security;
alter table public.user_state            enable row level security;
alter table public.playlists             enable row level security;
alter table public.channels              enable row level security;
alter table public.watchlist             enable row level security;
alter table public.watch_history         enable row level security;
alter table public.channel_favorites     enable row level security;
alter table public.remote_control        enable row level security;
alter table public.podcast_subscriptions enable row level security;
alter table public.podcast_progress      enable row level security;
alter table public.project_tasks         enable row level security;
alter table public.project_notes         enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where tablename='app_settings'          and policyname='allow_all') then create policy "allow_all" on public.app_settings          for all using (true); end if;
  if not exists (select 1 from pg_policies where tablename='user_state'            and policyname='allow_all') then create policy "allow_all" on public.user_state            for all using (true); end if;
  if not exists (select 1 from pg_policies where tablename='playlists'             and policyname='allow_all') then create policy "allow_all" on public.playlists             for all using (true); end if;
  if not exists (select 1 from pg_policies where tablename='channels'              and policyname='allow_all') then create policy "allow_all" on public.channels              for all using (true); end if;
  if not exists (select 1 from pg_policies where tablename='watchlist'             and policyname='allow_all') then create policy "allow_all" on public.watchlist             for all using (true); end if;
  if not exists (select 1 from pg_policies where tablename='watch_history'         and policyname='allow_all') then create policy "allow_all" on public.watch_history         for all using (true); end if;
  if not exists (select 1 from pg_policies where tablename='channel_favorites'     and policyname='allow_all') then create policy "allow_all" on public.channel_favorites     for all using (true); end if;
  if not exists (select 1 from pg_policies where tablename='remote_control'        and policyname='allow_all') then create policy "allow_all" on public.remote_control        for all using (true); end if;
  if not exists (select 1 from pg_policies where tablename='podcast_subscriptions' and policyname='allow_all') then create policy "allow_all" on public.podcast_subscriptions for all using (true); end if;
  if not exists (select 1 from pg_policies where tablename='podcast_progress'      and policyname='allow_all') then create policy "allow_all" on public.podcast_progress      for all using (true); end if;
  if not exists (select 1 from pg_policies where tablename='project_tasks'         and policyname='allow_all') then create policy "allow_all" on public.project_tasks         for all using (true); end if;
  if not exists (select 1 from pg_policies where tablename='project_notes'         and policyname='allow_all') then create policy "allow_all" on public.project_notes         for all using (true); end if;
end $$;
