import { useState, useEffect, useCallback, useRef } from 'react';
import { AppState } from 'react-native';
import {
  supabase,
  getDeviceId,
  userStateDB,
  settingsDB,
  remoteDB,
} from '../lib/supabase';

/**
 * useSupabase
 * Hook maestro de sincronización.
 * Se usa UNA sola vez en App.js.
 *
 * Gestiona:
 *  - deviceId persistente
 *  - registro del dispositivo en user_state al arrancar
 *  - heartbeat cada 30s (is_online = true)
 *  - offline al cerrar/backgroundear la app
 *  - settings cargadas de Supabase
 *  - escucha de comandos remotos
 *
 * Retorna: { deviceId, settings, isReady }
 */
export function useSupabase({ onRemoteCommand } = {}) {
  const [deviceId, setDeviceId]   = useState(null);
  const [settings, setSettings]   = useState({});
  const [isReady,  setIsReady]    = useState(false);
  const heartbeatRef  = useRef(null);
  const remoteSubRef  = useRef(null);
  const appStateRef   = useRef(AppState.currentState);

  // ── Inicialización ──
  useEffect(() => {
    let cancelled = false;

    async function init() {
      const id = await getDeviceId();
      if (cancelled) return;
      setDeviceId(id);

      // Registrar dispositivo en Supabase
      await userStateDB.upsert(id, {
        device_name: 'MediaBox TV',
        device_type: 'tv',
        is_online:   true,
      });

      // Cargar settings globales
      const map = await settingsDB.asMap();
      if (!cancelled) setSettings(map);

      // Escuchar comandos remotos
      if (onRemoteCommand) {
        remoteSubRef.current = remoteDB.listen(id, async (cmd) => {
          await remoteDB.markExecuted(cmd.id);
          onRemoteCommand(cmd);
        });
      }

      if (!cancelled) setIsReady(true);
    }

    init();
    return () => { cancelled = true; };
  }, []);

  // ── Heartbeat: mantiene is_online=true cada 30s ──
  useEffect(() => {
    if (!deviceId) return;

    heartbeatRef.current = setInterval(() => {
      userStateDB.upsert(deviceId, { is_online: true });
    }, 30_000);

    return () => clearInterval(heartbeatRef.current);
  }, [deviceId]);

  // ── AppState: offline cuando la app va a background ──
  useEffect(() => {
    if (!deviceId) return;

    const sub = AppState.addEventListener('change', (next) => {
      if (appStateRef.current === 'active' && next.match(/inactive|background/)) {
        userStateDB.setOffline(deviceId);
      }
      if (appStateRef.current.match(/inactive|background/) && next === 'active') {
        userStateDB.upsert(deviceId, { is_online: true });
      }
      appStateRef.current = next;
    });

    return () => sub.remove();
  }, [deviceId]);

  // ── Guardar estado de navegación ──
  const saveState = useCallback((data) => {
    if (!deviceId) return;
    userStateDB.upsert(deviceId, data);
  }, [deviceId]);

  return { deviceId, settings, isReady, saveState };
}
