import type { QuizConfig } from '../types/quiz';
import { resolveAssetUrl } from './assetUrl';
import {
  computeSubdivisionCentroid,
  partitionByNaturalGroup,
  partitionIntoRegionalClusters,
  type RegionalCluster,
} from './geometry';

export interface QuizChunkMeta {
  quizId: string;
  itemNames: string[];
  centroids: Record<string, [number, number]>;
  naturalClusters: RegionalCluster[] | null;
  isMapPolygon: boolean;
}

const chunkMetaCache = new Map<string, QuizChunkMeta>();
const inflightMeta = new Map<string, Promise<QuizChunkMeta | null>>();

export function shuffleStrings(arr: string[]): string[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function loadQuizChunkMeta(quiz: QuizConfig): Promise<QuizChunkMeta | null> {
  const cached = chunkMetaCache.get(quiz.id);
  if (cached) return cached;

  const inflight = inflightMeta.get(quiz.id);
  if (inflight) return inflight;

  const promise = (async (): Promise<QuizChunkMeta | null> => {
    const format = quiz.format || 'map-polygon';

    if (format === 'flag' && quiz.flagItems && quiz.flagItems.length > 0) {
      const names = Array.from(new Set(quiz.flagItems.map((i) => i.name)));
      const meta: QuizChunkMeta = {
        quizId: quiz.id,
        itemNames: names,
        centroids: {},
        naturalClusters: null,
        isMapPolygon: false,
      };
      chunkMetaCache.set(quiz.id, meta);
      return meta;
    }

    if (format === 'map-point' && quiz.cityItems && quiz.cityItems.length > 0) {
      const names: string[] = [];
      const centroids: Record<string, [number, number]> = {};
      for (const c of quiz.cityItems) {
        if (!centroids[c.name]) {
          names.push(c.name);
          centroids[c.name] = [c.lat, c.lng];
        }
      }
      const meta: QuizChunkMeta = {
        quizId: quiz.id,
        itemNames: names,
        centroids,
        naturalClusters: null,
        isMapPolygon: false,
      };
      chunkMetaCache.set(quiz.id, meta);
      return meta;
    }

    if (format === 'map-polygon' && quiz.geoJsonUrl && !quiz.isMegaQuiz) {
      try {
        const res = await fetch(resolveAssetUrl(quiz.geoJsonUrl));
        if (!res.ok) return null;
        const fc = (await res.json()) as GeoJSON.FeatureCollection;
        let feats = fc.features || [];
        if (quiz.filterProperty && quiz.filterValue) {
          const prop = quiz.filterProperty;
          const val = quiz.filterValue.trim().toLowerCase();
          feats = feats.filter(
            (f) => String(f.properties?.[prop] || '').trim().toLowerCase() === val
          );
        }
        const nameProp = quiz.nameProperty || 'name';
        const byName: Record<string, GeoJSON.Feature[]> = {};
        for (const f of feats) {
          const n = String(f.properties?.[nameProp] || f.properties?.name || '').trim();
          if (!n) continue;
          if (!byName[n]) byName[n] = [];
          byName[n].push(f);
        }
        const itemNames = Object.keys(byName);
        if (itemNames.length === 0) return null;

        const centroids: Record<string, [number, number]> = {};
        const naturalGroupByItem: Record<string, string> = {};
        let withGroup = 0;
        for (const n of itemNames) {
          centroids[n] = computeSubdivisionCentroid(byName[n]);
          const p = byName[n][0]?.properties || {};
          const hint =
            p.widerRegion || p.region || p.state_name || p.admin1 || p.lga || undefined;
          if (hint && String(hint).trim()) {
            naturalGroupByItem[n] = String(hint).trim();
            withGroup++;
          }
        }

        let naturalClusters: RegionalCluster[] | null = null;
        if (withGroup >= itemNames.length * 0.5) {
          const cls = partitionByNaturalGroup(itemNames, centroids, naturalGroupByItem);
          if (cls.length >= 2 && cls.length < itemNames.length) {
            naturalClusters = cls;
          }
        }

        const meta: QuizChunkMeta = {
          quizId: quiz.id,
          itemNames,
          centroids,
          naturalClusters,
          isMapPolygon: true,
        };
        chunkMetaCache.set(quiz.id, meta);
        return meta;
      } catch {
        return null;
      }
    }

    return null;
  })();

  inflightMeta.set(quiz.id, promise);
  const res = await promise;
  inflightMeta.delete(quiz.id);
  return res;
}

/**
 * Splits `remainingItems` into `N` partitions either randomly (preserving the frozen random order)
 * or regionally (into `N` contiguous geographic clusters).
 */
export function computeRemainingPartitions(
  remainingItems: string[],
  N: number,
  splitMode: 'random' | 'regional' | 'natural',
  meta: QuizChunkMeta | null
): Array<{ label: string; items: string[] }> {
  const safeN = Math.max(1, Math.min(N, Math.max(1, remainingItems.length)));
  if (remainingItems.length === 0) return [];

  if (splitMode === 'natural' && meta?.naturalClusters && meta.naturalClusters.length >= 2) {
    const remSet = new Set(remainingItems);
    const out = meta.naturalClusters
      .map((c) => ({
        label: c.label,
        items: c.itemKeys.filter((k) => remSet.has(k)),
      }))
      .filter((g) => g.items.length > 0);
    if (out.length > 0) return out;
  }

  if (safeN === 1) {
    return [{ label: `All (${remainingItems.length})`, items: remainingItems }];
  }

  if (splitMode === 'regional' && meta && Object.keys(meta.centroids).length > 0) {
    const clusters = partitionIntoRegionalClusters(
      remainingItems,
      meta.centroids,
      safeN
    );
    if (clusters.length > 0) {
      return clusters.map((c, i) => ({
        label: `Region ${i + 1} (${c.itemKeys.length})`,
        items: c.itemKeys,
      }));
    }
  }

  // Random-order equal-size split (preserves frozen shuffled order)
  const out: Array<{ label: string; items: string[] }> = [];
  const baseSize = Math.floor(remainingItems.length / safeN);
  const extra = remainingItems.length % safeN;
  let cursor = 0;
  for (let i = 0; i < safeN; i++) {
    const size = baseSize + (i < extra ? 1 : 0);
    const slice = remainingItems.slice(cursor, cursor + size);
    cursor += size;
    if (slice.length > 0) {
      out.push({
        label: `Part ${i + 1} (${slice.length})`,
        items: slice,
      });
    }
  }
  return out;
}
