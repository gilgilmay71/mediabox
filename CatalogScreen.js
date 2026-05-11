import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ScrollView, Image, Dimensions, StatusBar,
  Animated, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTmdb } from '../hooks/useTmdb';
import { useRemote } from '../hooks/useRemote';
import { tmdb } from '../lib/tmdb';
import { COLORS, TV, IS_TV } from '../lib/constants';

const { width: W, height: H } = Dimensions.get('window');

// ─────────────────────────────────────────
// CONSTANTES DE LAYOUT
// ─────────────────────────────────────────
const SIDEBAR_W  = IS_TV ? 220 : 140;
const CARD_W     = IS_TV ? 180 : 110;
const CARD_H     = CARD_W * 1.5;
const CARDS_PER_ROW = Math.floor((W - SIDEBAR_W - TV.space.lg * 2) / (CARD_W + TV.space.sm));

// ─────────────────────────────────────────
// COMPONENTE: MediaCard
// ─────────────────────────────────────────
function MediaCard({ item, focused, onFocus, onPress, index }) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const fadeAnim  = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: focused ? 1.1 : 1,
        tension: 120, friction: 8,
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnim, {
        toValue: focused ? 1 : 0,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start();
  }, [focused]);

  const rating = item.vote_average?.toFixed(1);

  return (
    <TouchableOpacity
      onFocus={onFocus}
      onPress={onPress}
      activeOpacity={0.85}
    >
      <Animated.View style={[
        styles.card,
        { transform: [{ scale: scaleAnim }] },
        focused && styles.cardFocused,
      ]}>
        <Image
          source={{ uri: tmdb.img(item.poster_path, 'w342') }}
          style={styles.cardImg}
          resizeMode="cover"
        />

        {/* Overlay al enfocar */}
        <Animated.View style={[styles.cardOverlay, { opacity: fadeAnim }]}>
          <Ionicons name="play-circle" size={IS_TV ? 48 : 32} color="#fff" />
        </Animated.View>

        {/* Badge rating */}
        {rating && (
          <View style={styles.ratingBadge}>
            <Ionicons name="star" size={10} color="#FFD600" />
            <Text style={styles.ratingText}>{rating}</Text>
          </View>
        )}

        <Text style={[styles.cardTitle, focused && { color: COLORS.white }]} numberOfLines={1}>
          {item.title || item.name}
        </Text>
      </Animated.View>
    </TouchableOpacity>
  );
}

// ─────────────────────────────────────────
// COMPONENTE: GenreItem sidebar
// ─────────────────────────────────────────
function GenreItem({ label, focused, active, onFocus, onPress }) {
  return (
    <TouchableOpacity onFocus={onFocus} onPress={onPress} activeOpacity={0.8}>
      <View style={[
        styles.genreItem,
        active  && styles.genreActive,
        focused && styles.genreFocused,
      ]}>
        {active && <View style={styles.genreActiveLine} />}
        <Text style={[
          styles.genreText,
          active  && styles.genreTextActive,
          focused && styles.genreTextFocused,
        ]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

// ─────────────────────────────────────────
// PANTALLA PRINCIPAL
// ─────────────────────────────────────────
export default function CatalogScreen({ route, navigation }) {
  const type  = route?.params?.type || 'movie';  // 'movie' | 'tv'
  const isTV  = type === 'tv';
  const title = isTV ? 'SERIES' : 'PELÍCULAS';

  const { trending, popular, topRated, genres, loading, toggleWatchlist } = useTmdb(type);

  // Estado de foco
  // zone: 'genres' | 'rows'
  const [zone,        setZone]        = useState('rows');
  const [genreIdx,    setGenreIdx]    = useState(0);
  const [activeGenre, setActiveGenre] = useState(null); // null = Todos
  const [rowIdx,      setRowIdx]      = useState(0);    // fila activa
  const [cardIdx,     setCardIdx]     = useState(0);    // card activa en la fila

  const [heroItem,    setHeroItem]    = useState(null);
  const heroAnim = useRef(new Animated.Value(0)).current;

  const scrollRef    = useRef(null);
  const genreScrollRef = useRef(null);

  // Filas de contenido
  const rows = [
    { id: 'trending',  title: isTV ? 'Series del momento' : 'Películas del momento', data: trending },
    { id: 'popular',   title: 'Más populares',                                        data: popular  },
    { id: 'top_rated', title: 'Mejor valoradas',                                      data: topRated },
  ];

  // Hero: primer item de trending
  useEffect(() => {
    if (trending.length) setHeroItem(trending[0]);
  }, [trending]);

  // Cambia hero al cambiar card enfocada
  useEffect(() => {
    const row = rows[rowIdx];
    if (!row) return;
    const item = row.data[cardIdx];
    if (!item) return;

    heroAnim.setValue(0);
    setHeroItem(item);
    Animated.timing(heroAnim, {
      toValue: 1, duration: 300, useNativeDriver: true,
    }).start();
  }, [rowIdx, cardIdx]);

  // ── D-pad ──
  useRemote({
    right: () => {
      if (zone === 'genres') return;
      const row = rows[rowIdx];
      if (!row) return;
      setCardIdx(i => Math.min(i + 1, row.data.length - 1));
    },
    left: () => {
      if (zone === 'genres') return;
      if (cardIdx === 0) { setZone('genres'); return; }
      setCardIdx(i => Math.max(i - 1, 0));
    },
    down: () => {
      if (zone === 'genres') {
        setGenreIdx(i => Math.min(i + 1, genres.length));
        return;
      }
      setRowIdx(i => Math.min(i + 1, rows.length - 1));
      setCardIdx(0);
    },
    up: () => {
      if (zone === 'genres') {
        setGenreIdx(i => Math.max(i - 1, 0));
        return;
      }
      if (rowIdx === 0) return;
      setRowIdx(i => Math.max(i - 1, 0));
      setCardIdx(0);
    },
    select: () => {
      if (zone === 'genres') {
        // 0 = Todos, 1..n = género
        setActiveGenre(genreIdx === 0 ? null : genres[genreIdx - 1]?.id);
        setZone('rows');
        return;
      }
      const item = rows[rowIdx]?.data[cardIdx];
      if (item) openDetail(item);
    },
    back: () => navigation.goBack(),
    menu: () => navigation.goBack(),
  });

  const openDetail = (item) => {
    navigation.navigate('Detail', { type, id: item.id, title: item.title || item.name });
  };

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={COLORS.accent} />
        <Text style={styles.loadingText}>Cargando {title.toLowerCase()}...</Text>
      </View>
    );
  }

  const allGenres = [{ id: null, name: 'Todos' }, ...genres];

  return (
    <View style={styles.root}>
      <StatusBar hidden />

      {/* HERO BG difuminado */}
      {heroItem && (
        <Animated.Image
          key={heroItem.id}
          source={{ uri: tmdb.imgOriginal(heroItem.backdrop_path) }}
          style={[styles.heroBg, { opacity: heroAnim.interpolate({
            inputRange: [0, 1], outputRange: [0, 0.35],
          }) }]}
          resizeMode="cover"
        />
      )}
      <View style={styles.heroBgOverlay} />

      {/* ── SIDEBAR GÉNEROS ── */}
      <View style={styles.sidebar}>
        {/* Cabecera */}
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={IS_TV ? 24 : 18} color={COLORS.white70} />
        </TouchableOpacity>
        <Text style={styles.sidebarTitle}>{title}</Text>
        <View style={styles.sidebarDivider} />

        {/* Lista de géneros */}
        <ScrollView ref={genreScrollRef} showsVerticalScrollIndicator={false}>
          {allGenres.map((g, i) => (
            <GenreItem
              key={g.id ?? 'all'}
              label={g.name}
              focused={zone === 'genres' && genreIdx === i}
              active={activeGenre === g.id}
              onFocus={() => { setZone('genres'); setGenreIdx(i); }}
              onPress={() => {
                setActiveGenre(g.id);
                setZone('rows');
              }}
            />
          ))}
        </ScrollView>
      </View>

      {/* ── CONTENIDO PRINCIPAL ── */}
      <ScrollView
        ref={scrollRef}
        style={styles.main}
        showsVerticalScrollIndicator={false}
      >
        {/* Mini hero info */}
        {heroItem && (
          <Animated.View style={[styles.heroInfo, { opacity: heroAnim }]}>
            <Text style={styles.heroTitle} numberOfLines={1}>
              {heroItem.title || heroItem.name}
            </Text>
            <View style={styles.heroMeta}>
              <Ionicons name="star" size={14} color="#FFD600" />
              <Text style={styles.heroMetaText}>
                {heroItem.vote_average?.toFixed(1)}
              </Text>
              <Text style={styles.heroMetaDot}>·</Text>
              <Text style={styles.heroMetaText}>
                {(heroItem.release_date || heroItem.first_air_date || '').slice(0, 4)}
              </Text>
            </View>
            <Text style={styles.heroOverview} numberOfLines={2}>
              {heroItem.overview}
            </Text>
          </Animated.View>
        )}

        {/* Filas de cards */}
        {rows.map((row, ri) => (
          <View key={row.id} style={styles.row}>
            <Text style={styles.rowTitle}>{row.title}</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.rowCards}
            >
              {row.data.map((item, ci) => (
                <MediaCard
                  key={item.id}
                  item={item}
                  index={ci}
                  focused={zone === 'rows' && rowIdx === ri && cardIdx === ci}
                  onFocus={() => { setZone('rows'); setRowIdx(ri); setCardIdx(ci); }}
                  onPress={() => openDetail(item)}
                />
              ))}
            </ScrollView>
          </View>
        ))}

        <View style={{ height: TV.space.xl }} />
      </ScrollView>
    </View>
  );
}

// ─────────────────────────────────────────
// ESTILOS
// ─────────────────────────────────────────
const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
    flexDirection: 'row',
  },
  loading: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: TV.space.md,
  },
  loadingText: {
    color: COLORS.white70,
    fontSize: TV.font.md,
    letterSpacing: 2,
  },

  // ── HERO BG ──
  heroBg: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
  },
  heroBgOverlay: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(10,10,10,0.75)',
  },

  // ── SIDEBAR ──
  sidebar: {
    width: SIDEBAR_W,
    backgroundColor: 'rgba(10,10,10,0.92)',
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
    paddingTop: TV.space.md,
    paddingBottom: TV.space.md,
  },
  backBtn: {
    paddingHorizontal: TV.space.md,
    paddingVertical: TV.space.sm,
    marginBottom: TV.space.xs,
  },
  sidebarTitle: {
    fontSize: TV.font.md,
    fontWeight: '900',
    color: COLORS.white,
    letterSpacing: 3,
    paddingHorizontal: TV.space.md,
    marginBottom: TV.space.sm,
  },
  sidebarDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginHorizontal: TV.space.md,
    marginBottom: TV.space.sm,
  },
  genreItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: IS_TV ? 12 : 8,
    paddingHorizontal: TV.space.md,
    borderRadius: TV.radius.md,
    marginHorizontal: TV.space.xs,
    marginBottom: 2,
    gap: 8,
  },
  genreActive: {
    backgroundColor: COLORS.accentDim,
  },
  genreFocused: {
    backgroundColor: COLORS.surface2,
    borderWidth: IS_TV ? 2 : 1,
    borderColor: COLORS.accent,
  },
  genreActiveLine: {
    width: 3,
    height: IS_TV ? 18 : 14,
    backgroundColor: COLORS.accent,
    borderRadius: 2,
  },
  genreText: {
    fontSize: TV.font.sm,
    color: COLORS.white40,
    flex: 1,
  },
  genreTextActive: {
    color: COLORS.accent,
    fontWeight: '700',
  },
  genreTextFocused: {
    color: COLORS.white,
  },

  // ── MAIN ──
  main: {
    flex: 1,
    paddingTop: TV.space.md,
  },
  heroInfo: {
    paddingHorizontal: TV.space.lg,
    paddingBottom: TV.space.md,
  },
  heroTitle: {
    fontSize: TV.font.lg,
    fontWeight: '900',
    color: COLORS.white,
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  heroMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  heroMetaText: {
    fontSize: TV.font.sm,
    color: COLORS.white70,
  },
  heroMetaDot: {
    color: COLORS.white40,
    fontSize: TV.font.sm,
  },
  heroOverview: {
    fontSize: TV.font.sm,
    color: COLORS.white40,
    lineHeight: TV.font.sm * 1.5,
  },

  // ── FILAS ──
  row: {
    marginBottom: TV.space.lg,
  },
  rowTitle: {
    fontSize: TV.font.xs,
    fontWeight: '800',
    color: COLORS.white40,
    letterSpacing: 3,
    paddingHorizontal: TV.space.lg,
    marginBottom: TV.space.sm,
  },
  rowCards: {
    paddingHorizontal: TV.space.lg,
    gap: TV.space.sm,
  },

  // ── CARD ──
  card: {
    width: CARD_W,
    borderRadius: TV.radius.md,
    overflow: 'hidden',
    backgroundColor: COLORS.surface2,
  },
  cardFocused: {
    borderWidth: IS_TV ? 3 : 2,
    borderColor: COLORS.accent,
    shadowColor: COLORS.accent,
    shadowRadius: IS_TV ? 16 : 8,
    shadowOpacity: 0.8,
    elevation: 12,
  },
  cardImg: {
    width: CARD_W,
    height: CARD_H,
  },
  cardOverlay: {
    position: 'absolute',
    top: 0, left: 0,
    width: CARD_W,
    height: CARD_H,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratingBadge: {
    position: 'absolute',
    top: 8, right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(0,0,0,0.75)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 4,
  },
  ratingText: {
    color: '#FFD600',
    fontSize: 10,
    fontWeight: '700',
  },
  cardTitle: {
    color: COLORS.white70,
    fontSize: TV.font.xs,
    fontWeight: '600',
    padding: 8,
  },
});
