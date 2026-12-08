// HOGWARTS BOOM ONLINE — Tiered Concurrency-Capped Sprite Asset Loader (v17.4)
// Tier 0 Boot: 4 starter hero fronts + 20 portraits + items/bombs/fx (~750 KB vs 8.0 MB all-eager!)
// Tier 1 Match: Active match characters + map theme tiles/walls + mounts + active boss (concurrency <= 8)
// Tier 2 Store / Preview: Portraits + on-demand single character front preview

export const ASSET_VERSION = '17.4';
const DEFAULT_MANIFEST_URL = `./assets/manifest.json?v=${ASSET_VERSION}`;
const MAX_CONCURRENT_LOADS = 8;
const DEFAULT_STARTER_IDS = Object.freeze(['harry', 'hermione', 'ron', 'dobby']);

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

export function createAssetLoader(manifestUrl = DEFAULT_MANIFEST_URL) {
  const images = new Map();
  const meta = new Map();
  const inflight = new Map();
  const readyListeners = new Set();
  const updateListeners = new Set();

  let manifestPromise = null;
  let manifestLoaded = false;
  let bootReadyFlag = false;
  let bootPromise = null;
  let loadedCount = 0;
  let totalCount = 0;
  let manifestVersion = ASSET_VERSION;

  // Bounded concurrency queue (max 8 parallel PNG decodes so main thread & HTTP/1.1 sockets never stall)
  let activeJobs = 0;
  const pendingQueue = [];
  function runWithLimit(taskFn) {
    return new Promise((resolve) => {
      const exec = () => {
        activeJobs += 1;
        Promise.resolve()
          .then(taskFn)
          .then(resolve, () => resolve(null))
          .finally(() => {
            activeJobs -= 1;
            const next = pendingQueue.shift();
            if (next) next();
          });
      };
      if (activeJobs < MAX_CONCURRENT_LOADS) exec();
      else pendingQueue.push(exec);
    });
  }

  const notifyReady = (api) => {
    const callbacks = Array.from(readyListeners);
    readyListeners.clear();
    for (const cb of callbacks) {
      try {
        cb(api);
      } catch (_) {}
    }
  };

  const notifyUpdate = (api, loadedKeys) => {
    if (!loadedKeys || loadedKeys.length === 0) return;
    for (const cb of updateListeners) {
      try {
        cb(api, loadedKeys);
      } catch (_) {}
    }
  };

  async function ensureManifest() {
    if (manifestLoaded) return true;
    if (manifestPromise) return manifestPromise;
    manifestPromise = (async () => {
      try {
        if (typeof fetch !== 'function' || typeof Image === 'undefined') {
          manifestLoaded = true;
          return false;
        }
        const res = await fetch(manifestUrl, { cache: 'default' });
        if (!res || !res.ok) {
          manifestLoaded = true;
          return false;
        }
        const manifest = await res.json();
        const sprites = manifest && typeof manifest.sprites === 'object' ? manifest.sprites : null;
        if (!sprites) {
          manifestLoaded = true;
          return false;
        }
        manifestVersion = typeof manifest.version === 'string' && manifest.version ? manifest.version : ASSET_VERSION;
        const entries = Object.entries(sprites);
        totalCount = entries.length;
        for (const [key, info] of entries) {
          if (!info || typeof info.path !== 'string') continue;
          meta.set(key, {
            ...info,
            path: info.path,
            w: Number(info.w) || 0,
            h: Number(info.h) || 0,
            anchor: info.anchor || 'bottom',
            canonical: Boolean(info.canonical),
            groundPad: typeof info.groundPad === 'number' ? info.groundPad : undefined
          });
        }
        manifestLoaded = true;
        return true;
      } catch (_) {
        manifestLoaded = true;
        return false;
      }
    })();
    return manifestPromise;
  }

  async function loadKeys(keys) {
    await ensureManifest();
    if (!keys || !keys.length) return false;
    const newlyLoaded = [];
    const promises = [];

    for (const key of keys) {
      if (!meta.has(key)) continue;
      if (images.has(key)) continue;
      if (inflight.has(key)) {
        promises.push(inflight.get(key));
        continue;
      }
      const info = meta.get(key);
      const src = withCacheVersion(info.path, manifestVersion);
      const p = runWithLimit(async () => {
        const img = await loadImageSafe(src);
        images.set(key, img);
        if (img) {
          loadedCount += 1;
          newlyLoaded.push(key);
        }
        return img;
      }).finally(() => {
        inflight.delete(key);
      });
      inflight.set(key, p);
      promises.push(p);
    }

    if (promises.length > 0) {
      await Promise.all(promises);
    }
    if (newlyLoaded.length > 0) {
      notifyUpdate(api, newlyLoaded);
      return true;
    }
    return false;
  }

  function keysMatching(predicate) {
    const out = [];
    for (const key of meta.keys()) {
      if (predicate(key)) out.push(key);
    }
    return out;
  }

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
      return bootReadyFlag;
    },
    getProgress() {
      return { loaded: loadedCount, total: totalCount, ready: bootReadyFlag };
    },
    get ready() {
      return api.preloadBootAssets();
    },
    onReady(cb) {
      if (typeof cb !== 'function') return () => {};
      if (bootReadyFlag) {
        Promise.resolve().then(() => {
          try { cb(api); } catch (_) {}
        });
        return () => {};
      }
      readyListeners.add(cb);
      return () => readyListeners.delete(cb);
    },
    onUpdate(cb) {
      if (typeof cb !== 'function') return () => {};
      updateListeners.add(cb);
      return () => updateListeners.delete(cb);
    },
    async preloadBootAssets(extraCharIds = []) {
      if (!bootPromise) {
        bootPromise = (async () => {
          try {
            await ensureManifest();
            const frontIds = new Set([...DEFAULT_STARTER_IDS, ...(Array.isArray(extraCharIds) ? extraCharIds : [])]);
            const tier0Keys = keysMatching((k) => {
              if (k.startsWith('bomb.') || k.startsWith('item.') || k.startsWith('fx.')) return true;
              if (k === 'tile.greathall.medallion') return true;
              if (k.startsWith('char.') && k.endsWith('.portrait')) return true;
              if (k.startsWith('char.') && k.endsWith('.front')) {
                const charId = k.split('.')[1];
                return frontIds.has(charId);
              }
              return false;
            });
            await loadKeys(tier0Keys);
          } catch (_) {
            // Procedural fallback remains 100% functional
          } finally {
            bootReadyFlag = true;
            notifyReady(api);
          }
          return api;
        })();
      } else if (Array.isArray(extraCharIds) && extraCharIds.length > 0) {
        await ensureManifest();
        const extraKeys = extraCharIds
          .filter(Boolean)
          .map((id) => `char.${id}.front`)
          .filter((k) => meta.has(k));
        await loadKeys(extraKeys);
      }
      return bootPromise;
    },
    async preloadStoreAssets(extraCharIds = []) {
      await ensureManifest();
      const extraSet = new Set(Array.isArray(extraCharIds) ? extraCharIds : []);
      const storeKeys = keysMatching((k) => {
        if (k === 'bomb.water') return true;
        if (k.startsWith('char.') && k.endsWith('.portrait')) return true;
        if (k.startsWith('char.') && k.endsWith('.front') && extraSet.has(k.split('.')[1])) return true;
        return false;
      });
      await loadKeys(storeKeys);
      if (!bootReadyFlag) {
        bootReadyFlag = true;
        notifyReady(api);
      }
      return api;
    },
    async ensureCharPreview(charId) {
      if (!charId) return false;
      await ensureManifest();
      return loadKeys([`char.${charId}.portrait`, `char.${charId}.front`]);
    },
    async ensureMatchAssets({ charIds = [], mapTheme = 'village', bossId = null } = {}) {
      await ensureManifest();
      const charSet = new Set((Array.isArray(charIds) ? charIds : []).filter(Boolean));
      const themePrefix = `tile.${mapTheme || 'village'}.`;
      const bossPrefix = bossId ? `boss.${bossId}.` : null;
      const matchKeys = keysMatching((k) => {
        if (k.startsWith('bomb.') || k.startsWith('item.') || k.startsWith('fx.') || k.startsWith('wall.') || k.startsWith('mount.')) {
          return true;
        }
        if (k.startsWith(themePrefix)) return true;
        if (bossPrefix && k.startsWith(bossPrefix)) return true;
        if (k.startsWith('char.')) {
          const cid = k.split('.')[1];
          return charSet.has(cid);
        }
        return false;
      });
      return loadKeys(matchKeys);
    }
  };

  return api;
}

export const assetLoader = createAssetLoader(DEFAULT_MANIFEST_URL);

export function preloadBootAssets(extraCharIds = []) {
  return assetLoader.preloadBootAssets(extraCharIds);
}

export function preloadStoreAssets(extraCharIds = []) {
  return assetLoader.preloadStoreAssets(extraCharIds);
}

export function ensureCharPreview(charId) {
  return assetLoader.ensureCharPreview(charId);
}

export function ensureMatchAssets(opts) {
  return assetLoader.ensureMatchAssets(opts);
}

export function ensureAssetsLoaded() {
  return assetLoader.preloadBootAssets();
}
