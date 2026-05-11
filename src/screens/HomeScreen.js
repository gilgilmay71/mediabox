import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ImageBackground, Dimensions, StatusBar,
  Animated, Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRemote } from '../hooks/useRemote';
import { COLORS, TV, IS_TV } from '../lib/constants';

const { width: W, height: H } = Dimensions.get('window');

// ─────────────────────────────────────────
// CONFIGURACIÓN DE PLANETAS
// Coordenadas calculadas sobre imagen 520×260
// Cada planeta cubre exactamente el cuerpo
// celeste correspondiente en la foto
// ─────────────────────────────────────────
const PLANETS = [
  {
    id:    'iptv',
    label: 'TV EN DIRECTO',
    sub:   'CANALES EN VIVO',
    icon:  'tv-outline',
    color: '#2196F3',
    desc:  'Canales en directo desde listas M3U. Favoritos, EPG y control remoto en tiempo real.',
    // Saturno — grande izquierda centro, con anillos
    cx: 0.158, cy: 0.50,
    size: IS_TV ? 160 : 110,  // diámetro en dp
    hasSaturnRing: true,
  },
  {
    id:    'movies',
    label: 'PELÍCULAS',
    sub:   'TMDB · REAL-DEBRID',
    icon:  'film-outline',
    color: '#4CAF50',
    desc:  'Catálogo completo TMDB. Resolución de streams en HD y 4K vía Real-Debrid.',
    // Tierra grande — derecha
    cx: 0.740, cy: 0.673,
    size: IS_TV ? 140 : 95,
  },
  {
    id:    'series',
    label: 'SERIES',
    sub:   'TEMPORADAS COMPLETAS',
    icon:  'layers-outline',
    color: '#9C27B0',
    desc:  'Seguimiento por episodio, historial de reproducción y novedades de tus series.',
    // Planeta azul — centro arriba
    cx: 0.471, cy: 0.385,
    size: IS_TV ? 95 : 65,
  },
  {
    id:    'music',
    label: 'MÚSICA',
    sub:   'SPOTIFY · RADIO',
    icon:  'musical-notes-outline',
    color: '#00BCD4',
    desc:  'Radio en directo y streaming de música con integración Spotify y Piped como fallback.',
    // Tierra pequeña — abajo izquierda
    cx: 0.106, cy: 0.769,
    size: IS_TV ? 82 : 56,
  },
  {
    id:    'youtube',
    label: 'YOUTUBE',
    sub:   'VÍDEOS · CANALES',
    icon:  'logo-youtube',
    color: '#F44336',
    desc:  'Reproducción sin publicidad de vídeos y canales via Piped API.',
    // Naranja pequeño — abajo centro
    cx: 0.385, cy: 0.750,
    size: IS_TV ? 65 : 44,
  },
  {
    id:    'podcast',
    label: 'PODCAST',
    sub:   'EPISODIOS · AUDIO',
    icon:  'mic-outline',
    color: '#FF9800',
    desc:  'Suscripciones, episodios bajo demanda y reproducción en segundo plano.',
    // Marrón pequeño — arriba derecha
    cx: 0.596, cy: 0.212,
    size: IS_TV ? 55 : 38,
  },
];

const TOTAL = PLANETS.length;

// ─────────────────────────────────────────
// COMPONENTE: PlanetZone
// ─────────────────────────────────────────
function PlanetZone({ planet, focused, onFocus, onPress }) {
  const scaleAnim  = useRef(new Animated.Value(1)).current;
  const glowAnim   = useRef(new Animated.Value(0)).current;
  const labelAnim  = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: focused ? 1.12 : 1,
        useNativeDriver: true,
        tension: 120, friction: 8,
      }),
      Animated.timing(glowAnim, {
        toValue: focused ? 1 : 0,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(labelAnim, {
        toValue: focused ? 1 : 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();
  }, [focused]);

  // Pulso continuo cuando está enfocado
  const pulseAnim = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!focused) { pulseAnim.setValue(1); return; }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.06, duration: 700, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1.00, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [focused]);

  const s = planet.size;
  // Posición absoluta: cx/cy son fracciones del ancho/alto de pantalla
  const left = planet.cx * W - s / 2;
  const top  = planet.cy * H - s / 2;

  return (
    <Animated.View
      style={[
        styles.planetZone,
        {
          left, top, width: s, height: s,
          transform: [{ scale: Animated.multiply(scaleAnim, pulseAnim) }],
        },
      ]}
    >
      <TouchableOpacity
        onFocus={onFocus}
        onPress={onPress}
        activeOpacity={0.9}
        style={styles.planetTouchable}
      >
        {/* Anillo de foco */}
        <Animated.View
          style={[
            styles.focusRing,
            {
              width: s + (IS_TV ? 12 : 8),
              height: s + (IS_TV ? 12 : 8),
              borderColor: planet.color,
              borderWidth: IS_TV ? 4 : 2,
              opacity: glowAnim,
            },
          ]}
        />

        {/* Anillo de Saturno */}
        {planet.hasSaturnRing && (
          <View
            style={[
              styles.saturnRing,
              {
                width: s * 1.65,
                height: s * 0.28,
                borderColor: focused
                  ? 'rgba(255,255,255,0.55)'
                  : 'rgba(255,255,255,0.25)',
                borderWidth: IS_TV ? 5 : 3,
              },
            ]}
          />
        )}

        {/* Icono central — visible solo con foco */}
        <Animated.View style={[styles.planetIcon, { opacity: glowAnim }]}>
          <Ionicons
            name={planet.icon}
            size={IS_TV ? s * 0.38 : s * 0.42}
            color="#fff"
          />
        </Animated.View>
      </TouchableOpacity>

      {/* Label debajo */}
      <Animated.View style={[styles.labelWrap, { opacity: labelAnim }]}>
        <Text style={[styles.labelName, { color: planet.color }]}>
          {planet.label}
        </Text>
        <Text style={styles.labelSub}>{planet.sub}</Text>
      </Animated.View>
    </Animated.View>
  );
}

// ─────────────────────────────────────────
// PANTALLA PRINCIPAL
// ─────────────────────────────────────────
export default function HomeScreen({ navigation }) {
  const [focused, setFocused]   = useState(0);
  const [adminTaps, setAdminTaps] = useState(0);
  const tapTimer  = useRef(null);
  const slideAnim = useRef(new Animated.Value(0)).current;

  const planet = PLANETS[focused];

  // Anima panel info al cambiar planeta
  useEffect(() => {
    slideAnim.setValue(30);
    Animated.spring(slideAnim, {
      toValue: 0, tension: 140, friction: 10,
      useNativeDriver: true,
    }).start();
  }, [focused]);

  // D-pad
  useRemote({
    right: () => setFocused(f => (f + 1) % TOTAL),
    left:  () => setFocused(f => (f - 1 + TOTAL) % TOTAL),
    up:    () => setFocused(f => (f - 1 + TOTAL) % TOTAL),
    down:  () => setFocused(f => (f + 1) % TOTAL),
    select: () => handleEnter(),
    menu:  () => navigation?.goBack(),
  });

  // Mapa planeta → screen
  const SECTION_ROUTES = {
    iptv:    'Iptv',      // pendiente
    movies:  'Movies',
    series:  'Series',
    music:   'Music',
    youtube: 'Youtube',   // pendiente
    podcast: 'Podcast',   // pendiente
  };

  const handleEnter = () => {
    const route = SECTION_ROUTES[planet.id];
    if (route) navigation.navigate(route);
  };

  const handleLogoTap = () => {
    const next = adminTaps + 1;
    setAdminTaps(next);
    clearTimeout(tapTimer.current);
    if (next >= 5) {
      setAdminTaps(0);
      navigation?.navigate('Admin');
    } else {
      tapTimer.current = setTimeout(() => setAdminTaps(0), 3000);
    }
  };

  return (
    <View style={styles.root}>
      <StatusBar hidden />

      {/* FONDO — imagen planetas */}
      <ImageBackground
        source={require('../../assets/planetas.png')}
        style={styles.bg}
        resizeMode="cover"
      >
        {/* Vignettes para legibilidad */}
        <View style={styles.vignetteTop} />
        <View style={styles.vignetteBottom} />
        <View style={styles.vignetteLeft} />
        <View style={styles.vignetteRight} />

        {/* ── PLANETAS ── */}
        {PLANETS.map((p, i) => (
          <PlanetZone
            key={p.id}
            planet={p}
            focused={focused === i}
            onFocus={() => setFocused(i)}
            onPress={handleEnter}
          />
        ))}

        {/* ── LOGO (tap x5 → Admin) ── */}
        <TouchableOpacity
          style={styles.logo}
          onPress={handleLogoTap}
          activeOpacity={0.8}
        >
          <Text style={styles.logoText}>
            MEDIA<Text style={styles.logoAccent}>BOX</Text>
          </Text>
          <View style={styles.logoLine} />
        </TouchableOpacity>

        {/* ── PANEL INFO — lado derecho ── */}
        <Animated.View
          style={[
            styles.infoPanel,
            { transform: [{ translateY: slideAnim }] },
          ]}
        >
          {/* Icono sección */}
          <View style={[styles.infoBadge, { backgroundColor: planet.color + '33', borderColor: planet.color }]}>
            <Ionicons name={planet.icon} size={IS_TV ? 32 : 22} color={planet.color} />
          </View>

          <Text style={styles.infoSub}>{planet.sub}</Text>
          <Text style={[styles.infoTitle, { color: planet.color }]}>{planet.label}</Text>
          <Text style={styles.infoDesc}>{planet.desc}</Text>

          <TouchableOpacity
            style={[styles.enterBtn, { backgroundColor: planet.color }]}
            onPress={handleEnter}
            activeOpacity={0.85}
          >
            <Ionicons name="play" size={IS_TV ? 20 : 14} color="#fff" />
            <Text style={styles.enterBtnText}>ENTRAR</Text>
          </TouchableOpacity>

          {/* Settings rápidos arriba derecha */}
          <TouchableOpacity
            style={styles.adminBtn}
            onPress={() => navigation?.navigate('Admin')}
          >
            <Ionicons name="settings-outline" size={IS_TV ? 26 : 20} color={COLORS.white40} />
          </TouchableOpacity>
        </Animated.View>

        {/* ── DOTS NAVEGACIÓN ── */}
        <View style={styles.dots}>
          {PLANETS.map((p, i) => (
            <TouchableOpacity key={p.id} onPress={() => setFocused(i)}>
              <View
                style={[
                  styles.dot,
                  focused === i && [styles.dotActive, { backgroundColor: planet.color }],
                ]}
              />
            </TouchableOpacity>
          ))}
        </View>

        {/* ── HINT D-PAD (solo TV) ── */}
        {IS_TV && (
          <View style={styles.dpadHint}>
            <Ionicons name="arrow-back-outline"    size={16} color={COLORS.white40} />
            <Ionicons name="arrow-forward-outline" size={16} color={COLORS.white40} />
            <Text style={styles.dpadText}>NAVEGAR</Text>
            <View style={styles.dpadDivider} />
            <View style={styles.dpadOk}>
              <Text style={styles.dpadOkText}>OK</Text>
            </View>
            <Text style={styles.dpadText}>ENTRAR</Text>
          </View>
        )}

      </ImageBackground>
    </View>
  );
}

// ─────────────────────────────────────────
// ESTILOS
// ─────────────────────────────────────────
const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000',
  },
  bg: {
    flex: 1,
    width: W,
    height: H,
  },

  // ── VIGNETTES ──
  vignetteTop: {
    position: 'absolute',
    top: 0, left: 0, right: 0,
    height: H * 0.3,
    backgroundColor: 'transparent',
    // React Native no soporta gradient nativo sin lib;
    // usamos una View semitransparente estratégica
  },
  vignetteBottom: {
    position: 'absolute',
    bottom: 0, left: 0, right: 0,
    height: H * 0.25,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  vignetteLeft: {
    position: 'absolute',
    top: 0, left: 0, bottom: 0,
    width: W * 0.08,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  vignetteRight: {
    position: 'absolute',
    top: 0, right: 0, bottom: 0,
    width: W * 0.28,
    backgroundColor: 'rgba(0,0,0,0.72)',
  },

  // ── LOGO ──
  logo: {
    position: 'absolute',
    top: TV.space.md,
    left: TV.space.lg,
    zIndex: 30,
  },
  logoText: {
    fontSize: TV.font.lg,
    fontWeight: '900',
    color: COLORS.white,
    letterSpacing: 4,
  },
  logoAccent: {
    color: COLORS.accent,
  },
  logoLine: {
    width: 36,
    height: 3,
    backgroundColor: COLORS.accent,
    marginTop: 5,
    borderRadius: 2,
  },

  // ── PLANETAS ──
  planetZone: {
    position: 'absolute',
    zIndex: 10,
    alignItems: 'center',
  },
  planetTouchable: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusRing: {
    position: 'absolute',
    borderRadius: 9999,
    top: '50%', left: '50%',
    marginTop:  -(IS_TV ? 6 : 4),
    marginLeft: -(IS_TV ? 6 : 4),
    transform: [
      { translateX: -((IS_TV ? 6 : 4)) },
      { translateY: -((IS_TV ? 6 : 4)) },
    ],
  },
  saturnRing: {
    position: 'absolute',
    borderRadius: 9999,
    borderStyle: 'solid',
    transform: [{ rotateX: '72deg' }],
  },
  planetIcon: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
    width: '100%',
    height: '100%',
    borderRadius: 9999,
  },

  // ── LABEL ──
  labelWrap: {
    alignItems: 'center',
    marginTop: IS_TV ? 10 : 6,
    paddingHorizontal: 4,
  },
  labelName: {
    fontSize: TV.font.xs,
    fontWeight: '900',
    letterSpacing: 2,
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  labelSub: {
    fontSize: IS_TV ? 13 : 9,
    color: COLORS.white40,
    letterSpacing: 1.5,
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },

  // ── INFO PANEL ──
  infoPanel: {
    position: 'absolute',
    right: TV.space.lg,
    top: '50%',
    transform: [{ translateY: -160 }],
    width: IS_TV ? 260 : 180,
    zIndex: 20,
  },
  infoBadge: {
    width: IS_TV ? 60 : 44,
    height: IS_TV ? 60 : 44,
    borderRadius: IS_TV ? 30 : 22,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: TV.space.sm,
  },
  infoSub: {
    fontSize: IS_TV ? 11 : 9,
    color: COLORS.white40,
    letterSpacing: 3,
    marginBottom: 4,
  },
  infoTitle: {
    fontSize: TV.font.xl,
    fontWeight: '900',
    letterSpacing: 1,
    lineHeight: TV.font.xl * 1.1,
    marginBottom: TV.space.sm,
  },
  infoDesc: {
    fontSize: TV.font.sm,
    color: COLORS.white70,
    lineHeight: TV.font.sm * 1.6,
    marginBottom: TV.space.md,
  },
  enterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: TV.space.xs,
    alignSelf: 'flex-start',
    paddingHorizontal: TV.space.md,
    paddingVertical: TV.space.sm,
    borderRadius: TV.radius.md,
  },
  enterBtnText: {
    color: '#fff',
    fontWeight: '900',
    fontSize: TV.font.sm,
    letterSpacing: 2,
  },
  adminBtn: {
    position: 'absolute',
    top: -TV.space.lg,
    right: 0,
  },

  // ── DOTS ──
  dots: {
    position: 'absolute',
    bottom: IS_TV ? 24 : 14,
    left: '50%',
    transform: [{ translateX: -50 }],
    flexDirection: 'row',
    gap: 8,
    zIndex: 20,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.white40,
  },
  dotActive: {
    width: 20,
  },

  // ── D-PAD HINT ──
  dpadHint: {
    position: 'absolute',
    bottom: 20,
    right: TV.space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    zIndex: 20,
  },
  dpadText: {
    fontSize: 11,
    color: COLORS.white40,
    letterSpacing: 2,
  },
  dpadDivider: {
    width: 1,
    height: 14,
    backgroundColor: COLORS.border,
    marginHorizontal: 4,
  },
  dpadOk: {
    width: 26,
    height: 26,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.white40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dpadOkText: {
    fontSize: 10,
    color: COLORS.white70,
    fontWeight: '700',
  },
});
