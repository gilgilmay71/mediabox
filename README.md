# MediaBox

Centro multimedia personal para Android TV, móvil y web.

## Stack
- React Native + Expo
- Supabase (DB + Realtime)
- TMDB API
- Real-Debrid
- Stremio API

## Secciones
- TV en vivo (IPTV / M3U)
- Películas y Series (TMDB + RD)
- Música
- YouTube
- Podcast
- Panel Admin oculto (toca el logo 5 veces)

## Configuración

1. Clona el repo
2. Copia `.env.example` a `.env` y rellena las keys
3. Instala dependencias: `npm install`
4. Arranca: `npm start`

## Variables de entorno

```
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
EXPO_PUBLIC_TMDB_API_KEY=
EXPO_PUBLIC_RD_API_KEY=
EXPO_PUBLIC_ADMIN_PIN=1234
```

## Base de datos

Ejecuta `mediabox_schema.sql` en el SQL Editor de Supabase.
