import React, { useEffect, useState, useRef, useMemo } from 'react';
import { MapContainer, TileLayer, GeoJSON, CircleMarker, Marker, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Droplets,
  Eye,
  FastForward,
  Focus,
  Globe,
  Layers,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Undo2,
  XCircle,
} from 'lucide-react';
import type {
  FlagDisplayMode,
  FlagFilterId,
  FlagQuizItem,
  HangingFlagFoldLevel,
  ListAllDisplayStyle,
  ListAllOrderMode,
  MapDisplayStyle,
  MegaDisambiguationMode,
  NativeScriptDisplayMode,
  QuizAttempt,
  QuizConfig,
  QuizPlaySettings,
  RealWorldFlagScene,
  SpecialCountryCitiesItem,
} from '../types/quiz';
import {
  clearMegaProgressSnapshot,
  getTrackedPresetForQuiz,
  isAnswerMatch,
  isMatchingTrackedPreset,
  loadCustomGeoJson,
  loadMegaProgressSnapshot,
  loadUserMegaSlotOverrides,
  saveMegaProgressSnapshot,
  saveUserMegaSlotOverrides,
} from '../utils/storage';
import {
  bboxesIntersect,
  clipSubdivisionsAgainstLakes,
  computeBroaderRegionBordersGeoJson,
  computeClosestUnitVectors,
  computeDisjointOrSmallHalosGeoJson,
  computeDistanceToFeatureKm,
  computeFeatureAreaEquivalentSpan,
  computeFeatureCollectionBBox,
  computeFeaturesBBox,
  computeGraphColoringForClusters,
  computeMinimalDisambiguatingNeighbors,
  computePolygonAdjacencyMap,
  computeSpatialNeighborsMap,
  computeSubdivisionCentroid,
  dissolveFeaturesByItemName,
  featuresToSvgPath,
  filterLakesIntersectingTerritory,
  isLineGeometry,
  partitionByNaturalGroup,
  partitionIntoRegionalClusters,
  punchIslandHolesInLakes,
} from '../utils/geometry';
import {
  FLAG_FILTER_DEFINITIONS,
  REAL_WORLD_SCENES_LIST,
  getConflictingFilter,
} from '../utils/flagEffects';
import { getQuizFlagIconUrl } from '../utils/flagIcons';
import { resolveAssetUrl } from '../utils/assetUrl';
import { FlagVisualRenderer } from './FlagVisualRenderer';
import { MistakeReviewMapCard } from './MistakeReviewMapCard';
import {
  applyPhoneticNumberMapping,
  computeTypoDiffSegments,
  DEFAULT_PHONETIC_CONSONANTS,
  DEFAULT_PHONETIC_VOWELS,
  loadPhoneticNumberConfig,
  savePhoneticNumberConfig,
  type PhoneticNumberConfig,
} from '../utils/phoneticNumbers';
import { PhoneticPracticeModal } from './PhoneticPracticeModal';
import { SpecialCitiesCanvas } from './SpecialCitiesCanvas';
import {
  buildParentAbbrevMap,
  loadCustomParentAbbrevs,
  saveCustomParentAbbrevs,
} from '../utils/parentAbbrevs';

const NATIVE_SCRIPT_RANDOM_FONTS: Array<{ name: string; family: string; italic?: boolean }> = [
  { name: 'Clean Sans', family: 'ui-sans-serif, system-ui, sans-serif' },
  { name: 'Oswald', family: '"Oswald", "Kanit", "Noto Sans Georgian", sans-serif' },
  { name: 'Rubik', family: '"Rubik", "Prompt", "Noto Sans Georgian", sans-serif' },
  { name: 'Merriweather', family: '"Merriweather", "Noto Serif Thai", "Noto Serif Georgian", serif' },
  { name: 'Merriweather Italic', family: '"Merriweather", "Noto Serif Thai", "Noto Serif Georgian", serif', italic: true },
  { name: 'Playfair', family: '"Playfair Display", "Noto Serif Thai", "Noto Serif Georgian", serif' },
  { name: 'Sarabun', family: '"Sarabun", "Cormorant Garamond", serif' },
  { name: 'Handwritten', family: '"Caveat", "Itim", cursive' },
];

function generateRandomPreviewNumbers(): [string, string, string] {
  const gen = () => String(Math.floor(100 + Math.random() * 900));
  return [gen(), gen(), gen()];
}

const TERM_KEY_PREFIX = '__TERM__:';

function splitGroupedItemTerms(itemName: string): string[] {
  const trimmed = itemName.trim();
  if (!trimmed) return [];
  if (trimmed.includes('/')) {
    const parts = trimmed
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 1) return parts;
  }
  if (/^\d+(\s+\d+)+$/.test(trimmed)) {
    return trimmed.split(/\s+/).filter(Boolean);
  }
  return [trimmed];
}

function makeTermKey(term: string, parentKeys: string[]): string {
  return `${TERM_KEY_PREFIX}${term}::${parentKeys.join('|||')}`;
}

function parseTermKey(
  key: string
): { term: string; parentKey: string; parentKeys: string[] } | null {
  if (!key.startsWith(TERM_KEY_PREFIX)) return null;
  const rest = key.slice(TERM_KEY_PREFIX.length);
  const sepIdx = rest.indexOf('::');
  if (sepIdx === -1) return null;
  const parentKeys = rest
    .slice(sepIdx + 2)
    .split('|||')
    .filter(Boolean);
  return {
    term: rest.slice(0, sepIdx),
    parentKey: parentKeys[0] || '',
    parentKeys,
  };
}
import { MegaProgressPanel } from './MegaProgressPanel';

interface QuizPlayerProps {
  quiz: QuizConfig;
  allQuizzes?: QuizConfig[];
  practiceSubset?: string[] | null;
  initialSettingsOverride?: Partial<QuizPlaySettings>;
  isUntrackedDrill?: boolean;
  isMistakeReview?: boolean;
  isChunkedSession?: boolean;
  nextQueueButtonLabel?: string;
  verifiedIds?: string[];
  isOwnerMode?: boolean;
  onToggleVerified?: (id: string) => void;
  globalMegaDefaultOverrides?: Record<string, string>;
  onSaveGlobalMegaDefaultOverrides?: (
    megaQuizId: string,
    overrides: Record<string, string>
  ) => void;
  onComplete: (attempt: QuizAttempt) => void;
  onExit: () => void;
  onNextInRevisionQueue?: () => void;
}

function PinpointMapClickListener({
  enabled,
  onPinpointClick,
}: {
  enabled: boolean;
  onPinpointClick: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click: (e) => {
      if (!enabled) return;
      onPinpointClick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

interface RegionStatus {
  name: string;
  state: 'pending' | 'correct' | 'missed';
  attempts: number;
}

interface MegaItemMeta {
  key: string;
  displayName: string;
  widerRegion: string;
  slotKey: string;
}

let cachedLakes: GeoJSON.FeatureCollection | null = null;
let cachedWorldCountries: GeoJSON.FeatureCollection | null = null;
let cachedWorldRoads: GeoJSON.FeatureCollection | null = null;
let cachedArgRoads: GeoJSON.FeatureCollection | null = null;
const globalGeoJsonCache = new Map<string, GeoJSON.FeatureCollection>();
const globalInflightGeoJson = new Map<string, Promise<GeoJSON.FeatureCollection | null>>();

async function fetchGeoJsonCached(url: string): Promise<GeoJSON.FeatureCollection | null> {
  const existing = globalGeoJsonCache.get(url);
  if (existing) return existing;
  const inflight = globalInflightGeoJson.get(url);
  if (inflight) return inflight;

  const promise = (async () => {
    try {
      const res = await fetch(resolveAssetUrl(url), {
        headers: { Accept: 'application/geo+json, application/json, text/plain, */*' },
      });
      if (!res.ok) return null;
      const json = await res.json();
      if (json && Array.isArray(json.features)) {
        globalGeoJsonCache.set(url, json);
        return json as GeoJSON.FeatureCollection;
      }
      return null;
    } catch {
      return null;
    } finally {
      globalInflightGeoJson.delete(url);
    }
  })();

  globalInflightGeoJson.set(url, promise);
  return promise;
}

const SURROUNDED_MISSING_DOT_ICON = L.divIcon({
  className: '',
  html: '<div style="width:12px;height:12px;border-radius:9999px;background:#f43f5e;border:2px solid #ffe4e6;box-shadow:0 0 6px rgba(244,63,94,0.85);"></div>',
  iconSize: [12, 12],
  iconAnchor: [6, 6],
});

const SMALL_TARGET_DOT_ICON = L.divIcon({
  className: '',
  html: '<div style="width:15px;height:15px;border-radius:9999px;background:#facc15;border:2.5px solid #ffffff;box-shadow:0 0 8px rgba(250,204,21,0.9);pointer-events:none;"></div>',
  iconSize: [15, 15],
  iconAnchor: [7.5, 7.5],
});

const FLASH_SMALL_DOT_ICON = L.divIcon({
  className: '',
  html: '<div style="width:12px;height:12px;border-radius:9999px;background:#f59e0b;border:2px solid #ffffff;box-shadow:0 0 6px rgba(245,158,11,0.9);pointer-events:none;"></div>',
  iconSize: [12, 12],
  iconAnchor: [6, 6],
});

const FLASH_ANCHOR_ICON = L.divIcon({
  className: '',
  html: '<div style="width:2px;height:2px;opacity:0;pointer-events:none;"></div>',
  iconSize: [2, 2],
  iconAnchor: [1, 1],
});

const MISSING_EXCLAMATION_ICON = L.divIcon({
  className: '',
  html: '<div style="width:18px;height:18px;border-radius:9999px;background:#f43f5e;border:2px solid #ffffff;color:#ffffff;font-weight:900;font-size:12px;line-height:14px;text-align:center;box-shadow:0 0 10px rgba(244,63,94,0.95);pointer-events:none;">!</div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

const LEARN_CLUSTER_PALETTE = [
  '#3b82f6', // Vivid Blue
  '#f59e0b', // Vivid Amber/Gold
  '#10b981', // Emerald Green
  '#f43f5e', // Rose/Crimson
  '#8b5cf6', // Vivid Violet
  '#06b6d4', // Bright Cyan
  '#f97316', // Deep Orange
  '#84cc16', // Vivid Lime
  '#ec4899', // Hot Pink
  '#eab308', // Bright Yellow
  '#6366f1', // Indigo
  '#14b8a6', // Teal
];

function getVisibleMapInsets(map: L.Map): {
  topInset: number;
  bottomInset: number;
  leftInset: number;
  rightInset: number;
} {
  const container = map.getContainer();
  if (!container) return { topInset: 0, bottomInset: 0, leftInset: 0, rightInset: 0 };
  const rect = container.getBoundingClientRect();
  const vv = window.visualViewport;
  const visTop = vv ? vv.offsetTop : 0;
  const visBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
  const visLeft = vv ? vv.offsetLeft : 0;
  const visRight = vv ? vv.offsetLeft + vv.width : window.innerWidth;

  return {
    topInset: Math.max(0, Math.min(rect.height * 0.45, visTop - rect.top)),
    bottomInset: Math.max(0, Math.min(rect.height * 0.75, rect.bottom - visBottom)),
    leftInset: Math.max(0, Math.min(rect.width * 0.4, visLeft - rect.left)),
    rightInset: Math.max(0, Math.min(rect.width * 0.4, rect.right - visRight)),
  };
}

function getKeyboardAdjustedCenter(
  map: L.Map,
  target: L.LatLngExpression,
  zoom: number
): L.LatLng {
  const { topInset, bottomInset, leftInset, rightInset } = getVisibleMapInsets(map);
  if (topInset < 2 && bottomInset < 2 && leftInset < 2 && rightInset < 2) {
    return L.latLng(target);
  }
  const targetPt = map.project(target, zoom);
  return map.unproject(
    L.point(
      targetPt.x + (rightInset - leftInset) / 2,
      targetPt.y + (bottomInset - topInset) / 2
    ),
    zoom
  );
}

function MapBoundsController({
  geoJsonData,
  cityPoints,
  targetFeature,
  targetLatLng,
  autoCameraMode,
  fitTrigger,
  onZoomChange,
  onViewportChange,
}: {
  geoJsonData: GeoJSON.FeatureCollection | null;
  cityPoints?: Array<{ lat: number; lng: number }>;
  targetFeature: GeoJSON.Feature | null;
  targetLatLng: [number, number] | null;
  autoCameraMode: 'off' | 'center' | 'zoom';
  fitTrigger: number;
  onZoomChange?: (z: number) => void;
  onViewportChange?: (
    bounds: { south: number; north: number; west: number; east: number },
    zoom: number
  ) => void;
}) {
  const map = useMap();
  const [viewportTick, setViewportTick] = useState(0);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    let timer: number | null = null;
    const onViewportChange = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setViewportTick((t) => t + 1);
      }, 140);
    };
    vv.addEventListener('resize', onViewportChange);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      vv.removeEventListener('resize', onViewportChange);
    };
  }, []);

  useEffect(() => {
    const reportViewport = () => {
      const z = map.getZoom();
      onZoomChange?.(z);
      const b = map.getBounds();
      if (b.isValid()) {
        onViewportChange?.(
          {
            south: b.getSouth(),
            north: b.getNorth(),
            west: b.getWest(),
            east: b.getEast(),
          },
          z
        );
      }
    };
    reportViewport();
    map.on('zoomend', reportViewport);
    map.on('moveend', reportViewport);
    return () => {
      map.off('zoomend', reportViewport);
      map.off('moveend', reportViewport);
    };
  }, [map, onZoomChange, onViewportChange]);

  useEffect(() => {
    try {
      const { topInset, bottomInset, leftInset, rightInset } = getVisibleMapInsets(map);
      if (geoJsonData && geoJsonData.features.length > 0) {
        const layer = L.geoJSON(geoJsonData);
        const bounds = layer.getBounds();
        if (bounds.isValid()) {
          map.setMinZoom(1);
          map.fitBounds(bounds, {
            paddingTopLeft: [24 + leftInset, 24 + topInset],
            paddingBottomRight: [24 + rightInset, 24 + bottomInset],
            maxZoom: 12,
          });
          const fittedZoom = map.getBoundsZoom(bounds, false, L.point(24, 24));
          map.setMinZoom(Math.max(1, Math.min(fittedZoom, map.getZoom()) - 1));
          onZoomChange?.(map.getZoom());
          return;
        }
      }
      if (cityPoints && cityPoints.length > 0) {
        const bounds = L.latLngBounds(
          cityPoints.map((c) => [c.lat, c.lng] as [number, number])
        );
        if (bounds.isValid()) {
          map.setMinZoom(1);
          map.fitBounds(bounds, {
            paddingTopLeft: [40 + leftInset, 40 + topInset],
            paddingBottomRight: [40 + rightInset, 40 + bottomInset],
            maxZoom: 10,
          });
          const fittedZoom = map.getBoundsZoom(bounds, false, L.point(40, 40));
          map.setMinZoom(Math.max(1, Math.min(fittedZoom, map.getZoom()) - 1));
          onZoomChange?.(map.getZoom());
        }
      }
    } catch (e) {
      console.warn('Could not fit bounds:', e);
    }
  }, [geoJsonData, cityPoints, fitTrigger, map, onZoomChange]);

  useEffect(() => {
    if (autoCameraMode === 'off') return;
    try {
      if (autoCameraMode === 'center') {
        const zoom = map.getZoom();
        if (targetLatLng) {
          map.panTo(getKeyboardAdjustedCenter(map, targetLatLng, zoom), {
            animate: true,
            duration: 0.35,
          });
        } else if (targetFeature) {
          const layer = L.geoJSON(targetFeature);
          const bounds = layer.getBounds();
          if (bounds.isValid()) {
            map.panTo(getKeyboardAdjustedCenter(map, bounds.getCenter(), zoom), {
              animate: true,
              duration: 0.35,
            });
          }
        }
        return;
      }

      const { topInset, bottomInset, leftInset, rightInset } = getVisibleMapInsets(map);
      if (targetFeature) {
        const layer = L.geoJSON(targetFeature);
        const bounds = layer.getBounds();
        if (bounds.isValid()) {
          const pad = bottomInset > 40 ? 40 : 90;
          map.flyToBounds(bounds, {
            paddingTopLeft: [pad + leftInset, pad + topInset],
            paddingBottomRight: [pad + rightInset, pad + bottomInset],
            maxZoom: 9,
            duration: 0.4,
          });
        }
      } else if (targetLatLng) {
        const targetZoom = Math.max(map.getZoom(), 6);
        map.flyTo(getKeyboardAdjustedCenter(map, targetLatLng, targetZoom), targetZoom, {
          duration: 0.4,
        });
      }
    } catch {
      // ignore
    }
  }, [targetFeature, targetLatLng, autoCameraMode, viewportTick, map]);

  return null;
}

const TYPE_GEOMETRY_MODES_INFO: Array<{
  id: MapDisplayStyle;
  label: string;
  shortDesc: string;
}> = [
  {
    id: 'all-outlines',
    label: 'ALL_OUTLINES',
    shortDesc:
      'Map outlines mode; shows all subdivision borders by default, or use the top toggle to isolate only the current target outline.',
  },
  {
    id: 'centroid-dot',
    label: 'CENTROID_DOT',
    shortDesc:
      'Country/continent border with geometric center dots; shows all centroids by default, or use the top toggle to isolate only the target centroid.',
  },
  {
    id: 'isolated-shape',
    label: 'SHAPE_ONLY',
    shortDesc: 'No map context; displays an isolated high-definition SVG of the target shape.',
  },
  {
    id: 'unit-vectors',
    label: 'UNIT_VECTORS',
    shortDesc: 'No shape drawn; shows unit vectors from center to the N closest items.',
  },
  {
    id: 'neighbor-deduction',
    label: 'BORDERING_DIVISIONS',
    shortDesc: 'Deduce the region from a list of its bordering subdivisions (minimal or all).',
  },
];

const CLICK_GEOMETRY_MODES_INFO: Array<{
  id: MapDisplayStyle;
  label: string;
  shortDesc: string;
}> = [
  {
    id: 'all-outlines',
    label: 'STANDARD OUTLINES',
    shortDesc: 'All outlines are visible; click the named target.',
  },
  {
    id: 'minefield-no-outlines',
    label: 'NO-OUTLINES MINEFIELD',
    shortDesc: 'Only the outer border is shown; internal outlines stay hidden until found.',
  },
  {
    id: 'gmaps-pinpoint',
    label: 'GOOGLE MAP PINPOINT',
    shortDesc: 'Standard Google Map with no outlines — click inside for 100%, or score by km to boundary.',
  },
];

const LIST_ALL_DISPLAY_MODES_INFO: Array<{
  id: ListAllDisplayStyle;
  label: string;
  shortDesc: string;
}> = [
  {
    id: 'map-outlines',
    label: 'STANDARD_MAP_OUTLINES',
    shortDesc: 'Full map with all borders visible; regions fill in on the map as you name them.',
  },
  {
    id: 'map-reveal-borders',
    label: 'BORDERLESS_REVEAL_MAP',
    shortDesc:
      'No internal subdivision borders are shown until you name a region, at which point that region appears on the map.',
  },
  {
    id: 'no-map-list',
    label: 'NO_MAP_TEXT_LIST',
    shortDesc:
      'No map is shown; list items into a blank on-screen list (Named Order, Alphabetical Hints, or Blind Submit).',
  },
];

const LIST_ALL_ORDER_MODES_INFO: Array<{
  id: ListAllOrderMode;
  label: string;
  shortDesc: string;
}> = [
  {
    id: 'named-order',
    label: 'NAMED_ORDER (DEFAULT)',
    shortDesc: 'Items are placed into the list in the exact chronological order you name them.',
  },
  {
    id: 'alphabetical',
    label: 'ALPHABETICAL_SLOTS (EASIER)',
    shortDesc:
      'Items are placed in alphabetical order (A–Z), so blank slots between named items give alphabetical hints.',
  },
  {
    id: 'blind',
    label: 'BLIND_SUBMIT (HARDEST)',
    shortDesc:
      'No list of named items and no progress counter are shown. Does not auto-end — press SUBMIT when you think you have everything.',
  },
];

const FLAG_DISPLAY_MODES_INFO: Array<{
  id: FlagDisplayMode;
  label: string;
  shortDesc: string;
}> = [
  {
    id: 'standard',
    label: 'STANDARD',
    shortDesc: 'Unaltered flag or plate image.',
  },
  {
    id: 'filtered',
    label: 'FILTERED',
    shortDesc: 'Stackable filters including Hanging Flag, Street View Blur, Pixelate, B&W, Swirl, etc.',
  },
  {
    id: 'pie-chart',
    label: 'COLOUR PIE CHART',
    shortDesc: 'Percentage colour breakdown of the flag.',
  },
];

function generatePlausibleDecoys(realNames: string[], count: number): string[] {
  if (count <= 0 || realNames.length < 3) return [];
  const realLower = new Set(realNames.map((n) => n.toLowerCase()));
  const decoys: string[] = [];
  const used = new Set<string>();

  // Extract plausible prefix/suffix fragments from the quiz's own names so decoys match local language/phonetics
  const prefixes: string[] = [];
  const suffixes: string[] = [];
  for (const name of realNames) {
    const clean = name.trim();
    if (clean.length >= 6) {
      const mid = Math.floor(clean.length / 2);
      prefixes.push(clean.slice(0, mid));
      suffixes.push(clean.slice(mid).toLowerCase());
    }
  }

  let attempts = 0;
  while (decoys.length < count && attempts < count * 40 && prefixes.length > 0 && suffixes.length > 0) {
    attempts++;
    const p = prefixes[Math.floor(Math.random() * prefixes.length)];
    const s = suffixes[Math.floor(Math.random() * suffixes.length)];
    const candidate = `${p}${s}`.replace(/\s{2,}/g, ' ').trim();
    const low = candidate.toLowerCase();
    if (candidate.length >= 4 && !realLower.has(low) && !used.has(low)) {
      used.add(low);
      decoys.push(`__DECOY__:${candidate}`);
    }
  }
  return decoys;
}

const MEGA_DISAMBIGUATION_MODES_INFO: Array<{
  id: MegaDisambiguationMode;
  label: string;
  shortDesc: string;
}> = [
  {
    id: 'prompt-wider-region',
    label: 'PROMPT_WIDER_REGION (DEFAULT)',
    shortDesc:
      'If a typed name exists in multiple regions, it does NOT tick off all of them; it prompts for "Name, Wider Region" (e.g. "Washington, Oregon").',
  },
  {
    id: 'click-active-region',
    label: 'CLICK_ACTIVE_REGION_FOCUS',
    shortDesc:
      'Click one country / state / LGA on the map at a time to lock focus to that region. Only names in the selected region are accepted.',
  },
];

export const QuizPlayer: React.FC<QuizPlayerProps> = ({
  quiz,
  allQuizzes = [],
  practiceSubset = null,
  initialSettingsOverride,
  isUntrackedDrill = false,
  isMistakeReview = false,
  isChunkedSession = false,
  nextQueueButtonLabel,
  verifiedIds = [],
  isOwnerMode = false,
  onToggleVerified,
  globalMegaDefaultOverrides = {},
  onSaveGlobalMegaDefaultOverrides,
  onComplete,
  onExit,
  onNextInRevisionQueue,
}) => {
  const format = quiz.format || 'map-polygon';
  const isFlagQuiz = format === 'flag';
  const isSpecialCitiesQuiz = format === 'special-country-cities';
  const isMegaQuiz = Boolean(quiz.isMegaQuiz || quiz.category === 'mega');
  const isQuizVerified = Boolean(quiz.verified || verifiedIds.includes(quiz.id));

  const [trackedPreset, setTrackedPreset] = useState<QuizPlaySettings>(() => {
    const base = getTrackedPresetForQuiz(quiz.id);
    return isMegaQuiz ? { ...base, mode: 'list-all' } : base;
  });
  const [settings, setSettings] = useState<QuizPlaySettings>(() => {
    const base = getTrackedPresetForQuiz(quiz.id);
    const merged = isMegaQuiz ? { ...base, mode: 'list-all' as const } : base;
    return initialSettingsOverride ? { ...merged, ...initialSettingsOverride } : merged;
  });

  const [hasStarted, setHasStarted] = useState<boolean>(false);
  const [showOptionsPanel, setShowOptionsPanel] = useState<boolean>(false);
  const [isInternalDrillMissed, setIsInternalDrillMissed] = useState<boolean>(false);
  const [showItemsList, setShowItemsList] = useState<boolean>(false);
  const [showMegaSlotEditor, setShowMegaSlotEditor] = useState<boolean>(false);
  const [showMegaProgressPanel, setShowMegaProgressPanel] = useState<boolean>(false);
  const [slotSearchQuery, setSlotSearchQuery] = useState<string>('');

  // Mega Quiz Slot Overrides (merged: global defaults -> user personal overrides)
  const [slotOverrides, setSlotOverrides] = useState<Record<string, string>>(() => ({
    ...globalMegaDefaultOverrides,
    ...loadUserMegaSlotOverrides(quiz.id),
  }));

  useEffect(() => {
    setSlotOverrides({
      ...globalMegaDefaultOverrides,
      ...loadUserMegaSlotOverrides(quiz.id),
    });
  }, [quiz.id, globalMegaDefaultOverrides]);

  const [geoJsonData, setGeoJsonData] = useState<GeoJSON.FeatureCollection | null>(null);
  const [voronoiGeoJsonData, setVoronoiGeoJsonData] = useState<GeoJSON.FeatureCollection | null>(null);
  const [smoothVoronoiGeoJsonData, setSmoothVoronoiGeoJsonData] = useState<GeoJSON.FeatureCollection | null>(null);
  const [lastClickedRegionName, setLastClickedRegionName] = useState<string | null>(null);
  const [flashMissingActive, setFlashMissingActive] = useState<boolean>(false);
  const flashMissingTimerRef = useRef<number | null>(null);
  const subdivisionsGeoJsonRef = useRef<L.GeoJSON | null>(null);
  const [backgroundGeoJson, setBackgroundGeoJson] = useState<GeoJSON.FeatureCollection | null>(
    null
  );
  const [megaItemMetaMap, setMegaItemMetaMap] = useState<Record<string, MegaItemMeta>>({});
  const [specialCitiesItems, setSpecialCitiesItems] = useState<SpecialCountryCitiesItem[]>([]);
  const [specialRevealState, setSpecialRevealState] = useState<{
    outcome: 'correct' | 'missed';
    typedText: string;
  } | null>(null);

  const [waterLakes, setWaterLakes] = useState<GeoJSON.FeatureCollection | null>(cachedLakes);
  const [worldRoads, setWorldRoads] = useState<GeoJSON.FeatureCollection | null>(cachedWorldRoads);
  const [argRoads, setArgRoads] = useState<GeoJSON.FeatureCollection | null>(cachedArgRoads);
  const [roadOverlayLevel, setRoadOverlayLevel] = useState<0 | 1 | 2 | 3>(0);
  const [phoneticConfig, setPhoneticConfig] = useState<PhoneticNumberConfig>(() =>
    loadPhoneticNumberConfig()
  );
  const [showPhoneticEditor, setShowPhoneticEditor] = useState<boolean>(false);
  const [showPhoneticPractice, setShowPhoneticPractice] = useState<boolean>(false);
  const [customParentAbbrevs, setCustomParentAbbrevs] = useState<Record<string, string>>(() =>
    loadCustomParentAbbrevs()
  );
  const [showParentAbbrevEditor, setShowParentAbbrevEditor] = useState<boolean>(false);
  const [clickedMultiTermParents, setClickedMultiTermParents] = useState<string[]>([]);
  const [phoneticPreviewNums, setPhoneticPreviewNums] = useState<[string, string, string]>(() =>
    generateRandomPreviewNumbers()
  );
  const [seatBoundariesGeoJson, setSeatBoundariesGeoJson] =
    useState<GeoJSON.FeatureCollection | null>(null);
  const [mapViewportBounds, setMapViewportBounds] = useState<{
    south: number;
    north: number;
    west: number;
    east: number;
  } | null>(null);
  const [isSelectingLearnRegions, setIsSelectingLearnRegions] = useState<boolean>(false);
  const [lastSkipTypedTarget, setLastSkipTypedTarget] = useState<string | null>(null);
  const [worldCountries, setWorldCountries] = useState<GeoJSON.FeatureCollection | null>(
    cachedWorldCountries
  );
  const [showHydroOverlay, setShowHydroOverlay] = useState(false);
  const [mapZoom, setMapZoom] = useState<number>(quiz.defaultZoom || 4);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [queue, setQueue] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [regionStatuses, setRegionStatuses] = useState<Record<string, RegionStatus>>({});
  const [namedOrderList, setNamedOrderList] = useState<string[]>([]);
  const [namedTimestamps, setNamedTimestamps] = useState<Record<string, number>>({});

  // Mega Quiz Pause & Disambiguation States
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [activeSlotKey, setActiveSlotKey] = useState<string | null>(null);
  const [pendingAmbiguousMatches, setPendingAmbiguousMatches] = useState<string[] | null>(
    null
  );

  // Learn Mode States (Flash Reveal + Multi-Region Selection + Natural Partition Dropdown)
  const [learnFlashReveals, setLearnFlashReveals] = useState<Record<string, number>>({});
  const [activeLearnClusterIndices, setActiveLearnClusterIndices] = useState<number[]>([]);
  const [learnPartitionMethod, setLearnPartitionMethod] = useState<
    'equal-count' | 'natural' | 'province' | 'code1' | 'code2'
  >('equal-count');
  const [learnSubPracticeMode, setLearnSubPracticeMode] = useState<
    'flash' | 'type-highlighted' | 'click-named' | 'list-all'
  >('flash');
  const [quizBaseTileLayer, setQuizBaseTileLayer] = useState<'none' | 'roadmap' | 'hybrid'>(
    initialSettingsOverride?.mapDisplayStyle === 'gmaps-pinpoint' ? 'roadmap' : 'none'
  );
  const [pinpointScores, setPinpointScores] = useState<number[]>([]);
  const [lastPinpointResult, setLastPinpointResult] = useState<{
    lat: number;
    lng: number;
    targetName: string;
    targetParentKeys: string[];
    distKm: number;
    score: number;
    isRevealed?: boolean;
  } | null>(null);

  const [inputValue, setInputValue] = useState('');
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'correct' | 'missed' | 'skipped';
    text: string;
  } | null>(null);

  const [lastWrongSubmission, setLastWrongSubmission] = useState<{
    targetName: string;
    typedText: string;
    targetFlagItem?: FlagQuizItem | null;
    guessedFlagItem?: FlagQuizItem | null;
    sceneSeed?: string;
  } | null>(null);
  const [lastGeoMistake, setLastGeoMistake] = useState<{
    mode: 'neighbor-deduction' | 'unit-vectors';
    targetName: string;
    guessedName: string | null;
    contextNames: string[];
  } | null>(null);
  const [learnFlagShuffleSeed, setLearnFlagShuffleSeed] = useState<number>(0);

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [autoCameraMode, setAutoCameraMode] = useState<'off' | 'center' | 'zoom'>('off');
  const [fitTrigger, setFitTrigger] = useState(0);
  const [sessionSeed, setSessionSeed] = useState<number>(() => Date.now());

  const inputRef = useRef<HTMLInputElement>(null);
  const startTimeRef = useRef<number>(Date.now());
  const accumulatedElapsedRef = useRef<number>(0);
  const prevLoadedMegaQuizIdRef = useRef<string | null>(null);
  const prevSlotOverridesRef = useRef<Record<string, string>>({});
  const quizFlagIcon = useMemo(() => getQuizFlagIconUrl(quiz), [quiz]);

  useEffect(() => {
    const basePreset = getTrackedPresetForQuiz(quiz.id);
    const preset = isMegaQuiz ? { ...basePreset, mode: 'list-all' as const } : basePreset;
    const merged = initialSettingsOverride ? { ...preset, ...initialSettingsOverride } : preset;
    setTrackedPreset(preset);
    setSettings(merged);
    if (merged.mapDisplayStyle === 'gmaps-pinpoint') {
      setQuizBaseTileLayer('roadmap');
    }
    setPinpointScores([]);
    setLastPinpointResult(null);
    setHasStarted(Boolean(initialSettingsOverride));
    setShowOptionsPanel(false);
    setShowItemsList(false);
    setShowMegaSlotEditor(false);
    setShowMegaProgressPanel(false);
    setSpecialRevealState(null);
    setIsPaused(false);
    setActiveSlotKey(null);
    setPendingAmbiguousMatches(null);
    setActiveLearnClusterIndices([]);
    setLearnPartitionMethod('equal-count');
    setLearnSubPracticeMode('flash');
  }, [quiz.id, isMegaQuiz, initialSettingsOverride]);

  // Load major lakes & reservoirs + world country outlines
  useEffect(() => {
    if (isFlagQuiz) return;
    if (!cachedLakes) {
      fetch(resolveAssetUrl('/data/world-lakes.geojson'))
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d) {
            cachedLakes = d;
            setWaterLakes(d);
          }
        })
        .catch(() => {});
    }
    if (!cachedWorldCountries) {
      fetch(resolveAssetUrl('/data/world-countries.geojson'))
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d) {
            cachedWorldCountries = d;
            setWorldCountries(d);
          }
        })
        .catch(() => {});
    }
  }, [isFlagQuiz]);

  // Extract nativeName (Cyrillic, Devanagari, Tamil, Kanji, Arabic, etc.) from GeoJSON features
  const nativeNameByItem = useMemo<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    if (!geoJsonData) return map;
    const prop = quiz.nameProperty || 'name';
    for (const f of geoJsonData.features) {
      const p = f.properties || {};
      const itemName = String(p[prop] || p.name || p.NAME || '').trim();
      const nat = String(p.nativeName || p.name_local || '').trim();
      if (itemName && nat && nat !== itemName) {
        map[itemName] = nat;
      }
    }
    return map;
  }, [geoJsonData, quiz.nameProperty]);

  const hasNativeScripts = useMemo(
    () => Object.keys(nativeNameByItem).length > 0,
    [nativeNameByItem]
  );

  const effectiveAliases = useMemo(() => {
    const map: Record<string, string[]> = { ...(quiz.aliases || {}) };
    // Automatically add native script spellings as accepted typed answers
    for (const [eng, nat] of Object.entries(nativeNameByItem)) {
      map[eng] = [...(map[eng] || []), nat];
    }
    if (quiz.cityItems) {
      for (const c of quiz.cityItems) {
        if (c.aliases && c.aliases.length > 0) {
          map[c.name] = [...(map[c.name] || []), ...c.aliases];
        }
      }
    }
    if (quiz.flagItems) {
      for (const f of quiz.flagItems) {
        if (f.aliases && f.aliases.length > 0) {
          map[f.name] = [...(map[f.name] || []), ...f.aliases];
        }
      }
    }
    if (specialCitiesItems.length > 0) {
      for (const item of specialCitiesItems) {
        if (item.aliases && item.aliases.length > 0) {
          map[item.countryName] = [...(map[item.countryName] || []), ...item.aliases];
        }
      }
    }
    if (phoneticConfig.mode !== 'off' && geoJsonData) {
      const prop = quiz.nameProperty || 'name';
      for (const f of geoJsonData.features) {
        const nm = String(f.properties?.[prop] || f.properties?.name || '').trim();
        if (nm && /\d/.test(nm)) {
          const phon = applyPhoneticNumberMapping(nm, phoneticConfig);
          if (phon && phon !== nm) {
            map[nm] = [...(map[nm] || []), phon];
          }
        }
      }
    }
    return map;
  }, [quiz, specialCitiesItems, nativeNameByItem, phoneticConfig, geoJsonData]);

  // Load quiz data (including synthesized Mega Quizzes with incremental slot updates)
  useEffect(() => {
    let cancelled = false;
    async function loadQuizResources() {
      const megaLoadSignature = `${quiz.id}-${quiz.isDiscontinuous ? settings.discontinuousDisplayMode || 'polygons' : 'std'}-${quiz.isDiscontinuous ? settings.voronoiStyle || 'smooth' : 'std'}-${quiz.isDiscontinuous ? settings.voronoiConformBorders !== false : 'std'}`;
      const isIncrementalSlotChange =
        isMegaQuiz &&
        prevLoadedMegaQuizIdRef.current === megaLoadSignature &&
        geoJsonData !== null &&
        quiz.megaSynthesisSlots &&
        quiz.megaSynthesisSlots.length > 0;

      if (!isIncrementalSlotChange) {
        setLoading(true);
      }
      setError(null);

      try {
        if (isMegaQuiz && quiz.megaSynthesisSlots && quiz.megaSynthesisSlots.length > 0) {
          const quizLookup = new Map<string, QuizConfig>();
          for (const q of allQuizzes) quizLookup.set(q.id, q);

          // Fast path: only 1 or a few slots changed in the same Mega Quiz
          if (isIncrementalSlotChange && geoJsonData) {
            const changedSlots = quiz.megaSynthesisSlots.filter((slot) => {
              const prevChoice =
                prevSlotOverridesRef.current[slot.slotKey] || slot.defaultQuizId;
              const nextChoice = slotOverrides[slot.slotKey] || slot.defaultQuizId;
              return prevChoice !== nextChoice;
            });

            if (changedSlots.length === 0) {
              prevSlotOverridesRef.current = { ...slotOverrides };
              return;
            }

            const changedSlotKeySet = new Set(changedSlots.map((s) => s.slotKey));
            const newSlotFeatures: GeoJSON.Feature[] = [];
            const nextMetaMap: Record<string, MegaItemMeta> = {};

            for (const [k, meta] of Object.entries(megaItemMetaMap)) {
              if (!changedSlotKeySet.has(meta.slotKey)) {
                nextMetaMap[k] = meta;
              }
            }

            await Promise.all(
              changedSlots.map(async (slot) => {
                const chosenQuizId = slotOverrides[slot.slotKey] || slot.defaultQuizId;
                const subQuiz = quizLookup.get(chosenQuizId);
                if (!subQuiz || !subQuiz.geoJsonUrl) return;
                const fc = await fetchGeoJsonCached(subQuiz.geoJsonUrl);
                if (!fc) return;

                let subFeatures = fc.features;
                if (subQuiz.filterProperty && subQuiz.filterValue) {
                  const prop = subQuiz.filterProperty;
                  const val = subQuiz.filterValue.trim().toLowerCase();
                  subFeatures = subFeatures.filter(
                    (f) => String(f.properties?.[prop] || '').trim().toLowerCase() === val
                  );
                }

                const nameProp = subQuiz.nameProperty || 'name';
                for (const f of subFeatures) {
                  const rawName = String(f.properties?.[nameProp] || '').trim();
                  if (!rawName) continue;
                  const compositeKey = `${slot.slotKey}::${rawName}`;
                  nextMetaMap[compositeKey] = {
                    key: compositeKey,
                    displayName: rawName,
                    widerRegion: slot.slotLabel,
                    slotKey: slot.slotKey,
                  };
                  newSlotFeatures.push({
                    ...f,
                    properties: {
                      ...(f.properties || {}),
                      name: compositeKey,
                      displayName: rawName,
                      widerRegion: slot.slotLabel,
                      slotKey: slot.slotKey,
                    },
                  });
                }
              })
            );

            if (!cancelled) {
              prevSlotOverridesRef.current = { ...slotOverrides };
              const keptFeatures = geoJsonData.features.filter(
                (f) => !changedSlotKeySet.has(String(f.properties?.slotKey || ''))
              );
              const updatedCollection: GeoJSON.FeatureCollection = {
                type: 'FeatureCollection',
                features: [...keptFeatures, ...newSlotFeatures],
              };
              setMegaItemMetaMap(nextMetaMap);
              setGeoJsonData(updatedCollection);

              const allKeys = Object.keys(nextMetaMap);
              const nextStatuses: Record<string, RegionStatus> = {};
              for (const k of allKeys) {
                nextStatuses[k] = regionStatuses[k] || {
                  name: k,
                  state: 'pending',
                  attempts: 0,
                };
              }
              setRegionStatuses(nextStatuses);
              setQueue(allKeys.filter((k) => nextStatuses[k]?.state === 'pending'));
              setNamedOrderList((prev) => prev.filter((k) => Boolean(nextMetaMap[k])));
            }
            return;
          }

          // Full Mega Quiz synthesis (uses module-level globalGeoJsonCache)
          // Automatically detects & deduplicates overlapping regions across constituent slots (e.g. Crimea/Sevastopol shared by Russia & Ukraine)
          const combinedFeatures: GeoJSON.Feature[] = [];
          const metaMap: Record<string, MegaItemMeta> = {};
          const acceptedSpatialIndex: Array<{
            slotKey: string;
            minLon: number;
            maxLon: number;
            minLat: number;
            maxLat: number;
            area: number;
          }> = [];

          const isSpatialDuplicateFromOtherSlot = (
            slotKey: string,
            feat: GeoJSON.Feature
          ): boolean => {
            const b = computeFeaturesBBox([feat]);
            const area = Math.max(1e-8, (b.maxLon - b.minLon) * (b.maxLat - b.minLat));
            for (const prev of acceptedSpatialIndex) {
              if (prev.slotKey === slotKey) continue;
              const ixMin = Math.max(b.minLon, prev.minLon);
              const ixMax = Math.min(b.maxLon, prev.maxLon);
              if (ixMax <= ixMin) continue;
              const iyMin = Math.max(b.minLat, prev.minLat);
              const iyMax = Math.min(b.maxLat, prev.maxLat);
              if (iyMax <= iyMin) continue;
              const interArea = (ixMax - ixMin) * (iyMax - iyMin);
              const unionArea = area + prev.area - interArea;
              const iou = unionArea > 0 ? interArea / unionArea : 0;
              if (iou > 0.42) return true;
            }
            acceptedSpatialIndex.push({
              slotKey,
              minLon: b.minLon,
              maxLon: b.maxLon,
              minLat: b.minLat,
              maxLat: b.maxLat,
              area,
            });
            return false;
          };

          const uniqueUrls = new Set<string>();
          const useVoronoiForMega =
            Boolean(quiz.isDiscontinuous) &&
            settings.discontinuousDisplayMode === 'voronoi';
          const wantConformBorders = settings.voronoiConformBorders !== false;
          const wantSmoothVoronoi = (settings.voronoiStyle || 'smooth') === 'smooth';

          if (useVoronoiForMega && !wantConformBorders && quiz.voronoiGeoJsonUrl) {
            uniqueUrls.add(quiz.voronoiGeoJsonUrl);
          } else {
            for (const slot of quiz.megaSynthesisSlots) {
              const chosenQuizId = slotOverrides[slot.slotKey] || slot.defaultQuizId;
              const subQuiz = quizLookup.get(chosenQuizId);
              const urlToUse = useVoronoiForMega
                ? (wantSmoothVoronoi
                    ? subQuiz?.smoothVoronoiGeoJsonUrl || subQuiz?.voronoiGeoJsonUrl
                    : subQuiz?.voronoiGeoJsonUrl) || subQuiz?.geoJsonUrl
                : subQuiz?.geoJsonUrl;
              if (urlToUse) uniqueUrls.add(urlToUse);
            }
          }

          const urlArray = Array.from(uniqueUrls);
          const batchSize = 48;
          for (let i = 0; i < urlArray.length; i += batchSize) {
            const batch = urlArray.slice(i, i + batchSize);
            await Promise.all(batch.map((url) => fetchGeoJsonCached(url)));
          }

          if (useVoronoiForMega && !wantConformBorders && quiz.voronoiGeoJsonUrl) {
            const natFc = globalGeoJsonCache.get(quiz.voronoiGeoJsonUrl);
            if (natFc) {
              for (const f of natFc.features) {
                const rawName = String(f.properties?.name || '').trim();
                const prov = String(f.properties?.province || 'Argentina').trim();
                if (!rawName) continue;
                const compositeKey = `${prov}::${rawName}`;
                metaMap[compositeKey] = {
                  key: compositeKey,
                  displayName: rawName,
                  widerRegion: prov,
                  slotKey: prov,
                };
                combinedFeatures.push({
                  ...f,
                  properties: {
                    ...(f.properties || {}),
                    name: compositeKey,
                    displayName: rawName,
                    widerRegion: prov,
                    slotKey: prov,
                  },
                });
              }
            }
          } else {
            for (const slot of quiz.megaSynthesisSlots) {
              const chosenQuizId = slotOverrides[slot.slotKey] || slot.defaultQuizId;
              const subQuiz = quizLookup.get(chosenQuizId);
              const urlToUse = useVoronoiForMega
                ? (wantSmoothVoronoi
                    ? subQuiz?.smoothVoronoiGeoJsonUrl || subQuiz?.voronoiGeoJsonUrl
                    : subQuiz?.voronoiGeoJsonUrl) || subQuiz?.geoJsonUrl
                : subQuiz?.geoJsonUrl;
              if (!subQuiz || !urlToUse) continue;
              const fc = globalGeoJsonCache.get(urlToUse);
              if (!fc) continue;

              let subFeatures = fc.features;
              if (subQuiz.filterProperty && subQuiz.filterValue) {
                const prop = subQuiz.filterProperty;
                const val = subQuiz.filterValue.trim().toLowerCase();
                subFeatures = subFeatures.filter(
                  (f) => String(f.properties?.[prop] || '').trim().toLowerCase() === val
                );
              }

              const nameProp = subQuiz.nameProperty || 'name';
              for (const f of subFeatures) {
                const rawName = String(f.properties?.[nameProp] || '').trim();
                if (!rawName) continue;
                // Skip cross-slot spatial duplicates (e.g. Crimea/Sevastopol shared by Russia & Ukraine)
                if (!quiz.isDiscontinuous && isSpatialDuplicateFromOtherSlot(slot.slotKey, f)) {
                  continue;
                }
                const compositeKey = `${slot.slotKey}::${rawName}`;
                metaMap[compositeKey] = {
                  key: compositeKey,
                  displayName: rawName,
                  widerRegion: slot.slotLabel,
                  slotKey: slot.slotKey,
                };
                combinedFeatures.push({
                  ...f,
                  properties: {
                    ...(f.properties || {}),
                    name: compositeKey,
                    displayName: rawName,
                    widerRegion: slot.slotLabel,
                    slotKey: slot.slotKey,
                  },
                });
              }
            }
          }

          const finalCollection: GeoJSON.FeatureCollection = {
            type: 'FeatureCollection',
            features: combinedFeatures,
          };

          if (!cancelled) {
            prevLoadedMegaQuizIdRef.current = megaLoadSignature;
            prevSlotOverridesRef.current = { ...slotOverrides };
            setMegaItemMetaMap(metaMap);
            setGeoJsonData(finalCollection);
            setBackgroundGeoJson(null);
            const allKeys = Object.keys(metaMap);

            const savedSnap = loadMegaProgressSnapshot(quiz.id);
            if (savedSnap && savedSnap.namedOrderList.length > 0) {
              const snapSet = new Set(savedSnap.namedOrderList);
              const statuses: Record<string, RegionStatus> = {};
              for (const k of allKeys) {
                statuses[k] = {
                  name: k,
                  state: snapSet.has(k) ? 'correct' : 'pending',
                  attempts: 0,
                };
              }
              const remQueue = allKeys.filter((k) => !snapSet.has(k));
              setRegionStatuses(statuses);
              setQueue(remQueue);
              setNamedOrderList(savedSnap.namedOrderList.filter((k) => Boolean(metaMap[k])));
              setNamedTimestamps(savedSnap.namedTimestamps || {});
              accumulatedElapsedRef.current = savedSnap.elapsedSeconds || 0;
              setElapsedSeconds(savedSnap.elapsedSeconds || 0);
              setActiveSlotKey(savedSnap.activeSlotKey || null);
            } else {
              initializeSessionFromNames(allKeys, practiceSubset);
            }
          }
          return;
        }

        prevLoadedMegaQuizIdRef.current = null;

        if (format === 'flag') {
          const names = (quiz.flagItems || []).map((f) => f.name);
          if (!cancelled) {
            setGeoJsonData(null);
            setBackgroundGeoJson(null);
            initializeSessionFromNames(names, practiceSubset);
          }
          return;
        }

        if (format === 'special-country-cities') {
          const url = resolveAssetUrl(
            quiz.specialDataUrl || '/data/special/world-country-top-cities.json'
          );
          const res = await fetch(url);
          if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
          const data: SpecialCountryCitiesItem[] = await res.json();
          const validItems = data.filter((item) => item.cities && item.cities.length >= 3);
          if (!cancelled) {
            setSpecialCitiesItems(validItems);
            setGeoJsonData(null);
            initializeSessionFromNames(
              validItems.map((i) => i.countryName),
              practiceSubset
            );
          }
          return;
        }

        if (format === 'map-point') {
          let bgData: GeoJSON.FeatureCollection | null = null;
          const urlToLoad = quiz.backgroundGeoJsonUrl || quiz.geoJsonUrl;
          if (urlToLoad) {
            bgData = await fetchGeoJsonCached(urlToLoad);
          }
          const names = (quiz.cityItems || []).map((c) => c.name);
          if (!cancelled) {
            setGeoJsonData(bgData);
            setBackgroundGeoJson(null);
            initializeSessionFromNames(names, practiceSubset);
          }
          return;
        }

        let data: GeoJSON.FeatureCollection | null = null;
        if (quiz.customGeoJson) {
          data = quiz.customGeoJson;
        } else if (quiz.isCustom) {
          data = await loadCustomGeoJson(quiz.id);
        } else if (quiz.geoJsonUrl) {
          data = await fetchGeoJsonCached(quiz.geoJsonUrl);
          if (!data) {
            throw new Error(`Failed loading GeoJSON from ${quiz.geoJsonUrl}`);
          }
        }
        if (!data || !Array.isArray(data.features)) {
          throw new Error(
            `Invalid GeoJSON dataset for "${quiz.id}" (url: ${quiz.geoJsonUrl || 'none'})`
          );
        }

        let bgData: GeoJSON.FeatureCollection | null = null;
        if (quiz.backgroundGeoJsonUrl) {
          bgData = await fetchGeoJsonCached(quiz.backgroundGeoJsonUrl);
        }

        let filteredFeatures = data.features;
        if (quiz.filterProperty && quiz.filterValue) {
          filteredFeatures = data.features.filter(
            (f) =>
              String(f.properties?.[quiz.filterProperty!] || '').trim().toLowerCase() ===
              quiz.filterValue!.trim().toLowerCase()
          );
        }

        const finalCollection: GeoJSON.FeatureCollection = {
          type: 'FeatureCollection',
          features: filteredFeatures,
        };

        if (!cancelled) {
          setMegaItemMetaMap({});
          setGeoJsonData(finalCollection);
          setBackgroundGeoJson(bgData);
          const uniqueNames = Array.from(
            new Set(
              finalCollection.features
                .map((f) => getFeatureName(f))
                .filter((name) => name.length > 0)
            )
          );
          initializeSessionFromNames(uniqueNames, practiceSubset);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err.message || 'Failed to load quiz data');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadQuizResources();
    return () => {
      cancelled = true;
    };
  }, [
    quiz.id,
    quiz.filterProperty,
    quiz.filterValue,
    practiceSubset,
    format,
    isMegaQuiz,
    slotOverrides,
    quiz.isDiscontinuous ? settings.discontinuousDisplayMode : undefined,
    quiz.isDiscontinuous ? settings.voronoiStyle : undefined,
    quiz.isDiscontinuous ? settings.voronoiConformBorders : undefined,
  ]);

  const maxAreaCodeDigits = useMemo<1 | 2 | 3 | undefined>(() => {
    if (quiz.maxDigitLevel) return quiz.maxDigitLevel;
    if (quiz.id.includes('area-codes')) {
      return quiz.id.includes('bra-') ? 2 : 3;
    }
    return undefined;
  }, [quiz.maxDigitLevel, quiz.id]);

  const activeDigitLevel = useMemo<1 | 2 | 3 | undefined>(() => {
    if (!maxAreaCodeDigits) return undefined;
    const requested = settings.areaCodeDigitLevel || maxAreaCodeDigits;
    return Math.min(maxAreaCodeDigits, Math.max(1, requested)) as 1 | 2 | 3;
  }, [maxAreaCodeDigits, settings.areaCodeDigitLevel]);

  function getFeatureName(feature: GeoJSON.Feature, digitLevelOverride?: 1 | 2 | 3): string {
    const props = feature.properties || {};
    if (isMegaQuiz && props.name) return String(props.name).trim();
    const dLevel = digitLevelOverride ?? activeDigitLevel;
    if (dLevel === 1 && props.code1) return String(props.code1).trim();
    if (dLevel === 2 && props.code2) return String(props.code2).trim();
    const propKey = quiz.nameProperty || 'name';
    const raw = props[propKey];
    if (!raw) return '';
    const str = String(raw).trim();
    if (dLevel && /^\d+$/.test(str) && str.length > dLevel) {
      return str.slice(0, dLevel);
    }
    return str;
  }

  function handleChangeAreaCodeDigitLevel(nextLevel: 1 | 2 | 3) {
    setSettings((s) => ({ ...s, areaCodeDigitLevel: nextLevel }));
    setActiveLearnClusterIndices([]);
    if (geoJsonData) {
      const uniqueNames = Array.from(
        new Set(
          geoJsonData.features
            .map((f) => getFeatureName(f, nextLevel))
            .filter((name) => name.length > 0)
        )
      );
      initializeSessionFromNames(uniqueNames, null, true);
    }
  }

  const isArgentinaQuiz =
    quiz.countryOrRegion === 'Argentina' ||
    quiz.id.startsWith('arg-') ||
    quiz.id === 'mega-arg-localidades';

  // Lazy-load Argentina official RN/RP highway shields or global major highways GeoJSON when Roads overlay is enabled
  useEffect(() => {
    if (roadOverlayLevel === 0) return;
    let cancelled = false;
    if (isArgentinaQuiz) {
      if (!argRoads) {
        fetchGeoJsonCached('/data/arg-roads.geojson').then((data) => {
          if (!cancelled && data) {
            cachedArgRoads = data;
            setArgRoads(data);
          }
        });
      }
    } else if (!worldRoads) {
      fetchGeoJsonCached('/data/world-major-roads.geojson').then((data) => {
        if (!cancelled && data) {
          cachedWorldRoads = data;
          setWorldRoads(data);
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [roadOverlayLevel, isArgentinaQuiz, argRoads, worldRoads]);

  // Lazy-load pre-generated Voronoi covering GeoJSON (smooth or exact) when selected on non-mega discontinuous quizzes
  useEffect(() => {
    if (
      isMegaQuiz ||
      settings.discontinuousDisplayMode !== 'voronoi'
    ) {
      return;
    }
    let cancelled = false;
    const wantSmooth = (settings.voronoiStyle || 'smooth') === 'smooth';
    if (wantSmooth && quiz.smoothVoronoiGeoJsonUrl) {
      fetchGeoJsonCached(quiz.smoothVoronoiGeoJsonUrl).then((data) => {
        if (!cancelled && data) {
          setSmoothVoronoiGeoJsonData(data);
        }
      });
    } else if (quiz.voronoiGeoJsonUrl) {
      fetchGeoJsonCached(quiz.voronoiGeoJsonUrl).then((data) => {
        if (!cancelled && data) {
          setVoronoiGeoJsonData(data);
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [
    isMegaQuiz,
    quiz.voronoiGeoJsonUrl,
    quiz.smoothVoronoiGeoJsonUrl,
    settings.discontinuousDisplayMode,
    settings.voronoiStyle,
  ]);

  const duplicateMegaDisplayNames = useMemo(() => {
    const counts = new Map<string, number>();
    for (const meta of Object.values(megaItemMetaMap)) {
      const norm = meta.displayName.trim().toLowerCase();
      counts.set(norm, (counts.get(norm) || 0) + 1);
    }
    const dups = new Set<string>();
    for (const [k, v] of counts.entries()) {
      if (v > 1) dups.add(k);
    }
    return dups;
  }, [megaItemMetaMap]);

  function triggerFlashMissing() {
    if (flashMissingTimerRef.current !== null) {
      window.clearTimeout(flashMissingTimerRef.current);
    }
    setFlashMissingActive(true);
    flashMissingTimerRef.current = window.setTimeout(() => {
      setFlashMissingActive(false);
      flashMissingTimerRef.current = null;
    }, 2600);
  }

  // Lazy-load County Seat municipal boundaries when quiz provides seatBoundariesGeoJsonUrl (or Mega Quiz slots do)
  useEffect(() => {
    let cancelled = false;
    async function loadSeats() {
      if (quiz.seatBoundariesGeoJsonUrl) {
        const fc = await fetchGeoJsonCached(quiz.seatBoundariesGeoJsonUrl);
        if (!cancelled) setSeatBoundariesGeoJson(fc);
        return;
      }
      if (isMegaQuiz && quiz.megaSynthesisSlots && quiz.megaSynthesisSlots.length > 0) {
        const quizLookup = new Map<string, QuizConfig>();
        for (const q of allQuizzes) quizLookup.set(q.id, q);
        const urls = new Set<string>();
        for (const slot of quiz.megaSynthesisSlots) {
          const chosenId = slotOverrides[slot.slotKey] || slot.defaultQuizId;
          const sub = quizLookup.get(chosenId);
          if (sub?.seatBoundariesGeoJsonUrl) urls.add(sub.seatBoundariesGeoJsonUrl);
        }
        if (urls.size === 0) {
          if (!cancelled) setSeatBoundariesGeoJson(null);
          return;
        }
        const fcs = await Promise.all(Array.from(urls).map((u) => fetchGeoJsonCached(u)));
        const feats: GeoJSON.Feature[] = [];
        for (const fc of fcs) {
          if (fc?.features) feats.push(...fc.features);
        }
        if (!cancelled) {
          setSeatBoundariesGeoJson(
            feats.length > 0 ? { type: 'FeatureCollection', features: feats } : null
          );
        }
        return;
      }
      if (!cancelled) setSeatBoundariesGeoJson(null);
    }
    loadSeats();
    return () => {
      cancelled = true;
    };
  }, [quiz.id, quiz.seatBoundariesGeoJsonUrl, isMegaQuiz, quiz.megaSynthesisSlots, allQuizzes, slotOverrides]);

  function getParentRegionForItem(itemKey: string): string | null {
    if (!settings.includeParentRegion || isMegaQuiz) return null;
    const feats = featuresByName[itemKey];
    const p = feats?.[0]?.properties || {};
    const regionHint =
      p.widerRegion || p.region || p.state_name || p.admin1 || p.lga || undefined;
    if (!regionHint) return null;
    const clean = String(regionHint).trim();
    if (!clean || clean.toLowerCase() === itemKey.trim().toLowerCase()) return null;
    if (settings.parentRegionFormat === 'abbrev') {
      return parentAbbrevMap[clean] || clean;
    }
    return clean;
  }

  function getTypedTargetName(itemKey: string): string {
    const base = isMegaQuiz
      ? megaItemMetaMap[itemKey]?.displayName || itemKey
      : itemKey;
    const parent = getParentRegionForItem(itemKey);
    if (!parent) return base;
    if (base.toLowerCase().endsWith(`, ${parent.toLowerCase()}`)) return base;
    return `${base}, ${parent}`;
  }

  function formatDisplayItemName(itemKey: string): string {
    if (itemKey.startsWith('__DECOY__:')) {
      return applyPhoneticNumberMapping(itemKey.slice('__DECOY__:'.length), phoneticConfig);
    }
    const parsedTerm = parseTermKey(itemKey);
    if (parsedTerm) {
      return applyPhoneticNumberMapping(parsedTerm.term, phoneticConfig);
    }
    const rawBaseLabel = !isMegaQuiz
      ? getTypedTargetName(itemKey)
      : (() => {
          const meta = megaItemMetaMap[itemKey];
          if (!meta) return itemKey;
          const isDup = duplicateMegaDisplayNames.has(meta.displayName.trim().toLowerCase());
          return isDup ? `${meta.displayName} (${meta.widerRegion})` : meta.displayName;
        })();
    const baseLabel = applyPhoneticNumberMapping(rawBaseLabel, phoneticConfig);
    const scriptMode: NativeScriptDisplayMode = settings.nativeScriptMode || 'off';
    if (scriptMode === 'off') return baseLabel;
    const nat = nativeNameByItem[itemKey];
    if (!nat) return baseLabel;
    if (scriptMode === 'native-only') return nat;
    return `${nat} (${baseLabel})`;
  }

  const isRiverOrLineQuiz = useMemo(() => {
    if (!geoJsonData || format !== 'map-polygon') return false;
    return isLineGeometry(geoJsonData.features) || quiz.category === 'landscapes';
  }, [geoJsonData, format, quiz.category]);

  const countryOutlineGeoJson = useMemo<GeoJSON.FeatureCollection | null>(() => {
    // Prioritize dissolving the actual quiz polygon dataset FIRST so No-Outlines Minefield,
    // Centroid Dot, and Isolated Outline always get a razor-sharp, true outer-only border
    // (instead of a lower-res background ADM1 file with internal region borders like Denmark!)
    if (
      format === 'map-polygon' &&
      !isRiverOrLineQuiz &&
      geoJsonData &&
      geoJsonData.features.length > 0 &&
      geoJsonData.features.length <= 1200
    ) {
      const dissolvedOuter = dissolveFeaturesByItemName(
        geoJsonData,
        () => '__OUTER__'
      );
      if (dissolvedOuter && dissolvedOuter.features.length > 0) {
        return dissolvedOuter;
      }
    }
    if (backgroundGeoJson && geoJsonData) {
      const bbox = computeFeatureCollectionBBox(geoJsonData);
      const clippedBg = backgroundGeoJson.features.filter((f) =>
        bboxesIntersect(bbox, computeFeaturesBBox([f]), 2.5)
      );
      if (clippedBg.length > 0) {
        return { type: 'FeatureCollection', features: clippedBg };
      }
    }
    if (!worldCountries) return null;
    const isoTag = quiz.tags.find((t) => /^[A-Z]{3}$/.test(t));
    const matches = worldCountries.features.filter((f) => {
      const p = f.properties || {};
      if (isoTag && (p.ADM0_A3 === isoTag || p.ISO_A3 === isoTag)) return true;
      if (
        p.NAME &&
        String(p.NAME).toLowerCase() === quiz.countryOrRegion.toLowerCase()
      ) {
        return true;
      }
      return false;
    });
    if (matches.length === 0) return null;
    return { type: 'FeatureCollection', features: matches };
  }, [worldCountries, backgroundGeoJson, geoJsonData, format, isRiverOrLineQuiz, quiz.tags, quiz.countryOrRegion]);

  // True polygon-intersection Hydro filtering (removes lakes like Lake Balkhash that exist completely outside the quiz territory)
  const localWaterLakes = useMemo<GeoJSON.FeatureCollection | null>(() => {
    if (!waterLakes || isRiverOrLineQuiz) return null;
    const territoryPolygonFc =
      format === 'map-polygon' && geoJsonData && geoJsonData.features.length > 0
        ? geoJsonData
        : countryOutlineGeoJson || geoJsonData;

    return filterLakesIntersectingTerritory(waterLakes, territoryPolygonFc);
  }, [waterLakes, geoJsonData, countryOutlineGeoJson, format, isRiverOrLineQuiz]);

  const effectiveGeoJsonData = useMemo<GeoJSON.FeatureCollection | null>(() => {
    if (!geoJsonData) return null;
    const wantSmoothVoronoi = (settings.voronoiStyle || 'smooth') === 'smooth';
    let baseFc =
      !isMegaQuiz &&
      quiz.isDiscontinuous &&
      settings.discontinuousDisplayMode === 'voronoi'
        ? (wantSmoothVoronoi ? smoothVoronoiGeoJsonData || voronoiGeoJsonData : voronoiGeoJsonData) ||
          geoJsonData
        : geoJsonData;
    if (
      format === 'map-polygon' &&
      maxAreaCodeDigits &&
      activeDigitLevel &&
      activeDigitLevel < maxAreaCodeDigits
    ) {
      baseFc = dissolveFeaturesByItemName(geoJsonData, (f) => getFeatureName(f, activeDigitLevel));
    }
    if (!showHydroOverlay || !localWaterLakes || isRiverOrLineQuiz || format !== 'map-polygon') {
      return baseFc;
    }
    if (baseFc.features.length > 1200) return baseFc;
    const lakesWithIslandHoles = punchIslandHolesInLakes(localWaterLakes, baseFc);
    return clipSubdivisionsAgainstLakes(baseFc, lakesWithIslandHoles);
  }, [
    geoJsonData,
    voronoiGeoJsonData,
    smoothVoronoiGeoJsonData,
    isMegaQuiz,
    quiz.isDiscontinuous,
    settings.discontinuousDisplayMode,
    settings.voronoiStyle,
    showHydroOverlay,
    localWaterLakes,
    isRiverOrLineQuiz,
    format,
    maxAreaCodeDigits,
    activeDigitLevel,
  ]);

  // Exact sub-quiz outlines (State division lines from backgroundGeoJson when available, or dissolved broader region borders)
  const localMajorRoads = useMemo<GeoJSON.FeatureCollection | null>(() => {
    const srcRoads = isArgentinaQuiz ? argRoads : worldRoads;
    if (roadOverlayLevel === 0 || !srcRoads || !effectiveGeoJsonData) return null;
    const quizBox = computeFeatureCollectionBBox(effectiveGeoJsonData);
    const matching = srcRoads.features.filter((f) => {
      const lvl = Number(f.properties?.lvl ?? 3);
      if (lvl > roadOverlayLevel) return false;
      return bboxesIntersect(quizBox, computeFeaturesBBox([f]), 0.4);
    });
    return matching.length > 0
      ? { type: 'FeatureCollection', features: matching }
      : null;
  }, [roadOverlayLevel, isArgentinaQuiz, argRoads, worldRoads, effectiveGeoJsonData]);

  // Compute viewport-aware, cleanly spaced Google-Maps-style route shield markers along visible major roads
  const roadShieldMarkers = useMemo<
    Array<{ id: string; lat: number; lng: number; ref: string; shield: 'white' | 'green' | 'blue'; lvl: number }>
  >(() => {
    if (roadOverlayLevel === 0 || !localMajorRoads) return [];
    // Approximate ~115px screen spacing at the current Leaflet zoom level
    const minSpacingDeg = Math.max(0.035, 28 / Math.pow(2, mapZoom));
    const placed: Array<{ id: string; lat: number; lng: number; ref: string; shield: 'white' | 'green' | 'blue'; lvl: number }> = [];
    const perRoutePlaced = new Map<string, Array<[number, number]>>();
    const vb = mapViewportBounds;
    const padLat = vb ? (vb.north - vb.south) * 0.08 : 0;
    const padLng = vb ? (vb.east - vb.west) * 0.08 : 0;

    // Prioritize L1 white shields before L2 green shields
    const sorted = [...localMajorRoads.features].sort(
      (a, b) => Number(a.properties?.lvl ?? 3) - Number(b.properties?.lvl ?? 3)
    );

    // At very low zoom (< 5.2), suppress green L2 shields unless user is specifically on L2+ and zoomed in
    const allowL2Shields = mapZoom >= 5.2 || roadOverlayLevel === 2;

    for (let fi = 0; fi < sorted.length; fi++) {
      const f = sorted[fi];
      const ref = String(f.properties?.ref || '').trim();
      if (!ref || ref.length > 9) continue;
      const lvl = Number(f.properties?.lvl ?? 2);
      if (lvl >= 2 && !allowL2Shields) continue;
      const rawShield = String(f.properties?.shield || (lvl === 1 ? 'white' : 'green'));
      const shield: 'white' | 'green' | 'blue' =
        rawShield === 'green' ? 'green' : rawShield === 'blue' ? 'blue' : 'white';
      const g = f.geometry;
      if (!g) continue;
      const lines: number[][][] =
        g.type === 'LineString'
          ? [g.coordinates]
          : g.type === 'MultiLineString'
          ? g.coordinates
          : [];

      for (let li = 0; li < lines.length; li++) {
        const line = lines[li];
        if (line.length < 2) continue;

        // Collect points along this line that fall inside the current viewport (or all if viewport not yet reported)
        const visiblePts: Array<[number, number]> = [];
        for (let pi = 0; pi < line.length; pi++) {
          const pt = line[pi];
          if (!pt || pt.length < 2) continue;
          const [lng, lat] = pt;
          if (
            !vb ||
            (lat >= vb.south - padLat &&
              lat <= vb.north + padLat &&
              lng >= vb.west - padLng &&
              lng <= vb.east + padLng)
          ) {
            visiblePts.push([lat, lng]);
          }
        }
        if (visiblePts.length === 0) continue;

        // Sample evenly along the visible portion of the highway
        const sampleCount = Math.min(4, Math.max(1, Math.ceil(visiblePts.length / 18)));
        for (let si = 0; si < sampleCount; si++) {
          const idx = Math.floor(((si + 0.5) / sampleCount) * visiblePts.length);
          const [lat, lng] = visiblePts[Math.min(visiblePts.length - 1, idx)];

          // Ensure shields don't crowd each other on screen
          let tooClose = false;
          for (const existing of placed) {
            if (Math.hypot(existing.lat - lat, existing.lng - lng) < minSpacingDeg) {
              tooClose = true;
              break;
            }
          }
          if (tooClose) continue;
          // Avoid repeating the exact same route shield too close together
          const sameRoutePts = perRoutePlaced.get(`${lvl}-${ref}`) || [];
          if (
            sameRoutePts.some(
              ([pLat, pLng]) => Math.hypot(pLat - lat, pLng - lng) < minSpacingDeg * 2.2
            )
          ) {
            continue;
          }
          sameRoutePts.push([lat, lng]);
          perRoutePlaced.set(`${lvl}-${ref}`, sameRoutePts);
          placed.push({
            id: `shield-${fi}-${li}-${si}-${ref}`,
            lat,
            lng,
            ref,
            shield,
            lvl,
          });
          if (placed.length >= 140) return placed;
        }
      }
    }
    return placed;
  }, [roadOverlayLevel, localMajorRoads, mapZoom, mapViewportBounds]);

  const subQuizOutlinesGeoJson = useMemo<GeoJSON.FeatureCollection | null>(() => {
    // Prioritize dissolving the quiz's OWN granular polygons by their parent region property FIRST
    // so higher-level borders (e.g. Chile Regions on Chile Communes) align 100% with the subdivision data!
    if (
      effectiveGeoJsonData &&
      effectiveGeoJsonData.features.length > 0 &&
      effectiveGeoJsonData.features.length <= 1500
    ) {
      const derived = computeBroaderRegionBordersGeoJson(effectiveGeoJsonData);
      if (derived && derived.features.length > 1) return derived;
    }
    if (backgroundGeoJson && geoJsonData) {
      const bbox = computeFeatureCollectionBBox(geoJsonData);
      const clippedBg = backgroundGeoJson.features.filter((f) =>
        bboxesIntersect(bbox, computeFeaturesBBox([f]), 2.5)
      );
      if (clippedBg.length > 1) {
        return { type: 'FeatureCollection', features: clippedBg };
      }
    }
    const derivedFallback = computeBroaderRegionBordersGeoJson(effectiveGeoJsonData);
    if (derivedFallback) return derivedFallback;
    return backgroundGeoJson ? countryOutlineGeoJson : null;
  }, [effectiveGeoJsonData, backgroundGeoJson, geoJsonData, countryOutlineGeoJson]);

  const featuresByName = useMemo(() => {
    const map: Record<string, GeoJSON.Feature[]> = {};
    if (!effectiveGeoJsonData || format !== 'map-polygon') return map;
    for (const f of effectiveGeoJsonData.features) {
      const n = getFeatureName(f);
      if (!n) continue;
      if (!map[n]) map[n] = [];
      map[n].push(f);
    }
    return map;
  }, [effectiveGeoJsonData, format, quiz.nameProperty, isMegaQuiz, activeDigitLevel]);

  const parentAbbrevMap = useMemo(() => {
    const parents: string[] = [];
    for (const feats of Object.values(featuresByName)) {
      const p = feats?.[0]?.properties || {};
      const hint = p.widerRegion || p.region || p.state_name || p.admin1 || p.lga || undefined;
      if (hint && String(hint).trim()) parents.push(String(hint).trim());
    }
    return buildParentAbbrevMap(parents, customParentAbbrevs);
  }, [featuresByName, customParentAbbrevs]);

  const subdivisionCentroids = useMemo(() => {
    const map: Record<string, [number, number]> = {};
    if (format === 'map-point' && quiz.cityItems) {
      for (const c of quiz.cityItems) {
        map[c.name] = [c.lat, c.lng];
      }
      return map;
    }
    for (const [name, feats] of Object.entries(featuresByName)) {
      map[name] = computeSubdivisionCentroid(feats);
    }
    return map;
  }, [featuresByName, format, quiz.cityItems]);

  // Area Code Prefix Partitions (1st digit code1 and 2-digit code2) for Learn Mode
  const code1PartitionInfo = useMemo(() => {
    if (!maxAreaCodeDigits || (activeDigitLevel || maxAreaCodeDigits) <= 1) return null;
    const itemKeys = Object.keys(subdivisionCentroids);
    if (itemKeys.length < 3) return null;
    const groupByItem: Record<string, string> = {};
    for (const name of itemKeys) {
      const feats = featuresByName[name];
      const p = feats?.[0]?.properties || {};
      const c1 = p.code1 ? String(p.code1).trim() : /^\d+$/.test(name) ? name.slice(0, 1) : '';
      if (c1 && c1 !== name) {
        groupByItem[name] = `${c1}xx / ${c1}x (${c1})`;
      }
    }
    const clusters = partitionByNaturalGroup(itemKeys, subdivisionCentroids, groupByItem);
    if (clusters.length < 2) return null;
    return {
      label: `1st Digit Prefix Regions (${clusters.length})`,
      clusters,
    };
  }, [maxAreaCodeDigits, activeDigitLevel, subdivisionCentroids, featuresByName]);

  const code2PartitionInfo = useMemo(() => {
    if (!maxAreaCodeDigits || (activeDigitLevel || maxAreaCodeDigits) <= 2) return null;
    const itemKeys = Object.keys(subdivisionCentroids);
    if (itemKeys.length < 3) return null;
    const groupByItem: Record<string, string> = {};
    for (const name of itemKeys) {
      const feats = featuresByName[name];
      const p = feats?.[0]?.properties || {};
      const c2 = p.code2 ? String(p.code2).trim() : /^\d{2,}/.test(name) ? name.slice(0, 2) : '';
      if (c2 && c2 !== name) {
        groupByItem[name] = `${c2}x (${c2})`;
      }
    }
    const clusters = partitionByNaturalGroup(itemKeys, subdivisionCentroids, groupByItem);
    if (clusters.length < 2) return null;
    return {
      label: `2-Digit Prefix Regions (${clusters.length})`,
      clusters,
    };
  }, [maxAreaCodeDigits, activeDigitLevel, subdivisionCentroids, featuresByName]);

  // Detect Natural Partition (e.g., 12 Statistical Regions of Slovenia, States in US Counties/Area Codes, etc.)
  // Suppresses Natural Partition if its cluster groupings are redundant with code1 or code2.
  const naturalPartitionInfo = useMemo(() => {
    const itemKeys = Object.keys(subdivisionCentroids);
    if (itemKeys.length < 3) return null;
    const naturalGroupByItem: Record<string, string> = {};
    let countWithGroup = 0;
    for (const name of itemKeys) {
      const feats = featuresByName[name];
      const p = feats?.[0]?.properties || {};
      const regionHint =
        p.widerRegion || p.region || p.state_name || p.admin1 || p.lga || undefined;
      if (regionHint && String(regionHint).trim()) {
        naturalGroupByItem[name] = String(regionHint).trim();
        countWithGroup++;
      }
    }
    if (countWithGroup < itemKeys.length * 0.5) return null;
    const clusters = partitionByNaturalGroup(itemKeys, subdivisionCentroids, naturalGroupByItem);
    if (clusters.length < 2 || clusters.length >= itemKeys.length) return null;

    const getPartitionSignature = (cls: typeof clusters) =>
      cls
        .map((c) => [...c.itemKeys].sort().join(','))
        .sort()
        .join('||');
    const natSig = getPartitionSignature(clusters);
    if (code1PartitionInfo && getPartitionSignature(code1PartitionInfo.clusters) === natSig) {
      return null;
    }
    if (code2PartitionInfo && getPartitionSignature(code2PartitionInfo.clusters) === natSig) {
      return null;
    }

    return {
      label: maxAreaCodeDigits ? `States / Regions (${clusters.length})` : `Natural Regions (${clusters.length})`,
      clusters,
      groupByItem: naturalGroupByItem,
    };
  }, [subdivisionCentroids, featuresByName, code1PartitionInfo, code2PartitionInfo, maxAreaCodeDigits]);

  // Secondary Natural Partition by Province (e.g. Chile Communes have both `region` (16) and `province` (56))
  const provincePartitionInfo = useMemo(() => {
    const itemKeys = Object.keys(subdivisionCentroids);
    if (itemKeys.length < 3) return null;
    const provByItem: Record<string, string> = {};
    let countWithProv = 0;
    for (const name of itemKeys) {
      const p = featuresByName[name]?.[0]?.properties || {};
      const prov = p.province ? String(p.province).trim() : '';
      if (prov) {
        provByItem[name] = prov;
        countWithProv++;
      }
    }
    if (countWithProv < itemKeys.length * 0.5) return null;
    const clusters = partitionByNaturalGroup(itemKeys, subdivisionCentroids, provByItem);
    if (clusters.length < 2 || clusters.length >= itemKeys.length) return null;
    return {
      label: `Provinces (${clusters.length})`,
      clusters,
    };
  }, [subdivisionCentroids, featuresByName]);

  const featureBBoxesByName = useMemo(() => {
    const boxes: Record<string, ReturnType<typeof computeFeaturesBBox>> = {};
    for (const [name, feats] of Object.entries(featuresByName)) {
      boxes[name] = computeFeaturesBBox(feats);
    }
    return boxes;
  }, [featuresByName]);

  // Regional Groups for Learn Mode
  const learnClusterCount = settings.learnClusterCount || 1;
  const learnClusters = useMemo(() => {
    if (settings.mode !== 'learn') return [];
    if (learnPartitionMethod === 'code1' && code1PartitionInfo) {
      return code1PartitionInfo.clusters;
    }
    if (learnPartitionMethod === 'code2' && code2PartitionInfo) {
      return code2PartitionInfo.clusters;
    }
    if (learnPartitionMethod === 'natural' && naturalPartitionInfo) {
      return naturalPartitionInfo.clusters;
    }
    if (learnPartitionMethod === 'province' && provincePartitionInfo) {
      return provincePartitionInfo.clusters;
    }
    if (learnClusterCount <= 1) return [];
    const itemKeys = Object.keys(subdivisionCentroids);
    if (itemKeys.length === 0 && isFlagQuiz && quiz.flagItems) {
      const total = quiz.flagItems.length;
      const k = Math.min(learnClusterCount, total);
      const size = Math.ceil(total / k);
      return Array.from({ length: k }, (_, idx) => {
        const slice = quiz.flagItems!.slice(idx * size, (idx + 1) * size);
        return {
          clusterIndex: idx,
          label: `Region ${idx + 1} (${slice.length})`,
          itemKeys: slice.map((s) => s.name),
          center: [0, 0] as [number, number],
        };
      }).filter((c) => c.itemKeys.length > 0);
    }
    const adjForContiguity =
      !isFlagQuiz && itemKeys.length <= 650 && Object.keys(featuresByName).length > 0
        ? computeSpatialNeighborsMap(featureBBoxesByName, subdivisionCentroids, featuresByName)
        : undefined;
    return partitionIntoRegionalClusters(
      itemKeys,
      subdivisionCentroids,
      learnClusterCount,
      adjForContiguity
    );
  }, [
    settings.mode,
    learnPartitionMethod,
    naturalPartitionInfo,
    provincePartitionInfo,
    code1PartitionInfo,
    code2PartitionInfo,
    learnClusterCount,
    subdivisionCentroids,
    isFlagQuiz,
    quiz.flagItems,
    featureBBoxesByName,
    featuresByName,
  ]);

  // Strict graph coloring for Learn Mode partitions so no two adjacent regions share the same or similar colors
  const learnClusterColors = useMemo(() => {
    if (settings.mode !== 'learn' || learnClusters.length <= 1) return [];
    return computeGraphColoringForClusters(
      learnClusters,
      featuresByName,
      featureBBoxesByName,
      LEARN_CLUSTER_PALETTE
    );
  }, [settings.mode, learnClusters, featuresByName, featureBBoxesByName]);

  const itemToLearnClusterIndex = useMemo(() => {
    const map = new Map<string, number>();
    if (settings.mode !== 'learn' || learnClusters.length <= 1) return map;
    for (let idx = 0; idx < learnClusters.length; idx++) {
      for (const ik of learnClusters[idx].itemKeys) {
        map.set(ik, idx);
      }
    }
    return map;
  }, [settings.mode, learnClusters]);

  // Spatial Neighbor Map & Feature Span Map for Mega Quizzes
  const megaSpatialNeighbors = useMemo(() => {
    if (!isMegaQuiz || Object.keys(featureBBoxesByName).length === 0) return {};
    return computeSpatialNeighborsMap(featureBBoxesByName, subdivisionCentroids, featuresByName);
  }, [isMegaQuiz, featureBBoxesByName, subdivisionCentroids, featuresByName]);

  const featureSpansByName = useMemo(() => {
    const spans: Record<string, number> = {};
    for (const [name, feats] of Object.entries(featuresByName)) {
      spans[name] = computeFeatureAreaEquivalentSpan(feats);
    }
    return spans;
  }, [featuresByName]);

  function initializeSessionFromNames(
    allNames: string[],
    subset: string[] | null = practiceSubset,
    clearMegaSaved: boolean = false
  ) {
    if (clearMegaSaved && isMegaQuiz) {
      clearMegaProgressSnapshot(quiz.id);
    }

    const activeNames =
      subset && subset.length > 0
        ? allNames.filter((n) => subset.includes(n))
        : allNames;

    // Optional Click mode "Drill by Individual Terms": split grouped multi-code items (e.g. "404 / 678 / 470")
    // into deduplicated individual term prompts mapped to ALL parent polygons that contain that term
    // (e.g. "878" -> ["412 / 878", "724 / 878"]).
    const expandedNames =
      settings.mode === 'click-named' && settings.clickSplitGroupedTerms
        ? (() => {
            const termToParents = new Map<string, string[]>();
            for (const name of activeNames) {
              const terms = splitGroupedItemTerms(name);
              for (const t of terms) {
                const list = termToParents.get(t) || [];
                if (!list.includes(name)) list.push(name);
                termToParents.set(t, list);
              }
            }
            const out: string[] = [];
            for (const [term, parents] of termToParents.entries()) {
              if (parents.length === 1 && parents[0] === term) {
                out.push(term);
              } else {
                out.push(makeTermKey(term, parents));
              }
            }
            return out;
          })()
        : activeNames;

    const shuffled = [...expandedNames];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    // Inject plausible decoys in Click mode when enabled
    const decoyRatio =
      settings.mode === 'click-named' ? settings.clickDecoyRatio || 0 : 0;
    const decoyNames =
      decoyRatio > 0
        ? generatePlausibleDecoys(
            activeNames,
            Math.max(1, Math.round(expandedNames.length * decoyRatio))
          )
        : [];
    const queueNames = [...expandedNames, ...decoyNames];
    const shuffledWithDecoys = [...queueNames];
    for (let i = shuffledWithDecoys.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffledWithDecoys[i], shuffledWithDecoys[j]] = [
        shuffledWithDecoys[j],
        shuffledWithDecoys[i],
      ];
    }

    const statuses: Record<string, RegionStatus> = {};
    for (const name of queueNames) {
      statuses[name] = { name, state: 'pending', attempts: 0 };
    }

    setQueue(shuffledWithDecoys);
    setCurrentIndex(0);
    setRegionStatuses(statuses);
    setNamedOrderList([]);
    setNamedTimestamps({});
    setPendingAmbiguousMatches(null);
    setInputValue('');
    setIsFinished(false);
    setIsPaused(false);
    setFeedbackBanner(null);
    setLastWrongSubmission(null);
    setSpecialRevealState(null);
    setLearnFlashReveals({});
    setLastClickedRegionName(null);
    setSessionSeed(Date.now());
    accumulatedElapsedRef.current = 0;
    startTimeRef.current = Date.now();
    setElapsedSeconds(0);
    setTimeout(() => inputRef.current?.focus(), 60);
  }

  function startOrRestartQuiz(
    subset: string[] | null = practiceSubset,
    forceFreshMega: boolean = false
  ) {
    setHasStarted(true);
    setShowOptionsPanel(false);
    setIsPaused(false);

    if (isMegaQuiz && !forceFreshMega && namedOrderList.length > 0 && !isFinished) {
      startTimeRef.current = Date.now();
      setTimeout(() => inputRef.current?.focus(), 60);
      return;
    }

    // Preserve active Learn Mode sub-region selection on restart unless an explicit subset (like Drill Missed) was provided
    let effectiveSubset = subset;
    if (
      (!effectiveSubset || effectiveSubset.length === 0) &&
      settings.mode === 'learn' &&
      activeLearnClusterIndices.length > 0
    ) {
      const validIndices = activeLearnClusterIndices.filter((idx) =>
        Boolean(learnClusters[idx])
      );
      if (validIndices.length > 0) {
        effectiveSubset = Array.from(
          new Set(validIndices.flatMap((idx) => learnClusters[idx].itemKeys))
        );
      }
    }

    if (format === 'flag') {
      initializeSessionFromNames(
        (quiz.flagItems || []).map((f) => f.name),
        effectiveSubset,
        true
      );
    } else if (format === 'special-country-cities') {
      initializeSessionFromNames(
        specialCitiesItems.map((i) => i.countryName),
        effectiveSubset,
        true
      );
    } else if (format === 'map-point') {
      initializeSessionFromNames(
        (quiz.cityItems || []).map((c) => c.name),
        effectiveSubset,
        true
      );
    } else if (geoJsonData) {
      const uniqueNames = Array.from(
        new Set(
          geoJsonData.features
            .map((f) => getFeatureName(f))
            .filter((name) => name.length > 0)
        )
      );
      initializeSessionFromNames(uniqueNames, effectiveSubset, true);
    }
  }

  function togglePauseMegaQuiz() {
    if (!hasStarted || isFinished) return;
    if (!isPaused) {
      const nowElapsed =
        accumulatedElapsedRef.current +
        Math.floor((Date.now() - startTimeRef.current) / 1000);
      accumulatedElapsedRef.current = nowElapsed;
      setElapsedSeconds(nowElapsed);
      setIsPaused(true);
    } else {
      startTimeRef.current = Date.now();
      setIsPaused(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }

  useEffect(() => {
    if (!hasStarted || loading || isFinished || isPaused || queue.length === 0) return;
    const interval = setInterval(() => {
      const currentTotal =
        accumulatedElapsedRef.current +
        Math.floor((Date.now() - startTimeRef.current) / 1000);
      setElapsedSeconds(currentTotal);
    }, 500);
    return () => clearInterval(interval);
  }, [hasStarted, loading, isFinished, isPaused, queue.length]);

  // Persist Mega Quiz progress snapshot automatically
  useEffect(() => {
    if (!isMegaQuiz || !hasStarted || isFinished || loading) return;
    saveMegaProgressSnapshot({
      quizId: quiz.id,
      updatedAt: Date.now(),
      elapsedSeconds,
      namedOrderList,
      namedTimestamps,
      slotOverrides,
      activeSlotKey,
    });
  }, [
    isMegaQuiz,
    hasStarted,
    isFinished,
    loading,
    quiz.id,
    elapsedSeconds,
    namedOrderList,
    namedTimestamps,
    slotOverrides,
    activeSlotKey,
  ]);

  const effectivePlayMode =
    settings.mode === 'learn'
      ? learnSubPracticeMode === 'flash'
        ? 'learn'
        : learnSubPracticeMode
      : settings.mode;

  // Enforce Auto-Centre / Auto-Zoom ONLY in type-highlighted mode
  useEffect(() => {
    if (effectivePlayMode !== 'type-highlighted' && autoCameraMode !== 'off') {
      setAutoCameraMode('off');
    }
  }, [effectivePlayMode, autoCameraMode]);

  const currentTargetName = queue[currentIndex] || null;

  const activeListAllDisplayStyle: ListAllDisplayStyle = isFlagQuiz
    ? 'no-map-list'
    : settings.listAllDisplayStyle || 'map-outlines';
  const activeListAllOrderMode: ListAllOrderMode =
    settings.listAllOrderMode || 'named-order';
  const isBlindListAll =
    effectivePlayMode === 'list-all' &&
    activeListAllDisplayStyle === 'no-map-list' &&
    activeListAllOrderMode === 'blind';

  const activeMegaDisambiguationMode: MegaDisambiguationMode =
    settings.megaDisambiguationMode || 'prompt-wider-region';

  const isSingleOutlineInCountry =
    effectivePlayMode === 'type-highlighted' &&
    ((settings.mapDisplayStyle === 'all-outlines' && Boolean(settings.isolateTargetInCountry)) ||
      settings.mapDisplayStyle === 'isolated-outline-in-country');

  const isSingleCentroidOnly =
    effectivePlayMode === 'type-highlighted' &&
    settings.mapDisplayStyle === 'centroid-dot' &&
    Boolean(settings.isolateTargetInCountry);

  const targetFeature = useMemo(() => {
    if (format !== 'map-polygon' || !effectiveGeoJsonData || !currentTargetName) return null;
    const matchingFeatures = featuresByName[currentTargetName] || [];
    if (matchingFeatures.length === 0) return null;
    return {
      type: 'FeatureCollection' as const,
      features: matchingFeatures,
    } as unknown as GeoJSON.Feature;
  }, [format, effectiveGeoJsonData, currentTargetName, featuresByName]);

  const targetLatLng = useMemo<[number, number] | null>(() => {
    if (!currentTargetName) return null;
    return subdivisionCentroids[currentTargetName] || null;
  }, [currentTargetName, subdivisionCentroids]);

  const currentFlagItem = useMemo(() => {
    if (format !== 'flag' || !currentTargetName || !quiz.flagItems) return null;
    return quiz.flagItems.find((f) => f.name === currentTargetName) || null;
  }, [format, currentTargetName, quiz.flagItems]);

  const currentSpecialCitiesItem = useMemo(() => {
    if (!isSpecialCitiesQuiz || !currentTargetName) return null;
    return specialCitiesItems.find((i) => i.countryName === currentTargetName) || null;
  }, [isSpecialCitiesQuiz, currentTargetName, specialCitiesItems]);

  const currentSpecialCountryFeature = useMemo(() => {
    if (!isSpecialCitiesQuiz || !currentSpecialCitiesItem || !worldCountries) return null;
    const iso3 = currentSpecialCitiesItem.iso3;
    const cName = currentSpecialCitiesItem.countryName.toLowerCase();
    return (
      worldCountries.features.find((f) => {
        const p = f.properties || {};
        return (
          p.ADM0_A3 === iso3 ||
          p.ISO_A3 === iso3 ||
          String(p.NAME || '').toLowerCase() === cName
        );
      }) || null
    );
  }, [isSpecialCitiesQuiz, currentSpecialCitiesItem, worldCountries]);

  const isTrackedRun = useMemo(
    () =>
      !isUntrackedDrill &&
      !isInternalDrillMissed &&
      (!practiceSubset || isMistakeReview || isChunkedSession) &&
      settings.mode !== 'learn' &&
      (isMistakeReview ||
        isChunkedSession ||
        isMatchingTrackedPreset(settings, trackedPreset, isFlagQuiz, isSpecialCitiesQuiz)),
    [
      isUntrackedDrill,
      isInternalDrillMissed,
      practiceSubset,
      isMistakeReview,
      isChunkedSession,
      settings,
      trackedPreset,
      isFlagQuiz,
      isSpecialCitiesQuiz,
    ]
  );

  function advanceOrFinish(
    nextQueue: string[],
    nextStatuses: Record<string, RegionStatus>,
    nextIdx: number,
    preventAutoFinish: boolean = false
  ) {
    setSpecialRevealState(null);
    setClickedMultiTermParents([]);
    if (nextQueue.length === 0 && !preventAutoFinish) {
      finishQuiz(nextStatuses);
    } else {
      const wrappedIndex =
        nextQueue.length === 0 ? 0 : nextIdx >= nextQueue.length ? 0 : nextIdx;
      setQueue(nextQueue);
      setCurrentIndex(wrappedIndex);
      setInputValue('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }

  function finishQuiz(finalStatuses: Record<string, RegionStatus>) {
    setIsFinished(true);
    setIsPaused(false);
    setSpecialRevealState(null);
    if (isMegaQuiz) {
      clearMegaProgressSnapshot(quiz.id);
    }
    const durationSeconds = Math.max(1, elapsedSeconds || 1);
    const values = Object.values(finalStatuses);
    const totalCount = values.length;
    const correctCount = values.filter((s) => s.state === 'correct').length;
    const missedRegions = values.filter((s) => s.state === 'missed').map((s) => s.name);
    const scorePercent =
      totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 100;

    if (scorePercent === 100) {
      confetti({
        particleCount: 70,
        spread: 65,
        origin: { y: 0.6 },
      });
    }

    if (isTrackedRun || isMegaQuiz) {
      const attempt: QuizAttempt = {
        id: `${quiz.id}-${Date.now()}`,
        quizId: quiz.id,
        timestamp: Date.now(),
        scorePercent,
        correctCount,
        totalCount,
        durationSeconds,
        missedRegions,
        mode: settings.mode,
        typingMatchMode: settings.typingMatchMode,
        mapDisplayStyle: settings.mapDisplayStyle,
        flagDisplayMode: settings.flagDisplayMode,
      };
      onComplete(attempt);
    }
  }

  // Helper to evaluate Mega Quiz answers (handles "Name, Wider Region" and Active Region Lock)
  function evaluateMegaListAllInput(rawInput: string): {
    status: 'single-match' | 'ambiguous' | 'no-match' | 'need-active-region';
    matchedKey?: string;
    ambiguousKeys?: string[];
  } {
    const trimmed = rawInput.trim();
    if (!trimmed) return { status: 'no-match' };

    if (activeMegaDisambiguationMode === 'click-active-region') {
      if (!activeSlotKey) {
        return { status: 'need-active-region' };
      }
      const inSlot = queue.filter((k) => {
        const meta = megaItemMetaMap[k];
        if (!meta || meta.slotKey !== activeSlotKey) return false;
        return isAnswerMatch(trimmed, meta.displayName, effectiveAliases);
      });
      if (inSlot.length >= 1) {
        return { status: 'single-match', matchedKey: inSlot[0] };
      }
      return { status: 'no-match' };
    }

    // Mode 1: prompt-wider-region ("Name" or "Name, Wider Region")
    if (trimmed.includes(',')) {
      const [namePart, ...regionParts] = trimmed.split(',');
      const cleanName = namePart.trim();
      const cleanRegion = regionParts.join(',').trim();
      if (cleanName && cleanRegion) {
        const qualifiedMatches = queue.filter((k) => {
          const meta = megaItemMetaMap[k];
          if (!meta) return false;
          const nameOk = isAnswerMatch(cleanName, meta.displayName, effectiveAliases);
          const regOk =
            isAnswerMatch(cleanRegion, meta.widerRegion, effectiveAliases) ||
            isAnswerMatch(cleanRegion, meta.slotKey, effectiveAliases);
          return nameOk && regOk;
        });
        if (qualifiedMatches.length === 1) {
          return { status: 'single-match', matchedKey: qualifiedMatches[0] };
        }
      }
    }

    // Check unqualified name across all pending items
    const matches = queue.filter((k) => {
      const meta = megaItemMetaMap[k];
      const targetStr = meta ? meta.displayName : k;
      return isAnswerMatch(trimmed, targetStr, effectiveAliases);
    });

    if (matches.length === 1) {
      return { status: 'single-match', matchedKey: matches[0] };
    }
    if (matches.length > 1) {
      return { status: 'ambiguous', ambiguousKeys: matches };
    }
    return { status: 'no-match' };
  }

  function recordListAllCorrectMatch(matchedKey: string) {
    setLastWrongSubmission(null);
    setPendingAmbiguousMatches(null);
    const updatedStatuses: Record<string, RegionStatus> = {
      ...regionStatuses,
      [matchedKey]: {
        ...regionStatuses[matchedKey],
        state: 'correct',
      },
    };
    setRegionStatuses(updatedStatuses);
    setNamedOrderList((prev) => (prev.includes(matchedKey) ? prev : [...prev, matchedKey]));
    setNamedTimestamps((prev) => ({ ...prev, [matchedKey]: elapsedSeconds }));

    const label = formatDisplayItemName(matchedKey);
    if (!isBlindListAll) {
      setFeedbackBanner({ type: 'correct', text: `Found: ${label}` });
    } else {
      setFeedbackBanner(null);
    }
    const nextQueue = queue.filter((n) => n !== matchedKey);
    advanceOrFinish(nextQueue, updatedStatuses, 0, isBlindListAll);
  }

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value;
    setInputValue(val);

    if (isFinished || isPaused) return;

    // LIST ALL Mode with Instant Match
    if (effectivePlayMode === 'list-all' && settings.typingMatchMode === 'instant-match') {
      if (isMegaQuiz) {
        const res = evaluateMegaListAllInput(val);
        if (res.status === 'single-match' && res.matchedKey) {
          recordListAllCorrectMatch(res.matchedKey);
        } else if (res.status === 'ambiguous' && res.ambiguousKeys) {
          setPendingAmbiguousMatches(res.ambiguousKeys);
          setFeedbackBanner({
            type: 'skipped',
            text: `Multiple "${val.trim()}" (${res.ambiguousKeys.length} remaining) — add ", Wider Region" (e.g. "${val.trim()}, ${
              megaItemMetaMap[res.ambiguousKeys[0]]?.widerRegion || 'Region'
            }")`,
          });
        }
        return;
      }

      const matchedPending = queue.find((itemName) =>
        isAnswerMatch(val, getTypedTargetName(itemName), effectiveAliases)
      );
      if (matchedPending) {
        recordListAllCorrectMatch(matchedPending);
      }
      return;
    }

    if (!currentTargetName || isSpecialCitiesQuiz) return;

    const targetDisplayName = getTypedTargetName(currentTargetName);

    if (
      settings.typingMatchMode === 'instant-match' &&
      isAnswerMatch(val, targetDisplayName, effectiveAliases)
    ) {
      setLastWrongSubmission(null);
      markCurrentAsCorrect();
    }
  }

  function findGuessedFlagItem(typed: string): FlagQuizItem | null {
    if (!isFlagQuiz || !quiz.flagItems) return null;
    for (const item of quiz.flagItems) {
      if (isAnswerMatch(typed, item.name, effectiveAliases)) {
        return item;
      }
    }
    return null;
  }

  function handleAdvanceFromSpecialReveal() {
    if (!currentTargetName || !specialRevealState) return;
    const nextQueue = queue.filter((_, idx) => idx !== currentIndex);
    advanceOrFinish(nextQueue, regionStatuses, currentIndex);
  }

  function handleEnterSubmit() {
    if (isFinished || isPaused) return;

    if (isSpecialCitiesQuiz && specialRevealState) {
      handleAdvanceFromSpecialReveal();
      return;
    }

    const trimmed = inputValue.trim();
    if (!trimmed) return;

    // LIST ALL Mode (Any Order)
    if (effectivePlayMode === 'list-all') {
      if (isMegaQuiz) {
        const res = evaluateMegaListAllInput(trimmed);
        if (res.status === 'single-match' && res.matchedKey) {
          recordListAllCorrectMatch(res.matchedKey);
          return;
        }
        if (res.status === 'need-active-region') {
          setFeedbackBanner({
            type: 'skipped',
            text: 'Click a country / state / LGA on the map first to select your active region!',
          });
          return;
        }
        if (res.status === 'ambiguous' && res.ambiguousKeys) {
          setPendingAmbiguousMatches(res.ambiguousKeys);
          setFeedbackBanner({
            type: 'skipped',
            text: `Multiple items named "${trimmed}" (${res.ambiguousKeys.length} remaining). Specify "${trimmed}, Wider Region" (e.g. "${trimmed}, ${
              megaItemMetaMap[res.ambiguousKeys[0]]?.widerRegion || 'Region'
            }")`,
          });
          return;
        }
      } else {
        const matchedPending = queue.find((itemName) =>
          isAnswerMatch(trimmed, getTypedTargetName(itemName), effectiveAliases)
        );
        if (matchedPending) {
          recordListAllCorrectMatch(matchedPending);
          return;
        }
      }

      const matchedAlreadyAnswered = Object.keys(regionStatuses).find((itemName) => {
        if (regionStatuses[itemName].state !== 'correct') return false;
        const disp = getTypedTargetName(itemName);
        return isAnswerMatch(trimmed, disp, effectiveAliases);
      });
      if (matchedAlreadyAnswered) {
        if (!isBlindListAll) {
          setFeedbackBanner({
            type: 'skipped',
            text: `Already found: ${formatDisplayItemName(matchedAlreadyAnswered)}`,
          });
        } else {
          setFeedbackBanner({
            type: 'skipped',
            text: `Recorded submission`,
          });
        }
        setInputValue('');
        return;
      }

      setFeedbackBanner({
        type: 'missed',
        text: `No match for "${trimmed}"`,
      });
      return;
    }

    if (!currentTargetName) return;

    // Special Cities Quiz: 2-step Enter flow (Step 1: Reveal Country Outline + City Labels; Step 2: Advance)
    if (isSpecialCitiesQuiz) {
      if (isAnswerMatch(trimmed, currentTargetName, effectiveAliases)) {
        const updatedStatuses: Record<string, RegionStatus> = {
          ...regionStatuses,
          [currentTargetName]: {
            ...regionStatuses[currentTargetName],
            state: 'correct',
          },
        };
        setRegionStatuses(updatedStatuses);
        setLastWrongSubmission(null);
        setSpecialRevealState({ outcome: 'correct', typedText: trimmed });
        setFeedbackBanner({
          type: 'correct',
          text: `Correct! (${currentTargetName}) — Press ENTER for next country`,
        });
      } else {
        const updatedStatuses: Record<string, RegionStatus> = {
          ...regionStatuses,
          [currentTargetName]: {
            ...regionStatuses[currentTargetName],
            state: 'missed',
          },
        };
        setRegionStatuses(updatedStatuses);
        setLastWrongSubmission({
          targetName: currentTargetName,
          typedText: trimmed,
        });
        setSpecialRevealState({ outcome: 'missed', typedText: trimmed });
        setFeedbackBanner({
          type: 'missed',
          text: `Incorrect ("${trimmed}") → Answer: ${currentTargetName} — Press ENTER for next`,
        });
      }
      return;
    }

    const targetDisplayName = getTypedTargetName(currentTargetName);

    const isMatch =
      settings.mapDisplayStyle === 'neighbor-deduction' &&
      currentNeighborPrompt &&
      currentNeighborPrompt.validAnswers.length > 0
        ? currentNeighborPrompt.validAnswers.some((cand) =>
            isAnswerMatch(trimmed, getTypedTargetName(cand), effectiveAliases)
          )
        : isAnswerMatch(trimmed, targetDisplayName, effectiveAliases);

    if (isMatch) {
      setLastWrongSubmission(null);
      setLastGeoMistake(null);
      markCurrentAsCorrect();
    } else {
      const missedTarget = currentTargetName;
      const guessedFlag = findGuessedFlagItem(trimmed);
      const updatedStatuses: Record<string, RegionStatus> = {
        ...regionStatuses,
        [missedTarget]: {
          ...regionStatuses[missedTarget],
          state: 'missed',
        },
      };
      setRegionStatuses(updatedStatuses);
      setLastWrongSubmission({
        targetName: missedTarget,
        typedText: trimmed,
        targetFlagItem: currentFlagItem,
        guessedFlagItem: guessedFlag,
        sceneSeed: currentFlagItem
          ? `${currentFlagItem.name}-${sessionSeed}`
          : undefined,
      });
      if (
        settings.mapDisplayStyle === 'neighbor-deduction' ||
        settings.mapDisplayStyle === 'unit-vectors'
      ) {
        const matchedGuessedRegion =
          Object.keys(featuresByName).find((name) =>
            isAnswerMatch(trimmed, name, effectiveAliases)
          ) || null;
        const contextNames =
          settings.mapDisplayStyle === 'unit-vectors'
            ? unitVectors.map((v) => v.name)
            : currentNeighborPrompt?.shownNeighbors || [];
        setLastGeoMistake({
          mode: settings.mapDisplayStyle,
          targetName: missedTarget,
          guessedName: matchedGuessedRegion,
          contextNames,
        });
      }
      setFeedbackBanner({
        type: 'missed',
        text: `Incorrect ("${trimmed}") → Answer: ${formatDisplayItemName(missedTarget)}`,
      });

      const nextQueue = queue.filter((_, idx) => idx !== currentIndex);
      advanceOrFinish(nextQueue, updatedStatuses, currentIndex);
    }
  }

  function handleOverrideTypoAsCorrect() {
    if (!lastWrongSubmission) return;
    const { targetName } = lastWrongSubmission;
    const updatedStatuses: Record<string, RegionStatus> = {
      ...regionStatuses,
      [targetName]: {
        ...regionStatuses[targetName],
        state: 'correct',
      },
    };
    setRegionStatuses(updatedStatuses);
    setLastWrongSubmission(null);
    if (specialRevealState) {
      setSpecialRevealState({ ...specialRevealState, outcome: 'correct' });
    }
    setFeedbackBanner({
      type: 'correct',
      text: `Marked ${formatDisplayItemName(targetName)} as CORRECT`,
    });

    if (isFinished) {
      finishQuiz(updatedStatuses);
    } else {
      inputRef.current?.focus();
    }
  }

  function markCurrentAsCorrect(wasSkipTyped: boolean = false) {
    if (!currentTargetName) return;
    const updatedStatuses: Record<string, RegionStatus> = {
      ...regionStatuses,
      [currentTargetName]: {
        ...regionStatuses[currentTargetName],
        state: 'correct',
      },
    };
    setRegionStatuses(updatedStatuses);
    setLastSkipTypedTarget(wasSkipTyped ? currentTargetName : null);
    setNamedOrderList((prev) =>
      prev.includes(currentTargetName) ? prev : [...prev, currentTargetName]
    );
    setNamedTimestamps((prev) => ({ ...prev, [currentTargetName]: elapsedSeconds }));
    const parsedCorrectTerm = parseTermKey(currentTargetName);
    setFeedbackBanner({
      type: 'correct',
      text: parsedCorrectTerm
        ? `${formatDisplayItemName(currentTargetName)} (${parsedCorrectTerm.parentKeys
            .map((pk) => applyPhoneticNumberMapping(pk, phoneticConfig))
            .join(' & ')})`
        : formatDisplayItemName(currentTargetName),
    });

    const nextQueue = queue.filter((_, idx) => idx !== currentIndex);
    advanceOrFinish(nextQueue, updatedStatuses, currentIndex);
  }

  function handleSkipTypingAsCorrect() {
    if (!currentTargetName || isPaused || isFinished) return;
    setLastWrongSubmission(null);
    setLastGeoMistake(null);
    markCurrentAsCorrect(true);
    inputRef.current?.focus();
  }

  function handleMarkSkipTypedAsIncorrect() {
    if (!lastSkipTypedTarget) return;
    const targetName = lastSkipTypedTarget;
    const updatedStatuses: Record<string, RegionStatus> = {
      ...regionStatuses,
      [targetName]: {
        ...regionStatuses[targetName],
        state: 'missed',
      },
    };
    setRegionStatuses(updatedStatuses);
    setLastSkipTypedTarget(null);
    setFeedbackBanner({
      type: 'missed',
      text: `Marked ${formatDisplayItemName(targetName)} as INCORRECT`,
    });
    if (isFinished) {
      finishQuiz(updatedStatuses);
    } else {
      inputRef.current?.focus();
    }
  }

  function handleSkip() {
    if (!currentTargetName || queue.length <= 1) return;
    setSpecialRevealState(null);
    setCurrentIndex((prev) => (prev + 1) % queue.length);
    setInputValue('');
    inputRef.current?.focus();
  }

  function handleGiveUpCurrent() {
    if (effectivePlayMode === 'list-all') {
      const updatedStatuses: Record<string, RegionStatus> = { ...regionStatuses };
      for (const remName of queue) {
        updatedStatuses[remName] = {
          ...updatedStatuses[remName],
          state: 'missed',
        };
      }
      setRegionStatuses(updatedStatuses);
      finishQuiz(updatedStatuses);
      return;
    }

    if (!currentTargetName) return;
    const parsedRevealTerm = parseTermKey(currentTargetName);
    const revealParentKeys = parsedRevealTerm
      ? parsedRevealTerm.parentKeys
      : [currentTargetName];
    const revealParentKey = revealParentKeys[0] || currentTargetName;
    if (effectivePlayMode === 'click-named') {
      setLastClickedRegionName(revealParentKey);
      if (isDistancePinpointActive) {
        const c = subdivisionCentroids[revealParentKey] || [0, 0];
        setLastPinpointResult({
          lat: c[0],
          lng: c[1],
          targetName: currentTargetName,
          targetParentKeys: revealParentKeys,
          distKm: 0,
          score: 0,
          isRevealed: true,
        });
      }
    }
    const updatedStatuses: Record<string, RegionStatus> = {
      ...regionStatuses,
      [currentTargetName]: {
        ...regionStatuses[currentTargetName],
        state: 'missed',
      },
    };
    setRegionStatuses(updatedStatuses);
    setLastWrongSubmission({
      targetName: currentTargetName,
      typedText: 'REVEALED',
      targetFlagItem: currentFlagItem,
      guessedFlagItem: null,
      sceneSeed: `${currentTargetName}-${sessionSeed}`,
    });

    if (isSpecialCitiesQuiz) {
      setSpecialRevealState({ outcome: 'missed', typedText: 'REVEALED' });
      setFeedbackBanner({
        type: 'missed',
        text: `Revealed: ${currentTargetName} — Press ENTER for next country`,
      });
      return;
    }

    setFeedbackBanner({
      type: 'missed',
      text: parsedRevealTerm
        ? `Missed: ${formatDisplayItemName(currentTargetName)} (${revealParentKeys
            .map((pk) => applyPhoneticNumberMapping(pk, phoneticConfig))
            .join(' & ')})`
        : `Missed: ${formatDisplayItemName(currentTargetName)}`,
    });

    const nextQueue = queue.filter((_, idx) => idx !== currentIndex);
    advanceOrFinish(nextQueue, updatedStatuses, currentIndex);
  }

  function triggerLearnFlashReveal(clickedName: string, updateBanner: boolean = true) {
    const now = Date.now();
    setLearnFlashReveals((prev) => ({ ...prev, [clickedName]: now }));
    if (updateBanner) {
      setFeedbackBanner({
        type: 'correct',
        text: `FLASH CHECK: ${formatDisplayItemName(clickedName)}`,
      });
    }
    setTimeout(() => {
      setLearnFlashReveals((prev) => {
        if (prev[clickedName] !== now) return prev;
        const copy = { ...prev };
        delete copy[clickedName];
        return copy;
      });
    }, 2200);
  }

  function applyLearnClusterSelection(
    nextIndices: number[],
    practiceMode: 'flash' | 'type-highlighted' | 'click-named' | 'list-all' = learnSubPracticeMode
  ) {
    setActiveLearnClusterIndices(nextIndices);
    setLearnSubPracticeMode(practiceMode);
    const allNames =
      format === 'flag'
        ? (quiz.flagItems || []).map((f) => f.name)
        : format === 'map-point'
        ? (quiz.cityItems || []).map((c) => c.name)
        : Object.keys(featuresByName);

    const validIndices = nextIndices.filter((idx) => Boolean(learnClusters[idx]));
    const subset =
      validIndices.length > 0
        ? Array.from(new Set(validIndices.flatMap((idx) => learnClusters[idx].itemKeys)))
        : null;
    initializeSessionFromNames(allNames, subset, false);
  }

  function toggleLearnCluster(clusterIdx: number | null) {
    if (clusterIdx === null) {
      applyLearnClusterSelection([], learnSubPracticeMode);
      return;
    }
    const exists = activeLearnClusterIndices.includes(clusterIdx);
    const nextIndices = exists
      ? activeLearnClusterIndices.filter((i) => i !== clusterIdx)
      : [...activeLearnClusterIndices, clusterIdx].sort((a, b) => a - b);
    applyLearnClusterSelection(nextIndices, learnSubPracticeMode);
  }

  function handleTargetClickSelection(clickedName: string) {
    if (!hasStarted || isPaused) return;

    // Learn Mode: Click-on-Map Region Selection toggle takes priority
    if (settings.mode === 'learn' && isSelectingLearnRegions && learnClusters.length > 1) {
      const cIdx = itemToLearnClusterIndex.get(clickedName);
      if (cIdx !== undefined) {
        toggleLearnCluster(cIdx);
      }
      return;
    }

    // Learn Mode (Flash-Check on click)
    if (effectivePlayMode === 'learn') {
      triggerLearnFlashReveal(clickedName, true);
      return;
    }

    const clickedStatus = regionStatuses[clickedName]?.state;
    // In Type / List / Finished modes, tapping an already-missed (red) or correct (green) region flashes its name cleanly.
    // In active Click mode, ONLY flash without punishing if that region is actually highlighted as done (so clicking a wrong unhighlighted tile ALWAYS punishes you!).
    const isVisiblyMarkedDoneInClick =
      effectivePlayMode === 'click-named' &&
      !isFinished &&
      ((clickCompletedHighlight === 'all' &&
        (clickedStatus === 'correct' || clickedStatus === 'missed')) ||
        (clickCompletedHighlight === 'mistakes' && clickedStatus === 'missed'));

    if (
      isFinished ||
      (effectivePlayMode !== 'click-named' &&
        (clickedStatus === 'missed' || clickedStatus === 'correct')) ||
      isVisiblyMarkedDoneInClick
    ) {
      triggerLearnFlashReveal(clickedName, false);
      return;
    }

    // Mega Quiz List-All Active Region Selection Mode
    if (
      effectivePlayMode === 'list-all' &&
      isMegaQuiz &&
      activeMegaDisambiguationMode === 'click-active-region'
    ) {
      const meta = megaItemMetaMap[clickedName];
      if (meta) {
        setActiveSlotKey(meta.slotKey);
        setFeedbackBanner({
          type: 'correct',
          text: `Active Region Locked: ${meta.widerRegion}`,
        });
        setTimeout(() => inputRef.current?.focus(), 20);
      }
      return;
    }

    if (effectivePlayMode === 'list-all' || !currentTargetName) return;
    const currentStatus = regionStatuses[clickedName]?.state;

    if (effectivePlayMode === 'type-highlighted') {
      if (currentStatus === 'pending' && clickedName !== currentTargetName) {
        const idxInQueue = queue.indexOf(clickedName);
        if (idxInQueue !== -1) {
          setCurrentIndex(idxInQueue);
          inputRef.current?.focus();
        }
      }
      return;
    }

    const isTargetDecoy = currentTargetName.startsWith('__DECOY__:');
    const parsedTargetTerm = parseTermKey(currentTargetName);
    const targetParentKeys = parsedTargetTerm
      ? parsedTargetTerm.parentKeys
      : [currentTargetName];
    const targetParentKey = targetParentKeys[0] || currentTargetName;
    const matchMode = settings.clickIndividualTermMatch || 'all';
    const maxAttempts = settings.maxClickAttempts ?? 1; // 1 = default strict, 0 = infinite

    if (!isTargetDecoy && targetParentKeys.includes(clickedName)) {
      if (targetParentKeys.length > 1 && matchMode === 'all') {
        const nextClicked = clickedMultiTermParents.includes(clickedName)
          ? clickedMultiTermParents
          : [...clickedMultiTermParents, clickedName];
        setLastClickedRegionName(clickedName);
        if (nextClicked.length < targetParentKeys.length) {
          setClickedMultiTermParents(nextClicked);
          setFeedbackBanner({
            type: 'correct',
            text: `${formatDisplayItemName(currentTargetName)}: ${nextClicked.length}/${targetParentKeys.length} regions clicked`,
          });
          return;
        }
      }
      setLastClickedRegionName(clickedName);
      markCurrentAsCorrect();
    } else {
      const prevAttempts = regionStatuses[currentTargetName]?.attempts || 0;
      const nextAttempts = prevAttempts + 1;
      const isOutOfAttempts = maxAttempts > 0 && nextAttempts >= maxAttempts;

      if (isOutOfAttempts) {
        setLastClickedRegionName(targetParentKey);
        const updatedStatuses: Record<string, RegionStatus> = {
          ...regionStatuses,
          [currentTargetName]: {
            name: currentTargetName,
            state: 'missed',
            attempts: nextAttempts,
          },
        };
        setRegionStatuses(updatedStatuses);
        setLastWrongSubmission({
          targetName: currentTargetName,
          typedText: clickedName,
        });
        setFeedbackBanner({
          type: 'missed',
          text: isTargetDecoy
            ? `${formatDisplayItemName(currentTargetName)} was a DECOY (not on map)`
            : `Selected ${formatDisplayItemName(clickedName)} (target: ${formatDisplayItemName(
                currentTargetName
              )}${
                parsedTargetTerm
                  ? ` — ${targetParentKeys
                      .map((pk) => applyPhoneticNumberMapping(pk, phoneticConfig))
                      .join(' & ')}`
                  : ''
              })`,
        });
        const nextQueue = queue.filter((_, idx) => idx !== currentIndex);
        advanceOrFinish(nextQueue, updatedStatuses, currentIndex);
      } else {
        setRegionStatuses({
          ...regionStatuses,
          [currentTargetName]: {
            name: currentTargetName,
            state: 'pending',
            attempts: nextAttempts,
          },
        });
        const remaining = maxAttempts > 0 ? maxAttempts - nextAttempts : null;
        setFeedbackBanner({
          type: 'missed',
          text:
            remaining !== null
              ? `Selected ${formatDisplayItemName(clickedName)} — ${remaining} attempt${
                  remaining === 1 ? '' : 's'
                } left for ${formatDisplayItemName(currentTargetName)}`
              : `Selected ${formatDisplayItemName(clickedName)} — try again for ${formatDisplayItemName(
                  currentTargetName
                )}`,
        });
      }
    }
  }

  function handleDecoyButtonClick() {
    if (!hasStarted || isFinished || isPaused || !currentTargetName) return;
    if (currentTargetName.startsWith('__DECOY__:')) {
      markCurrentAsCorrect();
    } else {
      handleTargetClickSelection('Not on Map (Decoy)');
    }
  }

  // Always-fresh ref so Leaflet onEachFeature click listeners never fire with stale closures
  const clickHandlerRef = useRef(handleTargetClickSelection);
  clickHandlerRef.current = handleTargetClickSelection;

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Tab') {
      e.preventDefault();
      if (effectivePlayMode !== 'list-all') {
        handleSkip();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (
        isSpecialCitiesQuiz ||
        settings.typingMatchMode === 'enter-submit' ||
        effectivePlayMode === 'list-all'
      ) {
        handleEnterSubmit();
      }
    }
  }

  function toggleFlagFilter(filterId: FlagFilterId) {
    const currentFilters = settings.flagFilters || [];
    const conflict = getConflictingFilter(filterId, currentFilters);
    if (conflict) return;

    const isSelected = currentFilters.includes(filterId);
    const nextFilters = isSelected
      ? currentFilters.filter((id) => id !== filterId)
      : [...currentFilters, filterId];

    setSettings((s) => ({
      ...s,
      flagFilters: nextFilters,
    }));
  }

  const totalCount = Object.keys(regionStatuses).length;
  const correctCount = Object.values(regionStatuses).filter(
    (s) => s.state === 'correct'
  ).length;
  const missedCount = Object.values(regionStatuses).filter(
    (s) => s.state === 'missed'
  ).length;
  const answeredCount = correctCount + missedCount;
  const currentAccuracy =
    answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 100;

  // Surrounded unnamed items in Mega Quiz List-All mode (indicator dot when all spatial neighbors are named)
  const surroundedUnnamedKeys = useMemo(() => {
    const set = new Set<string>();
    if (!isMegaQuiz || effectivePlayMode !== 'list-all' || correctCount === 0) return set;
    for (const [k, st] of Object.entries(regionStatuses)) {
      if (st.state !== 'pending') continue;
      const neighbors = megaSpatialNeighbors[k];
      if (!neighbors || neighbors.length === 0) continue;
      const allNeighborsNamed = neighbors.every(
        (nb) => regionStatuses[nb]?.state === 'correct'
      );
      if (allNeighborsNamed) {
        set.add(k);
      }
    }
    return set;
  }, [isMegaQuiz, effectivePlayMode, correctCount, regionStatuses, megaSpatialNeighbors]);

  // Active Slot Progress for Mega Quiz click-active-region mode
  const activeSlotStats = useMemo(() => {
    if (!isMegaQuiz || !activeSlotKey) return null;
    const keysInSlot = Object.keys(megaItemMetaMap).filter(
      (k) => megaItemMetaMap[k]?.slotKey === activeSlotKey
    );
    if (keysInSlot.length === 0) return null;
    const namedInSlot = keysInSlot.filter(
      (k) => regionStatuses[k]?.state === 'correct'
    ).length;
    const widerLabel = megaItemMetaMap[keysInSlot[0]]?.widerRegion || activeSlotKey;
    const pct = Math.round((namedInSlot / keysInSlot.length) * 100);
    return {
      slotKey: activeSlotKey,
      widerLabel,
      named: namedInSlot,
      total: keysInSlot.length,
      pct,
    };
  }, [isMegaQuiz, activeSlotKey, megaItemMetaMap, regionStatuses]);

  const alphabeticalAllNames = useMemo(
    () =>
      Object.keys(regionStatuses).sort((a, b) =>
        formatDisplayItemName(a).localeCompare(formatDisplayItemName(b), undefined, {
          sensitivity: 'base',
        })
      ),
    [regionStatuses, megaItemMetaMap, isMegaQuiz]
  );

  const allQuizItemsForDisplay = useMemo(() => {
    if (format === 'flag' && quiz.flagItems) {
      return quiz.flagItems.map((f) => f.name).sort((a, b) => a.localeCompare(b));
    }
    if (format === 'special-country-cities') {
      return specialCitiesItems.map((i) => i.countryName).sort((a, b) => a.localeCompare(b));
    }
    if (format === 'map-point' && quiz.cityItems) {
      return quiz.cityItems.map((c) => c.name).sort((a, b) => a.localeCompare(b));
    }
    return Object.keys(featuresByName)
      .map((k) => formatDisplayItemName(k))
      .sort((a, b) => a.localeCompare(b));
  }, [format, quiz.flagItems, quiz.cityItems, specialCitiesItems, featuresByName, megaItemMetaMap]);

  const formatClock = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
  };

  const targetRotationDeg = useMemo(() => {
    if (!settings.randomRotation || !currentTargetName) return 0;
    let hash = sessionSeed % 9973;
    for (let i = 0; i < currentTargetName.length; i++) {
      hash = (hash * 31 + currentTargetName.charCodeAt(i)) % 100000;
    }
    return 25 + (hash % 310);
  }, [settings.randomRotation, currentTargetName, sessionSeed]);

  const isolatedSvgPath = useMemo(() => {
    if (
      settings.mapDisplayStyle !== 'isolated-shape' ||
      !currentTargetName ||
      !featuresByName[currentTargetName]
    ) {
      return '';
    }
    return featuresToSvgPath(
      featuresByName[currentTargetName],
      600,
      420,
      36,
      targetRotationDeg
    );
  }, [settings.mapDisplayStyle, currentTargetName, featuresByName, targetRotationDeg]);

  const unitVectors = useMemo(() => {
    if (settings.mapDisplayStyle !== 'unit-vectors' || !currentTargetName) {
      return [];
    }
    return computeClosestUnitVectors(
      currentTargetName,
      subdivisionCentroids,
      settings.vectorNeighborsCount
    );
  }, [
    settings.mapDisplayStyle,
    currentTargetName,
    subdivisionCentroids,
    settings.vectorNeighborsCount,
  ]);

  const disjointHalosGeoJson = useMemo<GeoJSON.FeatureCollection | null>(() => {
    if (!settings.showDisjointHalos || !effectiveGeoJsonData || format !== 'map-polygon') {
      return null;
    }
    return computeDisjointOrSmallHalosGeoJson(
      effectiveGeoJsonData,
      quiz.nameProperty || 'name'
    );
  }, [settings.showDisjointHalos, effectiveGeoJsonData, format, quiz.nameProperty]);

  const polygonAdjacencyMap = useMemo<Record<string, string[]>>(() => {
    if (settings.mapDisplayStyle !== 'neighbor-deduction' || !effectiveGeoJsonData) {
      return {};
    }
    return computePolygonAdjacencyMap(
      effectiveGeoJsonData,
      quiz.nameProperty || 'name'
    );
  }, [settings.mapDisplayStyle, effectiveGeoJsonData, quiz.nameProperty]);

  const currentNeighborPrompt = useMemo(() => {
    if (settings.mapDisplayStyle !== 'neighbor-deduction' || !currentTargetName) {
      return null;
    }
    return computeMinimalDisambiguatingNeighbors(
      currentTargetName,
      polygonAdjacencyMap,
      settings.neighborDeductionScope || 'minimal'
    );
  }, [
    settings.mapDisplayStyle,
    currentTargetName,
    polygonAdjacencyMap,
    settings.neighborDeductionScope,
  ]);

  const isDistancePinpointActive =
    settings.mapDisplayStyle === 'gmaps-pinpoint' ||
    (settings.mapDisplayStyle === 'minefield-no-outlines' &&
      Boolean(settings.minefieldDistanceScoring));

  const handlePinpointMapClick = (lat: number, lng: number) => {
    if (
      !hasStarted ||
      isFinished ||
      !isDistancePinpointActive ||
      !currentTargetName
    ) {
      return;
    }
    const parsedTargetTerm = parseTermKey(currentTargetName);
    const targetParentKeys = parsedTargetTerm
      ? parsedTargetTerm.parentKeys
      : [currentTargetName];
    let minKm = Infinity;
    for (const pk of targetParentKeys) {
      const feats = featuresByName[pk] || [];
      for (const f of feats) {
        const d = computeDistanceToFeatureKm(lat, lng, f);
        if (d < minKm) minKm = d;
      }
    }
    const bbox = effectiveGeoJsonData
      ? computeFeatureCollectionBBox(effectiveGeoJsonData)
      : null;
    const spanKm = bbox
      ? Math.max(
          40,
          Math.hypot(bbox.maxLon - bbox.minLon, bbox.maxLat - bbox.minLat) * 111
        )
      : 300;
    const decayScaleKm = Math.max(20, spanKm * 0.14);
    const score =
      minKm <= 0.001
        ? 100
        : Math.max(0, Math.round(100 * Math.exp(-minKm / decayScaleKm)));

    const nextScores = [...pinpointScores, score];
    setPinpointScores(nextScores);
    setLastPinpointResult({
      lat,
      lng,
      targetName: currentTargetName,
      targetParentKeys,
      distKm: minKm,
      score,
    });

    const isGood = score >= 60;
    const updatedStatuses: Record<string, RegionStatus> = {
      ...regionStatuses,
      [currentTargetName]: {
        ...regionStatuses[currentTargetName],
        state: isGood ? 'correct' : 'missed',
      },
    };
    setRegionStatuses(updatedStatuses);
    setFeedbackBanner({
      type: isGood ? 'correct' : 'missed',
      text:
        minKm <= 0.001
          ? `Inside ${formatDisplayItemName(currentTargetName)}! (100% — Avg: ${Math.round(
              nextScores.reduce((a, b) => a + b, 0) / nextScores.length
            )}%)`
          : `${minKm.toFixed(1)} km from ${formatDisplayItemName(
              currentTargetName
            )} (+${score}% — Avg: ${Math.round(
              nextScores.reduce((a, b) => a + b, 0) / nextScores.length
            )}%)`,
    });

    const nextQueue = queue.filter((_, idx) => idx !== currentIndex);
    advanceOrFinish(nextQueue, updatedStatuses, currentIndex);
    if (settings.pinpointResetZoom) {
      window.setTimeout(() => setFitTrigger((t) => t + 1), 650);
    }
  };

  const maxNeighbors = Math.max(1, totalCount - 1);
  const activeFlagDisplayMode: FlagDisplayMode = settings.flagDisplayMode || 'standard';
  const activeFlagFilters: FlagFilterId[] = settings.flagFilters || [];
  const activeStreetViewIntensity: number = settings.flagStreetViewIntensity ?? 55;
  const activeStreetViewPixelation: number = settings.flagStreetViewPixelation ?? 0;
  const activeRealWorldScene: RealWorldFlagScene = settings.flagRealWorldScene || 'random';
  const activeHangingFoldLevel: HangingFlagFoldLevel = settings.flagHangingFoldLevel || 'windy';

  const showInteractiveMap =
    !isFlagQuiz &&
    !isSpecialCitiesQuiz &&
    !loading &&
    (effectivePlayMode === 'learn' ||
      effectivePlayMode === 'click-named' ||
      (effectivePlayMode === 'list-all' && activeListAllDisplayStyle !== 'no-map-list') ||
      (effectivePlayMode === 'type-highlighted' &&
        settings.mapDisplayStyle !== 'isolated-shape' &&
        settings.mapDisplayStyle !== 'unit-vectors' &&
        settings.mapDisplayStyle !== 'neighbor-deduction'));

  const clickCompletedHighlight: 'last' | 'none' | 'mistakes' | 'all' =
    settings.clickCompletedHighlight || 'last';
  const isDiscontinuousPointsMode = Boolean(
    quiz.isDiscontinuous && settings.discontinuousDisplayMode === 'points'
  );
  const useCanvasRenderer =
    isMegaQuiz || (geoJsonData?.features.length ?? 0) > 120;
  const mapRenderer = useMemo(
    () => (useCanvasRenderer ? L.canvas({ padding: 0.5 }) : L.svg({ padding: 0.5 })),
    [useCanvasRenderer]
  );

  // Topology key: ONLY changes when the underlying GeoJSON geometry or interactivity changes (avoids destroying & rebuilding 3,600+ polygons on every click/answer!)
  const mapTopologyKey = `${quiz.id}-${quiz.filterValue || 'all'}-${effectiveGeoJsonData?.features.length ?? 0}-${settings.discontinuousDisplayMode || 'polygons'}-${settings.voronoiStyle || 'smooth'}-${settings.voronoiConformBorders !== false}-${Boolean(voronoiGeoJsonData)}-${Boolean(smoothVoronoiGeoJsonData)}-${activeDigitLevel ?? 'max'}-${JSON.stringify(slotOverrides)}-${Boolean(isDistancePinpointActive)}-${showHydroOverlay}`;

  const mapLayerSyncKey = `${quiz.id}-${quiz.filterValue || 'all'}-${currentIndex}-${answeredCount}-${effectivePlayMode}-${settings.mapDisplayStyle}-${clickCompletedHighlight}-${lastClickedRegionName || 'none'}-${clickedMultiTermParents.join(',') || 'none'}-${lastPinpointResult?.targetName || 'none'}-${Boolean(lastPinpointResult?.isRevealed)}-${Boolean(settings.isolateTargetInCountry)}-${Boolean(settings.showDisjointHalos)}-${settings.nativeScriptMode || 'off'}-${activeListAllDisplayStyle}-${Boolean(settings.listAllShowOuterBorder ?? true)}-${hasStarted}-${showHydroOverlay}-${quizBaseTileLayer}-${activeDigitLevel ?? 'max'}-${activeLearnClusterIndices.join(',') || 'all'}-${learnPartitionMethod}-${activeSlotKey ?? 'none'}-${JSON.stringify(slotOverrides)}-${Object.keys(regionStatuses).length}`;

  const subdivisionStyleFnRef = useRef<((feature?: GeoJSON.Feature) => L.PathOptions) | null>(null);

  // Fast in-place style refresh on the mounted GeoJSON layer (instant canvas repaint without remounting)
  useEffect(() => {
    const layer = subdivisionsGeoJsonRef.current;
    if (!layer || !subdivisionStyleFnRef.current) return;
    layer.setStyle((feature) =>
      subdivisionStyleFnRef.current ? subdivisionStyleFnRef.current(feature) : {}
    );
  }, [
    mapLayerSyncKey,
    learnFlashReveals,
    lastPinpointResult,
    isFinished,
    isDiscontinuousPointsMode,
  ]);

  return (
    <div className="flex flex-col min-h-[calc(100dvh-56px)] sm:h-[calc(100dvh-56px)] bg-slate-950 text-slate-100 sm:overflow-hidden font-mono">
      {/* Compact Technical HUD Bar */}
      <div className="bg-slate-900 border-b border-slate-800 px-2.5 py-1.5 sm:px-5 sm:py-2 flex flex-wrap items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={onExit}
            className="inline-flex items-center gap-1 px-2 py-1 sm:px-2.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">ESC</span>
          </button>
          <div className="flex items-center gap-2 min-w-0">
            {quizFlagIcon && (
              <img
                src={quizFlagIcon}
                alt=""
                className="w-5 h-3.5 object-cover rounded-[2px] border border-slate-700 shrink-0"
              />
            )}
            <h2 className="text-xs sm:text-sm font-bold text-white truncate max-w-[165px] sm:max-w-none">
              {quiz.title}
            </h2>
            <span
              onClick={
                isOwnerMode && onToggleVerified
                  ? () => onToggleVerified(quiz.id)
                  : undefined
              }
              title={
                isOwnerMode
                  ? 'Click to toggle Verified Data status (Owner Mode)'
                  : isQuizVerified
                  ? 'Human-verified dataset'
                  : 'Unverified automated dataset'
              }
              className={`hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] rounded border shrink-0 ${
                isOwnerMode ? 'cursor-pointer hover:opacity-80' : ''
              } ${
                isQuizVerified
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-bold'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
              }`}
            >
              {isQuizVerified ? (
                <>
                  <ShieldCheck className="w-3 h-3" />
                  VERIFIED DATA
                </>
              ) : (
                <>
                  <ShieldAlert className="w-3 h-3" />
                  UNVERIFIED DATA
                </>
              )}
            </span>
            {isUntrackedDrill && (
              <span className="px-1.5 py-0.5 text-[10px] rounded bg-amber-500/20 border border-amber-400/50 text-amber-300 font-bold shrink-0">
                UNTRACKED DRILL
              </span>
            )}
          </div>
        </div>

        {/* PLAY + PAUSE + PROGRESS + OPTIONS + Map Controls */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => {
              setIsInternalDrillMissed(false);
              startOrRestartQuiz(practiceSubset, hasStarted);
            }}
            className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition cursor-pointer"
          >
            <Play className="w-3 h-3 fill-current" />
            <span>{hasStarted ? 'RESTART' : 'PLAY'}</span>
          </button>

          {isMegaQuiz && hasStarted && !isFinished && (
            <button
              onClick={togglePauseMegaQuiz}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-bold border transition cursor-pointer ${
                isPaused
                  ? 'bg-emerald-600 border-emerald-400 text-white'
                  : 'bg-amber-500/20 border-amber-400/50 text-amber-300 hover:bg-amber-500/30'
              }`}
            >
              {isPaused ? (
                <>
                  <Play className="w-3 h-3 fill-current" />
                  <span>RESUME</span>
                </>
              ) : (
                <>
                  <Pause className="w-3 h-3" />
                  <span>PAUSE</span>
                </>
              )}
            </button>
          )}

          {isMegaQuiz && (
            <button
              onClick={() => setShowMegaProgressPanel((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded text-xs font-bold border transition cursor-pointer ${
                showMegaProgressPanel
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-emerald-300 hover:bg-slate-700'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Progress</span>
            </button>
          )}

          {maxAreaCodeDigits && (
            <div className="inline-flex items-center rounded bg-slate-950 border border-slate-700 p-0.5 text-[11px]">
              <span className="px-1.5 text-slate-400 font-bold hidden md:inline">Digits:</span>
              {([1, 2, 3] as const)
                .filter((lvl) => lvl <= maxAreaCodeDigits)
                .map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => handleChangeAreaCodeDigitLevel(lvl)}
                    className={`px-2 py-0.5 rounded font-bold transition cursor-pointer ${
                      activeDigitLevel === lvl
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                    title={`Practice ${lvl}-digit area code level`}
                  >
                    {lvl}D
                  </button>
                ))}
            </div>
          )}

          <button
            onClick={() => setShowOptionsPanel((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded text-xs font-bold border transition cursor-pointer ${
              showOptionsPanel
                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Options</span>
          </button>

          {showInteractiveMap && (
            <>
              {/* Translucent Google Map / Satellite Base Overlay Toggle */}
              <button
                onClick={() =>
                  setQuizBaseTileLayer((prev) =>
                    prev === 'none' ? 'roadmap' : prev === 'roadmap' ? 'hybrid' : 'none'
                  )
                }
                title="Cycle Map Background: Solid Dark → Translucent Google Map → Translucent Google Satellite"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs border transition cursor-pointer ${
                  quizBaseTileLayer === 'roadmap'
                    ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300 font-bold'
                    : quizBaseTileLayer === 'hybrid'
                    ? 'bg-amber-500/20 border-amber-500/50 text-amber-300 font-bold'
                    : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span className="hidden md:inline">
                  {quizBaseTileLayer === 'roadmap'
                    ? 'Google Map'
                    : quizBaseTileLayer === 'hybrid'
                    ? 'Satellite'
                    : 'Base Map'}
                </span>
              </button>

              {/* Major Highways / Arteries Overlay Toggle (No Place Names — L1 Arteries → L2 Highways → L3 Secondary) */}
              <button
                onClick={() =>
                  setRoadOverlayLevel((prev) => ((prev + 1) % 4) as 0 | 1 | 2 | 3)
                }
                title="Cycle Major Roads Overlay (no place names): Off → L1 Major Arteries → L2 Highways → L3 All Main Roads"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs border transition cursor-pointer ${
                  roadOverlayLevel === 1
                    ? 'bg-amber-500/20 border-amber-400 text-amber-300 font-bold'
                    : roadOverlayLevel === 2
                    ? 'bg-orange-500/20 border-orange-400 text-orange-300 font-bold'
                    : roadOverlayLevel === 3
                    ? 'bg-sky-500/20 border-sky-400 text-sky-300 font-bold'
                    : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span className="hidden md:inline">
                  {roadOverlayLevel === 0
                    ? 'Roads'
                    : roadOverlayLevel === 1
                    ? 'Roads: L1'
                    : roadOverlayLevel === 2
                    ? 'Roads: L2'
                    : 'Roads: L3'}
                </span>
              </button>

              {Boolean(subQuizOutlinesGeoJson) && !isRiverOrLineQuiz && (
                <button
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      showBroaderRegionBorders: !Boolean(s.showBroaderRegionBorders),
                    }))
                  }
                  title="Toggle State / Broader Region Division Lines"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs border transition cursor-pointer ${
                    Boolean(settings.showBroaderRegionBorders)
                      ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-300 font-bold'
                      : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Sub-Borders</span>
                </button>
              )}

              {!isRiverOrLineQuiz && format === 'map-polygon' && (
                <button
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      showDisjointHalos: !Boolean(s.showDisjointHalos),
                    }))
                  }
                  title="Show broader dotted outline & clickable faint infill around small or disjoint island subdivisions"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs border transition cursor-pointer ${
                    Boolean(settings.showDisjointHalos)
                      ? 'bg-amber-500/20 border-amber-400 text-amber-300 font-bold'
                      : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Focus className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Halos</span>
                </button>
              )}

              {hasNativeScripts && (
                <>
                  <button
                    onClick={() =>
                      setSettings((s) => {
                        const cur = s.nativeScriptMode || 'off';
                        const next: NativeScriptDisplayMode =
                          cur === 'off' ? 'native-only' : cur === 'native-only' ? 'both' : 'off';
                        return { ...s, nativeScriptMode: next };
                      })
                    }
                    title="Cycle Native Script display: English Only → Native Script Only → Both"
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs border transition cursor-pointer ${
                      (settings.nativeScriptMode || 'off') !== 'off'
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 font-bold'
                        : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">
                      {settings.nativeScriptMode === 'native-only'
                        ? 'Script: Native'
                        : settings.nativeScriptMode === 'both'
                        ? 'Script: Both'
                        : 'Script: EN'}
                    </span>
                  </button>
                  {(settings.nativeScriptMode || 'off') !== 'off' && (
                    <button
                      onClick={() =>
                        setSettings((s) => ({
                          ...s,
                          randomNativeFont: !s.randomNativeFont,
                        }))
                      }
                      title="Randomize font family on each native script prompt"
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs border transition cursor-pointer ${
                        settings.randomNativeFont
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-bold'
                          : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Shuffle className="w-3 h-3" />
                      <span className="hidden md:inline">
                        {settings.randomNativeFont ? 'Fonts: Rnd' : 'Fonts'}
                      </span>
                    </button>
                  )}
                </>
              )}

              {!isRiverOrLineQuiz && (
                <button
                  onClick={() => setShowHydroOverlay((v) => !v)}
                  title="Toggle Local Major Water Bodies"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs border transition cursor-pointer ${
                    showHydroOverlay
                      ? 'bg-sky-500/20 border-sky-500/50 text-sky-300'
                      : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Droplets className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Hydro</span>
                </button>
              )}

              {/* AUTO-CENTRE / AUTO-ZOOM is strictly restricted to type-highlighted mode where the target location is already given */}
              {effectivePlayMode === 'type-highlighted' && (
                <button
                  onClick={() =>
                    setAutoCameraMode((prev) =>
                      prev === 'off' ? 'center' : prev === 'center' ? 'zoom' : 'off'
                    )
                  }
                  title="Cycle camera assist: Off → Auto-Centre → Auto-Zoom"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs border transition cursor-pointer ${
                    autoCameraMode === 'center'
                      ? 'bg-sky-500/20 border-sky-500/50 text-sky-300'
                      : autoCameraMode === 'zoom'
                      ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-300'
                      : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Focus className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">
                    {autoCameraMode === 'center'
                      ? 'Auto-Centre'
                      : autoCameraMode === 'zoom'
                      ? 'Auto-Zoom'
                      : 'Auto-Zoom'}
                  </span>
                </button>
              )}

              {isDistancePinpointActive && (
                <button
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      pinpointResetZoom: !Boolean(s.pinpointResetZoom),
                    }))
                  }
                  title="Automatically zoom back out after each click"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs border transition cursor-pointer ${
                    Boolean(settings.pinpointResetZoom)
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 font-bold'
                      : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">
                    Reset Zoom: {settings.pinpointResetZoom ? 'On' : 'Off'}
                  </span>
                </button>
              )}

              {effectivePlayMode === 'list-all' &&
                hasStarted &&
                !isFinished &&
                format === 'map-polygon' && (
                  <button
                    onClick={triggerFlashMissing}
                    title="Flash '!' markers over all missing items on the map"
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs border transition cursor-pointer ${
                      flashMissingActive
                        ? 'bg-rose-500/25 border-rose-400 text-rose-200 font-bold'
                        : 'bg-slate-800/80 border-slate-700 text-rose-300 hover:bg-rose-500/15 hover:border-rose-500/40'
                    }`}
                  >
                    <span className="font-black text-xs leading-none">!</span>
                    <span className="hidden md:inline">Flash Missing</span>
                  </button>
                )}

              <button
                onClick={() => setFitTrigger((t) => t + 1)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs bg-slate-800/80 border border-slate-700 text-slate-400 hover:text-slate-200 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Fit</span>
              </button>
            </>
          )}
        </div>

        {/* Score & Clock */}
        <div className="flex items-center gap-1.5 sm:gap-2 text-xs">
          <div className="flex items-center gap-1 px-2 py-1 rounded bg-slate-950 border border-slate-800">
            {isBlindListAll && !isFinished ? (
              <span className="text-amber-300 font-bold">BLIND (? / ?)</span>
            ) : (
              <>
                <span className="text-emerald-400 font-bold">{correctCount}</span>
                <span className="text-slate-600">/</span>
                <span className="text-slate-300">{totalCount}</span>
                <span className="text-slate-400 hidden sm:inline ml-0.5">
                  ({currentAccuracy}%)
                </span>
              </>
            )}
          </div>
          <div
            className={`flex items-center gap-1 px-2 py-1 rounded bg-slate-950 border ${
              isPaused
                ? 'border-amber-500/50 text-amber-300 font-bold'
                : 'border-slate-800 text-slate-300'
            }`}
          >
            <Clock className="w-3.5 h-3.5 text-indigo-400" />
            {formatClock(elapsedSeconds)}
            {isPaused && <span className="text-[10px] ml-1">[PAUSED]</span>}
          </div>
        </div>
      </div>

      {/* LEARN MODE GROUP SELECTOR & SUB-PRACTICE BAR */}
      {hasStarted && !isFinished && !loading && settings.mode === 'learn' && (
        <div className="relative bg-slate-900/95 border-b border-slate-800 px-3 py-1.5 z-[60] flex flex-col gap-1.5">
          <div className="max-w-5xl mx-auto w-full flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold text-[11px]">
                <BookOpen className="w-3 h-3" />
                Learn Mode
              </span>
              {(naturalPartitionInfo || provincePartitionInfo || code1PartitionInfo || code2PartitionInfo) && (
                <select
                  value={learnPartitionMethod}
                  onChange={(e) => {
                    const nextMethod = e.target.value as
                      | 'equal-count'
                      | 'natural'
                      | 'province'
                      | 'code1'
                      | 'code2';
                    setLearnPartitionMethod(nextMethod);
                    setIsSelectingLearnRegions(false);
                    applyLearnClusterSelection([], learnSubPracticeMode);
                  }}
                  className="bg-slate-950 border border-slate-700 rounded px-2 py-0.5 text-[11px] text-emerald-300 font-bold focus:outline-none focus:border-emerald-500"
                >
                  <option value="equal-count">
                    Equal-Count Partition ({learnClusterCount} Region{learnClusterCount > 1 ? 's' : ''})
                  </option>
                  {code1PartitionInfo && (
                    <option value="code1">{code1PartitionInfo.label}</option>
                  )}
                  {code2PartitionInfo && (
                    <option value="code2">{code2PartitionInfo.label}</option>
                  )}
                  {naturalPartitionInfo && (
                    <option value="natural">{naturalPartitionInfo.label}</option>
                  )}
                  {provincePartitionInfo && (
                    <option value="province">{provincePartitionInfo.label}</option>
                  )}
                </select>
              )}
              <span className="text-slate-400 hidden sm:inline">
                {learnSubPracticeMode === 'flash'
                  ? 'Click any item to reveal its name for 1.8s'
                  : activeLearnClusterIndices.length > 0
                  ? `Practicing ${activeLearnClusterIndices.length} selected region${
                      activeLearnClusterIndices.length > 1 ? 's' : ''
                    }`
                  : 'Practicing All Items'}
              </span>
              {isFlagQuiz && (
                <button
                  type="button"
                  onClick={() => setLearnFlagShuffleSeed((s) => s + 1)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-400/50 text-indigo-200 text-[11px] font-bold transition cursor-pointer"
                  title="Randomize flag/plate grid order"
                >
                  <Shuffle className="w-3 h-3" />
                  Shuffle Order
                </button>
              )}
            </div>

            {/* Drill Mode Selector for Selected Regions */}
            <div className="flex items-center gap-1">
              <span className="text-[10px] text-slate-500 mr-1">Practice Mode:</span>
              {(
                [
                  { id: 'flash', label: 'Flash Click' },
                  { id: 'type-highlighted', label: 'Type' },
                  { id: 'click-named', label: 'Click' },
                  { id: 'list-all', label: 'List' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => applyLearnClusterSelection(activeLearnClusterIndices, m.id)}
                  className={`px-2 py-0.5 rounded text-[11px] font-bold border transition cursor-pointer ${
                    learnSubPracticeMode === m.id
                      ? 'bg-emerald-600 border-emerald-400 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {learnClusters.length > 1 && (
            <div className="max-w-5xl mx-auto w-full flex flex-wrap items-center gap-1.5 pb-0.5 relative">
              {!isFlagQuiz ? (
                <>
                  {/* Click-on-Map Region Selection Toggle */}
                  <button
                    type="button"
                    onClick={() => setIsSelectingLearnRegions((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-bold border transition cursor-pointer ${
                      isSelectingLearnRegions
                        ? 'bg-amber-500 border-amber-300 text-slate-950 shadow'
                        : 'bg-slate-950 hover:bg-slate-900 border-indigo-500/50 text-indigo-200'
                    }`}
                  >
                    <Focus className="w-3.5 h-3.5" />
                    <span>
                      {isSelectingLearnRegions
                        ? 'Done Selecting (Click Map)'
                        : 'Select Regions'}
                    </span>
                  </button>

                  <span className="text-[11px] text-slate-400">
                    {activeLearnClusterIndices.length === 0
                      ? `All ${learnClusters.length} regions active`
                      : `${activeLearnClusterIndices.length} of ${learnClusters.length} selected`}
                  </span>

                  {activeLearnClusterIndices.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        toggleLearnCluster(null);
                        setIsSelectingLearnRegions(false);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-bold text-slate-200 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      All Regions
                    </button>
                  )}

                  {isSelectingLearnRegions && (
                    <span className="text-[11px] text-amber-300 font-bold">
                      Click any region on the map to add or remove it
                    </span>
                  )}
                </>
              ) : (
                <>
                  <span className="text-[10px] text-slate-500 shrink-0">
                    Groups ({learnClusters.length}):
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleLearnCluster(null)}
                    className={`px-2 py-0.5 rounded text-[11px] font-bold border shrink-0 cursor-pointer ${
                      activeLearnClusterIndices.length === 0
                        ? 'bg-indigo-600 border-indigo-400 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    All ({totalCount})
                  </button>
                  {learnClusters.map((c, idx) => {
                    const isSelected = activeLearnClusterIndices.includes(idx);
                    return (
                      <button
                        key={c.clusterIndex}
                        type="button"
                        onClick={() => toggleLearnCluster(idx)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold border shrink-0 cursor-pointer ${
                          isSelected
                            ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {c.label}
                      </button>
                    );
                  })}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* MEGA QUIZ CLICK-ACTIVE-REGION FOCUS BAR */}
      {hasStarted &&
        !isFinished &&
        !loading &&
        isMegaQuiz &&
        effectivePlayMode === 'list-all' &&
        activeMegaDisambiguationMode === 'click-active-region' && (
          <div className="bg-slate-950 border-b border-indigo-500/30 px-3 py-1.5 z-10">
            <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 font-bold text-[10px]">
                  ACTIVE_REGION_LOCK
                </span>
                {activeSlotStats ? (
                  <span className="text-white font-bold">
                    Current Region: <span className="text-amber-300">{activeSlotStats.widerLabel}</span>{' '}
                    — {activeSlotStats.named}/{activeSlotStats.total} ({activeSlotStats.pct}% done)
                  </span>
                ) : (
                  <span className="text-amber-300">
                    Click any country / state / LGA on the map to lock focus to that region!
                  </span>
                )}
              </div>

              {activeSlotStats && (
                <div className="w-36 h-2 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
                  <div
                    className="h-full bg-emerald-500 transition-all"
                    style={{ width: `${activeSlotStats.pct}%` }}
                  />
                </div>
              )}
            </div>
          </div>
        )}

      {/* Feedback Banner & Wrong Flag Comparison (placed ABOVE the Prompt Bar so the Typing/Click Bar always sits directly above the map!) */}
      {hasStarted && !isFinished && !loading && effectivePlayMode !== 'learn' && (feedbackBanner || (isFlagQuiz && lastWrongSubmission && lastWrongSubmission.targetFlagItem)) && (
        <div className="bg-slate-900/95 border-b border-slate-800 px-2.5 py-1.5 sm:px-5 z-10 space-y-1.5">
          {feedbackBanner && (
            <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
              <div
                className={`w-full px-3 py-1 rounded-lg text-xs flex flex-wrap items-center justify-between gap-2 ${
                  feedbackBanner.type === 'correct'
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : feedbackBanner.type === 'skipped'
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                    : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {feedbackBanner.type === 'correct' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                  )}
                  {isFlagQuiz &&
                    feedbackBanner.type === 'missed' &&
                    lastWrongSubmission?.targetFlagItem && (
                      <img
                        src={resolveAssetUrl(lastWrongSubmission.targetFlagItem.imageUrl)}
                        alt={lastWrongSubmission.targetFlagItem.name}
                        className="h-8 w-auto rounded border border-slate-700 shrink-0"
                      />
                    )}
                  <span className="truncate">
                    {feedbackBanner.type === 'missed' &&
                    effectivePlayMode !== 'click-named' &&
                    lastWrongSubmission &&
                    lastWrongSubmission.typedText !== 'REVEALED'
                      ? (() => {
                          const targetLabel = formatDisplayItemName(lastWrongSubmission.targetName);
                          const diffSegs = computeTypoDiffSegments(
                            lastWrongSubmission.typedText,
                            targetLabel
                          );
                          if (!diffSegs) return feedbackBanner.text;
                          return (
                            <>
                              Incorrect (&quot;
                              {diffSegs.map((seg, idx) =>
                                seg.isWrong ? (
                                  <strong
                                    key={idx}
                                    className="font-black text-white underline decoration-amber-400"
                                  >
                                    {seg.text}
                                  </strong>
                                ) : (
                                  <span key={idx}>{seg.text}</span>
                                )
                              )}
                              &quot;) → Answer: {targetLabel}
                            </>
                          );
                        })()
                      : feedbackBanner.text}
                  </span>
                </div>

                {lastWrongSubmission && feedbackBanner.type === 'missed' && (
                  <button
                    type="button"
                    onClick={handleOverrideTypoAsCorrect}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/50 text-amber-200 text-[11px] font-bold cursor-pointer shrink-0"
                  >
                    <Undo2 className="w-3 h-3" />
                    MARK AS CORRECT
                  </button>
                )}

                {lastSkipTypedTarget && feedbackBanner.type === 'correct' && (
                  <button
                    type="button"
                    onClick={handleMarkSkipTypedAsIncorrect}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/50 text-rose-200 text-[11px] font-bold cursor-pointer shrink-0"
                  >
                    <Undo2 className="w-3 h-3" />
                    MARK AS INCORRECT
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Flag Mistake Visual Side-by-Side Comparison */}
          {isFlagQuiz &&
            lastWrongSubmission &&
            feedbackBanner?.type === 'missed' &&
            lastWrongSubmission.targetFlagItem && (
              <div className="max-w-4xl mx-auto bg-slate-950 border border-amber-500/40 rounded-lg p-3 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-6">
                  {lastWrongSubmission.guessedFlagItem ? (
                    <div className="flex items-center gap-3">
                      <div className="text-xs">
                        <div className="text-[10px] text-amber-300 font-bold">
                          YOUR GUESS ({activeFlagDisplayMode.toUpperCase()})
                        </div>
                        <div className="font-bold text-white">
                          {lastWrongSubmission.guessedFlagItem.name}
                        </div>
                      </div>
                      <FlagVisualRenderer
                        item={lastWrongSubmission.guessedFlagItem}
                        displayMode={activeFlagDisplayMode}
                        activeFilters={activeFlagFilters}
                        streetViewIntensity={activeStreetViewIntensity}
                        streetViewPixelation={activeStreetViewPixelation}
                        realWorldScene={activeRealWorldScene}
                        hangingFoldLevel={activeHangingFoldLevel}
                        sceneSeedOverride={
                          lastWrongSubmission.sceneSeed ||
                          `${lastWrongSubmission.targetFlagItem.name}-${sessionSeed}`
                        }
                        size="small"
                      />
                    </div>
                  ) : (
                    <div className="text-xs text-slate-400">
                      Guessed:{' '}
                      <strong className="text-white">"{lastWrongSubmission.typedText}"</strong>{' '}
                      (not matched to another flag in this quiz)
                    </div>
                  )}

                  <div className="flex items-center gap-3 border-l border-slate-800 pl-4">
                    <div className="text-xs">
                      <div className="text-[10px] text-emerald-400 font-bold">
                        TARGET ({activeFlagDisplayMode.toUpperCase()})
                      </div>
                      <div className="font-bold text-white">
                        {lastWrongSubmission.targetFlagItem.name}
                      </div>
                    </div>
                    <FlagVisualRenderer
                      item={lastWrongSubmission.targetFlagItem}
                      displayMode={activeFlagDisplayMode}
                      activeFilters={activeFlagFilters}
                      streetViewIntensity={activeStreetViewIntensity}
                      streetViewPixelation={activeStreetViewPixelation}
                      realWorldScene={activeRealWorldScene}
                      hangingFoldLevel={activeHangingFoldLevel}
                      sceneSeedOverride={
                        lastWrongSubmission.sceneSeed ||
                        `${lastWrongSubmission.targetFlagItem.name}-${sessionSeed}`
                      }
                      size="small"
                    />
                    {activeFlagDisplayMode !== 'standard' && (
                      <img
                        src={resolveAssetUrl(lastWrongSubmission.targetFlagItem.imageUrl)}
                        alt={lastWrongSubmission.targetFlagItem.name}
                        className="h-12 w-auto object-contain rounded border border-slate-700"
                        title="Unaltered Target Flag"
                      />
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleOverrideTypoAsCorrect}
                  className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  MARK AS CORRECT (IDENTICAL)
                </button>
              </div>
            )}
        </div>
      )}

      {/* Input / Click Prompt Strip — Sticky directly above the Map on mobile so header + HUD + Learn Mode bars scroll completely off-screen */}
      {hasStarted && !isFinished && !loading && effectivePlayMode !== 'learn' && (
        <div className="sticky top-0 sm:static bg-slate-900 border-b border-slate-800 px-2.5 py-1.5 sm:px-5 sm:py-2 z-50">
          {/* Full-width Input Bar / Click Target Prompt */}
          <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 sm:gap-2">
            {isSpecialCitiesQuiz ||
            effectivePlayMode === 'type-highlighted' ||
            effectivePlayMode === 'list-all' ? (
              <>
                <div className="relative flex-1 flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <input
                      ref={inputRef}
                      type="text"
                      value={inputValue}
                      disabled={isPaused}
                      onChange={handleInputChange}
                      onKeyDown={handleKeyDown}
                      enterKeyHint="send"
                      placeholder={
                        isPaused
                          ? 'PAUSED'
                          : isSpecialCitiesQuiz
                          ? specialRevealState
                            ? 'Next...'
                            : 'Country...'
                          : isBlindListAll
                          ? 'Blind list...'
                          : isMegaQuiz &&
                            effectivePlayMode === 'list-all' &&
                            activeMegaDisambiguationMode === 'click-active-region'
                          ? activeSlotStats
                            ? `${activeSlotStats.widerLabel}...`
                            : 'Click a region first...'
                          : isMegaQuiz && effectivePlayMode === 'list-all'
                          ? pendingAmbiguousMatches && pendingAmbiguousMatches.length > 0
                            ? `Name, ${
                                megaItemMetaMap[pendingAmbiguousMatches[0]]?.widerRegion ||
                                'Region'
                              }...`
                            : 'Answer...'
                          : 'Answer...'
                      }
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      className="w-full pl-3 pr-16 py-1.5 rounded-lg bg-slate-950 border border-indigo-500/50 focus:border-indigo-400 text-white placeholder-slate-500 text-base sm:text-sm outline-none disabled:opacity-50"
                    />
                    {!isBlindListAll && (
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-500 pointer-events-none">
                        rem: {queue.length}
                      </span>
                    )}
                  </div>

                  {isSpecialCitiesQuiz && specialRevealState && (
                    <button
                      type="button"
                      onClick={handleAdvanceFromSpecialReveal}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <span>NEXT</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {effectivePlayMode === 'type-highlighted' && !isSpecialCitiesQuiz && (
                    <button
                      type="button"
                      onClick={handleSkipTypingAsCorrect}
                      className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 text-xs font-bold transition cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      SKIP TYPING
                    </button>
                  )}
                  {effectivePlayMode !== 'list-all' && (
                    <button
                      type="button"
                      onClick={handleSkip}
                      disabled={queue.length <= 1}
                      className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs transition cursor-pointer"
                    >
                      <FastForward className="w-3.5 h-3.5 text-amber-400" />
                      SKIP
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleGiveUpCurrent}
                    className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      isBlindListAll
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        : 'bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300'
                    }`}
                  >
                    {isBlindListAll ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        SUBMIT & FINISH RUN
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        {effectivePlayMode === 'list-all'
                          ? `GIVE UP (${queue.length})`
                          : 'REVEAL'}
                      </>
                    )}
                  </button>
                </div>
              </>
            ) : (
              <div className="w-full flex items-center justify-between gap-3 bg-slate-950 border border-indigo-500/40 rounded-lg px-3.5 py-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400">TARGET:</span>
                  {(() => {
                    const useRndFont =
                      Boolean(settings.randomNativeFont) &&
                      (settings.nativeScriptMode || 'off') !== 'off' &&
                      currentTargetName;
                    const pickedFont = useRndFont
                      ? NATIVE_SCRIPT_RANDOM_FONTS[
                          Math.abs((currentIndex + 1) * 2654435761 + sessionSeed) %
                            NATIVE_SCRIPT_RANDOM_FONTS.length
                        ]
                      : null;
                    return (
                      <span
                        style={
                          pickedFont
                            ? {
                                fontFamily: pickedFont.family,
                                fontStyle: pickedFont.italic ? 'italic' : 'normal',
                              }
                            : undefined
                        }
                        className="text-sm sm:text-base font-bold text-amber-300"
                      >
                        {currentTargetName ? formatDisplayItemName(currentTargetName) : ''}
                      </span>
                    );
                  })()}
                  <span className="text-xs text-slate-500">(rem: {queue.length})</span>
                  {settings.mapDisplayStyle === 'minefield-no-outlines' && (
                    <span className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-[10px] text-rose-300 font-bold">
                      MINEFIELD
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {(settings.clickDecoyRatio || 0) > 0 && (
                    <button
                      type="button"
                      onClick={handleDecoyButtonClick}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-xs text-amber-200 font-bold cursor-pointer"
                    >
                      Not on Map / Decoy
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSkip}
                    disabled={queue.length <= 1}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                  >
                    SKIP
                  </button>
                  <button
                    type="button"
                    onClick={handleGiveUpCurrent}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 text-xs text-rose-300 cursor-pointer"
                  >
                    REVEAL
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={`relative w-full ${
          showInteractiveMap
            ? 'h-[calc(100dvh-52px)] sm:h-full sm:flex-1 overflow-hidden'
            : 'flex-1 h-full overflow-y-auto'
        }`}
      >
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/90 z-30 text-xs text-slate-400">
            Loading dataset...
          </div>
        )}

        {error && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950 z-30 p-6">
            <div className="max-w-md bg-slate-900 border border-rose-500/40 rounded-xl p-5 text-center">
              <p className="text-rose-400 font-bold text-sm mb-2">ERR_LOAD_DATA</p>
              <p className="text-xs text-slate-400 mb-4">{error}</p>
              <button
                onClick={onExit}
                className="px-4 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs"
              >
                EXIT
              </button>
            </div>
          </div>
        )}

        {/* MEGA QUIZ FLOATING PROGRESS VIEWER (Overlays map without pushing it down) */}
        {isMegaQuiz && showMegaProgressPanel && geoJsonData && (
          <MegaProgressPanel
            quizId={quiz.id}
            geoJsonData={geoJsonData}
            getFeatureKey={getFeatureName}
            getFeatureSlot={(f) =>
              String(f.properties?.widerRegion || f.properties?.slotKey || 'Other')
            }
            regionStatuses={regionStatuses}
            timeline={namedOrderList.map((k, idx) => ({
              elapsedSeconds: namedTimestamps[k] ?? 0,
              correctCount: idx + 1,
            }))}
            elapsedSeconds={elapsedSeconds}
            totalCount={totalCount}
            correctCount={correctCount}
            isSubRegionModeEnabled={activeMegaDisambiguationMode === 'click-active-region'}
            activeSubRegionStats={activeSlotStats}
            activeRegionSlot={activeSlotKey}
            onSelectRegionSlot={(slot) => setActiveSlotKey(slot)}
            onClose={() => setShowMegaProgressPanel(false)}
          />
        )}

        {/* PRE-GAME LAUNCH & OPTIONS MODAL */}
        {(!hasStarted || showOptionsPanel) && !loading && !error && (
          <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 z-30 overflow-y-auto">
            <div className="max-w-2xl w-full bg-slate-900 border border-slate-800 rounded-xl p-5 sm:p-6 shadow-2xl space-y-5 my-auto max-h-[90dvh] overflow-y-auto">
              <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-3.5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-indigo-400 font-bold">
                      {isMegaQuiz ? 'MEGA_QUIZ_CONFIGURATION' : 'QUIZ_LAUNCH_CONFIGURATION'}
                    </span>
                    <button
                      type="button"
                      onClick={
                        isOwnerMode && onToggleVerified
                          ? () => onToggleVerified(quiz.id)
                          : undefined
                      }
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] border ${
                        isOwnerMode ? 'cursor-pointer hover:opacity-80' : 'cursor-default'
                      } ${
                        isQuizVerified
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-bold'
                          : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                      }`}
                    >
                      {isQuizVerified ? (
                        <>
                          <ShieldCheck className="w-3 h-3" />
                          VERIFIED DATA {isOwnerMode ? '(CLICK TO UNVERIFY)' : ''}
                        </>
                      ) : (
                        <>
                          <ShieldAlert className="w-3 h-3" />
                          UNVERIFIED DATA {isOwnerMode ? '(CLICK TO VERIFY)' : ''}
                        </>
                      )}
                    </button>
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    {quizFlagIcon && (
                      <img
                        src={quizFlagIcon}
                        alt=""
                        className="w-6 h-4 object-cover rounded-[2px] border border-slate-700 shrink-0"
                      />
                    )}
                    <h3 className="text-lg font-bold text-white">{quiz.title}</h3>
                  </div>
                  <div className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                    <span>
                      {quiz.title} ({totalCount}){' '}
                      <button
                        type="button"
                        onClick={() => setShowItemsList((v) => !v)}
                        className="underline font-bold text-indigo-300 hover:text-indigo-200 cursor-pointer ml-1 inline-flex items-center gap-0.5"
                      >
                        {showItemsList ? 'Hide' : 'Show'}
                        {showItemsList ? (
                          <ChevronUp className="w-3 h-3" />
                        ) : (
                          <ChevronDown className="w-3 h-3" />
                        )}
                      </button>
                    </span>
                    <span>•</span>
                    {isTrackedRun ? (
                      <span className="text-emerald-400 font-bold">
                        Matches Revision Tracked Preset
                      </span>
                    ) : (
                      <span className="text-amber-300">
                        Custom Variant (Untracked unless saved as Revision Preset below)
                      </span>
                    )}
                  </div>
                </div>

                {hasStarted && (
                  <button
                    onClick={() => setShowOptionsPanel(false)}
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 cursor-pointer"
                  >
                    RESUME
                  </button>
                )}
              </div>

              {/* Primary Launch Button + Resume Saved Mega Progress + Toggle Options */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                {isMegaQuiz && !hasStarted && namedOrderList.length > 0 ? (
                  <>
                    <button
                      onClick={() => startOrRestartQuiz(practiceSubset, false)}
                      className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm shadow-lg transition cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>
                        RESUME SAVED RUN ({namedOrderList.length}/{totalCount} •{' '}
                        {formatClock(elapsedSeconds)})
                      </span>
                    </button>
                    <button
                      onClick={() => startOrRestartQuiz(practiceSubset, true)}
                      className="inline-flex items-center justify-center gap-1.5 py-3 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>NEW RUN</span>
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => {
              setIsInternalDrillMissed(false);
              startOrRestartQuiz(practiceSubset, hasStarted);
            }}
                    className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm shadow-lg shadow-indigo-600/25 transition cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>
                      {hasStarted ? 'RESTART WITH SELECTED MODE' : 'PLAY QUIZ'}
                    </span>
                  </button>
                )}

                <button
                  onClick={() => setShowOptionsPanel((v) => !v)}
                  className={`inline-flex items-center justify-center gap-1.5 py-3 px-4 rounded-lg border text-xs font-bold transition cursor-pointer ${
                    showOptionsPanel
                      ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                      : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  <span>{showOptionsPanel ? 'HIDE OPTIONS' : 'CUSTOMISE MODE / OPTIONS'}</span>
                </button>
              </div>

              {/* Current Active Mode Summary Pill */}
              <div className="bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-slate-500">SELECTED_MODE: </span>
                  {isSpecialCitiesQuiz ? (
                    <>
                      <strong className="text-white">
                        TOP_{settings.specialCitiesCount || 5}_CITIES
                      </strong>
                      <span className="text-slate-600"> • </span>
                      <strong className="text-emerald-300">
                        {(settings.cityPopulationBasis || 'metro') === 'city-proper'
                          ? 'CITY_PROPER_POP'
                          : 'METROPOLITAN_AREA_POP'}
                      </strong>
                      <span className="text-slate-600"> • </span>
                      <strong className="text-amber-300">
                        {(settings.showCapitalStar ?? true) ? 'CAPITAL_STAR_ON' : 'NO_STAR'}
                      </strong>
                      <span className="text-slate-600"> • </span>
                      <strong className="text-sky-300">
                        {(settings.showRelativePopulation ?? true)
                          ? 'REL_POP_RANK_ON'
                          : 'REL_POP_OFF'}
                      </strong>
                      <span className="text-slate-600"> • </span>
                      <strong className="text-indigo-300">
                        {(settings.showAbsolutePopulation ?? false)
                          ? 'ABS_POP_ON'
                          : 'ABS_POP_OFF'}
                      </strong>
                    </>
                  ) : (
                    <>
                      <strong className="text-white">
                        {settings.mode === 'type-highlighted'
                          ? 'TYPE_QUIZ'
                          : settings.mode === 'list-all'
                          ? 'LIST_ALL_QUIZ'
                          : settings.mode === 'learn'
                          ? `LEARN_MODE (${learnClusterCount} GROUP${
                              learnClusterCount > 1 ? 'S' : ''
                            })`
                          : 'CLICK_QUIZ'}
                      </strong>
                      {(settings.mode === 'type-highlighted' ||
                        settings.mode === 'list-all') && (
                        <>
                          <span className="text-slate-600"> • </span>
                          <strong className="text-indigo-300">
                            {settings.typingMatchMode === 'enter-submit'
                              ? 'ENTER_SUBMIT'
                              : 'INSTANT_AUTO_MATCH'}
                          </strong>
                        </>
                      )}
                      {settings.mode === 'list-all' && (
                        <>
                          <span className="text-slate-600"> • </span>
                          <strong className="text-emerald-300">
                            {activeListAllDisplayStyle.toUpperCase()}
                          </strong>
                          {activeListAllDisplayStyle === 'no-map-list' && (
                            <span className="ml-1.5 text-amber-300 font-bold">
                              [{activeListAllOrderMode.toUpperCase()}]
                            </span>
                          )}
                          {isMegaQuiz && (
                            <span className="ml-1.5 text-sky-300 font-bold">
                              [{activeMegaDisambiguationMode.toUpperCase()}]
                            </span>
                          )}
                        </>
                      )}
                      {!isFlagQuiz &&
                        settings.mode !== 'list-all' &&
                        settings.mode !== 'learn' && (
                          <>
                            <span className="text-slate-600"> • </span>
                            <strong className="text-emerald-300">
                              {settings.mapDisplayStyle.toUpperCase()}
                            </strong>
                            {settings.mode === 'type-highlighted' &&
                              (settings.mapDisplayStyle === 'all-outlines' ||
                                settings.mapDisplayStyle === 'centroid-dot') &&
                              settings.isolateTargetInCountry && (
                                <span className="ml-1.5 text-amber-300 font-bold">
                                  [SINGLE_TARGET_ONLY]
                                </span>
                              )}
                            {settings.mode === 'type-highlighted' &&
                              settings.mapDisplayStyle === 'isolated-shape' &&
                              settings.randomRotation && (
                                <span className="ml-1.5 text-amber-300 font-bold">
                                  [RANDOM_ROTATION]
                                </span>
                              )}
                          </>
                        )}
                      {isFlagQuiz && settings.mode === 'type-highlighted' && (
                        <>
                          <span className="text-slate-600"> • </span>
                          <strong className="text-emerald-300">
                            {activeFlagDisplayMode.toUpperCase()}
                          </strong>
                          {activeFlagDisplayMode === 'filtered' && (
                            <span className="ml-1.5 text-amber-300">
                              [{activeFlagFilters.join(' + ')}]
                            </span>
                          )}
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Expandable Mega Quiz Sub-Quiz Substitution Editor */}
              {isMegaQuiz && quiz.megaSynthesisSlots && quiz.megaSynthesisSlots.length > 0 && (
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] text-amber-300 font-bold flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5" />
                        CONSTITUENT SUB-QUIZ SUBSTITUTION ({quiz.megaSynthesisSlots.length} REGIONS)
                      </span>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Data is pulled live from your existing quizzes. Substitute alternative subdivision levels per country/state below.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowMegaSlotEditor((v) => !v)}
                      className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300 font-bold text-[11px] cursor-pointer"
                    >
                      {showMegaSlotEditor ? 'HIDE SUB-QUIZZES ▲' : 'VIEW / SUBSTITUTE SUB-QUIZZES ▼'}
                    </button>
                  </div>

                  {showMegaSlotEditor && (
                    <div className="space-y-2.5 pt-2 border-t border-slate-800">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <input
                          type="text"
                          value={slotSearchQuery}
                          onChange={(e) => setSlotSearchQuery(e.target.value)}
                          placeholder="Filter regions (e.g. Slovenia, France, United Kingdom)..."
                          className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded bg-slate-900 border border-slate-800 text-xs text-white outline-none focus:border-indigo-500"
                        />
                        {isOwnerMode && onSaveGlobalMegaDefaultOverrides && (
                          <button
                            type="button"
                            onClick={() =>
                              onSaveGlobalMegaDefaultOverrides(quiz.id, slotOverrides)
                            }
                            className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer"
                          >
                            SET CURRENT CHOICES AS GLOBAL DEFAULT FOR EVERYONE
                          </button>
                        )}
                      </div>

                      <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                        {quiz.megaSynthesisSlots
                          .filter(
                            (s) =>
                              !slotSearchQuery.trim() ||
                              s.slotLabel
                                .toLowerCase()
                                .includes(slotSearchQuery.trim().toLowerCase())
                          )
                          .map((slot) => {
                            const selectedId =
                              slotOverrides[slot.slotKey] || slot.defaultQuizId;
                            return (
                              <div
                                key={slot.slotKey}
                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-900 border border-slate-800/80 rounded px-2.5 py-1.5"
                              >
                                <div className="font-bold text-slate-200 flex items-center gap-1.5">
                                  <span>{slot.slotLabel}</span>
                                  {slot.candidateQuizIds.length > 1 && (
                                    <span className="px-1.5 py-0.2 rounded bg-indigo-500/15 text-indigo-300 text-[9px]">
                                      {slot.candidateQuizIds.length} OPTIONS
                                    </span>
                                  )}
                                </div>
                                <select
                                  value={selectedId}
                                  onChange={(e) => {
                                    const nextId = e.target.value;
                                    const nextOverrides = {
                                      ...slotOverrides,
                                      [slot.slotKey]: nextId,
                                    };
                                    setSlotOverrides(nextOverrides);
                                    saveUserMegaSlotOverrides(quiz.id, nextOverrides);
                                  }}
                                  className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 outline-none focus:border-indigo-500"
                                >
                                  {slot.candidateQuizIds.map((candId) => {
                                    const candQuiz = allQuizzes.find((q) => q.id === candId);
                                    return (
                                      <option key={candId} value={candId}>
                                        {candQuiz ? candQuiz.title : candId}
                                      </option>
                                    );
                                  })}
                                </select>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Expanded Options Customization Section */}
              {showOptionsPanel && (
                <div className="space-y-4 pt-2 border-t border-slate-800 text-xs">
                  {isSpecialCitiesQuiz ? (
                    <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 space-y-4">
                      <div className="text-[11px] text-slate-400 font-bold">
                        SPECIAL_CITIES_QUIZ_PARAMETERS
                      </div>

                      <div className="flex items-center justify-between gap-4 bg-slate-900 p-3 rounded-lg border border-slate-800">
                        <div>
                          <div className="font-bold text-white">
                            1. TOP N LARGEST CITIES (N = {settings.specialCitiesCount || 5})
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Number of largest cities plotted per country (3 to 12).
                          </div>
                        </div>
                        <input
                          type="range"
                          min={3}
                          max={12}
                          value={settings.specialCitiesCount || 5}
                          onChange={(e) =>
                            setSettings((s) => ({
                              ...s,
                              specialCitiesCount: Number(e.target.value),
                            }))
                          }
                          className="w-32 accent-indigo-500 cursor-pointer"
                        />
                      </div>

                      {/* 2. Metropolitan Area vs City Proper Population Standard */}
                      <div className="bg-slate-900 p-3 rounded-lg border border-slate-800 space-y-2">
                        <div className="font-bold text-white">
                          2. POPULATION BOUNDARY STANDARD
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setSettings((s) => ({ ...s, cityPopulationBasis: 'metro' }))
                            }
                            className={`p-2.5 rounded-lg border text-left transition cursor-pointer ${
                              (settings.cityPopulationBasis || 'metro') === 'metro'
                                ? 'bg-indigo-600/25 border-indigo-400 text-white'
                                : 'bg-slate-950 border-slate-800 text-slate-400'
                            }`}
                          >
                            <div className="font-bold text-xs">
                              METROPOLITAN AREA (DEFAULT)
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              Urban agglomeration / metropolitan area population.
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setSettings((s) => ({
                                ...s,
                                cityPopulationBasis: 'city-proper',
                              }))
                            }
                            className={`p-2.5 rounded-lg border text-left transition cursor-pointer ${
                              settings.cityPopulationBasis === 'city-proper'
                                ? 'bg-indigo-600/25 border-indigo-400 text-white'
                                : 'bg-slate-950 border-slate-800 text-slate-400'
                            }`}
                          >
                            <div className="font-bold text-xs">
                              CITY PROPER (MUNICIPALITY)
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              Administrative municipality / city proper population.
                            </div>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setSettings((s) => ({
                              ...s,
                              showCapitalStar: !(s.showCapitalStar ?? true),
                            }))
                          }
                          className={`p-3 rounded-lg border text-left transition cursor-pointer ${
                            settings.showCapitalStar ?? true
                              ? 'bg-amber-500/20 border-amber-400 text-white'
                              : 'bg-slate-900 border-slate-800 text-slate-400'
                          }`}
                        >
                          <div className="font-bold text-xs">
                            ★ CAPITAL STAR: {(settings.showCapitalStar ?? true) ? 'ON' : 'OFF'}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-1">
                            Marks the national capital with a star.
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setSettings((s) => ({
                              ...s,
                              showRelativePopulation: !(s.showRelativePopulation ?? true),
                            }))
                          }
                          className={`p-3 rounded-lg border text-left transition cursor-pointer ${
                            settings.showRelativePopulation ?? true
                              ? 'bg-sky-500/20 border-sky-400 text-white'
                              : 'bg-slate-900 border-slate-800 text-slate-400'
                          }`}
                        >
                          <div className="font-bold text-xs">
                            RELATIVE POPULATION:{' '}
                            {(settings.showRelativePopulation ?? true) ? 'ON' : 'OFF'}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-1">
                            Scales city dots by √population and displays each city’s rank (#1..#N).
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setSettings((s) => ({
                              ...s,
                              showAbsolutePopulation: !(s.showAbsolutePopulation ?? false),
                            }))
                          }
                          className={`p-3 rounded-lg border text-left transition cursor-pointer ${
                            settings.showAbsolutePopulation ?? false
                              ? 'bg-indigo-500/20 border-indigo-400 text-white'
                              : 'bg-slate-900 border-slate-800 text-slate-400'
                          }`}
                        >
                          <div className="font-bold text-xs">
                            ABSOLUTE POPULATION:{' '}
                            {(settings.showAbsolutePopulation ?? false) ? 'ON' : 'OFF'}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-1">
                            Displays the absolute population (e.g. 5.31M, 460k) next to each city.
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setSettings((s) => ({
                              ...s,
                              showScaleReference: !(s.showScaleReference ?? true),
                            }))
                          }
                          className={`p-3 rounded-lg border text-left transition cursor-pointer ${
                            settings.showScaleReference ?? true
                              ? 'bg-emerald-500/20 border-emerald-400 text-white'
                              : 'bg-slate-900 border-slate-800 text-slate-400'
                          }`}
                        >
                          <div className="font-bold text-xs">
                            CORNER SCALE REF:{' '}
                            {(settings.showScaleReference ?? true) ? 'ON' : 'OFF'}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-1">
                            Collision-free Hispaniola / Sicily / Corsica silhouette at same scale.
                          </div>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* 1. Structure: Type vs Click vs List All vs Learn */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-2">
                          <div className="text-[11px] text-slate-400 font-bold">
                            1. QUIZ_STRUCTURE
                          </div>
                          <div className="grid grid-cols-4 gap-1.5">
                            <button
                              onClick={() =>
                                setSettings((s) => ({
                                  ...s,
                                  mode: 'type-highlighted',
                                  mapDisplayStyle:
                                    s.mapDisplayStyle === 'minefield-no-outlines' ||
                                    s.mapDisplayStyle === 'isolated-outline-in-country'
                                      ? 'all-outlines'
                                      : s.mapDisplayStyle,
                                }))
                              }
                              className={`py-2 px-1 rounded font-bold cursor-pointer ${
                                settings.mode === 'type-highlighted'
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-slate-900 text-slate-400 border border-slate-800'
                              }`}
                            >
                              TYPE
                            </button>
                            <button
                              onClick={() =>
                                setSettings((s) => ({
                                  ...s,
                                  mode: 'click-named',
                                  mapDisplayStyle:
                                    s.mapDisplayStyle === 'minefield-no-outlines'
                                      ? 'minefield-no-outlines'
                                      : 'all-outlines',
                                }))
                              }
                              className={`py-2 px-1 rounded font-bold cursor-pointer ${
                                settings.mode === 'click-named'
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-slate-900 text-slate-400 border border-slate-800'
                              }`}
                            >
                              CLICK
                            </button>
                            <button
                              onClick={() =>
                                setSettings((s) => ({
                                  ...s,
                                  mode: 'list-all',
                                  listAllDisplayStyle: isFlagQuiz
                                    ? 'no-map-list'
                                    : s.listAllDisplayStyle || 'map-outlines',
                                  listAllOrderMode: s.listAllOrderMode || 'named-order',
                                }))
                              }
                              className={`py-2 px-1 rounded font-bold cursor-pointer ${
                                settings.mode === 'list-all'
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-slate-900 text-slate-400 border border-slate-800'
                              }`}
                            >
                              LIST ALL
                            </button>
                            <button
                              onClick={() =>
                                setSettings((s) => ({
                                  ...s,
                                  mode: 'learn',
                                  learnClusterCount: s.learnClusterCount || 1,
                                }))
                              }
                              className={`py-2 px-1 rounded font-bold cursor-pointer ${
                                settings.mode === 'learn'
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-900 text-slate-400 border border-slate-800'
                              }`}
                            >
                              LEARN
                            </button>
                          </div>
                        </div>

                        {/* 2. Typing Match Mode */}
                        {(settings.mode === 'type-highlighted' ||
                          settings.mode === 'list-all') && (
                          <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-2">
                            <div className="text-[11px] text-slate-400 font-bold">
                              2. TYPING_EVALUATION
                            </div>
                            <div className="flex gap-1.5">
                              <button
                                onClick={() =>
                                  setSettings((s) => ({
                                    ...s,
                                    typingMatchMode: 'enter-submit',
                                  }))
                                }
                                className={`flex-1 py-2 px-2 rounded font-bold cursor-pointer ${
                                  settings.typingMatchMode === 'enter-submit'
                                    ? 'bg-indigo-600 text-white'
                                    : 'bg-slate-900 text-slate-400 border border-slate-800'
                                }`}
                              >
                                ENTER TO SUBMIT
                              </button>
                              <button
                                onClick={() =>
                                  setSettings((s) => ({
                                    ...s,
                                    typingMatchMode: 'instant-match',
                                  }))
                                }
                                className={`flex-1 py-2 px-2 rounded font-bold cursor-pointer ${
                                  settings.typingMatchMode === 'instant-match'
                                    ? 'bg-indigo-600 text-white'
                                    : 'bg-slate-900 text-slate-400 border border-slate-800'
                                }`}
                              >
                                INSTANT AUTO
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {maxAreaCodeDigits && (
                        <div className="bg-slate-950 border border-indigo-500/30 rounded-lg p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div>
                              <div className="text-[11px] text-indigo-300 font-bold">
                                AREA_CODE_DIGIT_LEVEL
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                Practice macro 1-digit prefix zones (e.g. 1s–9s), 2-digit prefix zones, or full area codes.
                              </div>
                            </div>
                            <div className="flex gap-1.5">
                              {([1, 2, 3] as const)
                                .filter((lvl) => lvl <= maxAreaCodeDigits)
                                .map((lvl) => (
                                  <button
                                    key={lvl}
                                    type="button"
                                    onClick={() => handleChangeAreaCodeDigitLevel(lvl)}
                                    className={`px-3 py-1.5 rounded font-bold text-xs cursor-pointer ${
                                      activeDigitLevel === lvl
                                        ? 'bg-indigo-600 text-white'
                                        : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
                                    }`}
                                  >
                                    {lvl === 1
                                      ? '1st Digit (1D)'
                                      : lvl === 2
                                      ? '2 Digits (2D)'
                                      : '3 Digits (3D)'}
                                  </button>
                                ))}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* 2A. Learn Mode Configuration (Flash-Check + Equal-Count Contiguous or Natural Partitioning) */}
                      {settings.mode === 'learn' && (
                        <div className="bg-slate-950 border border-emerald-500/30 rounded-lg p-3.5 space-y-3">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div>
                              <div className="text-[11px] text-emerald-300 font-bold">
                                2. Learn Mode & Regional Partitioning
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                Click items to reveal their name for 1.8s, or partition the quiz into contiguous regional groups (equal subdivision count per partition or natural regions) and select one or multiple regions to practice.
                              </div>
                            </div>
                          </div>

                          {(naturalPartitionInfo || code1PartitionInfo || code2PartitionInfo) && (
                            <div className="flex items-center justify-between gap-4 bg-slate-900 p-3 rounded-lg border border-slate-800">
                              <div>
                                <div className="font-bold text-white text-xs">
                                  Partition Method
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  Choose between equal-count contiguous partitioning, digit prefix regions, or natural administrative regions.
                                </div>
                              </div>
                              <select
                                value={learnPartitionMethod}
                                onChange={(e) => {
                                  const nextMethod = e.target.value as
                                    | 'equal-count'
                                    | 'natural'
                                    | 'code1'
                                    | 'code2';
                                  setLearnPartitionMethod(nextMethod);
                                  setActiveLearnClusterIndices([]);
                                }}
                                className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-emerald-300 font-bold focus:outline-none focus:border-emerald-500"
                              >
                                <option value="equal-count">
                                  Equal-Count Contiguous ({learnClusterCount} Regions)
                                </option>
                                {code1PartitionInfo && (
                                  <option value="code1">{code1PartitionInfo.label}</option>
                                )}
                                {code2PartitionInfo && (
                                  <option value="code2">{code2PartitionInfo.label}</option>
                                )}
                                {naturalPartitionInfo && (
                                  <option value="natural">{naturalPartitionInfo.label}</option>
                                )}
                              </select>
                            </div>
                          )}

                          {learnPartitionMethod === 'equal-count' && (
                            <div className="flex items-center justify-between gap-4 bg-slate-900 p-3 rounded-lg border border-slate-800">
                              <div>
                                <div className="font-bold text-white">
                                  Equal-Count Contiguous Regions (N = {learnClusterCount})
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {learnClusterCount === 1
                                    ? 'Full quiz together (1 region).'
                                    : `Divided into ${learnClusterCount} contiguous regions with equal subdivision counts.`}
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <input
                                  type="range"
                                  min={1}
                                  max={Math.min(25, Math.max(2, totalCount))}
                                  value={learnClusterCount}
                                  onChange={(e) => {
                                    const nextN = Number(e.target.value);
                                    setSettings((s) => ({
                                      ...s,
                                      learnClusterCount: nextN,
                                    }));
                                    setActiveLearnClusterIndices([]);
                                  }}
                                  className="w-32 accent-emerald-500 cursor-pointer"
                                />
                                <span className="w-7 text-right font-bold text-emerald-300">
                                  {learnClusterCount}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* 2B. Click Quiz Variants (Standard vs Minefield) */}
                      {!isFlagQuiz && settings.mode === 'click-named' && (
                        <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-2.5">
                          <div className="text-[11px] text-slate-400 font-bold">
                            2. CLICK_QUIZ_VARIANT
                          </div>
                          <div className="space-y-1.5">
                            {CLICK_GEOMETRY_MODES_INFO.map((opt) => (
                              <button
                                key={opt.id}
                                onClick={() =>
                                  setSettings((s) => ({
                                    ...s,
                                    mode: 'click-named',
                                    mapDisplayStyle: opt.id,
                                  }))
                                }
                                className={`w-full p-2.5 rounded-lg text-left border transition flex items-center justify-between gap-3 cursor-pointer ${
                                  settings.mapDisplayStyle === opt.id
                                    ? 'bg-indigo-600/20 border-indigo-400 text-white'
                                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                <div>
                                  <div className="font-bold text-xs text-white">{opt.label}</div>
                                  <div className="text-[11px] text-slate-400 mt-0.5">
                                    {opt.shortDesc}
                                  </div>
                                </div>
                                <span
                                  className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                    settings.mapDisplayStyle === opt.id
                                      ? 'border-indigo-400 bg-indigo-500'
                                      : 'border-slate-600'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* 2C. LIST ALL Display Variants & Sub-Options */}
                      {settings.mode === 'list-all' && (
                        <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-3">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <span className="text-[11px] text-slate-400 font-bold">
                              3. List All Display Mode
                            </span>

                            <div className="flex items-center gap-1.5 flex-wrap">
                              {!isFlagQuiz &&
                                Boolean(subQuizOutlinesGeoJson) &&
                                activeListAllDisplayStyle !== 'no-map-list' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSettings((s) => ({
                                        ...s,
                                        showBroaderRegionBorders: !Boolean(
                                          s.showBroaderRegionBorders
                                        ),
                                      }))
                                    }
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-bold transition cursor-pointer ${
                                      Boolean(settings.showBroaderRegionBorders)
                                        ? 'bg-indigo-500/20 border-indigo-400 text-indigo-300'
                                        : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                                    }`}
                                  >
                                    <span>
                                      Highlight Sub-Quiz Outlines:{' '}
                                      {Boolean(settings.showBroaderRegionBorders) ? 'On' : 'Off'}
                                    </span>
                                  </button>
                                )}

                              {!isFlagQuiz &&
                                activeListAllDisplayStyle === 'map-reveal-borders' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSettings((s) => ({
                                        ...s,
                                        listAllShowOuterBorder: !(s.listAllShowOuterBorder ?? true),
                                      }))
                                    }
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-bold transition cursor-pointer ${
                                      settings.listAllShowOuterBorder ?? true
                                        ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                                        : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                                    }`}
                                  >
                                    <span>
                                      Outer Country / Continent Boundary:{' '}
                                      {(settings.listAllShowOuterBorder ?? true) ? 'On' : 'Off'}
                                    </span>
                                  </button>
                                )}
                            </div>
                          </div>

                          {!isFlagQuiz && (
                            <div className="space-y-1.5">
                              {LIST_ALL_DISPLAY_MODES_INFO.map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() =>
                                    setSettings((s) => ({
                                      ...s,
                                      listAllDisplayStyle: opt.id,
                                    }))
                                  }
                                  className={`w-full p-2.5 rounded-lg text-left border transition flex items-center justify-between gap-3 cursor-pointer ${
                                    activeListAllDisplayStyle === opt.id
                                      ? 'bg-indigo-600/20 border-indigo-400 text-white'
                                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                                  }`}
                                >
                                  <div>
                                    <div className="font-bold text-xs text-white">{opt.label}</div>
                                    <div className="text-[11px] text-slate-400 mt-0.5">
                                      {opt.shortDesc}
                                    </div>
                                  </div>
                                  <span
                                    className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                      activeListAllDisplayStyle === opt.id
                                        ? 'border-indigo-400 bg-indigo-500'
                                        : 'border-slate-600'
                                    }`}
                                  />
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Mega Quiz Duplicate-Name Disambiguation Sub-Option */}
                          {isMegaQuiz && (
                            <div className="pt-2.5 border-t border-slate-800 space-y-2">
                              <div className="text-[11px] text-sky-300 font-bold">
                                MEGA_QUIZ_DUPLICATE_NAME_DISAMBIGUATION
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {MEGA_DISAMBIGUATION_MODES_INFO.map((dOpt) => (
                                  <button
                                    key={dOpt.id}
                                    type="button"
                                    onClick={() =>
                                      setSettings((s) => ({
                                        ...s,
                                        megaDisambiguationMode: dOpt.id,
                                      }))
                                    }
                                    className={`p-2.5 rounded-lg border text-left transition flex flex-col justify-between gap-1 cursor-pointer ${
                                      activeMegaDisambiguationMode === dOpt.id
                                        ? 'bg-sky-500/20 border-sky-400 text-white'
                                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                                    }`}
                                  >
                                    <div className="font-bold text-[11px]">{dOpt.label}</div>
                                    <div className="text-[10px] text-slate-400 leading-tight">
                                      {dOpt.shortDesc}
                                    </div>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Sub-options when NO_MAP_TEXT_LIST is selected */}
                          {activeListAllDisplayStyle === 'no-map-list' && (
                            <div className="pt-2.5 border-t border-slate-800 space-y-2">
                              <div className="text-[11px] text-amber-300 font-bold">
                                LIST_ORDER_&_VISIBILITY_SUB_OPTION
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                {LIST_ALL_ORDER_MODES_INFO.map((subOpt) => (
                                  <button
                                    key={subOpt.id}
                                    type="button"
                                    onClick={() =>
                                      setSettings((s) => ({
                                        ...s,
                                        listAllOrderMode: subOpt.id,
                                      }))
                                    }
                                    className={`p-2.5 rounded-lg border text-left transition flex flex-col justify-between gap-1 cursor-pointer ${
                                      activeListAllOrderMode === subOpt.id
                                        ? 'bg-amber-500/20 border-amber-400 text-white'
                                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                                    }`}
                                  >
                                    <div className="font-bold text-[11px]">{subOpt.label}</div>
                                    <div className="text-[10px] text-slate-400 leading-tight">
                                      {subOpt.shortDesc}
                                    </div>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* 3A. Map Geometry Modes (For Type Map Quizzes) */}
                      {!isFlagQuiz && settings.mode === 'type-highlighted' && (
                        <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <span className="text-[11px] text-slate-400 font-bold">
                              3. MAP_GEOMETRY_DISPLAY_MODE
                            </span>

                            {(settings.mapDisplayStyle === 'all-outlines' ||
                              settings.mapDisplayStyle === 'centroid-dot') && (
                              <button
                                type="button"
                                onClick={() =>
                                  setSettings((s) => ({
                                    ...s,
                                    isolateTargetInCountry: !s.isolateTargetInCountry,
                                  }))
                                }
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-bold transition cursor-pointer ${
                                  settings.isolateTargetInCountry
                                    ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                                    : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                                }`}
                              >
                                <span>
                                  {settings.mapDisplayStyle === 'all-outlines'
                                    ? `SINGLE OUTLINE IN COUNTRY: ${
                                        settings.isolateTargetInCountry ? 'ON' : 'OFF'
                                      }`
                                    : `SINGLE CENTROID ONLY: ${
                                        settings.isolateTargetInCountry ? 'ON' : 'OFF'
                                      }`}
                                </span>
                              </button>
                            )}

                            {settings.mapDisplayStyle === 'isolated-shape' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setSettings((s) => ({
                                    ...s,
                                    randomRotation: !s.randomRotation,
                                  }))
                                }
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-bold transition cursor-pointer ${
                                  settings.randomRotation
                                    ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                                    : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                                }`}
                              >
                                <Compass className="w-3.5 h-3.5" />
                                <span>
                                  RANDOM ROTATION / ALIGNMENT:{' '}
                                  {settings.randomRotation ? 'ON' : 'OFF'}
                                </span>
                              </button>
                            )}

                            {settings.mapDisplayStyle === 'unit-vectors' && (
                              <div className="flex items-center gap-2 bg-slate-900 px-2.5 py-1 rounded border border-indigo-500/40">
                                <span className="text-[11px] text-indigo-300 font-bold">
                                  CLOSEST NEIGHBORS (N = {settings.vectorNeighborsCount} /{' '}
                                  {maxNeighbors}):
                                </span>
                                <input
                                  type="range"
                                  min={1}
                                  max={maxNeighbors}
                                  value={Math.min(settings.vectorNeighborsCount, maxNeighbors)}
                                  onChange={(e) =>
                                    setSettings((s) => ({
                                      ...s,
                                      vectorNeighborsCount: Number(e.target.value),
                                    }))
                                  }
                                  className="w-28 accent-indigo-500 cursor-pointer"
                                />
                              </div>
                            )}

                            {settings.mapDisplayStyle === 'neighbor-deduction' && (
                              <div className="flex items-center gap-1.5 bg-slate-900 px-2 py-1 rounded border border-indigo-500/40 text-[11px]">
                                <span className="text-indigo-300 font-bold">BORDERS:</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSettings((s) => ({
                                      ...s,
                                      neighborDeductionScope: 'minimal',
                                    }))
                                  }
                                  className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                                    (settings.neighborDeductionScope || 'minimal') === 'minimal'
                                      ? 'bg-indigo-600 text-white'
                                      : 'text-slate-400 hover:text-white'
                                  }`}
                                >
                                  Minimal
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSettings((s) => ({
                                      ...s,
                                      neighborDeductionScope: 'all',
                                    }))
                                  }
                                  className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                                    settings.neighborDeductionScope === 'all'
                                      ? 'bg-indigo-600 text-white'
                                      : 'text-slate-400 hover:text-white'
                                  }`}
                                >
                                  All
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="space-y-1.5">
                            {TYPE_GEOMETRY_MODES_INFO.map((opt) => (
                              <button
                                key={opt.id}
                                onClick={() =>
                                  setSettings((s) => ({
                                    ...s,
                                    mode: 'type-highlighted',
                                    mapDisplayStyle: opt.id,
                                  }))
                                }
                                className={`w-full p-2.5 rounded-lg text-left border transition flex items-center justify-between gap-3 cursor-pointer ${
                                  settings.mapDisplayStyle === opt.id
                                    ? 'bg-indigo-600/20 border-indigo-400 text-white'
                                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                <div>
                                  <div className="font-bold text-xs text-white">{opt.label}</div>
                                  <div className="text-[11px] text-slate-400 mt-0.5">
                                    {opt.shortDesc}
                                  </div>
                                </div>
                                <span
                                  className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                    settings.mapDisplayStyle === opt.id
                                      ? 'border-indigo-400 bg-indigo-500'
                                      : 'border-slate-600'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* 3A-Click. Click Quiz Pre-Start Options (Attempts & Decoys) */}
                      {settings.mode === 'click-named' && (
                        <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-3">
                          <div className="text-[11px] text-slate-400 font-bold">
                            CLICK OPTIONS
                          </div>

                          {Object.keys(featuresByName).some(
                            (k) => splitGroupedItemTerms(k).length > 1
                          ) && (
                            <div className="space-y-2 pb-2 border-b border-slate-800">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs text-slate-300 font-bold">
                                  Drill by Individual Terms
                                </span>
                                <div className="inline-flex rounded bg-slate-900 border border-slate-800 p-0.5 text-[11px]">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSettings((s) => ({
                                        ...s,
                                        clickSplitGroupedTerms: false,
                                      }))
                                    }
                                    className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                                      !settings.clickSplitGroupedTerms
                                        ? 'bg-indigo-600 text-white'
                                        : 'text-slate-400 hover:text-white'
                                    }`}
                                  >
                                    Grouped
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSettings((s) => ({
                                        ...s,
                                        clickSplitGroupedTerms: true,
                                      }))
                                    }
                                    className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                                      settings.clickSplitGroupedTerms
                                        ? 'bg-emerald-600 text-white'
                                        : 'text-slate-400 hover:text-white'
                                    }`}
                                  >
                                    Individual
                                  </button>
                                </div>
                              </div>
                              {settings.clickSplitGroupedTerms && (
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                  <span className="text-slate-400 font-bold">
                                    Shared Overlay Term Match
                                  </span>
                                  <div className="inline-flex rounded bg-slate-900 border border-slate-800 p-0.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSettings((s) => ({
                                          ...s,
                                          clickIndividualTermMatch: 'all',
                                        }))
                                      }
                                      className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                                        (settings.clickIndividualTermMatch || 'all') === 'all'
                                          ? 'bg-indigo-600 text-white'
                                          : 'text-slate-400 hover:text-white'
                                      }`}
                                    >
                                      Click All
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSettings((s) => ({
                                          ...s,
                                          clickIndividualTermMatch: 'any',
                                        }))
                                      }
                                      className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                                        settings.clickIndividualTermMatch === 'any'
                                          ? 'bg-emerald-600 text-white'
                                          : 'text-slate-400 hover:text-white'
                                      }`}
                                    >
                                      Click Any
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs text-slate-300 font-bold">
                              Max Click Attempts
                            </span>
                            <div className="inline-flex rounded bg-slate-900 border border-slate-800 p-0.5 text-[11px]">
                              {(
                                [
                                  { val: 1, label: '1' },
                                  { val: 2, label: '2' },
                                  { val: 3, label: '3' },
                                  { val: 5, label: '5' },
                                  { val: 0, label: '∞' },
                                ] as const
                              ).map((opt) => (
                                <button
                                  key={opt.val}
                                  type="button"
                                  onClick={() =>
                                    setSettings((s) => ({
                                      ...s,
                                      maxClickAttempts: opt.val,
                                    }))
                                  }
                                  className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                                    (settings.maxClickAttempts ?? 1) === opt.val
                                      ? 'bg-indigo-600 text-white'
                                      : 'text-slate-400 hover:text-white'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-2 pt-2 border-t border-slate-800">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs text-slate-300 font-bold">
                                Include Decoys
                              </span>
                              <div className="flex items-center gap-2">
                                <div className="inline-flex rounded bg-slate-900 border border-slate-800 p-0.5 text-[11px]">
                                  {(
                                    [
                                      { val: 0, label: 'Off' },
                                      { val: 0.15, label: '15%' },
                                      { val: 0.3, label: '30%' },
                                      { val: 0.5, label: '50%' },
                                    ] as const
                                  ).map((opt) => (
                                    <button
                                      key={opt.val}
                                      type="button"
                                      onClick={() =>
                                        setSettings((s) => ({
                                          ...s,
                                          clickDecoyRatio: opt.val,
                                        }))
                                      }
                                      className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                                        Math.abs((settings.clickDecoyRatio || 0) - opt.val) < 0.005
                                          ? 'bg-amber-600 text-white'
                                          : 'text-slate-400 hover:text-white'
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  ))}
                                </div>
                                <span className="text-xs font-bold text-amber-300 w-9 text-right">
                                  {Math.round((settings.clickDecoyRatio || 0) * 100)}%
                                </span>
                              </div>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={80}
                              step={5}
                              value={Math.round((settings.clickDecoyRatio || 0) * 100)}
                              onChange={(e) =>
                                setSettings((s) => ({
                                  ...s,
                                  clickDecoyRatio: Number(e.target.value) / 100,
                                }))
                              }
                              className="w-full accent-amber-500"
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
                            <span className="text-xs text-slate-300 font-bold">
                              Completed Highlight
                            </span>
                            <div className="inline-flex rounded bg-slate-900 border border-slate-800 p-0.5 text-[11px]">
                              {(
                                [
                                  { val: 'last', label: 'Last Clicked' },
                                  { val: 'none', label: 'None' },
                                  { val: 'mistakes', label: 'Mistakes Only' },
                                  { val: 'all', label: 'All Done' },
                                ] as const
                              ).map((opt) => (
                                <button
                                  key={opt.val}
                                  type="button"
                                  onClick={() =>
                                    setSettings((s) => ({
                                      ...s,
                                      clickCompletedHighlight: opt.val,
                                    }))
                                  }
                                  className={`px-2 py-1 rounded font-bold cursor-pointer ${
                                    clickCompletedHighlight === opt.val
                                      ? 'bg-indigo-600 text-white'
                                      : 'text-slate-400 hover:text-white'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          {settings.mapDisplayStyle === 'minefield-no-outlines' && (
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
                              <span className="text-xs text-slate-300 font-bold">
                                Distance-Based Scoring
                              </span>
                              <div className="inline-flex rounded bg-slate-900 border border-slate-800 p-0.5 text-[11px]">
                                {(
                                  [
                                    { val: false, label: 'Standard' },
                                    { val: true, label: 'Pinpoint km' },
                                  ] as const
                                ).map((opt) => (
                                  <button
                                    key={String(opt.val)}
                                    type="button"
                                    onClick={() =>
                                      setSettings((s) => ({
                                        ...s,
                                        minefieldDistanceScoring: opt.val,
                                      }))
                                    }
                                    className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                                      Boolean(settings.minefieldDistanceScoring) === opt.val
                                        ? 'bg-emerald-600 text-white'
                                        : 'text-slate-400 hover:text-white'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* 3A-Discontinuous: Discontinuous Region Display Mode (e.g. Argentine Localidades Censales) */}
                      {quiz.isDiscontinuous && (
                        <div className="bg-slate-950 border border-indigo-500/30 rounded-lg p-3.5 space-y-2.5">
                          <div className="text-[11px] text-indigo-300 font-bold">
                            DISCONTINUOUS REGION DISPLAY
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs text-slate-300 font-bold">Geometry Mode</span>
                            <div className="inline-flex rounded bg-slate-900 border border-slate-800 p-0.5 text-[11px]">
                              {(
                                [
                                  { val: 'polygons', label: 'Polygons' },
                                  { val: 'points', label: 'Points' },
                                  ...(quiz.voronoiGeoJsonUrl || quiz.smoothVoronoiGeoJsonUrl || isMegaQuiz
                                    ? [{ val: 'voronoi' as const, label: 'Voronoi Covering' }]
                                    : []),
                                ] as const
                              ).map((opt) => (
                                <button
                                  key={opt.val}
                                  type="button"
                                  onClick={() =>
                                    setSettings((s) => ({
                                      ...s,
                                      discontinuousDisplayMode: opt.val,
                                    }))
                                  }
                                  className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                                    (settings.discontinuousDisplayMode || 'polygons') === opt.val
                                      ? 'bg-indigo-600 text-white'
                                      : 'text-slate-400 hover:text-white'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          {settings.discontinuousDisplayMode === 'voronoi' && (
                            <>
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
                                <span className="text-xs text-slate-300 font-bold">Covering Style</span>
                                <div className="inline-flex rounded bg-slate-900 border border-slate-800 p-0.5 text-[11px]">
                                  {(
                                    [
                                      { val: 'smooth', label: 'Clean Smooth' },
                                      { val: 'exact', label: 'Exact Boundary' },
                                    ] as const
                                  ).map((opt) => (
                                    <button
                                      key={opt.val}
                                      type="button"
                                      onClick={() =>
                                        setSettings((s) => ({
                                          ...s,
                                          voronoiStyle: opt.val,
                                        }))
                                      }
                                      className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                                        (settings.voronoiStyle || 'smooth') === opt.val
                                          ? 'bg-emerald-600 text-white'
                                          : 'text-slate-400 hover:text-white'
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              {isMegaQuiz && quiz.voronoiGeoJsonUrl && (
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
                                  <span className="text-xs text-slate-300 font-bold">
                                    Province Borders
                                  </span>
                                  <div className="inline-flex rounded bg-slate-900 border border-slate-800 p-0.5 text-[11px]">
                                    {(
                                      [
                                        { val: true, label: 'Conform to Provinces' },
                                        { val: false, label: 'Cross-Border' },
                                      ] as const
                                    ).map((opt) => (
                                      <button
                                        key={String(opt.val)}
                                        type="button"
                                        onClick={() =>
                                          setSettings((s) => ({
                                            ...s,
                                            voronoiConformBorders: opt.val,
                                          }))
                                        }
                                        className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                                          (settings.voronoiConformBorders !== false) === opt.val
                                            ? 'bg-indigo-600 text-white'
                                            : 'text-slate-400 hover:text-white'
                                        }`}
                                      >
                                        {opt.label}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </>
                          )}

                          {settings.discontinuousDisplayMode === 'points' && (
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
                              <span className="text-xs text-slate-300 font-bold">Point Size</span>
                              <div className="inline-flex rounded bg-slate-900 border border-slate-800 p-0.5 text-[11px]">
                                {(
                                  [
                                    { val: false, label: 'Uniform' },
                                    { val: true, label: 'Scaled by Size' },
                                  ] as const
                                ).map((opt) => (
                                  <button
                                    key={String(opt.val)}
                                    type="button"
                                    onClick={() =>
                                      setSettings((s) => ({
                                        ...s,
                                        discontinuousScaleBySize: opt.val,
                                      }))
                                    }
                                    className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                                      Boolean(settings.discontinuousScaleBySize) === opt.val
                                        ? 'bg-emerald-600 text-white'
                                        : 'text-slate-400 hover:text-white'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Optional Include Parent / Higher Division Option (when natural regions exist) */}
                      {naturalPartitionInfo && !isMegaQuiz && (
                        <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs text-slate-300 font-bold">
                              Include Parent Region
                            </span>
                            <div className="inline-flex rounded bg-slate-900 border border-slate-800 p-0.5 text-[11px]">
                              <button
                                type="button"
                                onClick={() =>
                                  setSettings((s) => ({ ...s, includeParentRegion: false }))
                                }
                                className={`px-2 py-1 rounded font-bold cursor-pointer ${
                                  !settings.includeParentRegion
                                    ? 'bg-indigo-600 text-white'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                Off
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setSettings((s) => ({
                                    ...s,
                                    includeParentRegion: true,
                                    parentRegionFormat: 'full',
                                  }))
                                }
                                className={`px-2 py-1 rounded font-bold cursor-pointer ${
                                  settings.includeParentRegion &&
                                  (settings.parentRegionFormat || 'full') === 'full'
                                    ? 'bg-emerald-600 text-white'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                Full
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setSettings((s) => ({
                                    ...s,
                                    includeParentRegion: true,
                                    parentRegionFormat: 'abbrev',
                                  }))
                                }
                                className={`px-2 py-1 rounded font-bold cursor-pointer ${
                                  settings.includeParentRegion &&
                                  settings.parentRegionFormat === 'abbrev'
                                    ? 'bg-emerald-600 text-white'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                Abbrev
                              </button>
                            </div>
                          </div>

                          {settings.includeParentRegion &&
                            settings.parentRegionFormat === 'abbrev' && (
                              <div className="space-y-2 pt-2 border-t border-slate-800 text-[11px]">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-slate-400">
                                    Auto 2-letter abbreviations (editable)
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setShowParentAbbrevEditor((v) => !v)}
                                    className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-indigo-300 font-bold cursor-pointer"
                                  >
                                    {showParentAbbrevEditor
                                      ? 'Hide Abbrevs'
                                      : 'Customize Abbrevs'}
                                  </button>
                                </div>
                                {showParentAbbrevEditor && (
                                  <div className="max-h-44 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-1.5 pr-1">
                                    {Object.entries(parentAbbrevMap).map(([reg, abbr]) => (
                                      <div
                                        key={reg}
                                        className="flex items-center justify-between gap-1.5 bg-slate-900 border border-slate-800 rounded px-2 py-1"
                                      >
                                        <span className="text-[10px] text-slate-300 truncate" title={reg}>
                                          {reg}
                                        </span>
                                        <input
                                          type="text"
                                          value={customParentAbbrevs[reg] ?? abbr}
                                          onChange={(e) => {
                                            const next = {
                                              ...customParentAbbrevs,
                                              [reg]: e.target.value.toUpperCase(),
                                            };
                                            setCustomParentAbbrevs(next);
                                            saveCustomParentAbbrevs(next);
                                          }}
                                          className="w-11 text-center bg-slate-950 border border-slate-700 rounded text-[10px] text-amber-300 font-bold py-0.5 outline-none shrink-0"
                                        />
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                        </div>
                      )}

                      {/* Global Number → Phonetic Word Converter (for Area Codes & any numeric items) */}
                      <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs text-slate-300 font-bold">
                            Number → Phonetic
                          </span>
                          <div className="inline-flex rounded bg-slate-900 border border-slate-800 p-0.5 text-[11px]">
                            {(
                              [
                                { val: 'off', label: 'Off' },
                                { val: 'consonant-first', label: 'Consonant First' },
                                { val: 'vowel-first', label: 'Vowel First' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.val}
                                type="button"
                                onClick={() => {
                                  const next: PhoneticNumberConfig = {
                                    ...phoneticConfig,
                                    mode: opt.val,
                                  };
                                  setPhoneticConfig(next);
                                  savePhoneticNumberConfig(next);
                                }}
                                className={`px-2 py-1 rounded font-bold cursor-pointer ${
                                  phoneticConfig.mode === opt.val
                                    ? 'bg-indigo-600 text-white'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {phoneticConfig.mode !== 'off' && (
                          <div className="space-y-2 pt-2 border-t border-slate-800 text-[11px]">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-slate-400">
                              <span className="inline-flex items-center gap-1.5 flex-wrap">
                                <span>Preview:</span>
                                {phoneticPreviewNums.map((num, idx) => (
                                  <React.Fragment key={`${num}-${idx}`}>
                                    <strong className="text-emerald-300">
                                      {num} → {applyPhoneticNumberMapping(num, phoneticConfig)}
                                    </strong>
                                    {idx < 2 && <span>,</span>}
                                  </React.Fragment>
                                ))}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPhoneticPreviewNums(generateRandomPreviewNumbers())
                                  }
                                  className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                                  title="Randomize preview numbers"
                                >
                                  <Shuffle className="w-3 h-3" />
                                </button>
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setShowPhoneticPractice(true)}
                                  className="px-2 py-0.5 rounded bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 font-bold cursor-pointer"
                                >
                                  Practice
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setShowPhoneticEditor((v) => !v)}
                                  className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-indigo-300 font-bold cursor-pointer"
                                >
                                  {showPhoneticEditor ? 'Hide Mapping' : 'Customize 0–9'}
                                </button>
                              </div>
                            </div>

                            {showPhoneticEditor && (
                              <div className="space-y-2 pt-1">
                                <div className="grid grid-cols-5 sm:grid-cols-10 gap-1">
                                  {['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                                    <div
                                      key={d}
                                      className="bg-slate-900 border border-slate-800 rounded p-1 space-y-1 text-center"
                                    >
                                      <div className="text-[10px] font-bold text-slate-400">{d}</div>
                                      <input
                                        type="text"
                                        value={phoneticConfig.consonants[d] ?? ''}
                                        onChange={(e) => {
                                          const next: PhoneticNumberConfig = {
                                            ...phoneticConfig,
                                            consonants: {
                                              ...phoneticConfig.consonants,
                                              [d]: e.target.value,
                                            },
                                          };
                                          setPhoneticConfig(next);
                                          savePhoneticNumberConfig(next);
                                        }}
                                        title={`Consonant for ${d}`}
                                        className="w-full text-center bg-slate-950 border border-slate-700 rounded text-[11px] text-amber-300 font-bold py-0.5 outline-none"
                                      />
                                      <input
                                        type="text"
                                        value={phoneticConfig.vowels[d] ?? ''}
                                        onChange={(e) => {
                                          const next: PhoneticNumberConfig = {
                                            ...phoneticConfig,
                                            vowels: {
                                              ...phoneticConfig.vowels,
                                              [d]: e.target.value,
                                            },
                                          };
                                          setPhoneticConfig(next);
                                          savePhoneticNumberConfig(next);
                                        }}
                                        title={`Vowel for ${d}`}
                                        className="w-full text-center bg-slate-950 border border-slate-700 rounded text-[11px] text-sky-300 font-bold py-0.5 outline-none"
                                      />
                                    </div>
                                  ))}
                                </div>
                                <div className="flex items-center justify-between text-[10px] text-slate-500">
                                  <span>Top row: Consonant • Bottom row: Vowel</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const reset: PhoneticNumberConfig = {
                                        ...phoneticConfig,
                                        consonants: { ...DEFAULT_PHONETIC_CONSONANTS },
                                        vowels: { ...DEFAULT_PHONETIC_VOWELS },
                                      };
                                      setPhoneticConfig(reset);
                                      savePhoneticNumberConfig(reset);
                                    }}
                                    className="text-rose-300 hover:text-rose-200 underline cursor-pointer"
                                  >
                                    Reset Defaults
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* 3B. Flag Display Modes & Multi-Select Layered Filters (Type, Click & Learn) */}
                      {isFlagQuiz && settings.mode !== 'list-all' && (
                        <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-3">
                          <div className="text-[11px] text-slate-400 font-bold">
                            3. FLAG_DISPLAY_MODE
                          </div>

                          <div className="space-y-1.5">
                            {FLAG_DISPLAY_MODES_INFO.map((opt) => (
                              <button
                                key={opt.id}
                                onClick={() =>
                                  setSettings((s) => ({
                                    ...s,
                                    flagDisplayMode: opt.id,
                                    flagFilters: Array.isArray(s.flagFilters)
                                      ? s.flagFilters
                                      : [],
                                  }))
                                }
                                className={`w-full p-2.5 rounded-lg text-left border transition flex items-center justify-between gap-3 cursor-pointer ${
                                  activeFlagDisplayMode === opt.id
                                    ? 'bg-indigo-600/20 border-indigo-400 text-white'
                                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                <div>
                                  <div className="font-bold text-xs text-white">{opt.label}</div>
                                  <div className="text-[11px] text-slate-400 mt-0.5">
                                    {opt.shortDesc}
                                  </div>
                                </div>
                                <span
                                  className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                    activeFlagDisplayMode === opt.id
                                      ? 'border-indigo-400 bg-indigo-500'
                                      : 'border-slate-600'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>

                          {activeFlagDisplayMode === 'filtered' && (
                            <div className="pt-2.5 border-t border-slate-800 space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] text-amber-300 font-bold">
                                  LAYERED_FILTERS (MULTI-SELECT — MUTUALLY EXCLUSIVE FILTERS AUTO-LOCK)
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  {activeFlagFilters.length} active
                                </span>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {FLAG_FILTER_DEFINITIONS.map((fMeta) => {
                                  const isSelected = activeFlagFilters.includes(fMeta.id);
                                  const conflictId = getConflictingFilter(
                                    fMeta.id,
                                    activeFlagFilters
                                  );
                                  const conflictMeta = conflictId
                                    ? FLAG_FILTER_DEFINITIONS.find((d) => d.id === conflictId)
                                    : null;

                                  return (
                                    <button
                                      key={fMeta.id}
                                      type="button"
                                      disabled={Boolean(conflictId)}
                                      onClick={() => toggleFlagFilter(fMeta.id)}
                                      className={`p-2 rounded border text-left transition flex flex-col justify-between gap-1 ${
                                        isSelected
                                          ? 'bg-amber-500/20 border-amber-400 text-white cursor-pointer'
                                          : conflictId
                                          ? 'bg-slate-950 border-slate-900 text-slate-600 opacity-50 cursor-not-allowed'
                                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600 cursor-pointer'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="font-bold text-[11px]">
                                          {fMeta.label}
                                        </span>
                                        {isSelected ? (
                                          <span className="px-1.5 py-0.2 rounded bg-amber-400 text-slate-950 font-bold text-[9px]">
                                            ACTIVE
                                          </span>
                                        ) : conflictMeta ? (
                                          <span className="px-1.5 py-0.2 rounded bg-slate-900 border border-slate-800 text-rose-400 text-[9px]">
                                            EXCLUDED BY {conflictMeta.label}
                                          </span>
                                        ) : null}
                                      </div>
                                      <div className="text-[10px] text-slate-400 leading-tight">
                                        {fMeta.shortDesc}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>

                              {activeFlagFilters.includes('hanging-flag') && (
                                <div className="pt-2 border-t border-slate-800 space-y-2">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[11px] font-bold text-emerald-300">
                                      HANGING SCENE
                                    </span>
                                    <div className="flex items-center gap-1 flex-wrap">
                                      {REAL_WORLD_SCENES_LIST.map((sc) => (
                                        <button
                                          key={sc.id}
                                          type="button"
                                          onClick={() =>
                                            setSettings((s) => ({
                                              ...s,
                                              flagRealWorldScene: sc.id,
                                            }))
                                          }
                                          className={`px-2 py-0.5 rounded border text-[10px] font-bold cursor-pointer ${
                                            activeRealWorldScene === sc.id
                                              ? 'bg-emerald-600/25 border-emerald-400 text-white'
                                              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                                          }`}
                                        >
                                          {sc.label}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[11px] font-bold text-emerald-300">
                                      FOLD INTENSITY
                                    </span>
                                    <div className="flex items-center gap-1">
                                      {(
                                        [
                                          { id: 'random', label: 'Random' },
                                          { id: 'gentle', label: 'Gentle' },
                                          { id: 'windy', label: 'Windy' },
                                          { id: 'extreme', label: 'Extreme Folds' },
                                        ] as const
                                      ).map((fl) => (
                                        <button
                                          key={fl.id}
                                          type="button"
                                          onClick={() =>
                                            setSettings((s) => ({
                                              ...s,
                                              flagHangingFoldLevel: fl.id,
                                            }))
                                          }
                                          className={`px-2 py-0.5 rounded border text-[10px] font-bold cursor-pointer ${
                                            activeHangingFoldLevel === fl.id
                                              ? 'bg-emerald-600/25 border-emerald-400 text-white'
                                              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                                          }`}
                                        >
                                          {fl.label}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                </div>
                              )}

                              {activeFlagFilters.includes('streetview-blur') && (
                                <div className="pt-2 border-t border-slate-800 space-y-2">
                                  <div className="space-y-1">
                                    <div className="flex items-center justify-between text-[11px]">
                                      <span className="font-bold text-amber-300">
                                        BLUR
                                      </span>
                                      <span className="text-white font-bold">
                                        {activeStreetViewIntensity}%
                                      </span>
                                    </div>
                                    <input
                                      type="range"
                                      min={0}
                                      max={100}
                                      step={5}
                                      value={activeStreetViewIntensity}
                                      onChange={(e) =>
                                        setSettings((s) => ({
                                          ...s,
                                          flagStreetViewIntensity: Number(e.target.value),
                                        }))
                                      }
                                      className="w-full accent-amber-500"
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <div className="flex items-center justify-between text-[11px]">
                                      <span className="font-bold text-amber-300">
                                        PIXELATION
                                      </span>
                                      <span className="text-white font-bold">
                                        {activeStreetViewPixelation}%
                                      </span>
                                    </div>
                                    <input
                                      type="range"
                                      min={0}
                                      max={100}
                                      step={5}
                                      value={activeStreetViewPixelation}
                                      onChange={(e) =>
                                        setSettings((s) => ({
                                          ...s,
                                          flagStreetViewPixelation: Number(e.target.value),
                                        }))
                                      }
                                      className="w-full accent-amber-500"
                                    />
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Expandable Quiz Items List ("Show" button below settings menu) */}
              {showItemsList && (
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="font-bold text-indigo-300">
                      ALL ITEMS IN QUIZ ({allQuizItemsForDisplay.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowItemsList(false)}
                      className="text-[11px] text-slate-400 hover:text-white underline cursor-pointer"
                    >
                      Hide List
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5 max-h-60 overflow-y-auto pr-1">
                    {allQuizItemsForDisplay.map((itemLabel, idx) => (
                      <div
                        key={`${itemLabel}-${idx}`}
                        className="px-2.5 py-1 rounded bg-slate-900 border border-slate-800/80 text-slate-200 truncate flex items-center gap-1.5"
                      >
                        <span className="text-[10px] text-slate-500">{idx + 1}.</span>
                        <span className="truncate">{itemLabel}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 0. SPECIAL TOP-N CITIES RELATIVE POSITION QUIZ VIEW */}
        {isSpecialCitiesQuiz && !loading && currentSpecialCitiesItem && !isFinished && (
          <SpecialCitiesCanvas
            item={currentSpecialCitiesItem}
            countryFeature={currentSpecialCountryFeature}
            topN={settings.specialCitiesCount || 5}
            cityPopulationBasis={settings.cityPopulationBasis || 'metro'}
            showCapitalStar={settings.showCapitalStar ?? true}
            showRelativePopulation={settings.showRelativePopulation ?? true}
            showAbsolutePopulation={settings.showAbsolutePopulation ?? false}
            showScaleReference={settings.showScaleReference ?? true}
            isRevealed={specialRevealState !== null}
          />
        )}

        {/* 0B. NO-MAP LIST ALL VIEW (Named Order, Alphabetical Slots, or Blind Submit) */}
        {!loading &&
          !isSpecialCitiesQuiz &&
          effectivePlayMode === 'list-all' &&
          activeListAllDisplayStyle === 'no-map-list' && (
            <div className="max-w-5xl mx-auto p-4 sm:p-6">
              {activeListAllOrderMode === 'blind' && !isFinished ? (
                <div className="max-w-xl mx-auto my-12 bg-slate-900 border border-slate-800 rounded-xl p-6 text-center space-y-4 shadow-2xl">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold">
                    BLIND_LIST_ALL_MODE
                  </div>
                  <h3 className="text-base font-bold text-white">
                    No Progress or Named List Shown
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Type as many items as you can recall into the input bar above. Neither your
                    named items nor your remaining count are shown, and the quiz will not
                    automatically end when all items are named.
                  </p>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={handleGiveUpCurrent}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg transition cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      SUBMIT & FINISH RUN
                    </button>
                  </div>
                </div>
              ) : activeListAllOrderMode === 'alphabetical' ? (
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-400 border-b border-slate-800 pb-2">
                    <span>ALPHABETICAL_LIST_SLOTS (A–Z)</span>
                    <span>
                      NAMED: <strong className="text-emerald-400">{correctCount}</strong> /{' '}
                      {totalCount}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                    {alphabeticalAllNames.map((name, idx) => {
                      const st = regionStatuses[name]?.state;
                      const isRevealedSlot = st === 'correct' || st === 'missed' || isFinished;
                      return (
                        <div
                          key={name}
                          className={`px-3 py-2 rounded-lg border text-xs flex items-center gap-2 ${
                            st === 'correct'
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200 font-bold'
                              : st === 'missed'
                              ? 'bg-rose-500/15 border-rose-500/40 text-rose-200 font-bold'
                              : 'bg-slate-950 border-slate-800/80 text-slate-600'
                          }`}
                        >
                          <span className="text-[10px] text-slate-500 w-6 shrink-0">
                            #{idx + 1}
                          </span>
                          <span className="truncate">
                            {isRevealedSlot ? formatDisplayItemName(name) : '— — — — —'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                /* Default: Named Order (1..N) */
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-400 border-b border-slate-800 pb-2">
                    <span>NAMED_ORDER_LIST (1..{totalCount})</span>
                    <span>
                      NAMED: <strong className="text-emerald-400">{correctCount}</strong> /{' '}
                      {totalCount}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                    {Array.from({ length: totalCount }).map((_, idx) => {
                      const namedItem = namedOrderList[idx];
                      return (
                        <div
                          key={idx}
                          className={`px-3 py-2 rounded-lg border text-xs flex items-center gap-2 ${
                            namedItem
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200 font-bold'
                              : 'bg-slate-950 border-slate-800/80 text-slate-600'
                          }`}
                        >
                          <span className="text-[10px] text-slate-500 w-6 shrink-0">
                            #{idx + 1}
                          </span>
                          <span className="truncate">
                            {namedItem ? formatDisplayItemName(namedItem) : '—'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

        {/* 1. FLAG QUIZ VIEW (Type, Click, or Learn) */}
        {isFlagQuiz &&
          !loading &&
          quiz.flagItems &&
          effectivePlayMode !== 'list-all' && (
            <div className="max-w-5xl mx-auto p-6 flex flex-col items-center justify-center min-h-full">
              {effectivePlayMode === 'type-highlighted' ? (
                currentFlagItem && !isFinished ? (
                  <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-xl p-8 flex flex-col items-center justify-center shadow-2xl gap-3">
                    <FlagVisualRenderer
                      item={currentFlagItem}
                      displayMode={activeFlagDisplayMode}
                      activeFilters={activeFlagFilters}
                      streetViewIntensity={activeStreetViewIntensity}
                      streetViewPixelation={activeStreetViewPixelation}
                      realWorldScene={activeRealWorldScene}
                      hangingFoldLevel={activeHangingFoldLevel}
                      sceneSeedOverride={`${currentFlagItem.name}-${sessionSeed}`}
                      size="large"
                    />
                    {activeFlagDisplayMode === 'filtered' && activeFlagFilters.length > 0 && (
                      <div className="text-[11px] text-slate-500">
                        ACTIVE_FILTERS: {activeFlagFilters.join(' + ').toUpperCase()}
                      </div>
                    )}
                  </div>
                ) : null
              ) : (
                <div className="w-full grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3">
                  {(() => {
                    const visibleFlags = quiz.flagItems.filter(
                      (item) => regionStatuses[item.name] !== undefined
                    );
                    if (learnFlagShuffleSeed <= 0) return visibleFlags;
                    const hashStr = (s: string) => {
                      let h = 2166136261;
                      for (let i = 0; i < s.length; i++) {
                        h ^= s.charCodeAt(i);
                        h = Math.imul(h, 16777619);
                      }
                      return h >>> 0;
                    };
                    return [...visibleFlags].sort(
                      (a, b) =>
                        hashStr(`${a.name}-${learnFlagShuffleSeed}`) -
                        hashStr(`${b.name}-${learnFlagShuffleSeed}`)
                    );
                  })().map((item) => {
                      const status = regionStatuses[item.name]?.state;
                      const isFlashed = Boolean(learnFlashReveals[item.name]);
                      return (
                        <button
                          key={item.name}
                          type="button"
                          onClick={() => handleTargetClickSelection(item.name)}
                          className={`p-2 rounded-lg border flex flex-col items-center justify-between gap-2 transition cursor-pointer relative ${
                            isFlashed
                              ? 'bg-amber-500/25 border-amber-400 ring-2 ring-amber-400/50'
                              : status === 'correct'
                              ? 'bg-emerald-500/15 border-emerald-500/40 opacity-50'
                              : status === 'missed'
                              ? 'bg-rose-500/15 border-rose-500/40'
                              : 'bg-slate-900 border-slate-800 hover:border-slate-600'
                          }`}
                        >
                          <div className="h-14 w-full flex items-center justify-center overflow-hidden">
                            {activeFlagDisplayMode !== 'standard' ? (
                              <FlagVisualRenderer
                                item={item}
                                displayMode={activeFlagDisplayMode}
                                activeFilters={activeFlagFilters}
                                streetViewIntensity={activeStreetViewIntensity}
                                streetViewPixelation={activeStreetViewPixelation}
                                realWorldScene={activeRealWorldScene}
                                hangingFoldLevel={activeHangingFoldLevel}
                                sceneSeedOverride={`${item.name}-${sessionSeed}`}
                                size="small"
                              />
                            ) : (
                              <img
                                src={resolveAssetUrl(item.imageUrl)}
                                alt="Flag"
                                className="max-h-14 max-w-full object-contain rounded-sm"
                                loading="lazy"
                              />
                            )}
                          </div>
                          {(isFlashed ||
                            status === 'correct' ||
                            status === 'missed' ||
                            isFinished) && (
                            <div
                              className={`text-[10px] truncate w-full text-center font-bold ${
                                isFlashed ? 'text-amber-200 animate-pulse' : 'text-slate-300'
                              }`}
                            >
                              {item.name}
                            </div>
                          )}
                        </button>
                      );
                    })}
                </div>
              )}
            </div>
          )}

        {/* 2. ISOLATED SHAPE ONLY MODE (High-Def SVG Polygon or River Path without Map) */}
        {!isFlagQuiz &&
          !isSpecialCitiesQuiz &&
          !loading &&
          effectivePlayMode === 'type-highlighted' &&
          settings.mapDisplayStyle === 'isolated-shape' && (
            <div className="w-full h-full flex items-center justify-center p-6 bg-slate-950">
              <div className="max-w-2xl w-full bg-slate-900 border border-slate-800 rounded-xl p-6 flex flex-col items-center justify-center shadow-2xl relative">
                {settings.randomRotation && (
                  <div className="absolute top-3 right-3 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[10px] text-amber-300 font-bold flex items-center gap-1">
                    <Compass className="w-3 h-3" />
                    RANDOM_ROTATION_ON
                  </div>
                )}
                <svg
                  viewBox="0 0 600 420"
                  className="w-full h-auto max-h-[65dvh] overflow-visible"
                >
                  <path
                    d={isolatedSvgPath}
                    fill={isRiverOrLineQuiz ? 'none' : '#facc15'}
                    fillOpacity={isRiverOrLineQuiz ? 0 : 0.85}
                    stroke={isRiverOrLineQuiz ? '#38bdf8' : '#ffffff'}
                    strokeWidth={isRiverOrLineQuiz ? 4.5 : 2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </div>
          )}

        {/* 3. UNIT VECTORS TO N CLOSEST NEIGHBORS MODE */}
        {!isFlagQuiz &&
          !isSpecialCitiesQuiz &&
          !loading &&
          effectivePlayMode === 'type-highlighted' &&
          settings.mapDisplayStyle === 'unit-vectors' && (
            <div className="w-full h-full flex items-center justify-center p-4 bg-slate-950">
              <div className="max-w-3xl w-full bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col items-center justify-center shadow-2xl">
                <svg
                  viewBox="-340 -250 680 500"
                  className="w-full h-auto max-h-[72dvh] overflow-visible"
                >
                  <defs>
                    <marker
                      id="unit-arrow"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8" />
                    </marker>
                  </defs>

                  <circle
                    cx={0}
                    cy={0}
                    r={145}
                    fill="none"
                    stroke="#1e293b"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                  />

                  <line x1={-165} y1={0} x2={165} y2={0} stroke="#1e293b" strokeWidth={1} />
                  <line x1={0} y1={-165} x2={0} y2={165} stroke="#1e293b" strokeWidth={1} />
                  <text x={0} y={-172} textAnchor="middle" fill="#475569" fontSize={10}>
                    N
                  </text>

                  {(() => {
                    const R = 140;
                    const baseR = 166;
                    const minGapY = 18;
                    const placed = unitVectors.map((vec) => ({
                      vec,
                      x2: vec.ux * R,
                      y2: vec.uy * R,
                      lx: vec.ux * baseR,
                      ly: vec.uy * baseR,
                      side: vec.ux >= 0 ? 'right' : 'left',
                    }));
                    // Repel labels vertically on each side so no two names ever overlap
                    for (const side of ['left', 'right'] as const) {
                      const group = placed
                        .filter((p) => p.side === side)
                        .sort((a, b) => a.ly - b.ly);
                      for (let pass = 0; pass < 6; pass++) {
                        for (let i = 1; i < group.length; i++) {
                          const prev = group[i - 1];
                          const curr = group[i];
                          const dy = curr.ly - prev.ly;
                          if (dy < minGapY) {
                            const shift = (minGapY - dy) / 2;
                            prev.ly -= shift;
                            curr.ly += shift;
                          }
                        }
                      }
                      for (const p of group) {
                        p.ly = Math.max(-225, Math.min(225, p.ly));
                        p.lx =
                          side === 'right'
                            ? Math.max(p.lx, p.x2 + 16)
                            : Math.min(p.lx, p.x2 - 16);
                      }
                    }

                    return placed.map((p) => {
                      const anchor = p.side === 'right' ? 'start' : 'end';
                      return (
                        <g key={p.vec.name}>
                          <line
                            x1={0}
                            y1={0}
                            x2={p.x2}
                            y2={p.y2}
                            stroke="#38bdf8"
                            strokeWidth={2.2}
                            markerEnd="url(#unit-arrow)"
                          />
                          <line
                            x1={p.x2}
                            y1={p.y2}
                            x2={p.lx + (p.side === 'right' ? -4 : 4)}
                            y2={p.ly}
                            stroke="#64748b"
                            strokeWidth={1}
                            strokeDasharray="2 3"
                          />
                          <text
                            x={p.lx}
                            y={p.ly}
                            dy="0.35em"
                            textAnchor={anchor}
                            fill="#e2e8f0"
                            fontSize={11.5}
                            fontWeight="bold"
                          >
                            {formatDisplayItemName(p.vec.name)}
                          </text>
                        </g>
                      );
                    });
                  })()}

                  <circle
                    cx={0}
                    cy={0}
                    r={6}
                    fill="#facc15"
                    stroke="#ffffff"
                    strokeWidth={2}
                  />
                </svg>

                {lastGeoMistake && lastGeoMistake.mode === 'unit-vectors' && (
                  <MistakeReviewMapCard
                    mode="unit-vectors"
                    targetName={lastGeoMistake.targetName}
                    guessedName={lastGeoMistake.guessedName}
                    contextNames={lastGeoMistake.contextNames}
                    featuresByName={featuresByName}
                    centroidsByName={subdivisionCentroids}
                    formatName={formatDisplayItemName}
                    onDismiss={() => setLastGeoMistake(null)}
                  />
                )}
              </div>
            </div>
          )}

        {/* 3b. BORDERING DIVISIONS (NEIGHBOR DEDUCTION) DRILL VIEW */}
        {!isFlagQuiz &&
          !isSpecialCitiesQuiz &&
          !loading &&
          effectivePlayMode === 'type-highlighted' &&
          settings.mapDisplayStyle === 'neighbor-deduction' &&
          currentTargetName &&
          currentNeighborPrompt && (
            <div className="flex-1 flex flex-col items-center justify-center p-6 bg-slate-950">
              <div className="max-w-xl w-full bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4 shadow-2xl">
                <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <div className="text-xs font-black text-amber-300 uppercase">
                      Bordering Divisions Deduction
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Name a subdivision that borders{' '}
                      {settings.neighborDeductionScope === 'all'
                        ? 'all of these divisions'
                        : 'these disambiguating neighbors'}
                      :
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setSettings((s) => ({
                        ...s,
                        neighborDeductionScope:
                          s.neighborDeductionScope === 'all' ? 'minimal' : 'all',
                      }))
                    }
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-indigo-300 text-[10px] font-bold cursor-pointer shrink-0"
                  >
                    {settings.neighborDeductionScope === 'all'
                      ? 'Showing: All Borders'
                      : 'Showing: Minimum Set'}
                  </button>
                </div>

                {currentNeighborPrompt.shownNeighbors.length === 0 ? (
                  <div className="p-4 rounded-lg bg-slate-950 border border-dashed border-sky-500/40 text-center text-xs text-sky-300 font-bold">
                    Island / Isolated Subdivision (0 land borders) — any isolated subdivision in this quiz is accepted!
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {currentNeighborPrompt.shownNeighbors.map((n) => (
                      <span
                        key={n}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600/20 border border-indigo-400/50 text-white text-sm font-bold"
                      >
                        {formatDisplayItemName(n)}
                      </span>
                    ))}
                  </div>
                )}

                {currentNeighborPrompt.validAnswers.length > 1 && (
                  <div className="text-[10px] text-slate-400">
                    Note: {currentNeighborPrompt.validAnswers.length} subdivisions match this border signature — any valid match will be accepted.
                  </div>
                )}

                {lastGeoMistake && lastGeoMistake.mode === 'neighbor-deduction' && (
                  <MistakeReviewMapCard
                    mode="neighbor-deduction"
                    targetName={lastGeoMistake.targetName}
                    guessedName={lastGeoMistake.guessedName}
                    contextNames={lastGeoMistake.contextNames}
                    featuresByName={featuresByName}
                    centroidsByName={subdivisionCentroids}
                    formatName={formatDisplayItemName}
                    onDismiss={() => setLastGeoMistake(null)}
                  />
                )}
              </div>
            </div>
          )}

        {/* 4. INTERACTIVE MAP VIEW */}
        {showInteractiveMap && (
          <MapContainer
            key={`map-container-${quiz.id}-${useCanvasRenderer}`}
            center={quiz.defaultCenter || [20, 0]}
            zoom={quiz.defaultZoom || 4}
            minZoom={1}
            zoomSnap={isDistancePinpointActive ? 0.1 : 0.25}
            zoomDelta={0.5}
            wheelPxPerZoomLevel={isDistancePinpointActive ? 75 : 85}
            wheelDebounceTime={30}
            className="w-full h-full z-0"
            zoomControl={true}
            attributionControl={false}
            preferCanvas={useCanvasRenderer}
            renderer={mapRenderer}
          >
            <MapBoundsController
              geoJsonData={effectiveGeoJsonData}
              cityPoints={quiz.cityItems}
              targetFeature={targetFeature}
              targetLatLng={targetLatLng}
              autoCameraMode={effectivePlayMode === 'type-highlighted' ? autoCameraMode : 'off'}
              fitTrigger={fitTrigger}
              onZoomChange={setMapZoom}
              onViewportChange={(bounds) => setMapViewportBounds(bounds)}
            />

            <PinpointMapClickListener
              enabled={
                hasStarted &&
                !isFinished &&
                isDistancePinpointActive
              }
              onPinpointClick={handlePinpointMapClick}
            />

            {/* Optional Translucent Google Map / Satellite Base Tile Layer (always on in Google Map Pinpoint mode) */}
            {(quizBaseTileLayer !== 'none' ||
              settings.mapDisplayStyle === 'gmaps-pinpoint') && (
              <TileLayer
                key={`quiz-base-tiles-${
                  settings.mapDisplayStyle === 'gmaps-pinpoint'
                    ? 'roadmap'
                    : quizBaseTileLayer
                }`}
                url={
                  quizBaseTileLayer === 'hybrid' &&
                  settings.mapDisplayStyle !== 'gmaps-pinpoint'
                    ? 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}'
                    : 'https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}'
                }
                maxZoom={20}
              />
            )}

            {/* Small / Disjoint Subdivision Broad Dotted Halos (clickable + clear visual grouping) */}
            {disjointHalosGeoJson &&
              disjointHalosGeoJson.features.length > 0 &&
              settings.mapDisplayStyle !== 'gmaps-pinpoint' && (
                <GeoJSON
                  key={`disjoint-halos-${mapLayerSyncKey}`}
                  data={disjointHalosGeoJson}
                  style={(feature) => {
                    const regionName = feature ? getFeatureName(feature) : '';
                    const isTarget =
                      effectivePlayMode === 'type-highlighted' &&
                      regionName === currentTargetName;
                    const status = regionStatuses[regionName]?.state;
                    return {
                      color: isTarget
                        ? '#facc15'
                        : status === 'correct'
                        ? '#22c55e'
                        : status === 'missed'
                        ? '#f43f5e'
                        : '#94a3b8',
                      weight: isTarget ? 2.2 : 1.4,
                      dashArray: '4 5',
                      fillColor: isTarget
                        ? '#facc15'
                        : status === 'correct'
                        ? '#22c55e'
                        : '#6366f1',
                      fillOpacity: isTarget ? 0.16 : 0.06,
                    };
                  }}
                  onEachFeature={(feature, layer) => {
                    const regionName = getFeatureName(feature);
                    layer.on('click', () => {
                      if (effectivePlayMode === 'click-named' || effectivePlayMode === 'learn') {
                        handleTargetClickSelection(regionName);
                      }
                    });
                  }}
                />
              )}

            {/* Pinpoint Drill Last Click Marker */}
            {isDistancePinpointActive && lastPinpointResult && (
              <CircleMarker
                center={[lastPinpointResult.lat, lastPinpointResult.lng]}
                radius={7}
                pathOptions={{
                  fillColor: lastPinpointResult.score >= 60 ? '#22c55e' : '#f43f5e',
                  fillOpacity: 1,
                  color: '#ffffff',
                  weight: 2,
                }}
              >
                <Tooltip permanent direction="top" className="region-tooltip">
                  {lastPinpointResult.distKm <= 0.001
                    ? `${formatDisplayItemName(lastPinpointResult.targetName)}: Inside! (100%)`
                    : `${formatDisplayItemName(lastPinpointResult.targetName)}: ${lastPinpointResult.distKm.toFixed(1)} km (+${lastPinpointResult.score}%)`}
                </Tooltip>
              </CircleMarker>
            )}

            {/* Background Country/Continent Border for River Quizzes, Centroid-Dot, Discontinuous Polygons/Points, Single-Outline-In-Country, Minefield Click Mode, and Borderless Reveal List Mode */}
            {(isRiverOrLineQuiz ||
              quiz.isDiscontinuous ||
              settings.mapDisplayStyle === 'centroid-dot' ||
              isSingleOutlineInCountry ||
              (effectivePlayMode === 'click-named' &&
                settings.mapDisplayStyle === 'minefield-no-outlines') ||
              (effectivePlayMode === 'list-all' &&
                activeListAllDisplayStyle === 'map-reveal-borders' &&
                (settings.listAllShowOuterBorder ?? true))) &&
              (countryOutlineGeoJson || worldCountries) && (
                <GeoJSON
                  key={`outer-border-${mapTopologyKey}-${quizBaseTileLayer}`}
                  data={(countryOutlineGeoJson || worldCountries)!}
                  interactive={false}
                  style={() => ({
                    fillColor: '#1e293b',
                    fillOpacity: quizBaseTileLayer !== 'none' ? 0.18 : 0.55,
                    color: quizBaseTileLayer !== 'none' ? '#94a3b8' : '#475569',
                    weight: isRiverOrLineQuiz ? 1.2 : 2,
                  })}
                />
              )}

            {/* Base Water Body Layer (Strictly filtered to intersect quiz polygons) */}
            {showHydroOverlay && localWaterLakes && (
              <GeoJSON
                key={`hydro-lakes-${mapTopologyKey}-${quizBaseTileLayer}`}
                data={localWaterLakes}
                interactive={false}
                style={() => ({
                  fillColor: '#071426',
                  fillOpacity: quizBaseTileLayer !== 'none' ? 0.65 : 0.96,
                  color: '#0ea5e9',
                  weight: 1.4,
                  fillRule: 'evenodd',
                })}
              />
            )}

            {effectiveGeoJsonData && !isDiscontinuousPointsMode && (() => {
              const computeSubdivisionStyle = (feature?: GeoJSON.Feature): L.PathOptions => {
                  const hasBaseTiles = quizBaseTileLayer !== 'none';
                  if (isDistancePinpointActive) {
                    const rn = feature ? getFeatureName(feature) : '';
                    const isJustRevealed = Boolean(
                      lastPinpointResult?.targetParentKeys?.includes(rn)
                    );
                    if (isJustRevealed) {
                      const isRev = Boolean(lastPinpointResult?.isRevealed);
                      const isGood = !isRev && (lastPinpointResult?.score ?? 0) >= 60;
                      return {
                        stroke: true,
                        fill: true,
                        fillColor: isRev ? '#f43f5e' : isGood ? '#22c55e' : '#f59e0b',
                        fillOpacity: 0.35,
                        color: isRev ? '#fda4af' : isGood ? '#4ade80' : '#fbbf24',
                        weight: 2.5,
                      };
                    }
                    return {
                      stroke: false,
                      fill: false,
                      fillOpacity: 0,
                      opacity: 0,
                      weight: 0,
                    };
                  }
                  if (format === 'map-point') {
                    if (
                      (effectivePlayMode === 'click-named' &&
                        settings.mapDisplayStyle === 'minefield-no-outlines') ||
                      (effectivePlayMode === 'list-all' &&
                        activeListAllDisplayStyle === 'map-reveal-borders')
                    ) {
                      const showOuter =
                        effectivePlayMode === 'list-all'
                          ? (settings.listAllShowOuterBorder ?? true)
                          : true;
                      return {
                        fillColor: '#1e293b',
                        fillOpacity:
                          countryOutlineGeoJson || !showOuter ? 0 : hasBaseTiles ? 0.16 : 0.45,
                        color: hasBaseTiles ? '#64748b' : '#334155',
                        weight: countryOutlineGeoJson || !showOuter ? 0 : 1,
                      };
                    }
                    return {
                      fillColor: '#1e293b',
                      fillOpacity: hasBaseTiles ? 0.16 : 0.45,
                      color: hasBaseTiles ? '#64748b' : '#334155',
                      weight: 1,
                    };
                  }

                  if (!feature) return {};
                  const regionName = getFeatureName(feature);
                  const directStatus = regionStatuses[regionName]?.state;
                  let status = directStatus;
                  if (
                    !status &&
                    settings.mode === 'click-named' &&
                    settings.clickSplitGroupedTerms
                  ) {
                    let anyCorrect = false;
                    let anyMissed = false;
                    const suffix = `::${regionName}`;
                    for (const [k, st] of Object.entries(regionStatuses)) {
                      if (k.startsWith(TERM_KEY_PREFIX) && k.endsWith(suffix)) {
                        if (st.state === 'missed') anyMissed = true;
                        else if (st.state === 'correct') anyCorrect = true;
                      }
                    }
                    status = anyMissed ? 'missed' : anyCorrect ? 'correct' : 'pending';
                  }
                  const isPartialMultiTermHit =
                    effectivePlayMode === 'click-named' &&
                    clickedMultiTermParents.includes(regionName);
                  if (isPartialMultiTermHit) {
                    return {
                      stroke: true,
                      fill: true,
                      fillColor: '#10b981',
                      fillOpacity: hasBaseTiles ? 0.52 : 0.72,
                      color: '#6ee7b7',
                      weight: 1.8,
                    };
                  }

                  const isExcludedFromSession = status === undefined;
                  const isFlashed = Boolean(learnFlashReveals[regionName]);
                  const isTarget =
                    hasStarted &&
                    effectivePlayMode === 'type-highlighted' &&
                    !isFinished &&
                    regionName === currentTargetName;

                  // Learn Mode Multi-Region Highlighting
                  const inSelectedBunch =
                    settings.mode === 'learn' && activeLearnClusterIndices.length > 0
                      ? activeLearnClusterIndices.some((idx) =>
                          learnClusters[idx]?.itemKeys.includes(regionName)
                        )
                      : true;

                  // Mega Quiz Active Region Focus Highlighting
                  const inActiveMegaSlot =
                    isMegaQuiz &&
                    effectivePlayMode === 'list-all' &&
                    activeMegaDisambiguationMode === 'click-active-region' &&
                    activeSlotKey
                      ? megaItemMetaMap[regionName]?.slotKey === activeSlotKey
                      : false;

                  if (isFlashed) {
                    return {
                      fillColor: '#f59e0b',
                      fillOpacity: hasBaseTiles ? 0.62 : 0.85,
                      color: '#fde68a',
                      weight: 2.2,
                    };
                  }

                  // River / LineString / Ribbon Styling
                  if (isRiverOrLineQuiz) {
                    if (isExcludedFromSession) {
                      return {
                        color: '#1e293b',
                        fillColor: '#1e293b',
                        fillOpacity: 0.2,
                        weight: 1.1,
                        opacity: 0.3,
                      };
                    }
                    const hidePendingLines =
                      (effectivePlayMode === 'type-highlighted' &&
                        (settings.mapDisplayStyle === 'centroid-dot' ||
                          isSingleOutlineInCountry)) ||
                      (effectivePlayMode === 'click-named' &&
                        settings.mapDisplayStyle === 'minefield-no-outlines') ||
                      (effectivePlayMode === 'list-all' &&
                        activeListAllDisplayStyle === 'map-reveal-borders');

                    if (hidePendingLines) {
                      if (isTarget) {
                        return {
                          color: '#facc15',
                          fillColor: '#facc15',
                          fillOpacity: 0.9,
                          weight: 4,
                          opacity: 1,
                        };
                      }
                      if (status === 'correct') {
                        return {
                          color: '#10b981',
                          fillColor: '#10b981',
                          fillOpacity: 0.85,
                          weight: 3,
                          opacity: 0.95,
                        };
                      }
                      if (status === 'missed') {
                        return {
                          color: '#f43f5e',
                          fillColor: '#f43f5e',
                          fillOpacity: 0.85,
                          weight: 3.2,
                          opacity: 0.95,
                        };
                      }
                      return {
                        color: '#38bdf8',
                        fillColor: '#38bdf8',
                        fillOpacity: effectivePlayMode === 'click-named' ? 0.02 : 0,
                        weight: effectivePlayMode === 'click-named' ? 8 : 0,
                        opacity: effectivePlayMode === 'click-named' ? 0.02 : 0,
                      };
                    }

                    if (isTarget) {
                      return {
                        color: '#facc15',
                        fillColor: '#facc15',
                        fillOpacity: 0.92,
                        weight: 4,
                        opacity: 1,
                      };
                    }
                    if (status === 'correct') {
                      return {
                        color: '#10b981',
                        fillColor: '#10b981',
                        fillOpacity: 0.85,
                        weight: 3,
                        opacity: 0.95,
                      };
                    }
                    if (status === 'missed') {
                      return {
                        color: '#f43f5e',
                        fillColor: '#f43f5e',
                        fillOpacity: 0.85,
                        weight: 3.2,
                        opacity: 0.95,
                      };
                    }
                    return {
                      color: '#38bdf8',
                      fillColor: '#38bdf8',
                      fillOpacity: 0.75,
                      weight: 2.2,
                      opacity: 0.88,
                    };
                  }

                  // LIST ALL — Borderless Reveal Map Mode (no internal borders until region is named)
                  if (
                    effectivePlayMode === 'list-all' &&
                    activeListAllDisplayStyle === 'map-reveal-borders'
                  ) {
                    if (status === 'correct') {
                      return {
                        fillColor: '#10b981',
                        fillOpacity: hasBaseTiles ? 0.45 : 0.6,
                        color: '#059669',
                        weight: 1.2,
                        opacity: 1,
                      };
                    }
                    if (status === 'missed') {
                      return {
                        fillColor: '#f43f5e',
                        fillOpacity: hasBaseTiles ? 0.48 : 0.6,
                        color: '#fda4af',
                        weight: 1.4,
                        opacity: 1,
                      };
                    }
                    return {
                      fillColor: '#1e293b',
                      fillOpacity: 0,
                      color: '#1e293b',
                      weight: 0,
                      opacity: 0,
                    };
                  }

                  // Minefield Click Mode (strictly stroke: false on pending polygons so ZERO faint outlines leak on Canvas/Mega maps!)
                  if (
                    effectivePlayMode === 'click-named' &&
                    settings.mapDisplayStyle === 'minefield-no-outlines'
                  ) {
                    const showCorrect =
                      isFinished ||
                      clickCompletedHighlight === 'all' ||
                      (clickCompletedHighlight === 'last' &&
                        regionName === lastClickedRegionName);
                    const showMissed =
                      isFinished ||
                      clickCompletedHighlight === 'all' ||
                      clickCompletedHighlight === 'mistakes' ||
                      (clickCompletedHighlight === 'last' &&
                        regionName === lastClickedRegionName);
                    if (status === 'correct' && showCorrect) {
                      return {
                        stroke: true,
                        fill: true,
                        fillColor: '#10b981',
                        fillOpacity: hasBaseTiles ? 0.42 : 0.55,
                        color: '#059669',
                        weight: 1.1,
                      };
                    }
                    if (status === 'missed' && showMissed) {
                      return {
                        stroke: true,
                        fill: true,
                        fillColor: '#f43f5e',
                        fillOpacity: hasBaseTiles ? 0.48 : 0.6,
                        color: '#fda4af',
                        weight: 1.4,
                      };
                    }
                    return {
                      stroke: false,
                      fill: true,
                      fillColor: '#1e293b',
                      fillOpacity: 0.001,
                      color: 'transparent',
                      weight: 0,
                      opacity: 0,
                    };
                  }

                  if (
                    effectivePlayMode === 'type-highlighted' &&
                    settings.mapDisplayStyle === 'centroid-dot'
                  ) {
                    return {
                      fillColor: '#1e293b',
                      fillOpacity: countryOutlineGeoJson ? 0 : hasBaseTiles ? 0.18 : 0.55,
                      color: '#1e293b',
                      weight: countryOutlineGeoJson ? 0 : 1,
                      opacity: countryOutlineGeoJson ? 0 : 1,
                    };
                  }

                  if (isSingleOutlineInCountry) {
                    if (isTarget) {
                      return {
                        fillColor: '#facc15',
                        fillOpacity: hasBaseTiles ? 0.55 : 0.88,
                        color: '#ffffff',
                        weight: 2.2,
                      };
                    }
                    return {
                      fillColor: '#1e293b',
                      fillOpacity: countryOutlineGeoJson ? 0 : hasBaseTiles ? 0.16 : 0.45,
                      color: '#1e293b',
                      weight: 0,
                      opacity: 0,
                    };
                  }

                  if (isTarget) {
                    return {
                      fillColor: '#facc15',
                      fillOpacity: hasBaseTiles ? 0.58 : 0.88,
                      color: '#ffffff',
                      weight: 2.2,
                    };
                  }

                  const showClickCorrect =
                    effectivePlayMode !== 'click-named' ||
                    isFinished ||
                    clickCompletedHighlight === 'all' ||
                    (clickCompletedHighlight === 'last' &&
                      regionName === lastClickedRegionName);
                  const showClickMissed =
                    effectivePlayMode !== 'click-named' ||
                    isFinished ||
                    clickCompletedHighlight === 'all' ||
                    clickCompletedHighlight === 'mistakes' ||
                    (clickCompletedHighlight === 'last' &&
                      regionName === lastClickedRegionName);

                  if (status === 'correct' && showClickCorrect) {
                    return {
                      stroke: true,
                      fill: true,
                      fillColor: '#10b981',
                      fillOpacity: hasBaseTiles ? 0.44 : 0.55,
                      color: '#059669',
                      weight: 1.1,
                    };
                  }

                  if (status === 'missed' && showClickMissed) {
                    return {
                      stroke: true,
                      fill: true,
                      fillColor: '#f43f5e',
                      fillOpacity: hasBaseTiles ? 0.48 : 0.6,
                      color: '#fda4af',
                      weight: 1.4,
                    };
                  }

                  // Slightly dim unselected regions in Learn Mode (never darken non-missed regions when Drilling Missed!)
                  if (settings.mode === 'learn' && !inSelectedBunch) {
                    return {
                      fillColor: hasBaseTiles ? '#0f172a' : '#151e30',
                      fillOpacity: hasBaseTiles ? 0.14 : 0.62,
                      color: '#334155',
                      weight: 0.8,
                      opacity: 0.8,
                    };
                  }

                  // Color-code Regional Partitions in Learn Mode using strict graph coloring (no adjacent same or similar colors)
                  if (
                    settings.mode === 'learn' &&
                    learnClusters.length > 1
                  ) {
                    const bIdx = itemToLearnClusterIndex.get(regionName) ?? -1;
                    const bColor =
                      bIdx >= 0
                        ? learnClusterColors[bIdx] ||
                          LEARN_CLUSTER_PALETTE[bIdx % LEARN_CLUSTER_PALETTE.length]
                        : '#1e293b';
                    return {
                      fillColor: bColor,
                      fillOpacity: hasBaseTiles
                        ? activeLearnClusterIndices.length > 0
                          ? 0.44
                          : 0.34
                        : activeLearnClusterIndices.length > 0
                        ? 0.55
                        : 0.42,
                      color: hasBaseTiles ? '#e2e8f0' : '#64748b',
                      weight: 1,
                    };
                  }

                  if (inActiveMegaSlot) {
                    return {
                      fillColor: '#312e81',
                      fillOpacity: hasBaseTiles ? 0.45 : 0.85,
                      color: '#818cf8',
                      weight: 1.3,
                    };
                  }

                  return {
                    stroke: true,
                    fill: true,
                    fillColor: hasBaseTiles ? '#0f172a' : '#1e293b',
                    fillOpacity: hasBaseTiles ? 0.22 : 0.86,
                    color: hasBaseTiles ? '#38bdf8' : '#475569',
                    weight: isMegaQuiz ? 0.6 : hasBaseTiles ? 1.35 : 1,
                  };
              };
              const wrappedStyle = (feature?: GeoJSON.Feature): L.PolylineOptions => ({
                smoothFactor: useCanvasRenderer ? 1.8 : 1.0,
                ...computeSubdivisionStyle(feature),
              });
              subdivisionStyleFnRef.current = wrappedStyle;
              return (
                <GeoJSON
                  ref={subdivisionsGeoJsonRef}
                  key={`subdivisions-${mapTopologyKey}`}
                  data={effectiveGeoJsonData}
                  interactive={!isDistancePinpointActive}
                  style={wrappedStyle}
                  onEachFeature={(feature, layer) => {
                    if (format !== 'map-polygon') return;
                    const regionName = getFeatureName(feature);

                    layer.on({
                      mouseover: () => {
                        const map = (layer as any)._map as L.Map | undefined;
                        if (map) {
                          map.eachLayer((l: any) => {
                            if (
                              l !== layer &&
                              typeof l.closeTooltip === 'function' &&
                              !l.getTooltip?.()?.options?.permanent
                            ) {
                              l.closeTooltip();
                            }
                          });
                        }
                      },
                      mouseout: () => {
                        layer.closeTooltip();
                      },
                      click: () => {
                        layer.closeTooltip();
                        clickHandlerRef.current(regionName);
                      },
                    });
                  }}
                />
              );
            })()}

            {/* County Seat Municipal Boundaries Overlay (for USA County + County Seat quizzes) */}
            {seatBoundariesGeoJson &&
              settings.mapDisplayStyle !== 'centroid-dot' &&
              settings.mapDisplayStyle !== 'minefield-no-outlines' &&
              settings.mapDisplayStyle !== 'gmaps-pinpoint' &&
              !isSingleOutlineInCountry && (
                <GeoJSON
                  key={`seat-boundaries-${quiz.id}-${mapTopologyKey}`}
                  data={seatBoundariesGeoJson}
                  interactive={false}
                  style={() => ({
                    fillColor: '#38bdf8',
                    fillOpacity: 0.22,
                    color: '#7dd3fc',
                    weight: 1.1,
                    opacity: 0.85,
                  })}
                />
              )}

            {/* Exact Sub-Quiz Outlines (hidden in No-Outlines Minefield & Google Map Pinpoint so internal outlines never leak!) */}
            {Boolean(settings.showBroaderRegionBorders) &&
              !isRiverOrLineQuiz &&
              subQuizOutlinesGeoJson &&
              settings.mapDisplayStyle !== 'centroid-dot' &&
              settings.mapDisplayStyle !== 'minefield-no-outlines' &&
              settings.mapDisplayStyle !== 'gmaps-pinpoint' &&
              !isSingleOutlineInCountry && (
                <GeoJSON
                  key={`broader-region-borders-${mapTopologyKey}-${quizBaseTileLayer}-${Boolean(
                    settings.showBroaderRegionBorders
                  )}`}
                  data={subQuizOutlinesGeoJson}
                  interactive={false}
                  style={() => ({
                    fillColor: 'transparent',
                    fillOpacity: 0,
                    color: quizBaseTileLayer !== 'none' ? '#fde047' : '#cbd5e1',
                    weight: 1.9,
                    opacity: 0.9,
                  })}
                />
              )}

            {/* Major Highways / Arteries Overlay + Google-Maps-Style White & Green Route Shields */}
            {roadOverlayLevel > 0 && localMajorRoads && (
              <>
                <GeoJSON
                  key={`major-roads-${mapTopologyKey}-lvl-${roadOverlayLevel}`}
                  data={localMajorRoads}
                  interactive={false}
                  style={(feature) => {
                    const lvl = Number(feature?.properties?.lvl ?? 3);
                    if (lvl === 1) {
                      return {
                        color: '#f59e0b',
                        weight: 2.2,
                        opacity: 0.85,
                        fill: false,
                      };
                    }
                    if (lvl === 2) {
                      return {
                        color: '#34d399',
                        weight: 1.4,
                        opacity: 0.68,
                        fill: false,
                      };
                    }
                    return {
                      color: '#94a3b8',
                      weight: 0.9,
                      opacity: 0.45,
                      fill: false,
                    };
                  }}
                />
                {roadShieldMarkers.map((sh) => {
                  const bg =
                    sh.shield === 'green'
                      ? '#15803d'
                      : sh.shield === 'blue'
                      ? '#1d4ed8'
                      : '#ffffff';
                  const fg = sh.shield === 'white' ? '#0f172a' : '#ffffff';
                  const border =
                    sh.shield === 'green'
                      ? '#86efac'
                      : sh.shield === 'blue'
                      ? '#93c5fd'
                      : '#334155';
                  const radius = sh.shield === 'green' ? '2px' : '4px';
                  const icon = L.divIcon({
                    className: '',
                    html: `<div style="display:inline-flex;align-items:center;justify-content:center;padding:0 3px;min-width:16px;height:14px;border-radius:${radius};background:${bg};color:${fg};border:1px solid ${border};font-family:ui-sans-serif,system-ui,sans-serif;font-size:9px;font-weight:800;line-height:1;box-shadow:0 1px 2px rgba(0,0,0,0.65);pointer-events:none;white-space:nowrap;transform:translate(-50%,-50%);">${sh.ref}</div>`,
                    iconSize: [0, 0],
                    iconAnchor: [0, 0],
                  });
                  return (
                    <Marker
                      key={sh.id}
                      position={[sh.lat, sh.lng]}
                      icon={icon}
                      interactive={false}
                    />
                  );
                })}
              </>
            )}

            {/* Discontinuous Region Points Mode (e.g. Argentine Localidades Censales as uniform or size-scaled dots) */}
            {isDiscontinuousPointsMode &&
              effectiveGeoJsonData &&
              Object.entries(subdivisionCentroids)
                .filter(([name]) => regionStatuses[name] !== undefined)
                .map(([name, latLng]) => {
                  const status = regionStatuses[name]?.state;
                  const isTarget =
                    effectivePlayMode === 'type-highlighted' && name === currentTargetName;
                  const showCorrect =
                    effectivePlayMode !== 'click-named' ||
                    isFinished ||
                    clickCompletedHighlight === 'all';
                  const showMissed =
                    effectivePlayMode !== 'click-named' ||
                    isFinished ||
                    clickCompletedHighlight !== 'none';
                  const feat = featuresByName[name]?.[0];
                  const pop = Number(feat?.properties?.population || 0);
                  const areaKm2 = Number(feat?.properties?.areaKm2 || 0);
                  let radius = isTarget ? 7.5 : 4.2;
                  if (settings.discontinuousScaleBySize) {
                    const metric = pop > 0 ? Math.sqrt(pop) / 45 : Math.sqrt(Math.max(0.2, areaKm2)) * 1.4;
                    radius = Math.max(3, Math.min(18, metric + (isTarget ? 2.5 : 0)));
                  }
                  const fillColor = isTarget
                    ? '#facc15'
                    : status === 'correct' && showCorrect
                    ? '#10b981'
                    : status === 'missed' && showMissed
                    ? '#f43f5e'
                    : '#38bdf8';
                  return (
                    <CircleMarker
                      key={`disc-pt-${name}`}
                      center={latLng}
                      radius={radius}
                      pathOptions={{
                        fillColor,
                        fillOpacity: isTarget ? 0.95 : 0.8,
                        color: isTarget ? '#ffffff' : '#0f172a',
                        weight: isTarget ? 2 : 1,
                      }}
                      eventHandlers={{
                        click: () => clickHandlerRef.current(name),
                      }}
                    />
                  );
                })}

            {/* Learn Mode & Tap-to-Reveal Flash-Check Popups on Map (DOM Marker so tooltips ALWAYS render cleanly on Canvas & Mega maps!) */}
            {Object.keys(learnFlashReveals).map((flashedName) => {
              const center = subdivisionCentroids[flashedName];
              if (!center) return null;
              const latRad = (center[0] * Math.PI) / 180;
              const screenSpanPx =
                ((featureSpansByName[flashedName] || 0.08) /
                  Math.sqrt(Math.max(0.15, Math.cos(latRad)))) *
                0.71111 *
                Math.pow(2, mapZoom);
              const showSmallDot = format === 'map-polygon' && screenSpanPx < 11;
              return (
                <Marker
                  key={`flash-${flashedName}`}
                  position={center}
                  icon={showSmallDot ? FLASH_SMALL_DOT_ICON : FLASH_ANCHOR_ICON}
                  interactive={false}
                >
                  <Tooltip permanent direction="top" className="region-tooltip font-bold">
                    {formatDisplayItemName(flashedName)}
                  </Tooltip>
                </Marker>
              );
            })}

            {/* List Mode "Flash Missing !" Markers */}
            {flashMissingActive &&
              effectivePlayMode === 'list-all' &&
              !isFinished &&
              format === 'map-polygon' &&
              Object.entries(regionStatuses)
                .filter(([, st]) => st.state === 'pending')
                .map(([missingName]) => {
                  const center = subdivisionCentroids[missingName];
                  if (!center) return null;
                  return (
                    <Marker
                      key={`missing-excl-${missingName}`}
                      position={center}
                      icon={MISSING_EXCLAMATION_ICON}
                      interactive={false}
                    />
                  );
                })}

            {/* Zoom-Adaptive Indicator Dot for Small Current Target in Type Mode (Only shown when region is smaller on screen than the dot itself, < 11px) */}
            {format === 'map-polygon' &&
              hasStarted &&
              !isFinished &&
              effectivePlayMode === 'type-highlighted' &&
              settings.mapDisplayStyle !== 'centroid-dot' &&
              currentTargetName &&
              subdivisionCentroids[currentTargetName] &&
              (() => {
                const center = subdivisionCentroids[currentTargetName];
                const latRad = (center[0] * Math.PI) / 180;
                const screenSpanPx =
                  ((featureSpansByName[currentTargetName] || 0.08) /
                    Math.sqrt(Math.max(0.15, Math.cos(latRad)))) *
                  0.71111 *
                  Math.pow(2, mapZoom);
                return screenSpanPx < 11;
              })() && (
                <Marker
                  key={`small-target-dot-${currentTargetName}`}
                  position={subdivisionCentroids[currentTargetName]}
                  icon={SMALL_TARGET_DOT_ICON}
                  interactive={false}
                />
              )}

            {/* Zoom-Adaptive Indicator Dots for Surrounded Unnamed Items in Mega Quiz List-All Mode (Rendered in markerPane strictly in front of green polygons) */}
            {format === 'map-polygon' &&
              !isFinished &&
              isMegaQuiz &&
              effectivePlayMode === 'list-all' &&
              Array.from(surroundedUnnamedKeys).map((surroundedKey) => {
                const center = subdivisionCentroids[surroundedKey];
                if (!center) return null;
                const span = featureSpansByName[surroundedKey] || 0.08;
                // Disappear only when zoomed in close enough that the region itself is clearly visible on screen
                if (span * 0.711 * Math.pow(2, mapZoom) >= 85) return null;
                return (
                  <Marker
                    key={`surrounded-dot-${surroundedKey}`}
                    position={center}
                    icon={SURROUNDED_MISSING_DOT_ICON}
                    eventHandlers={{
                      click: () => handleTargetClickSelection(surroundedKey),
                    }}
                  >
                    <Tooltip direction="top" className="region-tooltip">
                      Unnamed region surrounded by completed neighbors (zoom in to inspect)
                    </Tooltip>
                  </Marker>
                );
              })}

            {/* Polygon Centroid Dots (Default: All Centroids Visible; Sub-Setting: Single Target Centroid Only) */}
            {format === 'map-polygon' &&
              hasStarted &&
              effectivePlayMode === 'type-highlighted' &&
              settings.mapDisplayStyle === 'centroid-dot' &&
              !isFinished &&
              Object.entries(subdivisionCentroids)
                .filter(([name]) => regionStatuses[name] !== undefined)
                .map(([name, latLng]) => {
                  const status = regionStatuses[name]?.state;
                  const isTarget = name === currentTargetName;
                  if (isSingleCentroidOnly && !isTarget) return null;

                  const fillColor = isTarget
                    ? '#facc15'
                    : status === 'correct'
                    ? '#10b981'
                    : status === 'missed'
                    ? '#f43f5e'
                    : '#38bdf8';

                  return (
                    <CircleMarker
                      key={`poly-centroid-${name}`}
                      center={latLng}
                      radius={isTarget ? 8.5 : 5.5}
                      pathOptions={{
                        fillColor,
                        fillOpacity: 0.95,
                        color: isTarget ? '#ffffff' : '#0f172a',
                        weight: isTarget ? 2.5 : 1.5,
                      }}
                      eventHandlers={{
                        click: () => handleTargetClickSelection(name),
                      }}
                    >
                      {!isSingleCentroidOnly &&
                        (status === 'correct' || status === 'missed') && (
                          <Tooltip direction="top" className="region-tooltip">
                            {formatDisplayItemName(name)}
                          </Tooltip>
                        )}
                    </CircleMarker>
                  );
                })}

            {/* Map-Point City Markers */}
            {format === 'map-point' &&
              quiz.cityItems &&
              quiz.cityItems
                .filter((city) => regionStatuses[city.name] !== undefined)
                .map((city) => {
                  const status = regionStatuses[city.name]?.state;
                  const isFlashed = Boolean(learnFlashReveals[city.name]);
                  const isTarget =
                    hasStarted &&
                    effectivePlayMode === 'type-highlighted' &&
                    !isFinished &&
                    city.name === currentTargetName;

                  if (
                    (isSingleOutlineInCountry || isSingleCentroidOnly) &&
                    !isTarget
                  ) {
                    return null;
                  }

                  if (
                    effectivePlayMode === 'list-all' &&
                    activeListAllDisplayStyle === 'map-reveal-borders' &&
                    status === 'pending' &&
                    !isFinished
                  ) {
                    return null;
                  }

                  const fillColor = isFlashed
                    ? '#f59e0b'
                    : isTarget
                    ? '#facc15'
                    : status === 'correct'
                    ? '#10b981'
                    : status === 'missed'
                    ? '#f43f5e'
                    : '#38bdf8';

                  return (
                    <CircleMarker
                      key={city.name}
                      center={[city.lat, city.lng]}
                      radius={isTarget || isFlashed ? 9 : 6.5}
                      pathOptions={{
                        fillColor,
                        fillOpacity: 0.95,
                        color: isTarget || isFlashed ? '#ffffff' : '#0f172a',
                        weight: isTarget || isFlashed ? 2.5 : 1.5,
                      }}
                      eventHandlers={{
                        click: () => handleTargetClickSelection(city.name),
                      }}
                    >
                      {(status === 'correct' || status === 'missed' || isFinished) && (
                        <Tooltip direction="top" className="region-tooltip">
                          {city.name}
                        </Tooltip>
                      )}
                    </CircleMarker>
                  );
                })}
          </MapContainer>
        )}

        {/* Technical Run Summary Overlay */}
        {isFinished && (
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-30">
            <div className="max-w-lg w-full bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <div className="text-xs text-slate-400">
                    {isTrackedRun || isMegaQuiz
                      ? 'RUN_COMPLETE [LOGGED]'
                      : 'PRACTICE_COMPLETE [UNTRACKED]'}
                  </div>
                  <h3 className="text-base font-bold text-white">{quiz.title}</h3>
                </div>
                <span
                  className={`px-2.5 py-1 rounded text-sm font-bold ${
                    currentAccuracy === 100
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {currentAccuracy}%
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-2.5">
                  <div className="text-[11px] text-slate-500">ACCURACY</div>
                  <div className="text-lg font-bold text-white">{currentAccuracy}%</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-2.5">
                  <div className="text-[11px] text-slate-500">COUNT</div>
                  <div className="text-lg font-bold text-white">
                    {correctCount}/{totalCount}
                  </div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-2.5">
                  <div className="text-[11px] text-slate-500">TIME</div>
                  <div className="text-lg font-bold text-indigo-400">
                    {formatClock(elapsedSeconds)}
                  </div>
                </div>
              </div>

              {lastSkipTypedTarget && (
                <div className="flex items-center justify-between gap-2 bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3 text-xs">
                  <span className="text-emerald-200">
                    Skipped typing:{' '}
                    <strong>{formatDisplayItemName(lastSkipTypedTarget)}</strong>
                  </span>
                  <button
                    onClick={handleMarkSkipTypedAsIncorrect}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/50 text-rose-200 font-bold cursor-pointer shrink-0"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    MARK AS INCORRECT
                  </button>
                </div>
              )}

              {lastWrongSubmission && (
                <div className="flex flex-col gap-2 bg-amber-500/10 border border-amber-500/30 rounded-lg p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-amber-200">
                      Last miss:{' '}
                      <strong>{formatDisplayItemName(lastWrongSubmission.targetName)}</strong>{' '}
                      (typed "{lastWrongSubmission.typedText}")
                    </span>
                    <button
                      onClick={handleOverrideTypoAsCorrect}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500/25 hover:bg-amber-500/40 text-amber-200 font-bold cursor-pointer shrink-0"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      {isFlagQuiz && activeFlagDisplayMode !== 'standard'
                        ? 'MARK AS CORRECT'
                        : 'MARK AS CORRECT'}
                    </button>
                  </div>

                  {isFlagQuiz &&
                    lastWrongSubmission.guessedFlagItem &&
                    lastWrongSubmission.targetFlagItem && (
                      <div className="flex items-center gap-4 pt-2 border-t border-amber-500/20">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-amber-300">
                            Guessed ({lastWrongSubmission.guessedFlagItem.name}):
                          </span>
                          <FlagVisualRenderer
                            item={lastWrongSubmission.guessedFlagItem}
                            displayMode={activeFlagDisplayMode}
                            activeFilters={activeFlagFilters}
                            streetViewIntensity={activeStreetViewIntensity}
                            streetViewPixelation={activeStreetViewPixelation}
                            realWorldScene={activeRealWorldScene}
                            hangingFoldLevel={activeHangingFoldLevel}
                            sceneSeedOverride={
                              lastWrongSubmission.sceneSeed ||
                              `${lastWrongSubmission.targetFlagItem.name}-${sessionSeed}`
                            }
                            size="small"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-emerald-300">
                            Target ({lastWrongSubmission.targetFlagItem.name}):
                          </span>
                          <FlagVisualRenderer
                            item={lastWrongSubmission.targetFlagItem}
                            displayMode={activeFlagDisplayMode}
                            activeFilters={activeFlagFilters}
                            streetViewIntensity={activeStreetViewIntensity}
                            streetViewPixelation={activeStreetViewPixelation}
                            realWorldScene={activeRealWorldScene}
                            hangingFoldLevel={activeHangingFoldLevel}
                            sceneSeedOverride={
                              lastWrongSubmission.sceneSeed ||
                              `${lastWrongSubmission.targetFlagItem.name}-${sessionSeed}`
                            }
                            size="small"
                          />
                        </div>
                      </div>
                    )}
                </div>
              )}

              {missedCount > 0 && (
                <div className="bg-slate-950 border border-rose-500/30 rounded-lg p-3">
                  <div className="text-[11px] text-rose-400 mb-1.5">
                    MISSED [{missedCount}]:
                  </div>
                  <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto">
                    {Object.values(regionStatuses)
                      .filter((s) => s.state === 'missed')
                      .map((s) => (
                        <span
                          key={s.name}
                          className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 text-xs"
                        >
                          {formatDisplayItemName(s.name)}
                        </span>
                      ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {onNextInRevisionQueue && (
                  <button
                    onClick={onNextInRevisionQueue}
                    className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition cursor-pointer"
                  >
                    {nextQueueButtonLabel || 'NEXT IN REVISION QUEUE →'}
                  </button>
                )}

                <button
                  onClick={() => {
                    setIsInternalDrillMissed(false);
                    startOrRestartQuiz(null, true);
                  }}
                  className="flex-1 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition cursor-pointer"
                >
                  REPEAT FULL
                </button>

                <button
                  onClick={() => {
                    setIsFinished(false);
                    setShowOptionsPanel(true);
                  }}
                  className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-semibold transition cursor-pointer"
                >
                  CHANGE MODE
                </button>

                {missedCount > 0 && (
                  <button
                    onClick={() => {
                      const missedNames = Object.values(regionStatuses)
                        .filter((s) => s.state === 'missed')
                        .map((s) => s.name);
                      setIsInternalDrillMissed(true);
                      startOrRestartQuiz(missedNames, true);
                    }}
                    className="flex-1 py-2 rounded-lg bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-300 text-xs font-semibold transition cursor-pointer"
                  >
                    DRILL MISSED [{missedCount}]
                  </button>
                )}

                <button
                  onClick={onExit}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white text-xs transition cursor-pointer"
                >
                  RETURN
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      {showPhoneticPractice && (
        <PhoneticPracticeModal
          config={phoneticConfig}
          onClose={() => setShowPhoneticPractice(false)}
        />
      )}
    </div>
  );
};
