import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ScrollView, Image, Dimensions, StatusBar,
  TextInput, Animated, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRemote } from '../hooks/useRemote';
import { COLORS, TV, IS_TV } from '../lib/constants';

const { width: W, height: H } = Dimensions.get('window');

// ─────────────────────────────────────────
// PIPED API — instancias públicas
// ─────────────────────────────────────────
const PIPED_INSTANCES = [
  'https://pipedapi.kavin.rocks',
  'https://piped-api.garudalinux.org',
  'https://api.piped.yt',
];
let PIPED = PIPED_INSTANCES[0];

async function pipedGet(path) {
  for (const instance of PIPED_INSTANCES) {
    try {
      const res = await fetch(`${instance}${path}`, {
        headers: { 'Content-Type': 'application/json' },
      });
      if (res.ok) {
        PIPED = instance;
        return res.json();
      }
    } catch (_) {}
  }
  return null;
}

// Obtiene la URL de stream directa de un vídeo
async function getPipedStream(videoId) {
  try {
    const data = await pipedGet(`/streams/${videoId}`);
    if (!data?.videoStreams?.length) return null;

    // Preferir la mejor calidad disponible
    const streams = data.videoStreams
      .filter(s => s.mimeType?.includes('video/mp4') && s.url)
      .sort((a, b) => (b.quality || 0) - (a.quality || 0));

    return streams[0]?.url || null;
  } catch (e) {
    console.warn('Piped stream error:', e);
    return null;
  }
}

// ─────────────────────────────────────────
// CANALES CURADOS (para la pantalla inicial)
// ─────────────────────────────────────────
const FEATURED_CHANNELS = [
  { id: 'UCbmNph6atAoGfqLoCL_duAg', name: 'Techno Brotherz',  category: 'Música' },
  { id: 'UC-lHJZR3Gqxm24_Vd_AJ5Yw', name: 'PewDiePie',        category: 'Entretenimiento' },
  { id: 'UCVHFbw7woebKtX3KCFep5tQ', name: 'elrubiusOMG',      category: 'Gaming' },
  { id: 'UCXazgXDIYyWH-yXLAkcrFxw', name: 'AuronPlay',        category: 'Gaming' },
  { id: 'UC_x5XG1OV2P6uZZ5FSM9Ttw', name: 'Google Developers', category: 'Tecnología' },
  { id: 'UCWX3ygVZhDEWMUBpPDFBWHQ', name: 'Ibai',             category: 'Entretenimiento' },
];

// ─────────────────────────────────────────
// COMPONENTE: VideoCard
// ─────────────────────────────────────────
function VideoCard({ item, focused, onFocus, onPress }) {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.spring(scaleAnim, {
      toValue: focused ? 1.08 : 1,
      tension: 120, friction: 8, useNativeDriver: true,
    }).start();
  }, [focused]);

  const thumb = item.thumbnail || item.thumbnailUrl;
  const dur   = item.duration > 0
    ? `${Math.floor(item.duration / 60)}:${String(item.duration % 60).padStart(2, '0')}`
    : 'EN DIRECTO';

  return (
    <TouchableOpacity onFocus={onFocus} onPress={onPress} activeOpacity={0.85}>
      <Animated.View style={[
        styles.videoCard,
        focused && styles.videoCardFocused,
        { transform: [{ scale: scaleAnim }] },
      ]}>
        {/* Thumbnail */}
        <View style={styles.thumbWrap}>
          {thumb
            ? <Image source={{ uri: thumb }} style={styles.thumb} resizeMode="cover" />
            : <View style={[styles.thumb, styles.thumbPlaceholder]}>
                <Ionicons name="logo-youtube" size={IS_TV ? 32 : 22} color={COLORS.accent} />
              </View>
          }
          {/* Duración */}
          <View style={styles.durBadge}>
            <Text style={styles.durText}>{dur}</Text>
          </View>
          {/* Play overlay al enfocar */}
          {focused && (
            <View style={styles.thumbOverlay}>
              <Ionicons name="play-circle" size={IS_TV ? 48 : 32} color="#fff" />
            </View>
          )}
        </View>

        {/* Info */}
        <View style={styles.videoInfo}>
          <Text style={[styles.videoTitle, focused && { color: COLORS.white }]} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={styles.videoChannel} numberOfLines={1}>
            {item.uploaderName || item.uploader}
          </Text>
          {item.views > 0 && (
            <Text style={styles.videoViews}>
              {(item.views / 1000000).toFixed(1)}M visualizaciones
            </Text>
          )}
        </View>
      </Animated.View>
    </TouchableOpacity>
  );
}

// ─────────────────────────────────────────
// COMPONENTE: ChannelCard
// ─────────────────────────────────────────
function ChannelCard({ channel, focused, onFocus, onPress }) {
  return (
    <TouchableOpacity onFocus={onFocus} onPress={onPress} activeOpacity={0.85}>
      <View style={[styles.channelCard, focused && styles.channelCardFocused]}>
        <View style={[styles.channelAvatar, focused && { backgroundColor: COLORS.accent + '33' }]}>
          <Ionicons name="person" size={IS_TV ? 28 : 20} color={focused ? COLORS.accent : COLORS.white40} />
        </View>
        <Text style={[styles.channelName, focused && { color: COLORS.accent }]} numberOfLines={1}>
          {channel.name}
        </Text>
        <Text style={styles.channelCategory}>{channel.category}</Text>
      </View>
    </TouchableOpacity>
  );
}

// ─────────────────────────────────────────
// PANTALLA PRINCIPAL
// ─────────────────────────────────────────
export default function YoutubeScreen({ navigation }) {
  // tabs: 'trending' | 'search' | 'channels'
  const [tab,        setTab]       = useState('trending');
  const [tabIdx,     setTabIdx]    = useState(0);
  const [videos,     setVideos]    = useState([]);
  const [loading,    setLoading]   = useState(true);
  const [query,      setQuery]     = useState('');
  const [searching,  setSearching] = useState(false);

  // Foco
  const [zone,       setZone]      = useState('tabs');  // 'tabs' | 'content' | 'search'
  const [videoIdx,   setVideoIdx]  = useState(0);
  const [channelIdx, setChannelIdx]= useState(0);
  const [resolving,  setResolving] = useState(false);

  const searchRef = useRef(null);

  const TABS = [
    { id: 'trending', label: 'TENDENCIAS', icon: 'trending-up-outline' },
    { id: 'search',   label: 'BUSCAR',     icon: 'search-outline'       },
    { id: 'channels', label: 'CANALES',    icon: 'people-outline'       },
  ];

  // ── Cargar trending al montar ──
  useEffect(() => {
    loadTrending();
  }, []);

  const loadTrending = async () => {
    setLoading(true);
    try {
      const data = await pipedGet('/trending?region=ES');
      setVideos(data || []);
    } catch (e) {
      console.warn('Trending error:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = useCallback(async () => {
    if (!query.trim()) return;
    setSearching(true);
    setLoading(true);
    try {
      const data = await pipedGet(`/search?q=${encodeURIComponent(query)}&filter=videos`);
      setVideos(data?.items || []);
      setTab('search');
      setZone('content');
      setVideoIdx(0);
    } catch (e) {
      console.warn('Search error:', e);
    } finally {
      setLoading(false);
      setSearching(false);
    }
  }, [query]);

  const handleVideoPress = useCallback(async (item) => {
    setResolving(true);
    try {
      const videoId = item.url?.replace('/watch?v=', '') || item.id;
      const streamUrl = await getPipedStream(videoId);

      if (streamUrl) {
        navigation.navigate('Player', {
          url:   streamUrl,
          title: item.title,
        });
      } else {
        console.warn('Sin stream para:', item.title);
      }
    } catch (e) {
      console.warn('handleVideoPress error:', e);
    } finally {
      setResolving(false);
    }
  }, [navigation]);

  // ── D-pad ──
  useRemote({
    right: () => {
      if (zone === 'tabs')    { setTabIdx(i => Math.min(i + 1, TABS.length - 1)); return; }
      if (zone === 'content') { setVideoIdx(i => Math.min(i + 1, videos.length - 1)); }
      if (zone === 'channels'){ setChannelIdx(i => Math.min(i + 1, FEATURED_CHANNELS.length - 1)); }
    },
    left: () => {
      if (zone === 'tabs')    { setTabIdx(i => Math.max(i - 1, 0)); return; }
      if (zone === 'content') {
        if (videoIdx === 0) { setZone('tabs'); return; }
        setVideoIdx(i => Math.max(i - 1, 0));
      }
      if (zone === 'channels') {
        if (channelIdx === 0) { setZone('tabs'); return; }
        setChannelIdx(i => Math.max(i - 1, 0));
      }
    },
    down: () => {
      if (zone === 'tabs') {
        if (tab === 'search') { setZone('search'); searchRef.current?.focus(); return; }
        setZone('content'); setVideoIdx(0);
      }
    },
    up: () => {
      if (zone === 'content' || zone === 'channels' || zone === 'search') {
        setZone('tabs');
      }
    },
    select: () => {
      if (zone === 'tabs') {
        const t = TABS[tabIdx].id;
        setTab(t);
        if (t === 'trending') loadTrending();
        if (t === 'search')   { setZone('search'); searchRef.current?.focus(); return; }
        setZone('content');
        return;
      }
      if (zone === 'content') handleVideoPress(videos[videoIdx]);
      if (zone === 'search')  handleSearch();
    },
    back: () => navigation.goBack(),
    menu: () => navigation.goBack(),
  });

  return (
    <View style={styles.root}>
      <StatusBar hidden />

      {/* Fondo rojo sutil */}
      <View style={styles.bgAccent} />
      <View style={styles.bgOverlay} />

      {/* ── HEADER ── */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={IS_TV ? 26 : 20} color={COLORS.white70} />
        </TouchableOpacity>

        <View style={styles.logoWrap}>
          <Ionicons name="logo-youtube" size={IS_TV ? 32 : 24} color="#FF0000" />
          <Text style={styles.logoText}>YOUTUBE</Text>
        </View>

        {/* Barra de búsqueda inline */}
        <View style={[styles.searchBar, zone === 'search' && styles.searchBarFocused]}>
          <Ionicons name="search-outline" size={IS_TV ? 20 : 16} color={COLORS.white40} />
          <TextInput
            ref={searchRef}
            style={styles.searchInput}
            placeholder="Buscar vídeos..."
            placeholderTextColor={COLORS.white40}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={handleSearch}
            onFocus={() => setZone('search')}
            returnKeyType="search"
            selectionColor={COLORS.accent}
          />
          {searching && <ActivityIndicator size="small" color={COLORS.accent} />}
        </View>

        {/* Resolving indicator */}
        {resolving && (
          <View style={styles.resolvingBadge}>
            <ActivityIndicator size="small" color="#fff" />
            <Text style={styles.resolvingText}>Obteniendo stream...</Text>
          </View>
        )}
      </View>

      {/* ── TABS ── */}
      <View style={styles.tabs}>
        {TABS.map((t, i) => (
          <TouchableOpacity
            key={t.id}
            onFocus={() => { setZone('tabs'); setTabIdx(i); }}
            onPress={() => {
              setTab(t.id);
              setTabIdx(i);
              if (t.id === 'trending') loadTrending();
              if (t.id === 'search')  { setZone('search'); searchRef.current?.focus(); return; }
              setZone('content');
            }}
          >
            <View style={[
              styles.tab,
              tab === t.id && styles.tabActive,
              zone === 'tabs' && tabIdx === i && styles.tabFocused,
            ]}>
              <Ionicons
                name={t.icon}
                size={IS_TV ? 18 : 14}
                color={tab === t.id ? '#FF0000' : COLORS.white40}
              />
              <Text style={[styles.tabText, tab === t.id && styles.tabTextActive]}>
                {t.label}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>

      {/* ── CONTENIDO ── */}
      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color="#FF0000" />
          <Text style={styles.loadingText}>Cargando...</Text>
        </View>
      ) : (
        <>
          {(tab === 'trending' || tab === 'search') && (
            <ScrollView
              style={styles.content}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.videoGrid}
            >
              {videos.length === 0 ? (
                <View style={styles.emptyWrap}>
                  <Ionicons name="search" size={IS_TV ? 48 : 36} color={COLORS.white40} />
                  <Text style={styles.emptyText}>
                    {tab === 'search' ? 'Busca algo para empezar' : 'Sin resultados'}
                  </Text>
                </View>
              ) : (
                videos.slice(0, 30).map((item, i) => (
                  <VideoCard
                    key={item.url || i}
                    item={item}
                    focused={zone === 'content' && videoIdx === i}
                    onFocus={() => { setZone('content'); setVideoIdx(i); }}
                    onPress={() => handleVideoPress(item)}
                  />
                ))
              )}
            </ScrollView>
          )}

          {tab === 'channels' && (
            <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
              <Text style={styles.sectionLabel}>CANALES DESTACADOS</Text>
              <View style={styles.channelGrid}>
                {FEATURED_CHANNELS.map((ch, i) => (
                  <ChannelCard
                    key={ch.id}
                    channel={ch}
                    focused={zone === 'channels' && channelIdx === i}
                    onFocus={() => { setZone('channels'); setChannelIdx(i); }}
                    onPress={() => console.log('Canal:', ch.id)} // TODO: ChannelScreen
                  />
                ))}
              </View>
            </ScrollView>
          )}
        </>
      )}
    </View>
  );
}

// ─────────────────────────────────────────
// ESTILOS
// ─────────────────────────────────────────
const CARD_W = IS_TV ? 300 : 180;
const THUMB_H = CARD_W * 0.5625; // 16:9

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },

  bgAccent: {
    position: 'absolute', top: 0, left: 0, right: 0,
    height: H * 0.3,
    backgroundColor: '#FF0000',
    opacity: 0.06,
  },
  bgOverlay: {
    position: 'absolute', inset: 0,
    backgroundColor: 'rgba(10,10,10,0.9)',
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
  logoWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logoText: {
    fontSize: TV.font.md,
    fontWeight: '900',
    color: COLORS.white,
    letterSpacing: 3,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderRadius: TV.radius.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: TV.space.sm,
    height: IS_TV ? 48 : 36,
  },
  searchBarFocused: {
    borderColor: '#FF0000',
  },
  searchInput: {
    flex: 1,
    color: COLORS.white,
    fontSize: TV.font.sm,
  },
  resolvingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface2,
    paddingHorizontal: TV.space.sm,
    paddingVertical: TV.space.xs,
    borderRadius: TV.radius.md,
  },
  resolvingText: {
    color: COLORS.white70,
    fontSize: IS_TV ? 13 : 10,
  },

  // ── TABS ──
  tabs: {
    flexDirection: 'row',
    paddingHorizontal: TV.space.lg,
    paddingVertical: TV.space.sm,
    gap: TV.space.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: TV.space.md,
    paddingVertical: TV.space.xs,
    borderRadius: TV.radius.md,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tabActive: {
    backgroundColor: 'rgba(255,0,0,0.1)',
    borderColor: '#FF0000',
  },
  tabFocused: {
    borderColor: COLORS.white40,
  },
  tabText: {
    fontSize: TV.font.sm,
    color: COLORS.white40,
    fontWeight: '700',
    letterSpacing: 1,
  },
  tabTextActive: { color: '#FF0000' },

  // ── CONTENIDO ──
  content: { flex: 1 },
  videoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: TV.space.lg,
    gap: TV.space.md,
  },
  loadingWrap: {
    flex: 1, alignItems: 'center', justifyContent: 'center', gap: TV.space.sm,
  },
  loadingText: {
    color: COLORS.white40, fontSize: TV.font.sm, letterSpacing: 2,
  },
  emptyWrap: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    paddingTop: H * 0.15, gap: TV.space.md, width: '100%',
  },
  emptyText: {
    color: COLORS.white40, fontSize: TV.font.md, letterSpacing: 1,
  },

  // ── VIDEO CARD ──
  videoCard: {
    width: CARD_W,
    backgroundColor: COLORS.surface,
    borderRadius: TV.radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  videoCardFocused: {
    borderColor: '#FF0000',
    borderWidth: IS_TV ? 3 : 2,
    shadowColor: '#FF0000',
    shadowRadius: IS_TV ? 14 : 8,
    shadowOpacity: 0.7,
    elevation: 10,
  },
  thumbWrap: {
    width: CARD_W,
    height: THUMB_H,
    position: 'relative',
  },
  thumb: {
    width: CARD_W,
    height: THUMB_H,
    backgroundColor: COLORS.surface2,
  },
  thumbPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbOverlay: {
    position: 'absolute', inset: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center', justifyContent: 'center',
  },
  durBadge: {
    position: 'absolute',
    bottom: 6, right: 6,
    backgroundColor: 'rgba(0,0,0,0.85)',
    paddingHorizontal: 5, paddingVertical: 2,
    borderRadius: 3,
  },
  durText: {
    color: '#fff', fontSize: IS_TV ? 12 : 9, fontWeight: '700',
  },
  videoInfo: {
    padding: TV.space.sm,
    gap: 4,
  },
  videoTitle: {
    color: COLORS.white70,
    fontSize: TV.font.sm,
    fontWeight: '600',
    lineHeight: TV.font.sm * 1.4,
  },
  videoChannel: {
    color: COLORS.white40,
    fontSize: IS_TV ? 13 : 10,
  },
  videoViews: {
    color: COLORS.white40,
    fontSize: IS_TV ? 12 : 9,
  },

  // ── CHANNEL CARD ──
  sectionLabel: {
    fontSize: TV.font.xs,
    fontWeight: '800',
    color: COLORS.white40,
    letterSpacing: 3,
    padding: TV.space.lg,
    paddingBottom: TV.space.sm,
  },
  channelGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: TV.space.lg,
    gap: TV.space.md,
  },
  channelCard: {
    width: IS_TV ? 160 : 110,
    alignItems: 'center',
    padding: TV.space.md,
    backgroundColor: COLORS.surface,
    borderRadius: TV.radius.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: TV.space.xs,
  },
  channelCardFocused: {
    borderColor: '#FF0000',
    borderWidth: IS_TV ? 3 : 2,
  },
  channelAvatar: {
    width: IS_TV ? 72 : 52,
    height: IS_TV ? 72 : 52,
    borderRadius: IS_TV ? 36 : 26,
    backgroundColor: COLORS.surface2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  channelName: {
    color: COLORS.white70,
    fontSize: TV.font.sm,
    fontWeight: '700',
    textAlign: 'center',
  },
  channelCategory: {
    color: COLORS.white40,
    fontSize: IS_TV ? 12 : 9,
    textAlign: 'center',
  },
});
