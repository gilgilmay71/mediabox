/**
 * realDebrid.js
 * Resuelve un título TMDB a un stream reproducible via:
 *   Torrentio (índice de torrents) → Real-Debrid (descarga instantánea) → URL directa
 *
 * Mismo pipeline que F71TV_ANDROID / STRONG TV.
 */

const RD_KEY      = process.env.EXPO_PUBLIC_RD_API_KEY;
const RD_BASE     = 'https://api.real-debrid.com/rest/1.0';
const TORRENTIO   = 'https://torrentio.strem.fun';

// ─────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────
const rdHeaders = () => ({
  Authorization: `Bearer ${RD_KEY}`,
  'Content-Type': 'application/x-www-form-urlencoded',
});

async function rdGet(path) {
  const res = await fetch(`${RD_BASE}${path}`, { headers: rdHeaders() });
  return res.json();
}

async function rdPost(path, body) {
  const res = await fetch(`${RD_BASE}${path}`, {
    method:  'POST',
    headers: rdHeaders(),
    body:    new URLSearchParams(body).toString(),
  });
  return res.json();
}

// ─────────────────────────────────────────
// 1. OBTENER MAGNETS desde Torrentio
//    Torrentio devuelve streams con magnetLinks para un IMDB ID
// ─────────────────────────────────────────
async function getTorrentioStreams({ imdbId, type, season, episode }) {
  try {
    const streamType = type === 'tv' ? 'series' : 'movie';
    let path = `/${streamType}/${imdbId}`;
    if (type === 'tv' && season && episode) {
      path += `:${season}:${episode}`;
    }

    const res  = await fetch(`${TORRENTIO}/stream${path}.json`);
    const data = await res.json();
    return data.streams || [];
  } catch (e) {
    console.warn('Torrentio error:', e);
    return [];
  }
}

// ─────────────────────────────────────────
// 2. FILTRAR mejor stream (calidad prioritaria)
// ─────────────────────────────────────────
function pickBestStream(streams) {
  const priority = ['2160p', '4K', '1080p', '720p'];

  for (const q of priority) {
    const match = streams.find(s =>
      s.title?.includes(q) ||
      s.name?.includes(q)
    );
    if (match) return match;
  }
  return streams[0] || null;
}

// ─────────────────────────────────────────
// 3. AÑADIR MAGNET a Real-Debrid y esperar link
// ─────────────────────────────────────────
async function resolveWithRD(magnetUrl) {
  try {
    // 3a. Añadir magnet
    const added = await rdPost('/torrents/addMagnet', { magnet: magnetUrl });
    if (!added.id) throw new Error('RD: no torrent id');

    // 3b. Seleccionar archivos (todos)
    await rdPost(`/torrents/selectFiles/${added.id}`, { files: 'all' });

    // 3c. Esperar a que esté listo (máx 15s)
    for (let i = 0; i < 10; i++) {
      await new Promise(r => setTimeout(r, 1500));
      const info = await rdGet(`/torrents/info/${added.id}`);

      if (info.status === 'downloaded') {
        // 3d. Desreferenciar el primer link
        if (!info.links?.length) throw new Error('RD: no links');
        const unrestricted = await rdPost('/unrestrict/link', { link: info.links[0] });
        return unrestricted.download || null;
      }

      // Sin seeders — abortar para no bloquear
      if (info.seeders === 0 && i > 3) {
        await rdPost(`/torrents/delete/${added.id}`, {});
        return null;
      }
    }

    return null;
  } catch (e) {
    console.warn('RD resolve error:', e);
    return null;
  }
}

// ─────────────────────────────────────────
// FUNCIÓN PRINCIPAL
// ─────────────────────────────────────────
/**
 * resolveStream
 * @param {Object} params
 * @param {string} params.imdbId   - IMDB ID del título (ttXXXXXX)
 * @param {string} params.type     - 'movie' | 'tv'
 * @param {number} params.season   - (solo series)
 * @param {number} params.episode  - (solo series)
 * @param {string} params.title    - para log/debug
 * @returns {Promise<string|null>} URL directa reproducible o null
 */
export async function resolveStream({ imdbId, type, season, episode, title }) {
  if (!imdbId) {
    console.warn('resolveStream: sin IMDB ID para', title);
    return null;
  }

  console.log(`[RD] Resolviendo: ${title} (${imdbId})`);

  // 1. Obtener streams de Torrentio
  const streams = await getTorrentioStreams({ imdbId, type, season, episode });
  if (!streams.length) {
    console.warn('[RD] Sin resultados en Torrentio para', imdbId);
    return null;
  }

  // 2. Elegir el mejor
  const best = pickBestStream(streams);
  if (!best?.infoHash && !best?.url?.startsWith('magnet:')) {
    console.warn('[RD] Stream sin magnet válido');
    return null;
  }

  const magnet = best.url?.startsWith('magnet:')
    ? best.url
    : `magnet:?xt=urn:btih:${best.infoHash}`;

  // 3. Resolver con Real-Debrid
  const url = await resolveWithRD(magnet);
  console.log('[RD] URL resuelta:', url ? '✓' : '✗ no disponible');
  return url;
}
