import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ScrollView, Image, Dimensions, StatusBar,
  Animated, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRemote } from '../hooks/useRemote';
import { COLORS, TV, IS_TV } from '../lib/constants';

const { width: W, height: H } = Dimensions.get('window');

// ─────────────────────────────────────────
// FUENTES DE MÚSICA
// Radio: streams HLS públicos
// On-demand: Piped API (YouTube Music sin publicidad)
// ─────────────────────────────────────────
const PIPED_API = 'https://pipedapi.kavin.rocks';

// Radios en directo curadas
const RADIO_STATIONS = [
  { id: 'los40',      name: 'Los 40',         genre: 'Pop',       color: '#E53935', url: 'https://25553.live.streamtheworld.com/LOS40.mp3', logo: 'https://cdn-radiotime-logos.tunein.com/s24878q.png' },
  { id: 'cadena100',  name: 'Cadena 100',      genre: 'Pop/Rock',  color: '#1565C0', url: 'https://25543.live.streamtheworld.com/CADENA100.mp3', logo: 'https://cdn-radiotime-logos.tunein.com/s24880q.png' },
  { id: 'europa',     name: 'Europa FM',       genre: 'Dance',     color: '#6A1B9A', url: 'https://20743.live.streamtheworld.com/EUROPA_FM.mp3', logo: 'https://cdn-radiotime-logos.tunein.com/s24875q.png' },
  { id: 'rockfm',     name: 'Rock FM',         genre: 'Rock',      color: '#BF360C', url: 'https://25513.live.streamtheworld.com/ROCK_FM.mp3',   logo: 'https://cdn-radiotime-logos.tunein.com/s24877q.png' },
  { id: 'kiss',       name: 'Kiss FM',         genre: 'Dance',     color: '#AD1457', url: 'https://22723.live.streamtheworld.com/KISSFM.mp3',    logo: 'https://cdn-radiotime-logos.tunein.com/s24879q.png' },
  { id: 'rnacional',  name: 'RNE Radio 3',     genre: 'Alternativo', color: '#00695C', url: 'https://rne.rtveradio.es/radio3/directo/rne_radio3_http-mp3-128.mp3', logo: 'https://cdn-radiotime-logos.tunein.com/s31646q.png' },
  { id: 'ser',        name: 'Cadena SER',      genre: 'Noticias',  color: '#1A237E', url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/CADENASER.mp3', logo: 'https://cdn-radiotime-logos.tunein.com/s25479q.png' },
  { id: 'clubbing',   name: 'Clubbing Spain',  genre: 'Electrónica', color: '#4527A0', url: 'https://stream.clubbingspain.com/stream', logo: null },
];

// Playlists curadas via Piped (IDs de playlist YouTube)
const CURATED_PLAYLISTS = [
  { id: 'PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI', name: 'Hits España 2024',   genre: 'Pop' },
  { id: 'PL4fGSI1pDJn6O1LS0XSdF3RyO0Rq_GDeI', name: 'Clásicos Rock',       genre: 'Rock' },
  { id: 'PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG', name: 'Chill Lofi',          genre: 'Lo-Fi' },
  { id: 'PLkqz3S84Tw-QBb04nNFgkqiR3kVNKMKPy', name: 'Electrónica Mix',     genre: 'Electrónica' },
];

// ─────────────────────────────────────────
// COMPONENTE: RadioCard
// ─────────────────────────────────────────
function RadioCard({ station, focused, playing, onFocus, onPress }) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.spring(scaleAnim, {
      toValue: focused ? 1.08 : 1,
      tension: 120, friction: 8, useNativeDriver: true,
    }).start();
  }, [focused]);

  useEffect(() => {
    if (!playing) { pulseAnim.setValue(1); return; }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.04, duration: 600, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1.00, duration: 600, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [playing]);

  return (
    <TouchableOpacity onFocus={onFocus} onPress={onPress} activeOpacity={0.85}>
      <Animated.View style={[
        styles.radioCard,
        { borderColor: focused || playing ? station.color : COLORS.border },
        focused && { borderWidth: IS_TV ? 3 : 2, shadowColor: station.color, shadowRadius: 12, shadowOpacity: 0.7, elevation: 10 },
        playing && { backgroundColor: station.color + '22' },
        { transform: [{ scale: Animated.multiply(scaleAnim, pulseAnim) }] },
      ]}>
        {/* Logo o placeholder */}
        <View style={[styles.radioLogo, { backgroundColor: station.color + '33' }]}>
          {station.logo
            ? <Image source={{ uri: station.logo }} style={styles.radioLogoImg} resizeMode="contain" />
            : <Ionicons name="radio" size={IS_TV ? 32 : 24} color={station.color} />
          }
        </View>

        <Text style={[styles.radioName, playing && { color: station.color }]} numberOfLines={1}>
          {station.name}
        </Text>
        <Text style={styles.radioGenre}>{station.genre}</Text>

        {playing && (
          <View style={styles.liveRow}>
            <View style={[styles.liveDot, { backgroundColor: station.color }]} />
            <Text style={[styles.liveText, { color: station.color }]}>EN DIRECTO</Text>
          </View>
        )}
      </Animated.View>
    </TouchableOpacity>
  );
}

// ─────────────────────────────────────────
// COMPONENTE: PlayerBar (parte inferior)
// ─────────────────────────────────────────
function PlayerBar({ station, playing, onToggle, onStop }) {
  const barAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(barAnim, {
      toValue: station ? 1 : 0,
      tension: 80, friction: 10, useNativeDriver: true,
    }).start();
  }, [station]);

  if (!station) return null;

  return (
    <Animated.View style={[
      styles.playerBar,
      { transform: [{ translateY: barAnim.interpolate({ inputRange: [0, 1], outputRange: [100, 0] }) }] },
    ]}>
      {/* Info */}
      <View style={[styles.playerBarLogo, { backgroundColor: station.color + '33' }]}>
        {station.logo
          ? <Image source={{ uri: station.logo }} style={styles.playerBarLogoImg} resizeMode="contain" />
          : <Ionicons name="radio" size={20} color={station.color} />
        }
      </View>

      <View style={styles.playerBarInfo}>
        <Text style={styles.playerBarName}>{station.name}</Text>
        <View style={styles.playerBarLive}>
          <View style={[styles.liveDot, { backgroundColor: station.color }]} />
          <Text style={[styles.liveText, { color: station.color }]}>EN DIRECTO</Text>
        </View>
      </View>

      {/* Ecualizador animado */}
      {playing && (
        <View style={styles.equalizer}>
          {[1, 2, 3, 4].map(i => (
            <Animated.View
              key={i}
              style={[styles.eqBar, { backgroundColor: station.color, height: IS_TV ? (10 + i * 8) : (6 + i * 5) }]}
            />
          ))}
        </View>
      )}

      {/* Controles */}
      <TouchableOpacity onPress={onToggle} style={styles.playerCtrl}>
        <Ionicons
          name={playing ? 'pause-circle' : 'play-circle'}
          size={IS_TV ? 48 : 36}
          color={station.color}
        />
      </TouchableOpacity>
      <TouchableOpacity onPress={onStop} style={styles.playerCtrl}>
        <Ionicons name="stop-circle-outline" size={IS_TV ? 36 : 28} color={COLORS.white40} />
      </TouchableOpacity>
    </Animated.View>
  );
}

// ─────────────────────────────────────────
// PANTALLA PRINCIPAL
// ─────────────────────────────────────────
export default function MusicScreen({ navigation }) {
  // tabs: 'radio' | 'playlists'
  const [tab,            setTab]           = useState('radio');
  const [focusZone,      setFocusZone]     = useState('tabs');   // 'tabs' | 'radio' | 'playlists'
  const [tabIdx,         setTabIdx]        = useState(0);
  const [radioIdx,       setRadioIdx]      = useState(0);
  const [currentStation, setCurrentStation]= useState(null);
  const [isPlaying,      setIsPlaying]     = useState(false);

  // D-pad
  useRemote({
    right: () => {
      if (focusZone === 'tabs')   { setTabIdx(i => Math.min(i + 1, 1)); return; }
      if (focusZone === 'radio')  { setRadioIdx(i => Math.min(i + 1, RADIO_STATIONS.length - 1)); }
    },
    left: () => {
      if (focusZone === 'tabs')  { setTabIdx(i => Math.max(i - 1, 0)); return; }
      if (focusZone === 'radio') {
        if (radioIdx === 0) { setFocusZone('tabs'); return; }
        setRadioIdx(i => Math.max(i - 1, 0));
      }
    },
    down: () => {
      if (focusZone === 'tabs') { setFocusZone('radio'); setRadioIdx(0); }
    },
    up: () => {
      if (focusZone === 'radio') setFocusZone('tabs');
    },
    select: () => {
      if (focusZone === 'tabs') {
        setTab(tabIdx === 0 ? 'radio' : 'playlists');
        return;
      }
      if (focusZone === 'radio') {
        playStation(RADIO_STATIONS[radioIdx]);
      }
    },
    back: () => navigation.goBack(),
    menu: () => navigation.goBack(),
  });

  const playStation = (station) => {
    if (currentStation?.id === station.id) {
      setIsPlaying(p => !p);
      return;
    }
    setCurrentStation(station);
    setIsPlaying(true);
    // TODO: integrar expo-av para reproducción real
    // Audio.Sound.createAsync({ uri: station.url }, { shouldPlay: true })
  };

  const stopPlayback = () => {
    setCurrentStation(null);
    setIsPlaying(false);
  };

  const TABS = ['RADIO', 'PLAYLISTS'];

  return (
    <View style={styles.root}>
      <StatusBar hidden />

      {/* FONDO con color de la estación activa */}
      <View style={[
        styles.bgAccent,
        { backgroundColor: currentStation?.color || COLORS.accent },
      ]} />
      <View style={styles.bgOverlay} />

      {/* ── HEADER ── */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={IS_TV ? 26 : 20} color={COLORS.white70} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>MÚSICA</Text>

        {/* Tabs */}
        <View style={styles.tabs}>
          {TABS.map((t, i) => (
            <TouchableOpacity
              key={t}
              onFocus={() => { setFocusZone('tabs'); setTabIdx(i); }}
              onPress={() => { setTab(i === 0 ? 'radio' : 'playlists'); setTabIdx(i); }}
            >
              <View style={[
                styles.tab,
                tab === (i === 0 ? 'radio' : 'playlists') && styles.tabActive,
                focusZone === 'tabs' && tabIdx === i && styles.tabFocused,
              ]}>
                <Ionicons
                  name={i === 0 ? 'radio-outline' : 'musical-notes-outline'}
                  size={IS_TV ? 20 : 15}
                  color={(tab === (i === 0 ? 'radio' : 'playlists')) ? COLORS.accent : COLORS.white40}
                />
                <Text style={[
                  styles.tabText,
                  tab === (i === 0 ? 'radio' : 'playlists') && styles.tabTextActive,
                ]}>{t}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* ── CONTENIDO ── */}
      {tab === 'radio' && (
        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={styles.sectionLabel}>EMISORAS EN DIRECTO</Text>
          <View style={styles.radioGrid}>
            {RADIO_STATIONS.map((s, i) => (
              <RadioCard
                key={s.id}
                station={s}
                focused={focusZone === 'radio' && radioIdx === i}
                playing={currentStation?.id === s.id}
                onFocus={() => { setFocusZone('radio'); setRadioIdx(i); }}
                onPress={() => playStation(s)}
              />
            ))}
          </View>
          <View style={{ height: IS_TV ? 120 : 90 }} />
        </ScrollView>
      )}

      {tab === 'playlists' && (
        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={styles.sectionLabel}>PLAYLISTS CURADAS</Text>
          {CURATED_PLAYLISTS.map((pl) => (
            <TouchableOpacity key={pl.id} style={styles.playlistRow} activeOpacity={0.8}>
              <View style={styles.playlistIcon}>
                <Ionicons name="musical-notes" size={IS_TV ? 24 : 18} color={COLORS.accent} />
              </View>
              <View style={styles.playlistInfo}>
                <Text style={styles.playlistName}>{pl.name}</Text>
                <Text style={styles.playlistGenre}>{pl.genre}</Text>
              </View>
              <Ionicons name="chevron-forward" size={IS_TV ? 22 : 16} color={COLORS.white40} />
            </TouchableOpacity>
          ))}
          <View style={{ height: IS_TV ? 120 : 90 }} />
        </ScrollView>
      )}

      {/* ── PLAYER BAR ── */}
      <PlayerBar
        station={currentStation}
        playing={isPlaying}
        onToggle={() => setIsPlaying(p => !p)}
        onStop={stopPlayback}
      />
    </View>
  );
}

// ─────────────────────────────────────────
// ESTILOS
// ─────────────────────────────────────────
const RADIO_CARD_W = IS_TV ? 200 : 130;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },

  bgAccent: {
    position: 'absolute', top: 0, left: 0, right: 0,
    height: H * 0.4, opacity: 0.15,
  },
  bgOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(10,10,10,0.85)',
  },

  // ── HEADER ──
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TV.space.lg,
    paddingTop: TV.space.md,
    paddingBottom: TV.space.md,
    gap: TV.space.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backBtn: { padding: TV.space.xs },
  headerTitle: {
    fontSize: TV.font.lg,
    fontWeight: '900',
    color: COLORS.white,
    letterSpacing: 4,
    flex: 1,
  },
  tabs: {
    flexDirection: 'row',
    gap: TV.space.sm,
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
    backgroundColor: COLORS.accentDim,
    borderColor: COLORS.accent,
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
  tabTextActive: {
    color: COLORS.accent,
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

  // ── RADIO GRID ──
  radioGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: TV.space.lg,
    gap: TV.space.md,
  },
  radioCard: {
    width: RADIO_CARD_W,
    backgroundColor: COLORS.surface,
    borderRadius: TV.radius.lg,
    borderWidth: 1,
    padding: TV.space.md,
    alignItems: 'center',
    gap: TV.space.xs,
  },
  radioLogo: {
    width: IS_TV ? 80 : 56,
    height: IS_TV ? 80 : 56,
    borderRadius: IS_TV ? 40 : 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: TV.space.xs,
  },
  radioLogoImg: {
    width: '80%',
    height: '80%',
  },
  radioName: {
    fontSize: TV.font.sm,
    fontWeight: '700',
    color: COLORS.white,
    textAlign: 'center',
  },
  radioGenre: {
    fontSize: IS_TV ? 12 : 9,
    color: COLORS.white40,
    letterSpacing: 1,
  },
  liveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  liveDot: {
    width: 6, height: 6, borderRadius: 3,
  },
  liveText: {
    fontSize: IS_TV ? 11 : 9,
    fontWeight: '800',
    letterSpacing: 2,
  },

  // ── PLAYLISTS ──
  playlistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: TV.space.md,
    paddingHorizontal: TV.space.lg,
    paddingVertical: TV.space.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  playlistIcon: {
    width: IS_TV ? 56 : 40,
    height: IS_TV ? 56 : 40,
    borderRadius: TV.radius.md,
    backgroundColor: COLORS.accentDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playlistInfo: { flex: 1 },
  playlistName: {
    fontSize: TV.font.md,
    fontWeight: '700',
    color: COLORS.white,
  },
  playlistGenre: {
    fontSize: TV.font.sm,
    color: COLORS.white40,
    marginTop: 2,
  },

  // ── PLAYER BAR ──
  playerBar: {
    position: 'absolute',
    bottom: 0, left: 0, right: 0,
    height: IS_TV ? 90 : 68,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TV.space.lg,
    gap: TV.space.md,
  },
  playerBarLogo: {
    width: IS_TV ? 56 : 42,
    height: IS_TV ? 56 : 42,
    borderRadius: IS_TV ? 28 : 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerBarLogoImg: {
    width: '75%',
    height: '75%',
  },
  playerBarInfo: { flex: 1 },
  playerBarName: {
    fontSize: TV.font.md,
    fontWeight: '700',
    color: COLORS.white,
  },
  playerBarLive: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 3,
  },
  equalizer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    height: IS_TV ? 30 : 22,
    marginRight: TV.space.sm,
  },
  eqBar: {
    width: IS_TV ? 4 : 3,
    borderRadius: 2,
    opacity: 0.9,
  },
  playerCtrl: {
    padding: TV.space.xs,
  },
});
