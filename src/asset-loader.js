// HOGWARTS BOOM ONLINE — Option 5A AI-Artist Sprite Asset Loader (Parallel Preload + Graceful Fallback)

export const ASSET_VERSION = '15.0';
const DEFAULT_MANIFEST_URL = `./assets/manifest.json?v=${ASSET_VERSION}`;

function withCacheVersion(urlPath, ver = ASSET_VERSION) {
  if (typeof urlPath !== 'string' || !urlPath) return '';
  const relPath = urlPath.startsWith('/') ? `.${urlPath}` : urlPath;
  if (relPath.includes('?')) return relPath;
  return `${relPath}?v=${encodeURIComponent(ver)}`;
}

function loadImageSafe(src) {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined' || !src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.decoding = 'async';
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      img.onload = null;
      img.onerror = null;
      resolve(value);
    };
    img.onload = () => {
      done(img.naturalWidth > 0 && img.naturalHeight > 0 ? img : null);
    };
    img.onerror = () => done(null);
    try {
      img.src = src;
    } catch (_) {
      done(null);
    }
  });
}

/**
 * Loads `/assets/manifest.json?v=15.0` and preloads all Option 5A PNG sprites in parallel.
 * Any missing/failed image resolves to `null` so the renderer smoothly falls back to Canvas 2D sprites.
 */
export function createAssetLoader(manifestUrl = DEFAULT_MANIFEST_URL) {
  const images = new Map();
  const meta = new Map();
  const listeners = new Set();
  let readyFlag = false;
  let loadedCount = 0;
  let totalCount = 0;
  let manifestVersion = ASSET_VERSION;

  const notifyListeners = (api) => {
    const callbacks = Array.from(listeners);
    listeners.clear();
    for (const cb of callbacks) {
      try {
        cb(api);
      } catch (_) {
        // Never allow one listener failure to break other redraw hooks
      }
    }
  };

  let readyPromise = null;

  const api = {
    get(key) {
      const img = images.get(key);
      if (!img) return null;
      if (typeof img.naturalWidth === 'number' && img.naturalWidth <= 0) return null;
      return img;
    },
    getMeta(key) {
      return meta.get(key) || null;
    },
    has(key) {
      return api.get(key) !== null;
    },
    isReady() {
      return readyFlag;
    },
    getProgress() {
      return { loaded: loadedCount, total: totalCount, ready: readyFlag };
    },
    get ready() {
      return readyPromise;
    },
    onReady(cb) {
      if (typeof cb !== 'function') return () => {};
      if (readyFlag) {
        Promise.resolve().then(() => {
          try {
            cb(api);
          } catch (_) {
            // Safe callback guard
          }
        });
        return () => {};
      }
      listeners.add(cb);
      return () => listeners.delete(cb);
    }
  };

  readyPromise = (async () => {
    try {
      if (typeof fetch !== 'function' || typeof Image === 'undefined') {
        readyFlag = true;
        notifyListeners(api);
        return api;
      }

      const res = await fetch(manifestUrl, { cache: 'no-cache' });
      if (!res || !res.ok) {
        readyFlag = true;
        notifyListeners(api);
        return api;
      }

      const manifest = await res.json();
      const sprites = manifest && typeof manifest.sprites === 'object' ? manifest.sprites : null;
      if (!sprites) {
        readyFlag = true;
        notifyListeners(api);
        return api;
      }

      manifestVersion = typeof manifest.version === 'string' && manifest.version ? manifest.version : ASSET_VERSION;
      const entries = Object.entries(sprites);
      totalCount = entries.length;

      await Promise.all(
        entries.map(async ([key, info]) => {
          if (!info || typeof info.path !== 'string') return;
          meta.set(key, {
            ...info,
            path: info.path,
            w: Number(info.w) || 0,
            h: Number(info.h) || 0,
            anchor: info.anchor || 'bottom',
            canonical: Boolean(info.canonical),
            groundPad: typeof info.groundPad === 'number' ? info.groundPad : undefined
          });
          const src = withCacheVersion(info.path, manifestVersion);
          const img = await loadImageSafe(src);
          if (img) {
            images.set(key, img);
            loadedCount += 1;
          } else {
            images.set(key, null);
          }
        })
      );
    } catch (_) {
      // Graceful fallback — procedural Canvas 2D atlas remains 100% functional
    } finally {
      readyFlag = true;
      notifyListeners(api);
    }
    return api;
  })();

  return api;
}

export const assetLoader = createAssetLoader(DEFAULT_MANIFEST_URL);

export function ensureAssetsLoaded() {
  return assetLoader.ready;
}
