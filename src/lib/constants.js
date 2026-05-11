import { Platform } from 'react-native';

// ─────────────────────────────────────────
// DETECCIÓN DE PLATAFORMA TV
// ─────────────────────────────────────────
export const IS_TV = Platform.isTV || Platform.OS === 'android';

// ─────────────────────────────────────────
// TOKENS DE DISEÑO — ESCALA TV vs MÓVIL
// ─────────────────────────────────────────
export const TV = {
  // Tipografía — la TV se ve desde ~2.5m
  font: {
    xs:    IS_TV ? 16 : 10,
    sm:    IS_TV ? 20 : 12,
    md:    IS_TV ? 26 : 15,
    lg:    IS_TV ? 34 : 20,
    xl:    IS_TV ? 44 : 28,
    xxl:   IS_TV ? 58 : 36,
  },
  // Espaciado
  space: {
    xs:  IS_TV ? 8  : 4,
    sm:  IS_TV ? 16 : 8,
    md:  IS_TV ? 28 : 16,
    lg:  IS_TV ? 44 : 24,
    xl:  IS_TV ? 64 : 40,
  },
  // Radios
  radius: {
    sm: IS_TV ? 6  : 4,
    md: IS_TV ? 10 : 8,
    lg: IS_TV ? 16 : 12,
  },
  // Cards de catálogo
  card: {
    width:  IS_TV ? 200 : 110,
    height: IS_TV ? 300 : 165,
  },
  // Foco visual — borde rojo TV
  focus: {
    borderWidth: IS_TV ? 4 : 2,
    borderColor: '#E53935',
    shadowColor: '#E53935',
    shadowRadius: IS_TV ? 16 : 6,
    shadowOpacity: 0.9,
    elevation: IS_TV ? 12 : 4,
  },
};

// ─────────────────────────────────────────
// PALETA DE COLORES
// ─────────────────────────────────────────
export const COLORS = {
  bg:        '#0A0A0A',
  surface:   '#141414',
  surface2:  '#1E1E1E',
  border:    '#2A2A2A',
  accent:    '#E53935',   // rojo MediaBox
  accentDim: '#E5393533',
  white:     '#FFFFFF',
  white70:   'rgba(255,255,255,0.70)',
  white40:   'rgba(255,255,255,0.40)',
  white10:   'rgba(255,255,255,0.08)',
};

// ─────────────────────────────────────────
// SECCIONES
// ─────────────────────────────────────────
export const SECTIONS = [
  { id: 'iptv',    label: 'TV EN DIRECTO', icon: 'tv-outline',           color: '#E53935' },
  { id: 'movies',  label: 'PELÍCULAS',     icon: 'film-outline',         color: '#8E24AA' },
  { id: 'series',  label: 'SERIES',        icon: 'layers-outline',       color: '#1E88E5' },
  { id: 'music',   label: 'MÚSICA',        icon: 'musical-notes-outline', color: '#00ACC1' },
  { id: 'youtube', label: 'YOUTUBE',       icon: 'logo-youtube',         color: '#FF0000' },
  { id: 'podcast', label: 'PODCAST',       icon: 'mic-outline',          color: '#F4511E' },
];

// ─────────────────────────────────────────
// ADMIN
// ─────────────────────────────────────────
export const ADMIN_PIN = process.env.EXPO_PUBLIC_ADMIN_PIN || '1234';
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://vrguerpylegaaodwrqlf.supabase.co';
