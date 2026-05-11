import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ScrollView, Image, Dimensions, StatusBar,
  Animated, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRemote } from '../hooks/useRemote';
import { podcastDB } from '../lib/supabase';
import { COLORS, TV, IS_TV } from '../lib/constants';

const { width: W, height: H } = Dimensions.get('window');

// ─────────────────────────────────────────
// PODCASTS CURADOS (feeds RSS públicos)
// ─────────────────────────────────────────
const FEATURED_PODCASTS = [
  {
    id: 'cadenaser',
    name: 'Hora 25',
    author: 'Cadena SER',
    category: 'Noticias',
    color: '#1A237E',
    feed: 'https://feeds.feedburner.com/HoraSer',
    image: 'https://cadenaser.com/favicon.ico',
  },
  {
    id: 'xataka',
    name: 'Xataka Podcast',
    author: 'Xataka',
    category: 'Tecnología',
    color: '#0D47A1',
    feed: 'https://feeds.feedburner.com/xataka2',
    image: 'https://i.imgur.com/xataka.png',
  },
  {
    id: 'elpais',
    name: 'El País Hoy',
    author: 'El País',
    category: 'Noticias',
    color: '#1B5E20',
    feed: 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/portada',
    image: null,
  },
  {
    id: 'nadie',
    name: 'Nadie Sabe Nada',
    author: 'SER',
    category: 'Humor',
    color: '#E65100',
    feed: 'https://feeds.feedburner.com/NadieSabeNada',
    image: null,
  },
  {
    id: 'freakonomics',
    name: 'Freakonomics Radio',
    author: 'Freakonomics',
    category: 'Economía',
    color: '#4A148C',
    feed: 'https://feeds.feedburner.com/freakonomicsradio',
    image: null,
  },
  {
    id: 'darknet',
    name: 'Darknet Diaries',
    author: 'Jack Rhysider',
    category: 'Tecnología',
    color: '#212121',
    feed: 'https://feeds.megaphone.fm/darknetdiaries',
    image: null,
  },
];

// ─────────────────────────────────────────
// PARSER RSS simple (sin librerías externas)
// ─────────────────────────────────────────
function parseRSS(xml) {
  const episodes = [];
  const items = xml.match(/<item>([\s\S]*?)<\/item>/g) || [];

  for (const item of items.slice(0, 20)) {
    const get = (tag) => {
      const m = item.match(new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${tag}>`, 'i'));
      return m?.[1]?.trim() || '';
    };
    const enclosure = item.match(/enclosure[^>]*url="([^"]+)"/i);
    const duration  = item.match(/<itunes:duration[^>]*>([^<]+)<\/itunes:duration>/i);
    const image     = item.match(/itunes:image[^>]*href="([^"]+)"/i);
    const guid      = get('guid') || get('title');

    if (!enclosure) continue;

    episodes.push({
      guid:      guid,
      title:     get('title'),
      published: get('pubDate'),
      duration:  duration?.[1]?.trim() || '',
      url:       enclosure[1],
      image:     image?.[1] || null,
      description: get('description').replace(/<[^>]+>/g, '').slice(0, 200),
    });
  }
  return episodes;
}

async function fetchFeed(feedUrl) {
  try {
    // Usar proxy CORS para RSS
    const proxy = `https://api.allorigins.win/raw?url=${encodeURIComponent(feedUrl)}`;
    const res   = await fetch(proxy);
    const xml   = await res.text();
    return parseRSS(xml);
  } catch (e) {
    console.warn('RSS fetch error:', e);
    return [];
  }
}

function formatDuration(dur) {
  if (!dur) return '';
  if (dur.includes(':')) return dur;
  const s = parseInt(dur);
  if (isNaN(s)) return dur;
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}h ${m % 60}m`;
  return `${m}m`;
}

// ─────────────────────────────────────────
// COMPONENTE: PodcastCard
// ─────────────────────────────────────────
function PodcastCard({ podcast, focused, onFocus, onPress }) {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.spring(scaleAnim, {
      toValue: focused ? 1.06 : 1,
      tension: 120, friction: 8, useNativeDriver: true,
    }).start();
  }, [focused]);

  return (
    <TouchableOpacity onFocus={onFocus} onPress={onPress} activeOpacity={0.85}>
      <Animated.View style={[
        styles.podcastCard,
        { borderColor: focused ? podcast.color : COLORS.border },
        focused && { borderWidth: IS_TV ? 3 : 2, shadowColor: podcast.color, shadowRadius: 12, shadowOpacity: 0.7, elevation: 10 },
        { transform: [{ scale: scaleAnim }] },
      ]}>
        {/* Imagen o color */}
        <View style={[styles.podcastCover, { backgroundColor: podcast.color + '44' }]}>
          {podcast.image
            ? <Image source={{ uri: podcast.image }} style={styles.podcastCoverImg} resizeMode="cover" />
            : <Ionicons name="mic" size={IS_TV ? 36 : 26} color={podcast.color} />
          }
        </View>

        <View style={styles.podcastInfo}>
          <Text style={[styles.podcastName, focused && { color: COLORS.white }]} numberOfLines={1}>
            {podcast.name}
          </Text>
          <Text style={styles.podcastAuthor} numberOfLines={1}>{podcast.author}</Text>
          <View style={[styles.categoryBadge, { backgroundColor: podcast.color + '33' }]}>
            <Text style={[styles.categoryText, { color: podcast.color }]}>{podcast.category}</Text>
          </View>
        </View>

        {focused && (
          <Ionicons name="chevron-forward" size={IS_TV ? 22 : 16} color={podcast.color} />
        )}
      </Animated.View>
    </TouchableOpacity>
  );
}

// ─────────────────────────────────────────
// COMPONENTE: EpisodeRow
// ─────────────────────────────────────────
function EpisodeRow({ episode, focused, progress, onFocus, onPress }) {
  const pct = progress && episode.duration
    ? Math.min((progress.progress_seconds / (parseInt(episode.duration) || 1)) * 100, 100)
    : 0;

  return (
    <TouchableOpacity onFocus={onFocus} onPress={onPress} activeOpacity={0.85}>
      <View style={[styles.episodeRow, focused && styles.episodeRowFocused]}>
        {/* Play icon */}
        <View style={[styles.episodePlay, focused && { backgroundColor: COLORS.accentDim }]}>
          <Ionicons
            name={focused ? 'play' : 'mic-outline'}
            size={IS_TV ? 22 : 16}
            color={focused ? COLORS.accent : COLORS.white40}
          />
        </View>

        {/* Info */}
        <View style={styles.episodeInfo}>
          <Text style={[styles.episodeTitle, focused && { color: COLORS.white }]} numberOfLines={2}>
            {episode.title}
          </Text>
          <View style={styles.episodeMeta}>
            {episode.duration && (
              <Text style={styles.episodeMetaText}>
                {formatDuration(episode.duration)}
              </Text>
            )}
            {episode.published && (
              <Text style={styles.episodeMetaText}>
                {new Date(episode.published).toLocaleDateString('es-ES')}
              </Text>
            )}
          </View>
          {/* Barra de progreso */}
          {pct > 0 && (
            <View style={styles.epProgressTrack}>
              <View style={[styles.epProgressFill, { width: `${pct}%` }]} />
            </View>
          )}
        </View>

        {focused && (
          <Ionicons name="play-circle" size={IS_TV ? 36 : 26} color={COLORS.accent} />
        )}
      </View>
    </TouchableOpacity>
  );
}

// ─────────────────────────────────────────
// PANTALLA PRINCIPAL
// ─────────────────────────────────────────
export default function PodcastScreen({ navigation }) {
  const [view,         setView]        = useState('list');    // 'list' | 'episodes'
  const [selectedPod,  setSelectedPod] = useState(null);
  const [episodes,     setEpisodes]    = useState([]);
  const [loadingEp,    setLoadingEp]   = useState(false);
  const [progresses,   setProgresses]  = useState({});

  // Foco
  const [zone,         setZone]        = useState('podcasts');
  const [podIdx,       setPodIdx]      = useState(0);
  const [epIdx,        setEpIdx]       = useState(0);

  // ── D-pad ──
  useRemote({
    down: () => {
      if (zone === 'podcasts') {
        setPodIdx(i => Math.min(i + 1, FEATURED_PODCASTS.length - 1));
      } else {
        setEpIdx(i => Math.min(i + 1, episodes.length - 1));
      }
    },
    up: () => {
      if (zone === 'podcasts') {
        setPodIdx(i => Math.max(i - 1, 0));
      } else {
        if (epIdx === 0) { setZone('podcasts'); setView('list'); return; }
        setEpIdx(i => Math.max(i - 1, 0));
      }
    },
    right: () => {
      if (zone === 'podcasts') {
        setPodIdx(i => Math.min(i + 1, FEATURED_PODCASTS.length - 1));
      }
    },
    left: () => {
      if (zone === 'episodes') {
        setView('list'); setZone('podcasts');
      }
    },
    select: () => {
      if (zone === 'podcasts') {
        openPodcast(FEATURED_PODCASTS[podIdx]);
      } else {
        playEpisode(episodes[epIdx]);
      }
    },
    back: () => {
      if (view === 'episodes') { setView('list'); setZone('podcasts'); return; }
      navigation.goBack();
    },
    menu: () => navigation.goBack(),
  });

  const openPodcast = useCallback(async (podcast) => {
    setSelectedPod(podcast);
    setView('episodes');
    setZone('episodes');
    setEpIdx(0);
    setLoadingEp(true);

    // Suscribir en Supabase
    await podcastDB.subscribe({
      feed_url:  podcast.feed,
      title:     podcast.name,
      image_url: podcast.image,
    });

    // Cargar episodios
    const eps = await fetchFeed(podcast.feed);
    setEpisodes(eps);

    // Cargar progreso de cada episodio
    const progs = {};
    for (const ep of eps.slice(0, 5)) {
      const { data } = await podcastDB.getProgress(podcast.feed, ep.guid);
      if (data) progs[ep.guid] = data;
    }
    setProgresses(progs);
    setLoadingEp(false);
  }, []);

  const playEpisode = useCallback(async (episode) => {
    if (!episode?.url) return;

    // Guardar progreso inicial
    await podcastDB.saveProgress({
      feed_url:        selectedPod.feed,
      episode_guid:    episode.guid,
      episode_title:   episode.title,
      progress_seconds: progresses[episode.guid]?.progress_seconds || 0,
    });

    navigation.navigate('Player', {
      url:      episode.url,
      title:    episode.title,
      startAt:  progresses[episode.guid]?.progress_seconds || 0,
    });
  }, [selectedPod, progresses, navigation]);

  return (
    <View style={styles.root}>
      <StatusBar hidden />

      {/* Fondo con color del podcast seleccionado */}
      <View style={[
        styles.bgAccent,
        { backgroundColor: selectedPod?.color || COLORS.accent },
      ]} />
      <View style={styles.bgOverlay} />

      {/* ── HEADER ── */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => {
            if (view === 'episodes') { setView('list'); setZone('podcasts'); return; }
            navigation.goBack();
          }}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={IS_TV ? 26 : 20} color={COLORS.white70} />
        </TouchableOpacity>

        <View style={styles.headerTitle}>
          <Ionicons name="mic" size={IS_TV ? 28 : 22} color={COLORS.accent} />
          <Text style={styles.headerText}>
            {view === 'episodes' && selectedPod ? selectedPod.name : 'PODCAST'}
          </Text>
        </View>

        {view === 'episodes' && selectedPod && (
          <View style={[styles.categoryBadge, { backgroundColor: selectedPod.color + '33' }]}>
            <Text style={[styles.categoryText, { color: selectedPod.color }]}>
              {selectedPod.category}
            </Text>
          </View>
        )}
      </View>

      {/* ── LISTA DE PODCASTS ── */}
      {view === 'list' && (
        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={styles.sectionLabel}>PODCASTS DESTACADOS</Text>
          {FEATURED_PODCASTS.map((p, i) => (
            <PodcastCard
              key={p.id}
              podcast={p}
              focused={zone === 'podcasts' && podIdx === i}
              onFocus={() => { setZone('podcasts'); setPodIdx(i); }}
              onPress={() => openPodcast(p)}
            />
          ))}
          <View style={{ height: TV.space.xl }} />
        </ScrollView>
      )}

      {/* ── EPISODIOS ── */}
      {view === 'episodes' && (
        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {loadingEp ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="large" color={selectedPod?.color || COLORS.accent} />
              <Text style={styles.loadingText}>Cargando episodios...</Text>
            </View>
          ) : episodes.length === 0 ? (
            <View style={styles.loadingWrap}>
              <Ionicons name="wifi-outline" size={IS_TV ? 48 : 36} color={COLORS.white40} />
              <Text style={styles.loadingText}>No se pudo cargar el feed</Text>
            </View>
          ) : (
            episodes.map((ep, i) => (
              <EpisodeRow
                key={ep.guid || i}
                episode={ep}
                focused={zone === 'episodes' && epIdx === i}
                progress={progresses[ep.guid]}
                onFocus={() => { setZone('episodes'); setEpIdx(i); }}
                onPress={() => playEpisode(ep)}
              />
            ))
          )}
          <View style={{ height: TV.space.xl }} />
        </ScrollView>
      )}
    </View>
  );
}

// ─────────────────────────────────────────
// ESTILOS
// ─────────────────────────────────────────
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },

  bgAccent: {
    position: 'absolute', top: 0, left: 0, right: 0,
    height: H * 0.4, opacity: 0.12,
  },
  bgOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(10,10,10,0.88)',
  },

  // ── HEADER ──
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TV.space.lg,
    paddingTop: TV.space.md,
    paddingBottom: TV.space.sm,
    gap: TV.space.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backBtn: { padding: TV.space.xs },
  headerTitle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: TV.space.sm,
  },
  headerText: {
    fontSize: TV.font.lg,
    fontWeight: '900',
    color: COLORS.white,
    letterSpacing: 3,
  },
  categoryBadge: {
    paddingHorizontal: TV.space.sm,
    paddingVertical: 4,
    borderRadius: TV.radius.sm,
  },
  categoryText: {
    fontSize: IS_TV ? 12 : 9,
    fontWeight: '800',
    letterSpacing: 2,
  },

  // ── CONTENIDO ──
  content: { flex: 1 },
  sectionLabel: {
    fontSize: TV.font.xs,
    fontWeight: '800',
    color: COLORS.white40,
    letterSpacing: 3,
    paddingHorizontal: TV.space.lg,
    paddingVertical: TV.space.md,
  },
  loadingWrap: {
    paddingTop: H * 0.2,
    alignItems: 'center',
    gap: TV.space.md,
  },
  loadingText: {
    color: COLORS.white40,
    fontSize: TV.font.sm,
    letterSpacing: 2,
  },

  // ── PODCAST CARD ──
  podcastCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: TV.space.lg,
    marginBottom: TV.space.sm,
    padding: TV.space.md,
    backgroundColor: COLORS.surface,
    borderRadius: TV.radius.lg,
    borderWidth: 1,
    gap: TV.space.md,
  },
  podcastCover: {
    width: IS_TV ? 80 : 56,
    height: IS_TV ? 80 : 56,
    borderRadius: TV.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  podcastCoverImg: {
    width: '100%', height: '100%',
  },
  podcastInfo: { flex: 1, gap: 4 },
  podcastName: {
    fontSize: TV.font.md,
    fontWeight: '700',
    color: COLORS.white70,
  },
  podcastAuthor: {
    fontSize: TV.font.sm,
    color: COLORS.white40,
  },

  // ── EPISODE ROW ──
  episodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TV.space.lg,
    paddingVertical: TV.space.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: TV.space.md,
  },
  episodeRowFocused: {
    backgroundColor: COLORS.surface,
  },
  episodePlay: {
    width: IS_TV ? 48 : 36,
    height: IS_TV ? 48 : 36,
    borderRadius: IS_TV ? 24 : 18,
    backgroundColor: COLORS.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  episodeInfo: { flex: 1, gap: 4 },
  episodeTitle: {
    fontSize: TV.font.sm,
    fontWeight: '600',
    color: COLORS.white70,
    lineHeight: TV.font.sm * 1.4,
  },
  episodeMeta: {
    flexDirection: 'row',
    gap: TV.space.md,
  },
  episodeMetaText: {
    fontSize: IS_TV ? 13 : 10,
    color: COLORS.white40,
  },
  epProgressTrack: {
    height: 3,
    backgroundColor: COLORS.border,
    borderRadius: 2,
    marginTop: 4,
  },
  epProgressFill: {
    height: 3,
    backgroundColor: COLORS.accent,
    borderRadius: 2,
  },
});
