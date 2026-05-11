import { useEffect, useRef } from 'react';
import { TVEventHandler, Platform } from 'react-native';

/**
 * useRemote
 * Hook D-pad para Android TV / TV Box.
 *
 * @param {Object}  handlers - { up, down, left, right, select, back, menu, playPause }
 * @param {boolean} enabled  - activa/desactiva (útil en modales o overlays)
 *
 * Uso:
 *   useRemote({
 *     right:  () => setIndex(i => i + 1),
 *     left:   () => setIndex(i => i - 1),
 *     select: () => handlePlay(),
 *     back:   () => navigation.goBack(),
 *   });
 */
export function useRemote(handlers = {}, enabled = true) {
  const handlersRef = useRef(handlers);

  // Actualiza handlers sin re-suscribir el listener
  useEffect(() => {
    handlersRef.current = handlers;
  });

  useEffect(() => {
    if (!enabled) return;
    if (!Platform.isTV && Platform.OS !== 'android') return;

    const h = new TVEventHandler();
    h.enable(null, (_, evt) => {
      const fn = handlersRef.current[evt.eventType];
      if (typeof fn === 'function') fn(evt);
    });

    return () => h.disable();
  }, [enabled]);
}
