import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  Dimensions, StatusBar, Animated, ActivityIndicator,
} from 'react-native';
import { Video, ResizeMode, AVPlaybackStatus } from 'expo-av';
import { Ionicons } from '@expo/vector-icons';
import { useRemote } from '../hooks/useRemote';
import { historyDB } from '../lib/supabase';
import { useAppContext } from '../context/AppContext';
import { COLORS, TV, IS_TV } from '../lib/constants';

const { width: W, height: H } = Dimensions.get('window');

// ─────────────────────────────────────────
// CONSTANTES
// ─────────────────────────────────────────
const CONTROLS_TIMEOUT = 4000; // ms sin actividad → ocultar controles
const SEEK_STEP        = 10;   // segundos por salto izq/der
const SAVE_INTERVAL    = 15000; // guardar progreso cada 15s

// ─────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────
function formatTime(ms) {
  if (!ms) return '0:00';
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

// ─────────────────────────────────────────
// BARRA DE PROGRESO
// ─────────────────────────────────────────
function ProgressBar({ position, duration, onSeek }) {
  const pct = duration > 0 ? (position / duration) * 100 : 0;

  return (
    <TouchableOpacity
      style={styles.progressWrap}
      onPress={(e) => {
        const x = e.nativeEvent.locationX;
        const ratio = x / (W - TV.space.lg * 2);
        onSeek(ratio * duration);
      }}
      activeOpacity={1}
    >
      {/* Track */}
      <View style={styles.progressTrack}>
        {/* Buffer simulado */}
        <View style={[styles.progressBuffer, { width: `${Math.min(pct + 15, 100)}%` }]} />
        {/* Progreso real */}
        <View style={[styles.progressFill, { width: `${pct}%` }]} />
        {/* Thumb */}
        <View style={[styles.progressThumb, { left: `${pct}%` }]} />
      </View>

      {/* Tiempos */}
      <View style={styles.progressTimes}>
        <Text style={styles.timeText}>{formatTime(position)}</Text>
        <Text style={styles.timeText}>{formatTime(duration)}</Text>
      </View>
    </TouchableOpacity>
  );
}

// ─────────────────────────────────────────
// PANTALLA PRINCIPAL
// ─────────────────────────────────────────
export default function PlayerScreen({ route, navigation }) {
  const { url, title, historyId, startAt = 0 } = route.params;
  const { deviceId } = useAppContext() || {};

  const videoRef      = useRef(null);
  const controlsTimer = useRef(null);
  const saveTimer     = useRef(null);

  const [status,       setStatus]       = useState({});
  const [showControls, setShowControls] = useState(true);
  const [loading,      setLoading]      = useState(true);
  const [seeking,      setSeeking]      = useState(false);
  const [seekTarget,   setSeekTarget]   = useState(null); // ms mientras busca

  const controlsAnim = useRef(new Animated.Value(1)).current;

  const isPlaying  = status.isPlaying  || false;
  const position   = status.positionMillis  || 0;
  const duration   = status.durationMillis  || 0;
  const isBuffering = status.isBuffering || false;

  // ── Mostrar/ocultar controles ──
  const showControlsTemporarily = useCallback(() => {
    setShowControls(true);
    Animated.timing(controlsAnim, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    clearTimeout(controlsTimer.current);
    controlsTimer.current = setTimeout(() => {
      Animated.timing(controlsAnim, { toValue: 0, duration: 500, useNativeDriver: true }).start(
        () => setShowControls(false)
      );
    }, CONTROLS_TIMEOUT);
  }, []);

  // Mostrar controles al montar
  useEffect(() => {
    showControlsTemporarily();
    return () => {
      clearTimeout(controlsTimer.current);
      clearInterval(saveTimer.current);
    };
  }, []);

  // ── Guardar progreso periódicamente ──
  useEffect(() => {
    if (!historyId) return;
    saveTimer.current = setInterval(() => {
      if (position > 0) {
        const seconds = Math.floor(position / 1000);
        const completed = duration > 0 && (position / duration) > 0.9;
        historyDB.updateProgress(historyId, seconds, completed);
      }
    }, SAVE_INTERVAL);
    return () => clearInterval(saveTimer.current);
  }, [historyId, position, duration]);

  // ── Controles ──
  const togglePlay = useCallback(async () => {
    if (!videoRef.current) return;
    showControlsTemporarily();
    if (isPlaying) {
      await videoRef.current.pauseAsync();
    } else {
      await videoRef.current.playAsync();
    }
  }, [isPlaying, showControlsTemporarily]);

  const seekBy = useCallback(async (seconds) => {
    if (!videoRef.current) return;
    showControlsTemporarily();
    const target = Math.max(0, Math.min(position + seconds * 1000, duration));
    setSeekTarget(target);
    setSeeking(true);
    await videoRef.current.setPositionAsync(target);
    setSeeking(false);
    setSeekTarget(null);
  }, [position, duration, showControlsTemporarily]);

  const seekTo = useCallback(async (ms) => {
    if (!videoRef.current) return;
    await videoRef.current.setPositionAsync(ms);
  }, []);

  const handleBack = useCallback(() => {
    // Guardar progreso antes de salir
    if (historyId && position > 0) {
      historyDB.updateProgress(historyId, Math.floor(position / 1000), false);
    }
    navigation.goBack();
  }, [historyId, position, navigation]);

  // ── D-pad ──
  useRemote({
    select:    togglePlay,
    left:      () => seekBy(-SEEK_STEP),
    right:     () => seekBy(SEEK_STEP),
    up:        showControlsTemporarily,
    down:      showControlsTemporarily,
    back:      handleBack,
    menu:      handleBack,
    playPause: togglePlay,
  });

  // ── Status handler ──
  const onPlaybackStatusUpdate = useCallback((s) => {
    setStatus(s);
    if (s.isLoaded && loading) setLoading(false);
    if (s.didJustFinish) {
      // Guardar como completado
      if (historyId) {
        historyDB.updateProgress(historyId, Math.floor(duration / 1000), true);
      }
      navigation.goBack();
    }
  }, [loading, historyId, duration]);

  return (
    <View style={styles.root}>
      <StatusBar hidden />

      {/* ── VIDEO ── */}
      <TouchableOpacity
        style={styles.videoWrap}
        onPress={showControlsTemporarily}
        activeOpacity={1}
      >
        <Video
          ref={videoRef}
          source={{ uri: url }}
          style={styles.video}
          resizeMode={ResizeMode.CONTAIN}
          shouldPlay
          positionMillis={startAt * 1000}
          onPlaybackStatusUpdate={onPlaybackStatusUpdate}
          onReadyForDisplay={() => setLoading(false)}
          progressUpdateIntervalMillis={1000}
        />
      </TouchableOpacity>

      {/* ── SPINNER CARGA/BUFFER ── */}
      {(loading || isBuffering) && (
        <View style={styles.spinnerWrap}>
          <ActivityIndicator size="large" color={COLORS.accent} />
          <Text style={styles.spinnerText}>
            {loading ? 'Cargando...' : 'Buffering...'}
          </Text>
        </View>
      )}

      {/* ── CONTROLES ── */}
      <Animated.View style={[styles.controls, { opacity: controlsAnim }]}
        pointerEvents={showControls ? 'auto' : 'none'}
      >
        {/* Gradiente superior */}
        <View style={styles.gradTop} />

        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={handleBack} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={IS_TV ? 28 : 22} color={COLORS.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
          {seeking && (
            <Text style={styles.seekLabel}>{formatTime(seekTarget)}</Text>
          )}
        </View>

        {/* Botones centrales */}
        <View style={styles.centerControls}>
          {/* -30s */}
          <TouchableOpacity onPress={() => seekBy(-30)} style={styles.seekBtn}>
            <Ionicons name="play-back" size={IS_TV ? 36 : 28} color={COLORS.white} />
            <Text style={styles.seekBtnText}>30s</Text>
          </TouchableOpacity>

          {/* -10s */}
          <TouchableOpacity onPress={() => seekBy(-SEEK_STEP)} style={styles.seekBtn}>
            <Ionicons name="play-skip-back" size={IS_TV ? 32 : 24} color={COLORS.white} />
            <Text style={styles.seekBtnText}>10s</Text>
          </TouchableOpacity>

          {/* Play/Pause principal */}
          <TouchableOpacity onPress={togglePlay} style={styles.playBtn}>
            <Ionicons
              name={isPlaying ? 'pause-circle' : 'play-circle'}
              size={IS_TV ? 80 : 60}
              color={COLORS.white}
            />
          </TouchableOpacity>

          {/* +10s */}
          <TouchableOpacity onPress={() => seekBy(SEEK_STEP)} style={styles.seekBtn}>
            <Ionicons name="play-skip-forward" size={IS_TV ? 32 : 24} color={COLORS.white} />
            <Text style={styles.seekBtnText}>10s</Text>
          </TouchableOpacity>

          {/* +30s */}
          <TouchableOpacity onPress={() => seekBy(30)} style={styles.seekBtn}>
            <Ionicons name="play-forward" size={IS_TV ? 36 : 28} color={COLORS.white} />
            <Text style={styles.seekBtnText}>30s</Text>
          </TouchableOpacity>
        </View>

        {/* Gradiente inferior + barra progreso */}
        <View style={styles.gradBottom} />
        <View style={styles.bottomBar}>
          <ProgressBar
            position={position}
            duration={duration}
            onSeek={seekTo}
          />
        </View>
      </Animated.View>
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

  // ── VIDEO ──
  videoWrap: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
  },
  video: {
    width: W,
    height: H,
  },

  // ── SPINNER ──
  spinnerWrap: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: TV.space.sm,
  },
  spinnerText: {
    color: COLORS.white70,
    fontSize: TV.font.sm,
    letterSpacing: 2,
  },

  // ── CONTROLES ──
  controls: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    justifyContent: 'space-between',
  },

  // Gradientes (simulados con Views semitransparentes)
  gradTop: {
    position: 'absolute',
    top: 0, left: 0, right: 0,
    height: H * 0.3,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  gradBottom: {
    position: 'absolute',
    bottom: 0, left: 0, right: 0,
    height: H * 0.35,
    backgroundColor: 'rgba(0,0,0,0.7)',
  },

  // ── HEADER ──
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TV.space.lg,
    paddingTop: TV.space.md,
    gap: TV.space.md,
    zIndex: 10,
  },
  backBtn: {
    padding: TV.space.xs,
  },
  headerTitle: {
    flex: 1,
    fontSize: TV.font.md,
    fontWeight: '700',
    color: COLORS.white,
    letterSpacing: 1,
  },
  seekLabel: {
    fontSize: TV.font.lg,
    fontWeight: '900',
    color: COLORS.accent,
  },

  // ── CENTRO ──
  centerControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: IS_TV ? 32 : 20,
    zIndex: 10,
  },
  playBtn: {
    padding: TV.space.sm,
  },
  seekBtn: {
    alignItems: 'center',
    gap: 4,
    padding: TV.space.sm,
  },
  seekBtnText: {
    color: COLORS.white70,
    fontSize: IS_TV ? 13 : 10,
    fontWeight: '600',
  },

  // ── BOTTOM BAR ──
  bottomBar: {
    paddingHorizontal: TV.space.lg,
    paddingBottom: TV.space.md,
    zIndex: 10,
  },
  progressWrap: {
    gap: TV.space.xs,
  },
  progressTrack: {
    height: IS_TV ? 6 : 4,
    backgroundColor: COLORS.white40,
    borderRadius: 3,
    overflow: 'visible',
    position: 'relative',
  },
  progressBuffer: {
    position: 'absolute',
    top: 0, left: 0, bottom: 0,
    backgroundColor: COLORS.white40,
    borderRadius: 3,
  },
  progressFill: {
    position: 'absolute',
    top: 0, left: 0, bottom: 0,
    backgroundColor: COLORS.accent,
    borderRadius: 3,
  },
  progressThumb: {
    position: 'absolute',
    top: IS_TV ? -7 : -5,
    width: IS_TV ? 20 : 14,
    height: IS_TV ? 20 : 14,
    borderRadius: IS_TV ? 10 : 7,
    backgroundColor: COLORS.accent,
    marginLeft: IS_TV ? -10 : -7,
  },
  progressTimes: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  timeText: {
    color: COLORS.white70,
    fontSize: IS_TV ? 14 : 11,
    fontWeight: '600',
  },
});
