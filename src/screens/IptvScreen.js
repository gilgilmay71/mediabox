import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ScrollView, Image, Dimensions, StatusBar,
  TextInput, Animated, ActivityIndicator,
  FlatList,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRemote } from '../hooks/useRemote';
import { COLORS, TV, IS_TV } from '../lib/constants';

const { width: W, height: H } = Dimensions.get('window');

// ─────────────────────────────────────────
// FUENTES M3U DISPONIBLES
// ─────────────────────────────────────────
const SOURCES = [
  {
    id:    'spain',
    label: 'España (TDT)',
    icon:  'flag-outline',
    color: '#E53935',
    // tvradio.m3u8 — canales españoles por CCAA
    url: 'https://www.tdtchannels.com/lists/tvradio.m3u8',
  },
  {
    id:    'international',
    label: 'Internacional',
    icon:  'globe-outline',
    color: '#1E88E5',
    // index.m3u — 12.000+ canales internacionales
    url: 'https://iptv-org.github.io/iptv/index.m3u',
  },
];

// ─────────────────────────────────────────
// PARSER M3U
// Soporta ambos formatos analizados:
//   - tvg-id, tvg-logo, group-title, tvg-name
//   - grupos múltiples separados por ";"
//   - grupos Radio_ (prefijo)
//   - EXTVLCOPT (http-referrer, user-agent)
// ─────────────────────────────────────────
function parseM3U(text) {
  const channels = [];
  const lines = text.split(/\r?\n/).map(l => l.trim());
  let current = null;
  let extraHeaders = {};

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.startsWith('#EXTINF')) {
      // Extraer atributos
      const get = (attr) => {
        const m = line.match(new RegExp(`${attr}="([^"]*)"`));
        return m?.[1]?.trim() || '';
      };

      const nameMatch = line.match(/,(.+)$/);
      const rawGroup  = get('group-title');

      // Normalizar grupo: tomar solo el primero si hay varios con ";"
      const group = rawGroup.split(';')[0].trim() || 'General';

      // Detectar si es radio (prefijo Radio_ en tvradio.m3u8)
      const isRadio = group.startsWith('Radio_');
      const groupClean = isRadio ? group.replace('Radio_', '') : group;

      current = {
        name:     get('tvg-name') || nameMatch?.[1]?.trim() || 'Canal',
        logo:     get('tvg-logo') || null,
        group:    groupClean,
        epg_id:   get('tvg-id') || '',
        isRadio,
        headers:  {},
      };
      extraHeaders = {};

    } else if (line.startsWith('#EXTVLCOPT:http-referrer=')) {
      extraHeaders.referer = line.replace('#EXTVLCOPT:http-referrer=', '').trim();

    } else if (line.startsWith('#EXTVLCOPT:http-user-agent=')) {
      extraHeaders.userAgent = line.replace('#EXTVLCOPT:http-user-agent=', '').trim();

    } else if (line.startsWith('http') && current) {
      channels.push({
        ...current,
        url:     line,
        headers: { ...extraHeaders },
      });
      current      = null;
      extraHeaders = {};
    }
  }

  return channels;
}

// Agrupa canales por group y separa TV/Radio
function groupChannels(channels) {
  const tvMap    = new Map();
  const radioMap = new Map();

  for (const ch of channels) {
    const map = ch.isRadio ? radioMap : tvMap;
    if (!map.has(ch.group)) map.set(ch.group, []);
    map.get(ch.group).push(ch);
  }

  const toArray = (map) =>
    Array.from(map.entries())
      .map(([title, channels]) => ({ title, channels }))
      .sort((a, b) => a.title.localeCompare(b.title));

  return { tv: toArray(tvMap), radio: toArray(radioMap) };
}

// ─────────────────────────────────────────
// COMPONENTE: ChannelItem
// ─────────────────────────────────────────
function ChannelItem({ channel, focused, onFocus, onPress }) {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.spring(scaleAnim, {
      toValue: focused ? 1.04 : 1,
      tension: 120, friction: 8, useNativeDriver: true,
    }).start();
  }, [focused]);

  return (
    <TouchableOpacity onFocus={onFocus} onPress={onPress} activeOpacity={0.85}>
      <Animated.View style={[
        styles.channelItem,
        focused && styles.channelItemFocused,
        { transform: [{ scale: scaleAnim }] },
      ]}>
        {/* Logo */}
        <View style={styles.channelLogoWrap}>
          {channel.logo
            ? <Image source={{ uri: channel.logo }} style={styles.channelLogo} resizeMode="contain" />
            : <Ionicons
                name={channel.isRadio ? 'radio-outline' : 'tv-outline'}
                size={IS_TV ? 24 : 18}
                color={focused ? COLORS.accent : COLORS.white40}
              />
          }
        </View>

        {/* Info */}
        <View style={styles.channelInfo}>
          <Text style={[styles.channelName, focused && { color: COLORS.white }]} numberOfLines={1}>
            {channel.name}
          </Text>
          {channel.isRadio && (
            <Text style={styles.channelRadioBadge}>RADIO</Text>
          )}
        </View>

        {focused && (
          <View style={styles.liveIndicator}>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>EN VIVO</Text>
          </View>
        )}
      </Animated.View>
    </TouchableOpacity>
  );
}

// ─────────────────────────────────────────
// COMPONENTE: GroupItem sidebar
// ─────────────────────────────────────────
function GroupItem({ title, count, active, focused, onFocus, onPress }) {
  return (
    <TouchableOpacity onFocus={onFocus} onPress={onPress} activeOpacity={0.85}>
      <View style={[
        styles.groupItem,
        active  && styles.groupItemActive,
        focused && styles.groupItemFocused,
      ]}>
        {active && <View style={styles.groupActiveLine} />}
        <Text style={[
          styles.groupTitle,
          active  && styles.groupTitleActive,
          focused && { color: COLORS.white },
        ]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.groupCount}>{count}</Text>
      </View>
    </TouchableOpacity>
  );
}

// ─────────────────────────────────────────
// PANTALLA PRINCIPAL
// ─────────────────────────────────────────
export default function IptvScreen({ navigation }) {
  const [sourceIdx,    setSourceIdx]    = useState(0);
  const [tab,          setTab]          = useState('tv');     // 'tv' | 'radio'
  const [groups,       setGroups]       = useState({ tv: [], radio: [] });
  const [activeGroup,  setActiveGroup]  = useState(0);
  const [channels,     setChannels]     = useState([]);
  const [filtered,     setFiltered]     = useState([]);
  const [query,        setQuery]        = useState('');
  const [loading,      setLoading]      = useState(false);
  const [loadingPlay,  setLoadingPlay]  = useState(false);
  const [error,        setError]        = useState(null);

  // Foco D-pad
  const [zone,         setZone]         = useState('sources'); // 'sources'|'tabs'|'groups'|'channels'|'search'
  const [srcIdx,       setSrcIdx]       = useState(0);
  const [tabIdx,       setTabIdx]       = useState(0);
  const [groupIdx,     setGroupIdx]     = useState(0);
  const [channelIdx,   setChannelIdx]   = useState(0);

  const groupScrollRef   = useRef(null);
  const channelScrollRef = useRef(null);
  const searchRef        = useRef(null);

  // ── Cargar fuente seleccionada ──
  const loadSource = useCallback(async (src) => {
    setLoading(true);
    setError(null);
    setGroups({ tv: [], radio: [] });
    setChannels([]);
    setFiltered([]);
    setActiveGroup(0);
    setGroupIdx(0);
    setChannelIdx(0);

    try {
      const res  = await fetch(src.url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const parsed = parseM3U(text);
      const grouped = groupChannels(parsed);
      setGroups(grouped);

      // Seleccionar primer grupo
      const firstGroup = grouped[tab === 'tv' ? 'tv' : 'radio']?.[0];
      if (firstGroup) setChannels(firstGroup.channels);
      setFiltered(firstGroup?.channels || []);
    } catch (e) {
      setError('No se pudo cargar la lista. Comprueba la conexión.');
      console.warn('IPTV load error:', e);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    loadSource(SOURCES[sourceIdx]);
  }, [sourceIdx]);

  // ── Cambiar grupo ──
  const selectGroup = useCallback((idx) => {
    setActiveGroup(idx);
    setGroupIdx(idx);
    setChannelIdx(0);
    const list = groups[tab]?.[idx]?.channels || [];
    setChannels(list);
    setFiltered(query ? list.filter(c => c.name.toLowerCase().includes(query.toLowerCase())) : list);
  }, [groups, tab, query]);

  // ── Cambiar tab TV/Radio ──
  const selectTab = useCallback((t) => {
    setTab(t);
    setActiveGroup(0);
    setGroupIdx(0);
    setChannelIdx(0);
    setQuery('');
    const list = groups[t]?.[0]?.channels || [];
    setChannels(list);
    setFiltered(list);
  }, [groups]);

  // ── Búsqueda ──
  useEffect(() => {
    if (!query.trim()) {
      setFiltered(channels);
      return;
    }
    const q = query.toLowerCase();
    setFiltered(channels.filter(c => c.name.toLowerCase().includes(q)));
    setChannelIdx(0);
  }, [query, channels]);

  // ── Reproducir canal ──
  const playChannel = useCallback(async (ch) => {
    setLoadingPlay(true);
    try {
      navigation.navigate('Player', {
        url:   ch.url,
        title: ch.name,
      });
    } finally {
      setLoadingPlay(false);
    }
  }, [navigation]);

  // ── D-pad ──
  useRemote({
    right: () => {
      if (zone === 'sources')  { setZone('tabs'); return; }
      if (zone === 'tabs')     { setZone('groups'); return; }
      if (zone === 'groups')   { setZone('channels'); return; }
      if (zone === 'channels') {
        setChannelIdx(i => Math.min(i + 1, filtered.length - 1));
      }
    },
    left: () => {
      if (zone === 'tabs')     { setZone('sources'); return; }
      if (zone === 'groups')   { setZone('tabs'); return; }
      if (zone === 'channels') {
        if (channelIdx === 0) { setZone('groups'); return; }
        setChannelIdx(i => Math.max(i - 1, 0));
      }
    },
    down: () => {
      if (zone === 'sources')  { setSrcIdx(i => Math.min(i + 1, SOURCES.length - 1)); return; }
      if (zone === 'tabs')     { setTabIdx(i => Math.min(i + 1, 1)); return; }
      if (zone === 'groups')   { setGroupIdx(i => Math.min(i + 1, (groups[tab]?.length || 1) - 1)); return; }
      if (zone === 'channels') { setChannelIdx(i => Math.min(i + 1, filtered.length - 1)); }
    },
    up: () => {
      if (zone === 'sources')  { setSrcIdx(i => Math.max(i - 1, 0)); return; }
      if (zone === 'tabs')     { setTabIdx(i => Math.max(i - 1, 0)); return; }
      if (zone === 'groups')   {
        if (groupIdx === 0) { setZone('tabs'); return; }
        setGroupIdx(i => Math.max(i - 1, 0));
        return;
      }
      if (zone === 'channels') { setChannelIdx(i => Math.max(i - 1, 0)); }
    },
    select: () => {
      if (zone === 'sources')  { setSourceIdx(srcIdx); setZone('tabs'); return; }
      if (zone === 'tabs')     { selectTab(tabIdx === 0 ? 'tv' : 'radio'); setZone('groups'); return; }
      if (zone === 'groups')   { selectGroup(groupIdx); setZone('channels'); return; }
      if (zone === 'channels') { playChannel(filtered[channelIdx]); }
    },
    back: () => navigation.goBack(),
    menu: () => navigation.goBack(),
  });

  const currentGroups = groups[tab] || [];

  return (
    <View style={styles.root}>
      <StatusBar hidden />

      {/* ── COLUMNA 1: FUENTES ── */}
      <View style={styles.colSources}>
        <Text style={styles.colHeader}>FUENTES</Text>
        {SOURCES.map((src, i) => (
          <TouchableOpacity
            key={src.id}
            onFocus={() => { setZone('sources'); setSrcIdx(i); }}
            onPress={() => { setSourceIdx(i); setZone('tabs'); }}
          >
            <View style={[
              styles.sourceItem,
              sourceIdx === i && styles.sourceItemActive,
              zone === 'sources' && srcIdx === i && styles.sourceItemFocused,
            ]}>
              <View style={[styles.sourceIcon, { backgroundColor: src.color + '22' }]}>
                <Ionicons name={src.icon} size={IS_TV ? 20 : 15} color={src.color} />
              </View>
              <Text style={[
                styles.sourceLabel,
                sourceIdx === i && { color: COLORS.white },
              ]} numberOfLines={2}>
                {src.label}
              </Text>
            </View>
          </TouchableOpacity>
        ))}

        {/* Botón recargar */}
        <TouchableOpacity
          style={styles.reloadBtn}
          onPress={() => loadSource(SOURCES[sourceIdx])}
        >
          <Ionicons name="refresh-outline" size={IS_TV ? 18 : 14} color={COLORS.white40} />
          <Text style={styles.reloadText}>Recargar</Text>
        </TouchableOpacity>
      </View>

      {/* ── COLUMNA 2: TABS TV/RADIO ── */}
      <View style={styles.colTabs}>
        <Text style={styles.colHeader}>TIPO</Text>
        {['TV', 'Radio'].map((t, i) => (
          <TouchableOpacity
            key={t}
            onFocus={() => { setZone('tabs'); setTabIdx(i); }}
            onPress={() => selectTab(i === 0 ? 'tv' : 'radio')}
          >
            <View style={[
              styles.tabItem,
              tab === (i === 0 ? 'tv' : 'radio') && styles.tabItemActive,
              zone === 'tabs' && tabIdx === i && styles.tabItemFocused,
            ]}>
              <Ionicons
                name={i === 0 ? 'tv-outline' : 'radio-outline'}
                size={IS_TV ? 18 : 14}
                color={tab === (i === 0 ? 'tv' : 'radio') ? COLORS.accent : COLORS.white40}
              />
              <Text style={[
                styles.tabLabel,
                tab === (i === 0 ? 'tv' : 'radio') && styles.tabLabelActive,
              ]}>
                {t}
              </Text>
              <Text style={styles.tabCount}>
                {groups[i === 0 ? 'tv' : 'radio']?.reduce((s, g) => s + g.channels.length, 0) || 0}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>

      {/* ── COLUMNA 3: GRUPOS ── */}
      <View style={styles.colGroups}>
        <Text style={styles.colHeader}>GRUPOS</Text>
        <ScrollView ref={groupScrollRef} showsVerticalScrollIndicator={false}>
          {loading ? (
            <ActivityIndicator size="small" color={COLORS.accent} style={{ marginTop: TV.space.md }} />
          ) : (
            currentGroups.map((g, i) => (
              <GroupItem
                key={g.title}
                title={g.title}
                count={g.channels.length}
                active={activeGroup === i}
                focused={zone === 'groups' && groupIdx === i}
                onFocus={() => { setZone('groups'); setGroupIdx(i); }}
                onPress={() => { selectGroup(i); setZone('channels'); }}
              />
            ))
          )}
        </ScrollView>
      </View>

      {/* ── COLUMNA 4: CANALES ── */}
      <View style={styles.colChannels}>
        {/* Búsqueda */}
        <View style={[styles.searchBar, zone === 'search' && styles.searchBarFocused]}>
          <Ionicons name="search-outline" size={IS_TV ? 18 : 14} color={COLORS.white40} />
          <TextInput
            ref={searchRef}
            style={styles.searchInput}
            placeholder="Buscar canal..."
            placeholderTextColor={COLORS.white40}
            value={query}
            onChangeText={setQuery}
            onFocus={() => setZone('search')}
            selectionColor={COLORS.accent}
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={IS_TV ? 18 : 14} color={COLORS.white40} />
            </TouchableOpacity>
          )}
        </View>

        {/* Contador */}
        <Text style={styles.channelCount}>
          {filtered.length} canales
          {currentGroups[activeGroup] ? ` · ${currentGroups[activeGroup].title}` : ''}
        </Text>

        {/* Error */}
        {error && (
          <View style={styles.errorWrap}>
            <Ionicons name="wifi-outline" size={IS_TV ? 36 : 28} color={COLORS.white40} />
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity onPress={() => loadSource(SOURCES[sourceIdx])} style={styles.retryBtn}>
              <Text style={styles.retryText}>Reintentar</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Lista de canales */}
        {loadingPlay && (
          <View style={styles.playingBadge}>
            <ActivityIndicator size="small" color={COLORS.accent} />
            <Text style={styles.playingText}>Conectando...</Text>
          </View>
        )}

        <ScrollView ref={channelScrollRef} showsVerticalScrollIndicator={false}>
          {filtered.map((ch, i) => (
            <ChannelItem
              key={`${ch.name}-${i}`}
              channel={ch}
              focused={zone === 'channels' && channelIdx === i}
              onFocus={() => { setZone('channels'); setChannelIdx(i); }}
              onPress={() => playChannel(ch)}
            />
          ))}
          {filtered.length === 0 && !loading && !error && (
            <Text style={styles.emptyText}>Sin canales en este grupo</Text>
          )}
          <View style={{ height: TV.space.xl }} />
        </ScrollView>
      </View>
    </View>
  );
}

// ─────────────────────────────────────────
// ESTILOS
// ─────────────────────────────────────────
const COL1 = IS_TV ? 140 : 90;
const COL2 = IS_TV ? 100 : 70;
const COL3 = IS_TV ? 180 : 120;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
    flexDirection: 'row',
  },

  colHeader: {
    fontSize: IS_TV ? 11 : 8,
    fontWeight: '800',
    color: COLORS.white40,
    letterSpacing: 3,
    paddingHorizontal: TV.space.sm,
    paddingBottom: TV.space.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    marginBottom: TV.space.xs,
  },

  // ── COLUMNA 1: FUENTES ──
  colSources: {
    width: COL1,
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
    paddingTop: TV.space.md,
  },
  sourceItem: {
    padding: TV.space.sm,
    borderRadius: TV.radius.md,
    margin: TV.space.xs,
    gap: TV.space.xs,
    alignItems: 'center',
  },
  sourceItemActive: {
    backgroundColor: COLORS.accentDim,
  },
  sourceItemFocused: {
    borderWidth: IS_TV ? 2 : 1,
    borderColor: COLORS.accent,
  },
  sourceIcon: {
    width: IS_TV ? 44 : 32,
    height: IS_TV ? 44 : 32,
    borderRadius: IS_TV ? 22 : 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sourceLabel: {
    fontSize: IS_TV ? 12 : 9,
    color: COLORS.white40,
    textAlign: 'center',
    fontWeight: '600',
  },
  reloadBtn: {
    alignItems: 'center',
    gap: 4,
    padding: TV.space.sm,
    marginTop: 'auto',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  reloadText: {
    fontSize: IS_TV ? 11 : 8,
    color: COLORS.white40,
  },

  // ── COLUMNA 2: TABS ──
  colTabs: {
    width: COL2,
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
    paddingTop: TV.space.md,
  },
  tabItem: {
    padding: TV.space.sm,
    borderRadius: TV.radius.md,
    margin: TV.space.xs,
    alignItems: 'center',
    gap: TV.space.xs,
  },
  tabItemActive: {
    backgroundColor: COLORS.accentDim,
  },
  tabItemFocused: {
    borderWidth: IS_TV ? 2 : 1,
    borderColor: COLORS.accent,
  },
  tabLabel: {
    fontSize: IS_TV ? 12 : 9,
    color: COLORS.white40,
    fontWeight: '700',
    letterSpacing: 1,
  },
  tabLabelActive: {
    color: COLORS.accent,
  },
  tabCount: {
    fontSize: IS_TV ? 11 : 8,
    color: COLORS.white40,
  },

  // ── COLUMNA 3: GRUPOS ──
  colGroups: {
    width: COL3,
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
    paddingTop: TV.space.md,
  },
  groupItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: IS_TV ? 10 : 7,
    paddingHorizontal: TV.space.sm,
    borderRadius: TV.radius.sm,
    marginHorizontal: TV.space.xs,
    marginBottom: 1,
  },
  groupItemActive: {
    backgroundColor: COLORS.accentDim,
  },
  groupItemFocused: {
    borderWidth: IS_TV ? 2 : 1,
    borderColor: COLORS.accent,
    backgroundColor: COLORS.surface,
  },
  groupActiveLine: {
    width: 3,
    height: IS_TV ? 14 : 10,
    backgroundColor: COLORS.accent,
    borderRadius: 2,
  },
  groupTitle: {
    flex: 1,
    fontSize: IS_TV ? 13 : 9,
    color: COLORS.white40,
    fontWeight: '500',
  },
  groupTitleActive: {
    color: COLORS.accent,
    fontWeight: '700',
  },
  groupCount: {
    fontSize: IS_TV ? 11 : 8,
    color: COLORS.white40,
  },

  // ── COLUMNA 4: CANALES ──
  colChannels: {
    flex: 1,
    paddingTop: TV.space.sm,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderRadius: TV.radius.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginHorizontal: TV.space.sm,
    marginBottom: TV.space.xs,
    paddingHorizontal: TV.space.sm,
    height: IS_TV ? 44 : 34,
  },
  searchBarFocused: {
    borderColor: COLORS.accent,
  },
  searchInput: {
    flex: 1,
    color: COLORS.white,
    fontSize: TV.font.sm,
  },
  channelCount: {
    fontSize: IS_TV ? 12 : 9,
    color: COLORS.white40,
    letterSpacing: 1,
    paddingHorizontal: TV.space.md,
    paddingBottom: TV.space.xs,
  },

  // ── CHANNEL ITEM ──
  channelItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: TV.space.sm,
    paddingVertical: IS_TV ? 10 : 7,
    paddingHorizontal: TV.space.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  channelItemFocused: {
    backgroundColor: COLORS.surface,
    borderLeftWidth: IS_TV ? 4 : 3,
    borderLeftColor: COLORS.accent,
  },
  channelLogoWrap: {
    width: IS_TV ? 48 : 34,
    height: IS_TV ? 36 : 26,
    borderRadius: TV.radius.sm,
    backgroundColor: COLORS.surface2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  channelLogo: {
    width: '100%',
    height: '100%',
  },
  channelInfo: {
    flex: 1,
    gap: 2,
  },
  channelName: {
    fontSize: TV.font.sm,
    color: COLORS.white70,
    fontWeight: '500',
  },
  channelRadioBadge: {
    fontSize: IS_TV ? 10 : 8,
    color: COLORS.accent,
    fontWeight: '800',
    letterSpacing: 1,
  },
  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E5393522',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  liveDot: {
    width: 6, height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.accent,
  },
  liveText: {
    fontSize: IS_TV ? 11 : 8,
    color: COLORS.accent,
    fontWeight: '800',
    letterSpacing: 1,
  },

  // ── ERRORES / LOADING ──
  errorWrap: {
    alignItems: 'center',
    paddingTop: H * 0.15,
    gap: TV.space.md,
  },
  errorText: {
    color: COLORS.white40,
    fontSize: TV.font.sm,
    textAlign: 'center',
    paddingHorizontal: TV.space.lg,
  },
  retryBtn: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: TV.space.md,
    paddingVertical: TV.space.sm,
    borderRadius: TV.radius.md,
  },
  retryText: {
    color: '#fff',
    fontWeight: '800',
    fontSize: TV.font.sm,
  },
  playingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: TV.space.sm,
    backgroundColor: COLORS.surface,
    paddingHorizontal: TV.space.md,
    paddingVertical: TV.space.xs,
    marginHorizontal: TV.space.sm,
    marginBottom: TV.space.xs,
    borderRadius: TV.radius.md,
  },
  playingText: {
    color: COLORS.accent,
    fontSize: TV.font.sm,
    fontWeight: '600',
  },
  emptyText: {
    color: COLORS.white40,
    fontSize: TV.font.sm,
    textAlign: 'center',
    marginTop: TV.space.xl,
  },
});
