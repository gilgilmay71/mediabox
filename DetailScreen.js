import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ScrollView, Image, Dimensions, StatusBar,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTmdbDetail } from '../hooks/useTmdb';
import { useRemote } from '../hooks/useRemote';
import { useAppContext } from '../context/AppContext';
import { historyDB } from '../lib/supabase';
import { tmdb } from '../lib/tmdb';
import { resolveStream } from '../lib/realDebrid';
import { COLORS, TV, IS_TV } from '../lib/constants';

const { width: W, height: H } = Dimensions.get('window');

// ─────────────────────────────────────────
// BOTÓN DE ACCIÓN con foco TV
// ─────────────────────────────────────────
function ActionBtn({ icon, label, color, focused, onFocus, onPress, loading }) {
  return (
    <TouchableOpacity onFocus={onFocus} onPress={onPress} activeOpacity={0.85}>
      <View style={[
        styles.actionBtn,
        color && { backgroundColor: color },
        focused && styles.actionBtnFocused,
      ]}>
        {loading
          ? <ActivityIndicator size="small" color="#fff" />
          : <Ionicons name={icon} size={IS_TV ? 22 : 16} color="#fff" />
        }
        <Text style={styles.actionBtnText}>{label}</Text>
      </View>
    </TouchableOpacity>
  );
}

// ─────────────────────────────────────────
// CHIP de género
// ─────────────────────────────────────────
function GenreChip({ name }) {
  return (
    <View style={styles.chip}>
      <Text style={styles.chipText}>{name}</Text>
    </View>
  );
}

// ─────────────────────────────────────────
// FICHA DE ACTOR
// ─────────────────────────────────────────
function CastCard({ actor, focused, onFocus }) {
  return (
    <TouchableOpacity onFocus={onFocus} activeOpacity={0.85}>
      <View style={[styles.castCard, focused && styles.castCardFocused]}>
        <Image
          source={{
            uri: actor.profile_path
              ? tmdb.img(actor.profile_path, 'w185')
              : null,
          }}
          style={styles.castImg}
          resizeMode="cover"
        />
        <Text style={styles.castName} numberOfLines={1}>{actor.name}</Text>
        <Text style={styles.castRole} numberOfLines={1}>{actor.character}</Text>
      </View>
    </TouchableOpacity>
  );
}

// ─────────────────────────────────────────
// PANTALLA PRINCIPAL
// ─────────────────────────────────────────
export default function DetailScreen({ route, navigation }) {
  const { type, id } = route.params;
  const { deviceId } = useAppContext() || {};

  const { detail, inWatchlist, progress, loading, toggleWatchlist } = useTmdbDetail(type, id);

  // Índice del botón enfocado: 0=Play 1=Lista 2=Volver
  const [focusBtn,  setFocusBtn]  = useState(0);
  const [focusCast, setFocusCast] = useState(-1); // -1 = botones
  const [zone,      setZone]      = useState('buttons'); // 'buttons' | 'cast' | 'similar'
  const [resolving, setResolving] = useState(false);

  const BTNS = [
    { key: 'play',      icon: 'play',                label: 'REPRODUCIR',    color: COLORS.accent },
    { key: 'watchlist', icon: inWatchlist ? 'checkmark' : 'add', label: inWatchlist ? 'EN MI LISTA' : 'MI LISTA', color: COLORS.surface2 },
    { key: 'back',      icon: 'arrow-back',           label: 'VOLVER',        color: 'transparent' },
  ];

  // ── D-pad ──
  useRemote({
    right: () => {
      if (zone === 'buttons') setFocusBtn(i => Math.min(i + 1, BTNS.length - 1));
      if (zone === 'cast')    setFocusCast(i => Math.min(i + 1, (detail?.credits?.cast?.length || 1) - 1));
    },
    left: () => {
      if (zone === 'buttons') setFocusBtn(i => Math.max(i - 1, 0));
      if (zone === 'cast')    setFocusCast(i => Math.max(i - 1, 0));
    },
    down: () => {
      if (zone === 'buttons') { setZone('cast'); setFocusCast(0); }
    },
    up: () => {
      if (zone === 'cast') { setZone('buttons'); setFocusCast(-1); }
    },
    select: () => {
      if (zone === 'buttons') handleBtnPress(BTNS[focusBtn].key);
    },
    back: () => navigation.goBack(),
    menu: () => navigation.goBack(),
  });

  const handleBtnPress = useCallback(async (key) => {
    if (key === 'back')      { navigation.goBack(); return; }
    if (key === 'watchlist') { await toggleWatchlist(); return; }
    if (key === 'play')      { await handlePlay(); }
  }, [toggleWatchlist, detail, type]);

  const handlePlay = useCallback(async () => {
    if (!detail) return;
    setResolving(true);
    try {
      // 1. Registrar en historial
      const { data: histRow } = await historyDB.add({
        tmdb_id:      detail.id,
        media_type:   type,
        title:        detail.title || detail.name,
        poster_path:  detail.poster_path,
        progress_seconds: progress?.progress_seconds || 0,
        device_id:    deviceId,
      });

      // 2. Resolver stream via Real-Debrid
      const streamUrl = await resolveStream({
        title:   detail.title || detail.name,
        year:    (detail.release_date || detail.first_air_date || '').slice(0, 4),
        type,
        imdbId:  detail.external_ids?.imdb_id,
      });

      if (!streamUrl) {
        // Sin stream disponible — mostrar aviso
        console.warn('Sin stream disponible para:', detail.title || detail.name);
        setResolving(false);
        return;
      }

      // 3. Navegar al player
      navigation.navigate('Player', {
        url:       streamUrl,
        title:     detail.title || detail.name,
        historyId: histRow?.id,
        startAt:   progress?.progress_seconds || 0,
      });
    } catch (e) {
      console.error('handlePlay error:', e);
    } finally {
      setResolving(false);
    }
  }, [detail, type, progress, deviceId]);

  // ── Loading ──
  if (loading || !detail) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={COLORS.accent} />
      </View>
    );
  }

  const cast    = detail.credits?.cast?.slice(0, 15) || [];
  const genres  = detail.genres || [];
  const runtime = detail.runtime
    ? `${Math.floor(detail.runtime / 60)}h ${detail.runtime % 60}m`
    : detail.episode_run_time?.[0]
    ? `${detail.episode_run_time[0]}m / ep.`
    : null;
  const year    = (detail.release_date || detail.first_air_date || '').slice(0, 4);
  const seasons = detail.number_of_seasons;

  return (
    <View style={styles.root}>
      <StatusBar hidden />

      {/* BACKDROP */}
      <Image
        source={{ uri: tmdb.imgOriginal(detail.backdrop_path) }}
        style={styles.backdrop}
        resizeMode="cover"
      />
      <View style={styles.backdropOverlay} />
      <View style={styles.backdropGradLeft} />

      {/* ── CONTENIDO ── */}
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>

        {/* POSTER + INFO */}
        <View style={styles.hero}>
          {/* Poster */}
          <Image
            source={{ uri: tmdb.imgW500(detail.poster_path) }}
            style={styles.poster}
            resizeMode="cover"
          />

          {/* Info */}
          <View style={styles.info}>
            {/* Título */}
            <Text style={styles.title}>{detail.title || detail.name}</Text>

            {/* Meta */}
            <View style={styles.metaRow}>
              <View style={styles.ratingPill}>
                <Ionicons name="star" size={14} color="#FFD600" />
                <Text style={styles.ratingVal}>
                  {detail.vote_average?.toFixed(1)}
                </Text>
              </View>
              <Text style={styles.metaText}>{year}</Text>
              {runtime && <Text style={styles.metaText}>{runtime}</Text>}
              {seasons && (
                <Text style={styles.metaText}>{seasons} temporadas</Text>
              )}
            </View>

            {/* Géneros */}
            <View style={styles.genreRow}>
              {genres.map(g => <GenreChip key={g.id} name={g.name} />)}
            </View>

            {/* Sinopsis */}
            <Text style={styles.overview} numberOfLines={IS_TV ? 4 : 3}>
              {detail.overview}
            </Text>

            {/* Progreso anterior */}
            {progress && progress.progress_seconds > 0 && (
              <View style={styles.progressRow}>
                <Ionicons name="time-outline" size={14} color={COLORS.accent} />
                <Text style={styles.progressText}>
                  Continuar desde {Math.floor(progress.progress_seconds / 60)}m {progress.progress_seconds % 60}s
                </Text>
              </View>
            )}

            {/* Botones de acción */}
            <View style={styles.actions}>
              {BTNS.map((btn, i) => (
                <ActionBtn
                  key={btn.key}
                  icon={btn.icon}
                  label={btn.label}
                  color={btn.color}
                  focused={zone === 'buttons' && focusBtn === i}
                  onFocus={() => { setZone('buttons'); setFocusBtn(i); }}
                  onPress={() => handleBtnPress(btn.key)}
                  loading={btn.key === 'play' && resolving}
                />
              ))}
            </View>
          </View>
        </View>

        {/* REPARTO */}
        {cast.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>REPARTO PRINCIPAL</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.castRow}>
              {cast.map((actor, i) => (
                <CastCard
                  key={actor.id}
                  actor={actor}
                  focused={zone === 'cast' && focusCast === i}
                  onFocus={() => { setZone('cast'); setFocusCast(i); }}
                />
              ))}
            </ScrollView>
          </View>
        )}

        {/* SIMILARES */}
        {detail.similar?.results?.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>TÍTULOS SIMILARES</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.castRow}>
              {detail.similar.results.slice(0, 10).map((item) => (
                <TouchableOpacity
                  key={item.id}
                  onPress={() => navigation.replace('Detail', {
                    type, id: item.id, title: item.title || item.name,
                  })}
                >
                  <Image
                    source={{ uri: tmdb.img(item.poster_path) }}
                    style={styles.similarImg}
                    resizeMode="cover"
                  />
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        <View style={{ height: TV.space.xl }} />
      </ScrollView>
    </View>
  );
}

// ─────────────────────────────────────────
// ESTILOS
// ─────────────────────────────────────────
const POSTER_W = IS_TV ? 220 : 140;
const POSTER_H = POSTER_W * 1.5;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  loading: {
    flex: 1, backgroundColor: COLORS.bg,
    alignItems: 'center', justifyContent: 'center',
  },

  // ── BACKDROP ──
  backdrop: {
    position: 'absolute', top: 0, left: 0, right: 0,
    height: H * 0.65, opacity: 0.45,
  },
  backdropOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(10,10,10,0.6)',
  },
  backdropGradLeft: {
    position: 'absolute', top: 0, left: 0, bottom: 0,
    width: W * 0.5,
    backgroundColor: 'rgba(10,10,10,0.3)',
  },

  // ── SCROLL ──
  scroll: { flex: 1 },

  // ── HERO ──
  hero: {
    flexDirection: 'row',
    paddingHorizontal: TV.space.lg,
    paddingTop: TV.space.lg,
    gap: TV.space.lg,
    alignItems: 'flex-start',
  },
  poster: {
    width: POSTER_W,
    height: POSTER_H,
    borderRadius: TV.radius.lg,
    backgroundColor: COLORS.surface2,
  },
  info: {
    flex: 1,
    paddingTop: TV.space.sm,
  },

  // ── TÍTULO / META ──
  title: {
    fontSize: TV.font.xxl,
    fontWeight: '900',
    color: COLORS.white,
    letterSpacing: -0.5,
    lineHeight: TV.font.xxl * 1.1,
    marginBottom: TV.space.sm,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: TV.space.sm,
    marginBottom: TV.space.sm,
  },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,214,0,0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  ratingVal: {
    color: '#FFD600',
    fontSize: TV.font.sm,
    fontWeight: '700',
  },
  metaText: {
    color: COLORS.white40,
    fontSize: TV.font.sm,
  },
  genreRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: TV.space.md,
  },
  chip: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: TV.radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipText: {
    color: COLORS.white70,
    fontSize: IS_TV ? 13 : 10,
  },
  overview: {
    fontSize: TV.font.sm,
    color: COLORS.white70,
    lineHeight: TV.font.sm * 1.65,
    marginBottom: TV.space.md,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: TV.space.md,
  },
  progressText: {
    color: COLORS.accent,
    fontSize: TV.font.sm,
    fontWeight: '600',
  },

  // ── BOTONES ──
  actions: {
    flexDirection: 'row',
    gap: TV.space.sm,
    flexWrap: 'wrap',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: TV.space.sm,
    paddingHorizontal: TV.space.md,
    paddingVertical: TV.space.sm,
    borderRadius: TV.radius.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  actionBtnFocused: {
    borderColor: COLORS.accent,
    borderWidth: IS_TV ? 3 : 2,
    shadowColor: COLORS.accent,
    shadowRadius: 12,
    shadowOpacity: 0.7,
    elevation: 8,
  },
  actionBtnText: {
    color: COLORS.white,
    fontWeight: '800',
    fontSize: TV.font.sm,
    letterSpacing: 1.5,
  },

  // ── REPARTO ──
  section: {
    marginTop: TV.space.lg,
    paddingLeft: TV.space.lg,
  },
  sectionTitle: {
    fontSize: TV.font.xs,
    fontWeight: '800',
    color: COLORS.white40,
    letterSpacing: 3,
    marginBottom: TV.space.sm,
  },
  castRow: {
    gap: TV.space.sm,
    paddingRight: TV.space.lg,
  },
  castCard: {
    width: IS_TV ? 100 : 72,
    borderRadius: TV.radius.md,
    overflow: 'hidden',
    backgroundColor: COLORS.surface,
  },
  castCardFocused: {
    borderWidth: 2,
    borderColor: COLORS.accent,
  },
  castImg: {
    width: IS_TV ? 100 : 72,
    height: IS_TV ? 130 : 96,
    backgroundColor: COLORS.surface2,
  },
  castName: {
    color: COLORS.white,
    fontSize: IS_TV ? 12 : 9,
    fontWeight: '600',
    padding: 6,
    paddingBottom: 2,
  },
  castRole: {
    color: COLORS.white40,
    fontSize: IS_TV ? 11 : 8,
    paddingHorizontal: 6,
    paddingBottom: 6,
  },

  // ── SIMILARES ──
  similarImg: {
    width: IS_TV ? 120 : 80,
    height: IS_TV ? 180 : 120,
    borderRadius: TV.radius.md,
    backgroundColor: COLORS.surface2,
  },
});
