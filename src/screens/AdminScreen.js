import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ScrollView, TextInput, Dimensions, StatusBar,
  ActivityIndicator, Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRemote } from '../hooks/useRemote';
import {
  settingsDB, playlistsDB, userStateDB,
  watchlistDB, historyDB, supabase,
} from '../lib/supabase';
import { COLORS, TV, IS_TV, ADMIN_PIN } from '../lib/constants';

const { width: W, height: H } = Dimensions.get('window');

const SIDEBAR_W = IS_TV ? 220 : 160;

// ─────────────────────────────────────────
// TABS DEL SIDEBAR
// ─────────────────────────────────────────
const TABS = [
  { id: 'dashboard',  label: 'Dashboard',    icon: 'grid-outline'         },
  { id: 'playlists',  label: 'Playlists',    icon: 'list-outline'         },
  { id: 'devices',    label: 'Dispositivos', icon: 'tv-outline'           },
  { id: 'history',    label: 'Historial',    icon: 'time-outline'         },
  { id: 'watchlist',  label: 'Mi Lista',     icon: 'bookmark-outline'     },
  { id: 'settings',   label: 'Ajustes',      icon: 'settings-outline'     },
];

// ─────────────────────────────────────────
// COMPONENTE: StatCard
// ─────────────────────────────────────────
function StatCard({ icon, label, value, color }) {
  return (
    <View style={[styles.statCard, { borderColor: color + '44' }]}>
      <View style={[styles.statIcon, { backgroundColor: color + '22' }]}>
        <Ionicons name={icon} size={IS_TV ? 26 : 20} color={color} />
      </View>
      <Text style={styles.statValue}>{value ?? '—'}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

// ─────────────────────────────────────────
// COMPONENTE: SettingRow
// ─────────────────────────────────────────
function SettingRow({ label, value, editing, onEdit, onSave, onChange, secure }) {
  return (
    <View style={styles.settingRow}>
      <Text style={styles.settingLabel}>{label}</Text>
      {editing ? (
        <View style={styles.settingEditRow}>
          <TextInput
            style={styles.settingInput}
            value={value}
            onChangeText={onChange}
            secureTextEntry={secure}
            autoFocus
            selectionColor={COLORS.accent}
            placeholderTextColor={COLORS.white40}
          />
          <TouchableOpacity onPress={onSave} style={styles.settingSaveBtn}>
            <Ionicons name="checkmark" size={IS_TV ? 22 : 16} color="#4CAF50" />
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity onPress={onEdit} style={styles.settingValueRow}>
          <Text style={styles.settingValue} numberOfLines={1}>
            {secure && value ? '••••••••' : (value || '—')}
          </Text>
          <Ionicons name="pencil-outline" size={IS_TV ? 18 : 14} color={COLORS.white40} />
        </TouchableOpacity>
      )}
    </View>
  );
}

// ─────────────────────────────────────────
// PANTALLA PRINCIPAL
// ─────────────────────────────────────────
export default function AdminScreen({ navigation }) {
  const [authenticated, setAuthenticated] = useState(false);
  const [pin,           setPin]           = useState('');
  const [pinError,      setPinError]      = useState(false);

  const [tab,       setTab]       = useState('dashboard');
  const [tabIdx,    setTabIdx]    = useState(0);
  const [zone,      setZone]      = useState('sidebar'); // 'sidebar' | 'content'

  // Datos
  const [stats,     setStats]     = useState({});
  const [playlists, setPlaylists] = useState([]);
  const [devices,   setDevices]   = useState([]);
  const [history,   setHistory]   = useState([]);
  const [watchlist, setWatchlist] = useState([]);
  const [settings,  setSettings]  = useState([]);
  const [loading,   setLoading]   = useState(false);

  // Settings edición
  const [editingKey,  setEditingKey]  = useState(null);
  const [editingVal,  setEditingVal]  = useState('');

  // Nueva playlist
  const [newM3U, setNewM3U] = useState({ name: '', url: '' });

  // D-pad
  useRemote({
    up:   () => {
      if (zone === 'sidebar') setTabIdx(i => Math.max(i - 1, 0));
    },
    down: () => {
      if (zone === 'sidebar') setTabIdx(i => Math.min(i + 1, TABS.length - 1));
    },
    right: () => {
      if (zone === 'sidebar') setZone('content');
    },
    left: () => {
      if (zone === 'content') setZone('sidebar');
    },
    select: () => {
      if (zone === 'sidebar') {
        setTab(TABS[tabIdx].id);
        setZone('content');
      }
    },
    back: () => {
      if (zone === 'content') { setZone('sidebar'); return; }
      navigation.goBack();
    },
    menu: () => navigation.goBack(),
  }, authenticated);

  // ── Login ──
  const handleLogin = () => {
    if (pin === ADMIN_PIN) {
      setAuthenticated(true);
      loadAll();
    } else {
      setPinError(true);
      setPin('');
      setTimeout(() => setPinError(false), 1500);
    }
  };

  // ── Carga de datos ──
  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pl, dev, hist, wl, sett] = await Promise.all([
        playlistsDB.getAll(),
        userStateDB.getAllDevices(),
        historyDB.getAll(30),
        watchlistDB.getAll(),
        settingsDB.getAll(),
      ]);

      setPlaylists(pl.data  || []);
      setDevices(dev.data   || []);
      setHistory(hist.data  || []);
      setWatchlist(wl.data  || []);
      setSettings(sett.data || []);

      setStats({
        playlists: pl.data?.length    || 0,
        devices:   dev.data?.length   || 0,
        online:    dev.data?.filter(d => d.is_online).length || 0,
        history:   hist.data?.length  || 0,
        watchlist: wl.data?.length    || 0,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  // ── Añadir playlist ──
  const addPlaylist = async () => {
    if (!newM3U.name.trim() || !newM3U.url.trim()) return;
    await playlistsDB.add({ name: newM3U.name, url: newM3U.url, type: 'm3u' });
    setNewM3U({ name: '', url: '' });
    loadAll();
  };

  // ── Eliminar playlist ──
  const removePlaylist = async (id) => {
    await playlistsDB.remove(id);
    loadAll();
  };

  // ── Guardar setting ──
  const saveSetting = async (key) => {
    await settingsDB.set(key, editingVal);
    setEditingKey(null);
    loadAll();
  };

  // ── Comando remoto ──
  const sendRemoteCommand = async (deviceId, command) => {
    await supabase.from('remote_control').insert({
      device_id: deviceId, command, payload: {},
    });
  };

  // ─────────────────────────────────────────
  // PANTALLA DE LOGIN
  // ─────────────────────────────────────────
  if (!authenticated) {
    return (
      <View style={styles.pinScreen}>
        <StatusBar hidden />
        <TouchableOpacity style={styles.pinBack} onPress={() => navigation.goBack()}>
          <Ionicons name="close" size={IS_TV ? 28 : 22} color={COLORS.white40} />
        </TouchableOpacity>

        <View style={[styles.pinShield, pinError && { backgroundColor: '#E5393522' }]}>
          <Ionicons
            name="shield-checkmark"
            size={IS_TV ? 64 : 48}
            color={pinError ? '#E53935' : COLORS.accent}
          />
        </View>

        <Text style={styles.pinTitle}>PANEL ADMIN</Text>
        <Text style={styles.pinSub}>Introduce el PIN de acceso</Text>

        <View style={[styles.pinInputWrap, pinError && { borderColor: '#E53935' }]}>
          <TextInput
            style={styles.pinInput}
            value={pin}
            onChangeText={setPin}
            keyboardType="numeric"
            secureTextEntry
            maxLength={6}
            placeholder="• • • •"
            placeholderTextColor={COLORS.white40}
            onSubmitEditing={handleLogin}
            autoFocus
            selectionColor={COLORS.accent}
          />
        </View>

        {pinError && (
          <Text style={styles.pinError}>PIN incorrecto</Text>
        )}

        <TouchableOpacity style={styles.pinBtn} onPress={handleLogin}>
          <Text style={styles.pinBtnText}>ENTRAR</Text>
        </TouchableOpacity>

        <Text style={styles.pinHint}>Toca el logo 5 veces desde Home para acceder</Text>
      </View>
    );
  }

  // ─────────────────────────────────────────
  // PANEL PRINCIPAL
  // ─────────────────────────────────────────
  return (
    <View style={styles.root}>
      <StatusBar hidden />

      {/* ── SIDEBAR ── */}
      <View style={styles.sidebar}>
        <View style={styles.sidebarHeader}>
          <Ionicons name="shield-checkmark" size={IS_TV ? 22 : 18} color={COLORS.accent} />
          <Text style={styles.sidebarTitle}>ADMIN</Text>
        </View>

        {TABS.map((t, i) => (
          <TouchableOpacity
            key={t.id}
            onFocus={() => { setZone('sidebar'); setTabIdx(i); }}
            onPress={() => { setTab(t.id); setTabIdx(i); setZone('content'); }}
          >
            <View style={[
              styles.sidebarItem,
              tab === t.id && styles.sidebarItemActive,
              zone === 'sidebar' && tabIdx === i && styles.sidebarItemFocused,
            ]}>
              <Ionicons
                name={t.icon}
                size={IS_TV ? 20 : 16}
                color={tab === t.id ? COLORS.accent : COLORS.white40}
              />
              <Text style={[
                styles.sidebarLabel,
                tab === t.id && styles.sidebarLabelActive,
              ]}>
                {t.label}
              </Text>
            </View>
          </TouchableOpacity>
        ))}

        {/* Salir */}
        <TouchableOpacity
          style={[styles.sidebarItem, { marginTop: 'auto' }]}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="exit-outline" size={IS_TV ? 20 : 16} color={COLORS.white40} />
          <Text style={styles.sidebarLabel}>Salir</Text>
        </TouchableOpacity>
      </View>

      {/* ── CONTENIDO ── */}
      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {loading && (
          <ActivityIndicator
            size="large" color={COLORS.accent}
            style={{ marginTop: TV.space.xl }}
          />
        )}

        {/* ── DASHBOARD ── */}
        {tab === 'dashboard' && !loading && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>ESTADO DEL SISTEMA</Text>
            <View style={styles.statsGrid}>
              <StatCard icon="list-outline"     label="Playlists"    value={stats.playlists} color="#2196F3" />
              <StatCard icon="tv-outline"        label="Dispositivos" value={stats.devices}   color="#9C27B0" />
              <StatCard icon="wifi-outline"      label="En línea"     value={stats.online}    color="#4CAF50" />
              <StatCard icon="time-outline"      label="Historial"    value={stats.history}   color="#FF9800" />
              <StatCard icon="bookmark-outline"  label="Mi Lista"     value={stats.watchlist} color="#E53935" />
            </View>

            <Text style={[styles.sectionTitle, { marginTop: TV.space.lg }]}>ACTIVIDAD RECIENTE</Text>
            {history.slice(0, 5).map((h, i) => (
              <View key={h.id} style={styles.historyRow}>
                <Ionicons
                  name={h.media_type === 'movie' ? 'film-outline' : h.media_type === 'tv' ? 'tv-outline' : 'mic-outline'}
                  size={IS_TV ? 18 : 14}
                  color={COLORS.white40}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.historyTitle} numberOfLines={1}>{h.title}</Text>
                  <Text style={styles.historyMeta}>
                    {h.media_type?.toUpperCase()} · {Math.floor(h.progress_seconds / 60)}m
                    {h.completed ? ' · Completado' : ''}
                  </Text>
                </View>
                <Text style={styles.historyDate}>
                  {new Date(h.watched_at).toLocaleDateString('es-ES')}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* ── PLAYLISTS ── */}
        {tab === 'playlists' && !loading && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>PLAYLISTS M3U</Text>

            {playlists.map(p => (
              <View key={p.id} style={styles.playlistRow}>
                <Ionicons name="tv-outline" size={IS_TV ? 20 : 16} color={COLORS.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.playlistName}>{p.name}</Text>
                  <Text style={styles.playlistMeta}>
                    {p.type?.toUpperCase()} · {p.channel_count || 0} canales
                    {p.last_synced ? ` · ${new Date(p.last_synced).toLocaleDateString('es-ES')}` : ''}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => removePlaylist(p.id)} style={styles.deleteBtn}>
                  <Ionicons name="trash-outline" size={IS_TV ? 20 : 16} color="#E53935" />
                </TouchableOpacity>
              </View>
            ))}

            {/* Añadir nueva */}
            <Text style={styles.subTitle}>AÑADIR PLAYLIST</Text>
            <TextInput
              style={styles.input}
              placeholder="Nombre"
              placeholderTextColor={COLORS.white40}
              value={newM3U.name}
              onChangeText={v => setNewM3U(p => ({ ...p, name: v }))}
              selectionColor={COLORS.accent}
            />
            <TextInput
              style={styles.input}
              placeholder="URL M3U (http://...)"
              placeholderTextColor={COLORS.white40}
              value={newM3U.url}
              onChangeText={v => setNewM3U(p => ({ ...p, url: v }))}
              selectionColor={COLORS.accent}
              autoCapitalize="none"
            />
            <TouchableOpacity style={styles.addBtn} onPress={addPlaylist}>
              <Ionicons name="add" size={IS_TV ? 22 : 16} color="#fff" />
              <Text style={styles.addBtnText}>AÑADIR</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ── DISPOSITIVOS ── */}
        {tab === 'devices' && !loading && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>DISPOSITIVOS CONECTADOS</Text>
            {devices.length === 0 && (
              <Text style={styles.emptyText}>Sin dispositivos registrados</Text>
            )}
            {devices.map(d => (
              <View key={d.device_id} style={styles.deviceCard}>
                <View style={styles.deviceHeader}>
                  <Ionicons
                    name={d.device_type === 'tv' ? 'tv-outline' : 'phone-portrait-outline'}
                    size={IS_TV ? 22 : 18}
                    color={COLORS.white}
                  />
                  <Text style={styles.deviceName}>{d.device_name}</Text>
                  <View style={[
                    styles.onlineDot,
                    { backgroundColor: d.is_online ? '#4CAF50' : COLORS.border },
                  ]} />
                  <Text style={[
                    styles.onlineText,
                    { color: d.is_online ? '#4CAF50' : COLORS.white40 },
                  ]}>
                    {d.is_online ? 'EN LÍNEA' : 'OFFLINE'}
                  </Text>
                </View>

                <Text style={styles.deviceMeta}>
                  Último acceso: {new Date(d.last_seen).toLocaleString('es-ES')}
                </Text>

                {d.is_online && (
                  <View style={styles.remoteControls}>
                    {['play', 'pause', 'stop'].map(cmd => (
                      <TouchableOpacity
                        key={cmd}
                        style={styles.remoteBtn}
                        onPress={() => sendRemoteCommand(d.device_id, cmd)}
                      >
                        <Ionicons
                          name={cmd === 'play' ? 'play' : cmd === 'pause' ? 'pause' : 'stop'}
                          size={IS_TV ? 18 : 14}
                          color={COLORS.white}
                        />
                        <Text style={styles.remoteBtnText}>{cmd.toUpperCase()}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            ))}
          </View>
        )}

        {/* ── HISTORIAL ── */}
        {tab === 'history' && !loading && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>HISTORIAL DE REPRODUCCIÓN</Text>
            {history.map(h => (
              <View key={h.id} style={styles.historyRowFull}>
                <View style={[styles.historyIcon, {
                  backgroundColor: h.media_type === 'movie' ? '#8E24AA22'
                    : h.media_type === 'tv' ? '#1E88E522' : '#E5393522',
                }]}>
                  <Ionicons
                    name={h.media_type === 'movie' ? 'film-outline'
                      : h.media_type === 'tv' ? 'tv-outline' : 'mic-outline'}
                    size={IS_TV ? 20 : 16}
                    color={h.media_type === 'movie' ? '#8E24AA'
                      : h.media_type === 'tv' ? '#1E88E5' : COLORS.accent}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.historyTitle} numberOfLines={1}>{h.title}</Text>
                  <View style={styles.historyMetaRow}>
                    <Text style={styles.historyMeta}>{h.media_type?.toUpperCase()}</Text>
                    {h.season && <Text style={styles.historyMeta}>T{h.season}E{h.episode}</Text>}
                    <Text style={styles.historyMeta}>{Math.floor(h.progress_seconds / 60)}m visto</Text>
                    {h.completed && (
                      <View style={styles.completedBadge}>
                        <Text style={styles.completedText}>✓ COMPLETO</Text>
                      </View>
                    )}
                  </View>
                  {/* Barra progreso */}
                  {h.duration_seconds > 0 && (
                    <View style={styles.histProgressTrack}>
                      <View style={[styles.histProgressFill, {
                        width: `${Math.min((h.progress_seconds / h.duration_seconds) * 100, 100)}%`,
                        backgroundColor: h.completed ? '#4CAF50' : COLORS.accent,
                      }]} />
                    </View>
                  )}
                </View>
                <Text style={styles.historyDate}>
                  {new Date(h.watched_at).toLocaleDateString('es-ES')}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* ── WATCHLIST ── */}
        {tab === 'watchlist' && !loading && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>MI LISTA ({watchlist.length})</Text>
            {watchlist.map(w => (
              <View key={w.id} style={styles.watchlistRow}>
                <View style={[styles.watchlistBadge, {
                  backgroundColor: w.media_type === 'movie' ? '#8E24AA22' : '#1E88E522',
                }]}>
                  <Text style={[styles.watchlistType, {
                    color: w.media_type === 'movie' ? '#8E24AA' : '#1E88E5',
                  }]}>
                    {w.media_type === 'movie' ? 'PELI' : 'SERIE'}
                  </Text>
                </View>
                <Text style={styles.watchlistTitle} numberOfLines={1}>{w.title}</Text>
                <View style={styles.ratingSmall}>
                  <Ionicons name="star" size={12} color="#FFD600" />
                  <Text style={styles.ratingSmallText}>{w.vote_average?.toFixed(1)}</Text>
                </View>
                <TouchableOpacity onPress={() => watchlistDB.remove(w.tmdb_id, w.media_type).then(loadAll)}>
                  <Ionicons name="close-circle-outline" size={IS_TV ? 22 : 18} color={COLORS.white40} />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        {/* ── SETTINGS ── */}
        {tab === 'settings' && !loading && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>CONFIGURACIÓN</Text>
            {settings.map(s => (
              <SettingRow
                key={s.key}
                label={s.key.replace(/_/g, ' ').toUpperCase()}
                value={editingKey === s.key ? editingVal : s.value}
                editing={editingKey === s.key}
                secure={s.key.includes('key') || s.key.includes('pin')}
                onEdit={() => { setEditingKey(s.key); setEditingVal(s.value || ''); }}
                onSave={() => saveSetting(s.key)}
                onChange={setEditingVal}
              />
            ))}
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
const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
    flexDirection: 'row',
  },

  // ── PIN SCREEN ──
  pinScreen: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: TV.space.sm,
  },
  pinBack: {
    position: 'absolute',
    top: TV.space.md, right: TV.space.md,
  },
  pinShield: {
    width: IS_TV ? 100 : 80,
    height: IS_TV ? 100 : 80,
    borderRadius: IS_TV ? 50 : 40,
    backgroundColor: COLORS.accentDim,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: TV.space.sm,
  },
  pinTitle: {
    fontSize: TV.font.xl,
    fontWeight: '900',
    color: COLORS.white,
    letterSpacing: 4,
  },
  pinSub: {
    fontSize: TV.font.sm,
    color: COLORS.white40,
    letterSpacing: 1,
    marginBottom: TV.space.sm,
  },
  pinInputWrap: {
    borderWidth: 2,
    borderColor: COLORS.border,
    borderRadius: TV.radius.lg,
    overflow: 'hidden',
  },
  pinInput: {
    width: IS_TV ? 220 : 160,
    textAlign: 'center',
    fontSize: IS_TV ? 32 : 24,
    letterSpacing: IS_TV ? 16 : 12,
    color: COLORS.white,
    padding: TV.space.md,
    backgroundColor: COLORS.surface,
  },
  pinError: {
    color: '#E53935',
    fontSize: TV.font.sm,
    fontWeight: '700',
  },
  pinBtn: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: TV.space.xl,
    paddingVertical: TV.space.sm,
    borderRadius: TV.radius.md,
    marginTop: TV.space.sm,
  },
  pinBtnText: {
    color: '#fff',
    fontWeight: '900',
    fontSize: TV.font.md,
    letterSpacing: 3,
  },
  pinHint: {
    color: COLORS.white40,
    fontSize: IS_TV ? 13 : 10,
    marginTop: TV.space.md,
    letterSpacing: 1,
  },

  // ── SIDEBAR ──
  sidebar: {
    width: SIDEBAR_W,
    backgroundColor: 'rgba(10,10,10,0.95)',
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
    paddingTop: TV.space.md,
    paddingBottom: TV.space.md,
    gap: 2,
  },
  sidebarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: TV.space.sm,
    paddingHorizontal: TV.space.md,
    paddingBottom: TV.space.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    marginBottom: TV.space.sm,
  },
  sidebarTitle: {
    fontSize: TV.font.sm,
    fontWeight: '900',
    color: COLORS.accent,
    letterSpacing: 3,
  },
  sidebarItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: TV.space.sm,
    paddingVertical: IS_TV ? 12 : 8,
    paddingHorizontal: TV.space.md,
    borderRadius: TV.radius.md,
    marginHorizontal: TV.space.xs,
  },
  sidebarItemActive: {
    backgroundColor: COLORS.accentDim,
  },
  sidebarItemFocused: {
    borderWidth: IS_TV ? 2 : 1,
    borderColor: COLORS.accent,
  },
  sidebarLabel: {
    fontSize: TV.font.sm,
    color: COLORS.white40,
  },
  sidebarLabelActive: {
    color: COLORS.white,
    fontWeight: '700',
  },

  // ── CONTENIDO ──
  content: {
    flex: 1,
  },
  section: {
    padding: TV.space.lg,
  },
  sectionTitle: {
    fontSize: TV.font.xs,
    fontWeight: '800',
    color: COLORS.white40,
    letterSpacing: 3,
    marginBottom: TV.space.md,
  },
  subTitle: {
    fontSize: TV.font.xs,
    fontWeight: '800',
    color: COLORS.white40,
    letterSpacing: 2,
    marginTop: TV.space.lg,
    marginBottom: TV.space.sm,
  },
  emptyText: {
    color: COLORS.white40,
    fontSize: TV.font.sm,
    textAlign: 'center',
    marginTop: TV.space.lg,
  },

  // ── STATS ──
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: TV.space.sm,
  },
  statCard: {
    width: IS_TV ? 140 : 100,
    backgroundColor: COLORS.surface,
    borderRadius: TV.radius.lg,
    borderWidth: 1,
    padding: TV.space.md,
    alignItems: 'center',
    gap: TV.space.xs,
  },
  statIcon: {
    width: IS_TV ? 48 : 36,
    height: IS_TV ? 48 : 36,
    borderRadius: IS_TV ? 24 : 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    fontSize: TV.font.xl,
    fontWeight: '900',
    color: COLORS.white,
  },
  statLabel: {
    fontSize: IS_TV ? 12 : 9,
    color: COLORS.white40,
    letterSpacing: 1,
    textAlign: 'center',
  },

  // ── HISTORIAL ──
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: TV.space.sm,
    paddingVertical: TV.space.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  historyRowFull: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: TV.space.sm,
    paddingVertical: TV.space.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  historyIcon: {
    width: IS_TV ? 44 : 32,
    height: IS_TV ? 44 : 32,
    borderRadius: TV.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyTitle: {
    fontSize: TV.font.sm,
    fontWeight: '600',
    color: COLORS.white,
  },
  historyMetaRow: {
    flexDirection: 'row',
    gap: TV.space.sm,
    alignItems: 'center',
    marginTop: 2,
  },
  historyMeta: {
    fontSize: IS_TV ? 12 : 9,
    color: COLORS.white40,
  },
  historyDate: {
    fontSize: IS_TV ? 12 : 9,
    color: COLORS.white40,
  },
  completedBadge: {
    backgroundColor: '#4CAF5022',
    paddingHorizontal: 6, paddingVertical: 2,
    borderRadius: 4,
  },
  completedText: {
    color: '#4CAF50',
    fontSize: IS_TV ? 11 : 8,
    fontWeight: '700',
  },
  histProgressTrack: {
    height: 3,
    backgroundColor: COLORS.border,
    borderRadius: 2,
    marginTop: 4,
  },
  histProgressFill: {
    height: 3,
    borderRadius: 2,
  },

  // ── PLAYLISTS ──
  playlistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: TV.space.md,
    paddingVertical: TV.space.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  playlistName: {
    fontSize: TV.font.sm,
    fontWeight: '600',
    color: COLORS.white,
  },
  playlistMeta: {
    fontSize: IS_TV ? 12 : 9,
    color: COLORS.white40,
    marginTop: 2,
  },
  deleteBtn: { padding: TV.space.xs },
  input: {
    backgroundColor: COLORS.surface,
    color: COLORS.white,
    borderRadius: TV.radius.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: TV.space.sm,
    fontSize: TV.font.sm,
    marginBottom: TV.space.sm,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: TV.space.sm,
    backgroundColor: COLORS.accent,
    paddingHorizontal: TV.space.md,
    paddingVertical: TV.space.sm,
    borderRadius: TV.radius.md,
    alignSelf: 'flex-start',
  },
  addBtnText: {
    color: '#fff',
    fontWeight: '800',
    fontSize: TV.font.sm,
    letterSpacing: 2,
  },

  // ── DISPOSITIVOS ──
  deviceCard: {
    backgroundColor: COLORS.surface,
    borderRadius: TV.radius.lg,
    padding: TV.space.md,
    marginBottom: TV.space.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  deviceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: TV.space.sm,
    marginBottom: TV.space.xs,
  },
  deviceName: {
    flex: 1,
    fontSize: TV.font.md,
    fontWeight: '700',
    color: COLORS.white,
  },
  onlineDot: {
    width: 8, height: 8, borderRadius: 4,
  },
  onlineText: {
    fontSize: IS_TV ? 12 : 9,
    fontWeight: '800',
    letterSpacing: 1,
  },
  deviceMeta: {
    fontSize: IS_TV ? 12 : 9,
    color: COLORS.white40,
    marginBottom: TV.space.sm,
  },
  remoteControls: {
    flexDirection: 'row',
    gap: TV.space.sm,
  },
  remoteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface2,
    paddingHorizontal: TV.space.md,
    paddingVertical: TV.space.xs,
    borderRadius: TV.radius.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  remoteBtnText: {
    color: COLORS.white70,
    fontSize: IS_TV ? 13 : 10,
    fontWeight: '700',
  },

  // ── WATCHLIST ──
  watchlistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: TV.space.sm,
    paddingVertical: TV.space.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  watchlistBadge: {
    paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: TV.radius.sm,
  },
  watchlistType: {
    fontSize: IS_TV ? 11 : 8,
    fontWeight: '800',
    letterSpacing: 1,
  },
  watchlistTitle: {
    flex: 1,
    fontSize: TV.font.sm,
    fontWeight: '600',
    color: COLORS.white,
  },
  ratingSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  ratingSmallText: {
    color: '#FFD600',
    fontSize: IS_TV ? 13 : 10,
    fontWeight: '700',
  },

  // ── SETTINGS ──
  settingRow: {
    paddingVertical: TV.space.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: TV.space.xs,
  },
  settingLabel: {
    fontSize: IS_TV ? 12 : 9,
    fontWeight: '800',
    color: COLORS.white40,
    letterSpacing: 2,
  },
  settingValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: TV.space.sm,
  },
  settingValue: {
    flex: 1,
    fontSize: TV.font.sm,
    color: COLORS.white70,
  },
  settingEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: TV.space.sm,
  },
  settingInput: {
    flex: 1,
    backgroundColor: COLORS.surface,
    color: COLORS.white,
    borderRadius: TV.radius.md,
    borderWidth: 1,
    borderColor: COLORS.accent,
    paddingHorizontal: TV.space.sm,
    paddingVertical: TV.space.xs,
    fontSize: TV.font.sm,
  },
  settingSaveBtn: {
    padding: TV.space.xs,
  },
});
