import type { QuizConfig, RevisionDeck } from '../types/quiz';
import { resolveAssetUrl } from './assetUrl';

export const SHELL_CACHE_NAME = 'geo-index-shell-v1';
export const DATA_CACHE_NAME = 'geo-index-data-v1';

export function isOfflineCacheSupported(): boolean {
  return typeof window !== 'undefined' && 'caches' in window;
}

export async function registerOfflineServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
    return reg;
  } catch {
    return null;
  }
}

/** Ensures the active app shell (HTML + hashed Vite JS/CSS + icons) is cached for Airplane Mode */
export async function cacheAppShellAssets(): Promise<boolean> {
  if (!isOfflineCacheSupported()) return false;
  try {
    const cache = await caches.open(SHELL_CACHE_NAME);
    const urls = new Set<string>([
      './',
      './index.html',
      './manifest.webmanifest',
      './favicon.svg',
    ]);

    // Capture currently loaded JS & CSS bundle URLs directly from DOM
    document.querySelectorAll('script[src]').forEach((el) => {
      const src = el.getAttribute('src');
      if (src && !src.startsWith('http://') && !src.startsWith('https://')) {
        urls.add(src);
      } else if (src && src.startsWith(window.location.origin)) {
        urls.add(src);
      }
    });
    document.querySelectorAll('link[rel="stylesheet"][href]').forEach((el) => {
      const href = el.getAttribute('href');
      if (href && !href.startsWith('http://') && !href.startsWith('https://')) {
        urls.add(href);
      } else if (href && href.startsWith(window.location.origin)) {
        urls.add(href);
      }
    });

    await Promise.all(
      Array.from(urls).map(async (u) => {
        try {
          const res = await fetch(u, { cache: 'reload' });
          if (res.ok) await cache.put(u, res.clone());
        } catch {
          // ignore if already offline
        }
      })
    );
    return true;
  } catch {
    return false;
  }
}

function collectQuizAssetUrls(
  quiz: QuizConfig,
  quizById: Map<string, QuizConfig>,
  out: Set<string>
) {
  const add = (url?: string) => {
    if (!url) return;
    out.add(resolveAssetUrl(url));
  };

  add(quiz.geoJsonUrl);
  add(quiz.voronoiGeoJsonUrl);
  add(quiz.smoothVoronoiGeoJsonUrl);
  add(quiz.backgroundGeoJsonUrl);
  add(quiz.specialDataUrl);
  add(quiz.iconFlagUrl);

  if (quiz.flagItems) {
    for (const f of quiz.flagItems) {
      add(f.imageUrl);
      add(f.iconUrl);
    }
  }

  if (quiz.megaSynthesisSlots) {
    for (const slot of quiz.megaSynthesisSlots) {
      const sub = quizById.get(slot.defaultQuizId);
      if (sub) collectQuizAssetUrls(sub, quizById, out);
    }
  }
}

export function collectUsCountiesOfflineUrls(
  allQuizzes: QuizConfig[],
  includeRoadsAndLakes: boolean = true
): string[] {
  const urls = new Set<string>();
  const quizById = new Map(allQuizzes.map((q) => [q.id, q]));

  // All 50 US County state quizzes + the All US Counties Mega Quiz + US States quiz
  for (const q of allQuizzes) {
    if (
      q.tags.includes('usa-counties') ||
      q.id === 'mega-usa-counties' ||
      q.id === 'usa-adm1'
    ) {
      collectQuizAssetUrls(q, quizById, urls);
      // Include US state flag icons used in quiz cards
      const usStateTag = q.tags.find((t) => /^US-[A-Z]{2}$/.test(t));
      if (usStateTag) {
        const code = usStateTag.slice(3).toLowerCase();
        urls.add(resolveAssetUrl(`/data/flags/usa/${code}.svg`));
      }
    }
  }

  urls.add(resolveAssetUrl('/data/us-states.geojson'));
  urls.add(resolveAssetUrl('/data/flags/world/us.svg'));
  urls.add(resolveAssetUrl('/data/global-config.json'));

  if (includeRoadsAndLakes) {
    urls.add(resolveAssetUrl('/data/world-major-roads.geojson'));
    urls.add(resolveAssetUrl('/data/world-lakes.geojson'));
  }

  return Array.from(urls);
}

export function collectDecksOfflineUrls(
  decks: RevisionDeck[],
  allQuizzes: QuizConfig[]
): string[] {
  const urls = new Set<string>();
  const quizById = new Map(allQuizzes.map((q) => [q.id, q]));

  for (const deck of decks) {
    for (const qid of deck.quizIds) {
      const q = quizById.get(qid);
      if (q) collectQuizAssetUrls(q, quizById, urls);
    }
  }
  urls.add(resolveAssetUrl('/data/global-config.json'));
  return Array.from(urls);
}

export async function getOfflinePackStatus(
  urls: string[]
): Promise<{ cached: number; total: number }> {
  if (!isOfflineCacheSupported() || urls.length === 0) {
    return { cached: 0, total: urls.length };
  }
  try {
    const cache = await caches.open(DATA_CACHE_NAME);
    let cached = 0;
    await Promise.all(
      urls.map(async (u) => {
        const match = await cache.match(u, { ignoreSearch: true });
        if (match) cached++;
      })
    );
    return { cached, total: urls.length };
  } catch {
    return { cached: 0, total: urls.length };
  }
}

export async function cacheUrlsWithProgress(
  urls: string[],
  onProgress?: (done: number, total: number, failed: number) => void
): Promise<{ cached: number; failed: number; total: number }> {
  if (!isOfflineCacheSupported()) {
    return { cached: 0, failed: urls.length, total: urls.length };
  }

  // Request persistent storage so the OS won't evict cached maps/decks over a 10-day trip
  if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
    navigator.storage.persist().catch(() => {});
  }

  // Ensure the app shell is also cached so launching in Airplane Mode works
  await cacheAppShellAssets();

  const cache = await caches.open(DATA_CACHE_NAME);
  let done = 0;
  let failed = 0;
  const total = urls.length;
  onProgress?.(0, total, 0);

  const batchSize = 8;
  for (let i = 0; i < total; i += batchSize) {
    const batch = urls.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (u) => {
        try {
          const existing = await cache.match(u, { ignoreSearch: true });
          if (existing) {
            done++;
            return;
          }
          const res = await fetch(u);
          if (res.ok) {
            await cache.put(u, res.clone());
            done++;
          } else {
            failed++;
          }
        } catch {
          failed++;
        }
      })
    );
    onProgress?.(done, total, failed);
  }

  return { cached: done, failed, total };
}

export async function clearOfflineDataCache(): Promise<void> {
  if (!isOfflineCacheSupported()) return;
  await caches.delete(DATA_CACHE_NAME);
}

export async function getOfflineStorageSummary(): Promise<{
  dataFilesCount: number;
  usedMb: number | null;
}> {
  let dataFilesCount = 0;
  if (isOfflineCacheSupported()) {
    try {
      const cache = await caches.open(DATA_CACHE_NAME);
      const keys = await cache.keys();
      dataFilesCount = keys.length;
    } catch {
      // ignore
    }
  }
  let usedMb: number | null = null;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number') {
        usedMb = Number((est.usage / (1024 * 1024)).toFixed(1));
      }
    } catch {
      // ignore
    }
  }
  return { dataFilesCount, usedMb };
}
