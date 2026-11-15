import React, { useState, useMemo, useRef } from 'react';
import {
  Sparkles,
  Play,
  Square,
  Check,
  Download,
  Upload,
  Plus,
  Trash2,
  MapPin,
  Cpu,
  Layers,
  Eye,
  Sliders,
  X,
  RefreshCw,
} from 'lucide-react';
import type {
  CameraGeneration,
  CoverageAnnotation,
  CoverageSeason,
  CoverageTagNode,
  PoiTagDefinition,
} from '../types/coverageNotes';
import { fetchOfficialStreetViewAtLatLng as fetchStreetViewMetadata } from '../utils/coverageStorage';

export interface ScannedPanoItem {
  id: string;
  panoId: string;
  lat: number;
  lng: number;
  carHeadingDeg: number;
  panoNorthDeg: number;
  captureDate?: string;
  year?: number;
  month?: number;
  season?: CoverageSeason;
  cameraGen: CameraGeneration;
  countryCode?: string;
  regionName?: string;
  roadName?: string;
  nadirCropDataUrl: string;
  featureVector: number[];
  /** Mode A automatic classification */
  modeAColorId: string;
  modeALabel: string;
  modeAConfidence: number;
  /** Mode B active-learning classification */
  manualSeedClassId?: string;
  modeBPredictedClassId?: string;
  modeBConfidence?: number;
}

export interface ModeBCustomClass {
  id: string;
  name: string;
  color: string;
  linkedTagId?: string;
}

export interface ScannerBenchmarkPreset {
  id: string;
  title: string;
  subtitle: string;
  center: [number, number];
  zoom: number;
  sampleCoords: Array<[number, number]>;
  defaultModeBClasses: Array<{ name: string; color: string }>;
}

export const SCANNER_BENCHMARK_PRESETS: ScannerBenchmarkPreset[] = [
  {
    id: 'botswana-car-split',
    title: 'Botswana — A1 vs. Maun / A3 (2012 Gen 3 Pickup & Surface)',
    subtitle:
      'Test Mode A & B on Botswana 2012 coverage: white pickup bed visibility, nadir blur size, and Kalahari sand vs. paved highway.',
    center: [-21.5, 25.5],
    zoom: 6,
    sampleCoords: [
      [-24.6282, 25.9231],
      [-24.1851, 26.0792],
      [-23.1042, 26.8351],
      [-22.5514, 27.1296],
      [-21.9541, 27.3198],
      [-21.1712, 27.5114],
      [-20.2145, 26.1912],
      [-20.1681, 25.2412],
      [-20.0012, 23.4285],
      [-19.9912, 23.4182],
      [-18.9652, 25.6312],
      [-17.7985, 25.1542],
      [-24.4152, 24.7214],
      [-23.6812, 22.7892],
    ],
    defaultModeBClasses: [
      { name: 'Visible White Pickup Bed', color: '#f8fafc' },
      { name: 'Clean Nadir Blur (Paved)', color: '#38bdf8' },
      { name: 'Sandy / Red-Brown Verge', color: '#f59e0b' },
    ],
  },
  {
    id: 'sydney-nsw-gens',
    title: 'Sydney Suburbs, Australia — Gen 3 vs. Gen 4 & Months',
    subtitle:
      'Compare Gen 3 vs. Gen 4 blue/clean car blur, capture months, and discrete suburban street-sign pin locations across Sydney.',
    center: [-33.8688, 151.0893],
    zoom: 11,
    sampleCoords: [
      [-33.8688, 151.2093],
      [-33.8886, 151.1873],
      [-33.9173, 151.2313],
      [-33.8151, 151.0011],
      [-33.7961, 151.1832],
      [-33.7512, 151.2814],
      [-33.9531, 151.1321],
      [-33.9214, 150.9231],
      [-33.7782, 150.8542],
      [-34.0412, 151.1214],
      [-33.7291, 151.1021],
      [-33.8452, 151.0681],
    ],
    defaultModeBClasses: [
      { name: 'Gen 4 Blue/Small Blur', color: '#3b82f6' },
      { name: 'Gen 3 White/Silver Car', color: '#f8fafc' },
      { name: 'Gen 3 Dark/Black Car', color: '#334155' },
    ],
  },
  {
    id: 'peru-bolivia-cars',
    title: 'Peru & Bolivia — White vs. Black/Red Google Car Meta',
    subtitle:
      'Classic Andean car-colour split: white vs. black/dark vs. red Google car bodies and Gen 3 vs. Gen 4 highways.',
    center: [-15.84, -69.5],
    zoom: 6,
    sampleCoords: [
      [-12.0464, -77.0428],
      [-13.532, -71.9675],
      [-15.4997, -70.1333],
      [-15.8402, -70.0219],
      [-16.409, -71.5375],
      [-16.5, -68.15],
      [-17.3895, -66.1568],
      [-17.9647, -67.106],
      [-19.0333, -65.2627],
      [-19.5836, -65.7531],
      [-14.8333, -64.9],
      [-17.7833, -63.1821],
    ],
    defaultModeBClasses: [
      { name: 'White Google Car', color: '#f8fafc' },
      { name: 'Black / Dark Google Car', color: '#1e293b' },
      { name: 'Red Google Car', color: '#ef4444' },
    ],
  },
  {
    id: 'west-africa-racks',
    title: 'Ghana, Nigeria & Senegal — Roof Rack & Follow Car Meta',
    subtitle:
      'Scan West African coverage for distinct roof rack bars, black tape, silver bars, and pickup bed metas.',
    center: [7.5, 1.5],
    zoom: 5,
    sampleCoords: [
      [5.6037, -0.187],
      [6.6885, -1.6244],
      [9.4034, -0.8424],
      [6.5244, 3.3792],
      [7.3775, 3.947],
      [9.0765, 7.3986],
      [11.9964, 8.5167],
      [14.7167, -17.4677],
      [14.7886, -16.926],
      [13.7712, -13.6673],
    ],
    defaultModeBClasses: [
      { name: 'Roof Rack + Black Tape', color: '#f59e0b' },
      { name: 'Silver Roof Bars Only', color: '#94a3b8' },
      { name: 'Gen 4 / No Rack', color: '#3b82f6' },
    ],
  },
  {
    id: 'mongolia-steppe',
    title: 'Mongolia — Steppe Tent / Roof Rack & Car Variations',
    subtitle:
      'Distinguish Mongolian routes by roof rack tarp/tent colour, snorkel, and pickup bed variations.',
    center: [47.92, 106.91],
    zoom: 5,
    sampleCoords: [
      [47.9184, 106.9177],
      [49.4681, 105.9572],
      [50.2314, 106.2081],
      [47.7412, 103.8421],
      [46.1912, 100.7182],
      [48.0056, 91.6419],
      [47.3214, 110.6512],
      [48.0712, 114.5281],
      [44.8912, 110.1342],
      [43.5708, 104.425],
    ],
    defaultModeBClasses: [
      { name: 'Full Roof Tent / Grey Tarp', color: '#10b981' },
      { name: 'Bare Rack / Red Car Edge', color: '#ef4444' },
      { name: 'Blue / Dark Tarp Rack', color: '#3b82f6' },
    ],
  },
];

export const MODE_A_COLOR_DEFINITIONS: Array<{
  id: string;
  label: string;
  hex: string;
}> = [
  { id: 'white', label: 'White Car / Pickup', hex: '#f8fafc' },
  { id: 'black', label: 'Black / Dark Car', hex: '#334155' },
  { id: 'silver', label: 'Silver / Grey Car', hex: '#94a3b8' },
  { id: 'red', label: 'Red Car / Bumper', hex: '#ef4444' },
  { id: 'blue', label: 'Blue Car / Gen 4 Blur', hex: '#3b82f6' },
  { id: 'yellow', label: 'Yellow / Gold Car', hex: '#eab308' },
  { id: 'blur', label: 'Full Blur / No Car Edge', hex: '#a855f7' },
];

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  const max = Math.max(rf, gf, bf);
  const min = Math.min(rf, gf, bf);
  const d = max - min;
  let h = 0;
  const s = max === 0 ? 0 : d / max;
  const v = max;

  if (max !== min) {
    switch (max) {
      case rf:
        h = (gf - bf) / d + (gf < bf ? 6 : 0);
        break;
      case gf:
        h = (bf - rf) / d + 2;
        break;
      case bf:
        h = (rf - gf) / d + 4;
        break;
    }
    h *= 60;
  }
  return [h, s, v];
}

function loadTileCrossOrigin(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timeout = window.setTimeout(() => resolve(null), 6500);
    img.onload = () => {
      window.clearTimeout(timeout);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timeout);
      resolve(null);
    };
    img.src = url;
  });
}

/**
 * Fetches only the bottom nadir tiles of a Street View panorama (zoom=2, y=1),
 * aligns the view with the Google car's driving axis (front hood at top, rear bumper/bed at bottom,
 * road surface on left/right), extracts a 128x128 thumbnail and a 24-D visual feature vector,
 * and runs Mode A zero-training car colour classification.
 */
async function extractNadirCarCropAndFeatures(
  panoId: string,
  carHeadingDeg: number,
  panoNorthDeg: number,
  worldSize?: [number, number]
): Promise<{
  nadirCropDataUrl: string;
  featureVector: number[];
  modeAColorId: string;
  modeALabel: string;
  modeAConfidence: number;
}> {
  const zoom = 2;
  const cols = 4;
  // Load bottom row tiles (y = 1 covers horizon 0° down to nadir -90°)
  const tilePromises = [0, 1, 2, 3].map((x) =>
    loadTileCrossOrigin(
      `https://cbk0.google.com/cbk?output=tile&panoid=${encodeURIComponent(
        panoId
      )}&zoom=${zoom}&x=${x}&y=1`
    )
  );
  const tiles = await Promise.all(tilePromises);

  // Assemble the bottom hemisphere strip onto a temporary canvas
  const fullW = worldSize ? Math.min(2048, Math.round(worldSize[0] / 4)) : 2048;
  const fullH = worldSize ? Math.min(1024, Math.round(worldSize[1] / 4)) : 1024;
  const stripW = Math.max(1024, Math.min(2048, fullW));
  const stripH = Math.max(256, Math.min(512, Math.round(fullH / 2)));

  const stripCanvas = document.createElement('canvas');
  stripCanvas.width = 2048;
  stripCanvas.height = 512;
  const stripCtx = stripCanvas.getContext('2d');
  if (stripCtx) {
    for (let x = 0; x < cols; x++) {
      const img = tiles[x];
      if (img) {
        stripCtx.drawImage(img, x * 512, 0, 512, 512);
      }
    }
  }
  const stripData = stripCtx?.getImageData(0, 0, stripW, stripH);

  // Render an upright 128x128 Nadir Gnonomic/Azimuthal projection centered at pitch = -90°
  // where UP (y < 64) is car front (carHeadingDeg) and DOWN (y > 64) is car rear (carHeadingDeg + 180°)
  const outSize = 128;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outSize;
  outCanvas.height = outSize;
  const outCtx = outCanvas.getContext('2d')!;
  const outImgData = outCtx.createImageData(outSize, outSize);

  const carRelYawRad =
    ((((carHeadingDeg - panoNorthDeg) % 360) + 360) % 360) * (Math.PI / 180);

  // Accumulators for Car Body Zone (front/back along car axis, radius 0.22..0.72)
  // vs Road Surface Zone (left/right perpendicular to car axis, radius 0.50..0.92)
  // vs Inner Blur Disc (radius 0..0.22)
  let carCount = 0;
  let carR = 0,
    carG = 0,
    carB = 0,
    carS = 0,
    carV = 0;
  let bucketWhite = 0,
    bucketBlack = 0,
    bucketSilver = 0,
    bucketRed = 0,
    bucketBlue = 0,
    bucketYellow = 0;

  let roadCount = 0;
  let roadR = 0,
    roadG = 0,
    roadB = 0,
    roadS = 0,
    roadV = 0;

  let innerCount = 0;
  let innerV = 0;
  let edgeContrastSum = 0;

  const maxFovDeg = 52; // Covers pitch -90° up to -38° around the nadir

  for (let py = 0; py < outSize; py++) {
    for (let px = 0; px < outSize; px++) {
      // Normalized [-1, 1] where (0,0) is nadir, (0,-1) is forward, (0,+1) is backward
      const nx = (px - outSize / 2) / (outSize / 2);
      const ny = (py - outSize / 2) / (outSize / 2);
      const rNorm = Math.hypot(nx, ny);
      const outIdx = (py * outSize + px) * 4;

      if (rNorm > 1.0 || !stripData) {
        outImgData.data[outIdx] = 15;
        outImgData.data[outIdx + 1] = 23;
        outImgData.data[outIdx + 2] = 42;
        outImgData.data[outIdx + 3] = 255;
        continue;
      }

      // Angle around nadir: atan2(nx, -ny) = 0 when pointing straight UP (forward)
      const localAngleRad = Math.atan2(nx, -ny);
      const panoYawRad =
        (((carRelYawRad + localAngleRad) % (2 * Math.PI)) + 2 * Math.PI) %
        (2 * Math.PI);

      // Pitch from nadir: rNorm = 0 -> pitch -90° (bottom of stripH); rNorm = 1 -> pitch -(90 - maxFovDeg)
      const degFromNadir = rNorm * maxFovDeg;
      const pitchBelowHorizonDeg = Math.max(2, Math.min(89.8, 90 - degFromNadir));

      const srcX = Math.min(
        stripW - 1,
        Math.max(0, Math.floor((panoYawRad / (2 * Math.PI)) * stripW))
      );
      const srcY = Math.min(
        stripH - 1,
        Math.max(0, Math.floor((pitchBelowHorizonDeg / 90) * stripH))
      );

      const srcIdx = (srcY * stripW + srcX) * 4;
      const r = stripData.data[srcIdx];
      const g = stripData.data[srcIdx + 1];
      const b = stripData.data[srcIdx + 2];

      outImgData.data[outIdx] = r;
      outImgData.data[outIdx + 1] = g;
      outImgData.data[outIdx + 2] = b;
      outImgData.data[outIdx + 3] = 255;

      const [h, s, v] = rgbToHsv(r, g, b);
      const absCos = Math.abs(Math.cos(localAngleRad)); // 1 along car front/back axis, 0 along left/right road

      if (rNorm < 0.22) {
        innerCount++;
        innerV += v;
      } else if (rNorm >= 0.22 && rNorm <= 0.74 && absCos >= 0.62) {
        // Car front/rear bumper, pickup bed, or roof rack zone
        carCount++;
        carR += r / 255;
        carG += g / 255;
        carB += b / 255;
        carS += s;
        carV += v;

        if (v > 0.71 && s < 0.21) {
          bucketWhite++;
        } else if (v < 0.23) {
          bucketBlack++;
        } else if (v >= 0.23 && v <= 0.71 && s < 0.17) {
          bucketSilver++;
        } else if (s >= 0.2 && (h <= 26 || h >= 335)) {
          bucketRed++;
        } else if (s >= 0.18 && h >= 185 && h <= 258) {
          bucketBlue++;
        } else if (s >= 0.2 && h > 26 && h <= 68) {
          bucketYellow++;
        }

        if (px > 0 && py > 0) {
          const prevIdx = (py * outSize + (px - 1)) * 4;
          const dr = Math.abs(r - outImgData.data[prevIdx]) / 255;
          edgeContrastSum += dr;
        }
      } else if (rNorm >= 0.52 && rNorm <= 0.92 && absCos < 0.42) {
        // Road surface left/right of the car
        roadCount++;
        roadR += r / 255;
        roadG += g / 255;
        roadB += b / 255;
        roadS += s;
        roadV += v;
      }
    }
  }

  outCtx.putImageData(outImgData, 0, 0);

  // Draw subtle driving direction arrow & car zone guide on thumbnail edge
  outCtx.strokeStyle = 'rgba(255,255,255,0.22)';
  outCtx.lineWidth = 1;
  outCtx.beginPath();
  outCtx.arc(outSize / 2, outSize / 2, outSize * 0.36, 0, Math.PI * 2);
  outCtx.stroke();

  const cN = Math.max(1, carCount);
  const rN = Math.max(1, roadCount);
  const iN = Math.max(1, innerCount);

  const fWhite = bucketWhite / cN;
  const fBlack = bucketBlack / cN;
  const fSilver = bucketSilver / cN;
  const fRed = bucketRed / cN;
  const fBlue = bucketBlue / cN;
  const fYellow = bucketYellow / cN;
  const avgEdge = edgeContrastSum / cN;

  const meanCarR = carR / cN;
  const meanCarG = carG / cN;
  const meanCarB = carB / cN;
  const meanRoadR = roadR / rN;
  const meanRoadG = roadG / rN;
  const meanRoadB = roadB / rN;

  // Difference between Car Zone and surrounding Road Zone (low diff means full blur showing only road)
  const carRoadDiff = Math.hypot(
    meanCarR - meanRoadR,
    meanCarG - meanRoadG,
    meanCarB - meanRoadB
  );

  const featureVector = [
    meanCarR,
    meanCarG,
    meanCarB,
    carS / cN,
    carV / cN,
    fWhite,
    fBlack,
    fSilver,
    fRed,
    fBlue,
    fYellow,
    avgEdge * 4,
    innerV / iN,
    meanRoadR,
    meanRoadG,
    meanRoadB,
    roadS / rN,
    roadV / rN,
    carRoadDiff * 2,
  ];

  // Mode A Zero-Training Decision Rule
  let modeAColorId = 'blur';
  let modeAConfidence = 0.65;

  if (carRoadDiff < 0.055 && avgEdge < 0.025) {
    modeAColorId = 'blur';
    modeAConfidence = Math.min(0.96, 0.7 + (0.06 - carRoadDiff) * 4);
  } else {
    const scores: Array<{ id: string; score: number }> = [
      { id: 'white', score: fWhite * 1.35 },
      { id: 'black', score: fBlack * 1.25 },
      { id: 'silver', score: fSilver * 1.0 },
      { id: 'red', score: fRed * 2.2 },
      { id: 'blue', score: fBlue * 2.0 },
      { id: 'yellow', score: fYellow * 2.1 },
    ];
    scores.sort((a, b) => b.score - a.score);
    const best = scores[0];
    const second = scores[1];
    if (best.score > 0.14) {
      modeAColorId = best.id;
      modeAConfidence = Math.min(
        0.98,
        Math.max(0.52, 0.55 + (best.score - second.score) * 0.9)
      );
    }
  }

  const def =
    MODE_A_COLOR_DEFINITIONS.find((d) => d.id === modeAColorId) ||
    MODE_A_COLOR_DEFINITIONS[0];

  return {
    nadirCropDataUrl: outCanvas.toDataURL('image/jpeg', 0.82),
    featureVector,
    modeAColorId: def.id,
    modeALabel: def.label,
    modeAConfidence,
  };
}

function euclideanDistance(a: number[], b: number[]): number {
  let sum = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

interface CoverageAutoScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  notebookId: string;
  currentViewportBounds: {
    north: number;
    south: number;
    east: number;
    west: number;
  } | null;
  tagTree: CoverageTagNode[];
  poiTags: PoiTagDefinition[];
  onFlyToLocation: (lat: number, lng: number, zoom?: number) => void;
  onInspectPanoOnMap: (lat: number, lng: number, panoId?: string) => void;
  onCommitScannedAnnotations: (
    newAnnotations: CoverageAnnotation[],
    newTagsToCreate: Array<{ name: string; color: string }>
  ) => void;
}

export const CoverageAutoScannerModal: React.FC<
  CoverageAutoScannerModalProps
> = ({
  isOpen,
  onClose,
  notebookId,
  currentViewportBounds,
  tagTree,
  onFlyToLocation,
  onInspectPanoOnMap,
  onCommitScannedAnnotations,
}) => {
  const [activeMode, setActiveMode] = useState<'mode-a' | 'mode-b'>('mode-a');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    SCANNER_BENCHMARK_PRESETS[0].id
  );
  const [viewportSampleTarget, setViewportSampleTarget] = useState<number>(20);
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<{
    done: number;
    total: number;
    status: string;
  }>({ done: 0, total: 0, status: '' });
  const abortScanRef = useRef(false);

  const [scannedItems, setScannedItems] = useState<ScannedPanoItem[]>([]);
  const [filterClassId, setFilterClassId] = useState<string>('all');
  const [filterGen, setFilterGen] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<
    'default' | 'lowest-confidence' | 'year'
  >('default');

  // Mode B Active-Learning Classes & Active Brush Class
  const [modeBClasses, setModeBClasses] = useState<ModeBCustomClass[]>([
    { id: 'mb-1', name: 'Visible White Pickup Bed', color: '#f8fafc' },
    { id: 'mb-2', name: 'Clean Nadir Blur (Paved)', color: '#38bdf8' },
    { id: 'mb-3', name: 'Sandy / Red-Brown Verge', color: '#f59e0b' },
  ]);
  const [activeBrushClassId, setActiveBrushClassId] = useState<string>('mb-1');
  const [newClassName, setNewClassName] = useState('');
  const [newClassColor, setNewClassColor] = useState('#10b981');
  const [autoCreateTagsOnCommit, setAutoCreateTagsOnCommit] = useState(true);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const activePreset = useMemo(
    () =>
      SCANNER_BENCHMARK_PRESETS.find((p) => p.id === selectedPresetId) ||
      SCANNER_BENCHMARK_PRESETS[0],
    [selectedPresetId]
  );

  // Run Mode B k-NN + Prototype Classifier whenever seeds or items change
  const classifiedItems = useMemo(() => {
    const seeds = scannedItems.filter((item) => Boolean(item.manualSeedClassId));
    if (seeds.length === 0) return scannedItems;

    return scannedItems.map((item) => {
      if (item.manualSeedClassId) {
        return {
          ...item,
          modeBPredictedClassId: item.manualSeedClassId,
          modeBConfidence: 1.0,
        };
      }

      // Compute inverse-distance weighted k-NN vote across all labeled seeds
      const scoresByClass: Record<string, number> = {};
      let totalWeight = 0;

      for (const seed of seeds) {
        const clsId = seed.manualSeedClassId!;
        const dist = Math.max(
          0.02,
          euclideanDistance(item.featureVector, seed.featureVector)
        );
        const weight = 1 / (dist * dist);
        scoresByClass[clsId] = (scoresByClass[clsId] || 0) + weight;
        totalWeight += weight;
      }

      let bestClassId = seeds[0].manualSeedClassId!;
      let bestScore = -1;
      for (const [cid, sc] of Object.entries(scoresByClass)) {
        if (sc > bestScore) {
          bestScore = sc;
          bestClassId = cid;
        }
      }

      const confidence =
        totalWeight > 0 ? Math.min(0.99, bestScore / totalWeight) : 0.5;

      return {
        ...item,
        modeBPredictedClassId: bestClassId,
        modeBConfidence: confidence,
      };
    });
  }, [scannedItems]);

  const filteredItems = useMemo(() => {
    let list = [...classifiedItems];
    if (filterGen !== 'all') {
      list = list.filter((it) => it.cameraGen === filterGen);
    }
    if (filterClassId !== 'all') {
      if (activeMode === 'mode-a') {
        list = list.filter((it) => it.modeAColorId === filterClassId);
      } else {
        list = list.filter(
          (it) =>
            (it.manualSeedClassId || it.modeBPredictedClassId) === filterClassId
        );
      }
    }
    if (sortOrder === 'lowest-confidence') {
      list.sort((a, b) => {
        const ca =
          activeMode === 'mode-a'
            ? a.modeAConfidence
            : (a.modeBConfidence ?? 0);
        const cb =
          activeMode === 'mode-a'
            ? b.modeAConfidence
            : (b.modeBConfidence ?? 0);
        return ca - cb;
      });
    } else if (sortOrder === 'year') {
      list.sort((a, b) => (a.year || 0) - (b.year || 0));
    }
    return list;
  }, [classifiedItems, filterGen, filterClassId, activeMode, sortOrder]);

  const runScanCoordinates = async (
    coords: Array<[number, number]>,
    label: string
  ) => {
    if (isScanning) return;
    setIsScanning(true);
    abortScanRef.current = false;
    setScanProgress({
      done: 0,
      total: coords.length,
      status: `Scanning ${label}...`,
    });

    const seenPanoIds = new Set<string>(scannedItems.map((i) => i.panoId));
    const newlyScanned: ScannedPanoItem[] = [];

    for (let i = 0; i < coords.length; i++) {
      if (abortScanRef.current) break;
      const [lat, lng] = coords[i];
      setScanProgress({
        done: i,
        total: coords.length,
        status: `Probing Street View (${i + 1}/${coords.length})...`,
      });

      try {
        const meta = await fetchStreetViewMetadata(lat, lng, 25000);
        if (meta && !seenPanoIds.has(meta.panoId)) {
          seenPanoIds.add(meta.panoId);
          const nadir = await extractNadirCarCropAndFeatures(
            meta.panoId,
            meta.carHeadingDeg,
            meta.panoNorthDeg,
            meta.worldSize
          );

          const item: ScannedPanoItem = {
            id: `scan-${meta.panoId}`,
            panoId: meta.panoId,
            lat: meta.lat,
            lng: meta.lng,
            carHeadingDeg: meta.carHeadingDeg,
            panoNorthDeg: meta.panoNorthDeg,
            captureDate: meta.captureDate,
            year: meta.year,
            month: meta.month,
            season: meta.season,
            cameraGen: meta.cameraGen,
            countryCode: meta.countryCode,
            regionName: meta.regionName,
            roadName: meta.roadName,
            nadirCropDataUrl: nadir.nadirCropDataUrl,
            featureVector: nadir.featureVector,
            modeAColorId: nadir.modeAColorId,
            modeALabel: nadir.modeALabel,
            modeAConfidence: nadir.modeAConfidence,
          };
          newlyScanned.push(item);
          setScannedItems((prev) => [...prev, item]);
        }
      } catch {
        // continue
      }
    }

    setScanProgress({
      done: coords.length,
      total: coords.length,
      status: `Finished! Added ${newlyScanned.length} official Street View panos.`,
    });
    setIsScanning(false);
  };

  const handleScanBenchmarkPreset = async () => {
    const preset = activePreset;
    // Update Mode B default classes to match the benchmark preset
    const nextClasses: ModeBCustomClass[] = preset.defaultModeBClasses.map(
      (c, idx) => ({
        id: `mb-${idx + 1}`,
        name: c.name,
        color: c.color,
      })
    );
    setModeBClasses(nextClasses);
    if (nextClasses[0]) setActiveBrushClassId(nextClasses[0].id);
    setScannedItems([]);
    onFlyToLocation(preset.center[0], preset.center[1], preset.zoom);
    await runScanCoordinates(preset.sampleCoords, preset.title);
  };

  const handleScanCurrentViewport = async () => {
    if (!currentViewportBounds) return;
    const { north, south, east, west } = currentViewportBounds;
    const count = Math.max(6, Math.min(60, viewportSampleTarget));
    const rows = Math.max(2, Math.round(Math.sqrt(count)));
    const cols = Math.max(2, Math.ceil(count / rows));

    const samplePoints: Array<[number, number]> = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (samplePoints.length >= count) break;
        const lat =
          south + ((r + 0.5) / rows) * (north - south) +
          (Math.random() - 0.5) * ((north - south) / (rows * 3));
        const lng =
          west + ((c + 0.5) / cols) * (east - west) +
          (Math.random() - 0.5) * ((east - west) / (cols * 3));
        samplePoints.push([lat, lng]);
      }
    }
    await runScanCoordinates(samplePoints, 'Current Map Viewport');
  };

  const handleCommitToCoverageNotes = () => {
    if (filteredItems.length === 0) return;

    const tagsToCreate: Array<{ name: string; color: string }> = [];
    if (autoCreateTagsOnCommit) {
      if (activeMode === 'mode-a') {
        const usedColorIds = new Set(filteredItems.map((i) => i.modeAColorId));
        for (const def of MODE_A_COLOR_DEFINITIONS) {
          if (usedColorIds.has(def.id)) {
            tagsToCreate.push({ name: def.label, color: def.hex });
          }
        }
      } else {
        for (const cls of modeBClasses) {
          tagsToCreate.push({ name: cls.name, color: cls.color });
        }
      }
    }

    const now = Date.now();
    const annotationsToAdd: CoverageAnnotation[] = filteredItems.map((it) => {
      let color = '#38bdf8';
      let label = it.modeALabel;
      let confidence = it.modeAConfidence;

      if (activeMode === 'mode-a') {
        const def = MODE_A_COLOR_DEFINITIONS.find(
          (d) => d.id === it.modeAColorId
        );
        if (def) {
          color = def.hex;
          label = def.label;
        }
      } else {
        const clsId = it.manualSeedClassId || it.modeBPredictedClassId;
        const cls = modeBClasses.find((c) => c.id === clsId);
        if (cls) {
          color = cls.color;
          label = cls.name;
          confidence = it.modeBConfidence ?? 1;
        }
      }

      const matchingExistingTag = tagTree.find(
        (t) => t.name.toLowerCase() === label.toLowerCase()
      );

      return {
        id: `pin-scan-${it.panoId}-${Math.random().toString(36).slice(2, 6)}`,
        notebookId,
        type: 'pin',
        position: [it.lat, it.lng],
        color,
        label,
        notes: [
          `Auto-Scanned: ${label} (${Math.round(confidence * 100)}%)`,
          it.cameraGen !== 'Unknown' ? `Gen: ${it.cameraGen}` : '',
          it.captureDate ? `Date: ${it.captureDate} (${it.season || ''})` : '',
          it.roadName ? `Road: ${it.roadName}` : '',
          it.regionName ? `Region: ${it.regionName}` : '',
        ]
          .filter(Boolean)
          .join(' • '),
        tagIds: matchingExistingTag ? [matchingExistingTag.id] : [],
        panoId: it.panoId,
        carHeadingDeg: it.carHeadingDeg,
        captureDate: it.captureDate,
        year: it.year,
        month: it.month,
        season: it.season,
        cameraGen: it.cameraGen,
        countryCode: it.countryCode,
        regionName: it.regionName,
        roadName: it.roadName,
        autoCarColor: it.modeAColorId,
        autoCarLabel: label,
        autoCarConfidence: confidence,
        nadirCropDataUrl: it.nadirCropDataUrl,
        nadirFeatureVector: it.featureVector,
        createdAt: now,
        updatedAt: now,
      };
    });

    onCommitScannedAnnotations(annotationsToAdd, tagsToCreate);
    onClose();
  };

  const handleExportScanJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      mode: activeMode,
      modeBClasses,
      customCoordinates: classifiedItems.map((it) => {
        const clsId = it.manualSeedClassId || it.modeBPredictedClassId;
        const cls = modeBClasses.find((c) => c.id === clsId);
        const activeLabel =
          activeMode === 'mode-a' ? it.modeALabel : cls?.name || it.modeALabel;
        return {
          lat: it.lat,
          lng: it.lng,
          panoId: it.panoId,
          heading: it.carHeadingDeg,
          pitch: -75,
          zoom: 1,
          extra: {
            tags: [
              activeLabel,
              it.cameraGen,
              it.year ? String(it.year) : undefined,
              it.season,
            ].filter(Boolean),
            captureDate: it.captureDate,
            cameraGen: it.cameraGen,
            modeAColorId: it.modeAColorId,
            modeALabel: it.modeALabel,
            modeAConfidence: it.modeAConfidence,
            manualSeedClassId: it.manualSeedClassId,
            modeBPredictedClassId: it.modeBPredictedClassId,
            modeBConfidence: it.modeBConfidence,
            nadirCropDataUrl: it.nadirCropDataUrl,
            featureVector: it.featureVector,
          },
        };
      }),
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `coverage-car-scan-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportScanJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed.modeBClasses)) {
          setModeBClasses(parsed.modeBClasses);
        }
        const rawList = Array.isArray(parsed.customCoordinates)
          ? parsed.customCoordinates
          : Array.isArray(parsed)
          ? parsed
          : [];
        const imported: ScannedPanoItem[] = rawList
          .filter(
            (r: any) =>
              typeof r.lat === 'number' && typeof r.lng === 'number'
          )
          .map((r: any, idx: number) => ({
            id: `imp-${idx}-${Date.now()}`,
            panoId: r.panoId || `imp-pano-${idx}`,
            lat: r.lat,
            lng: r.lng,
            carHeadingDeg: r.heading || 0,
            panoNorthDeg: 0,
            captureDate: r.extra?.captureDate,
            cameraGen: r.extra?.cameraGen || 'Unknown',
            nadirCropDataUrl: r.extra?.nadirCropDataUrl || '',
            featureVector: Array.isArray(r.extra?.featureVector)
              ? r.extra.featureVector
              : new Array(19).fill(0),
            modeAColorId: r.extra?.modeAColorId || 'white',
            modeALabel:
              r.extra?.modeALabel ||
              r.extra?.tags?.[0] ||
              'Imported Location',
            modeAConfidence: r.extra?.modeAConfidence ?? 0.9,
            manualSeedClassId: r.extra?.manualSeedClassId,
            modeBPredictedClassId: r.extra?.modeBPredictedClassId,
            modeBConfidence: r.extra?.modeBConfidence,
          }));
        setScannedItems((prev) => [...prev, ...imported]);
      } catch {
        window.alert('Invalid JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  if (!isOpen) return null;

  const seedCount = scannedItems.filter((i) =>
    Boolean(i.manualSeedClassId)
  ).length;

  return (
    <div className="fixed inset-0 z-[2000] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 select-none">
      <div className="bg-slate-900 border border-slate-700 rounded-xl shadow-2xl w-full max-w-[1400px] h-[90dvh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Cpu className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-bold text-white">
              GOOGLE CAR & COVERAGE META AUTO-SCANNER
            </h2>
            <span className="text-[11px] px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 font-bold">
              Mode A (Zero-Shot) + Mode B (Active Learning)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleImportScanJson}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import JSON</span>
            </button>
            <button
              type="button"
              onClick={handleExportScanJson}
              disabled={scannedItems.length === 0}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={handleCommitToCoverageNotes}
              disabled={filteredItems.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer shadow"
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                Add {filteredItems.length} Tagged Pins to Coverage Notes
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
          {/* Left Control Sidebar */}
          <div className="w-full lg:w-[420px] border-b lg:border-b-0 lg:border-r border-slate-800 bg-slate-900 overflow-y-auto p-3.5 space-y-4 text-xs">
            {/* 1. Classifier Mode Switcher (Mode A vs Mode B) */}
            <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 space-y-2">
              <div className="font-bold text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                1. RECOGNITION ENGINE MODE
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveMode('mode-a');
                    setFilterClassId('all');
                  }}
                  className={`py-2 px-2.5 rounded-lg border text-left cursor-pointer transition ${
                    activeMode === 'mode-a'
                      ? 'bg-indigo-600/25 border-indigo-400 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <div className="font-bold text-[11px] text-indigo-300">
                    Mode A: Auto Car Colour
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                    Zero-training HSV/road-subtracted nadir car colour & blur detector.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveMode('mode-b');
                    setFilterClassId('all');
                  }}
                  className={`py-2 px-2.5 rounded-lg border text-left cursor-pointer transition ${
                    activeMode === 'mode-b'
                      ? 'bg-emerald-600/25 border-emerald-400 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <div className="font-bold text-[11px] text-emerald-300">
                    Mode B: Active Learning
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                    Click 2–4 car crops per class to train a custom visual k-NN classifier.
                  </div>
                </button>
              </div>
            </div>

            {/* 2. Test Benchmarks & Viewport Scanner */}
            <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 space-y-2.5">
              <div className="font-bold text-slate-200 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                2. SCAN REGION OR TEST BENCHMARK
              </div>

              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  Curated GeoGuessr Car / Meta Test Benchmarks
                </label>
                <select
                  value={selectedPresetId}
                  onChange={(e) => setSelectedPresetId(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white text-xs font-bold"
                >
                  {SCANNER_BENCHMARK_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
                  {activePreset.subtitle}
                </p>
                <button
                  type="button"
                  disabled={isScanning}
                  onClick={handleScanBenchmarkPreset}
                  className="mt-2 w-full py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>
                    Run Benchmark Scan ({activePreset.sampleCoords.length} Locations)
                  </span>
                </button>
              </div>

              <div className="border-t border-slate-800 pt-2.5 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span className="font-bold">
                    Or Scan Current Map Viewport
                  </span>
                  <span>Samples: {viewportSampleTarget}</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={50}
                  step={2}
                  value={viewportSampleTarget}
                  onChange={(e) =>
                    setViewportSampleTarget(Number(e.target.value))
                  }
                  className="w-full accent-indigo-500"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isScanning || !currentViewportBounds}
                    onClick={handleScanCurrentViewport}
                    className="flex-1 py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer border border-slate-700"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`}
                    />
                    <span>Scan Current Map View</span>
                  </button>
                  {isScanning && (
                    <button
                      type="button"
                      onClick={() => {
                        abortScanRef.current = true;
                      }}
                      className="py-1.5 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>Stop</span>
                    </button>
                  )}
                </div>
              </div>

              {scanProgress.status && (
                <div className="bg-slate-900 border border-slate-800 rounded p-2 space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-slate-300">
                    <span>{scanProgress.status}</span>
                    {scanProgress.total > 0 && (
                      <span className="font-bold text-indigo-400">
                        {scanProgress.done}/{scanProgress.total}
                      </span>
                    )}
                  </div>
                  {scanProgress.total > 0 && (
                    <div className="w-full h-1.5 bg-slate-950 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-500 transition-all"
                        style={{
                          width: `${Math.round(
                            (scanProgress.done / scanProgress.total) * 100
                          )}%`,
                        }}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 3. Mode-Specific Class Legend / Active-Learning Brush */}
            {activeMode === 'mode-a' ? (
              <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 space-y-2">
                <div className="font-bold text-slate-200 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-indigo-400" />
                    3. MODE A DETECTED CAR COLOURS
                  </span>
                  <button
                    type="button"
                    onClick={() => setFilterClassId('all')}
                    className="text-[10px] text-indigo-400 hover:underline cursor-pointer"
                  >
                    Show All ({scannedItems.length})
                  </button>
                </div>
                <div className="space-y-1">
                  {MODE_A_COLOR_DEFINITIONS.map((def) => {
                    const count = scannedItems.filter(
                      (i) => i.modeAColorId === def.id
                    ).length;
                    const isSelected = filterClassId === def.id;
                    return (
                      <button
                        key={def.id}
                        type="button"
                        onClick={() =>
                          setFilterClassId(isSelected ? 'all' : def.id)
                        }
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded border text-[11px] cursor-pointer transition ${
                          isSelected
                            ? 'bg-indigo-600/20 border-indigo-400 text-white font-bold'
                            : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className="w-3 h-3 rounded-full border border-black/40"
                            style={{ backgroundColor: def.hex }}
                          />
                          <span>{def.label}</span>
                        </span>
                        <span className="px-1.5 py-0.2 rounded bg-slate-950 text-slate-400 font-bold text-[10px]">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 space-y-2.5">
                <div className="font-bold text-slate-200 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-emerald-400" />
                    3. MODE B ACTIVE-LEARNING CLASSES
                  </span>
                  <span className="text-[10px] text-emerald-300 font-bold">
                    {seedCount} Seed{seedCount === 1 ? '' : 's'} Labeled
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 leading-relaxed">
                  1. Select a class below as your active brush.
                  <br />
                  2. Click 2–4 car crops on the right to mark them as training seeds. All other panos classify automatically!
                </div>

                <div className="space-y-1">
                  {modeBClasses.map((cls) => {
                    const isBrush = activeBrushClassId === cls.id;
                    const seedsForClass = classifiedItems.filter(
                      (i) => i.manualSeedClassId === cls.id
                    ).length;
                    const totalForClass = classifiedItems.filter(
                      (i) =>
                        (i.manualSeedClassId || i.modeBPredictedClassId) ===
                        cls.id
                    ).length;

                    return (
                      <div
                        key={cls.id}
                        onClick={() => setActiveBrushClassId(cls.id)}
                        className={`flex items-center justify-between px-2.5 py-1.5 rounded border text-[11px] cursor-pointer transition ${
                          isBrush
                            ? 'bg-emerald-600/20 border-emerald-400 text-white font-bold'
                            : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="color"
                            value={cls.color}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              setModeBClasses((prev) =>
                                prev.map((c) =>
                                  c.id === cls.id
                                    ? { ...c, color: e.target.value }
                                    : c
                                )
                              )
                            }
                            className="w-4 h-4 rounded bg-transparent border-0 cursor-pointer shrink-0"
                          />
                          <span className="truncate">{cls.name}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] text-emerald-300">
                            {seedsForClass} seed{seedsForClass === 1 ? '' : 's'}
                          </span>
                          <span className="text-slate-600">•</span>
                          <span className="px-1.5 rounded bg-slate-950 text-slate-300 text-[10px]">
                            {totalForClass} total
                          </span>
                          {modeBClasses.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setModeBClasses((prev) =>
                                  prev.filter((c) => c.id !== cls.id)
                                );
                              }}
                              className="text-slate-500 hover:text-rose-400 cursor-pointer ml-1"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Add New Custom Class */}
                <div className="flex items-center gap-1.5 pt-1">
                  <input
                    type="color"
                    value={newClassColor}
                    onChange={(e) => setNewClassColor(e.target.value)}
                    className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    value={newClassName}
                    onChange={(e) => setNewClassName(e.target.value)}
                    placeholder="New car/meta class name..."
                    className="flex-1 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newClassName.trim()) return;
                      const id = `mb-${Date.now()}`;
                      setModeBClasses((prev) => [
                        ...prev,
                        { id, name: newClassName.trim(), color: newClassColor },
                      ]);
                      setActiveBrushClassId(id);
                      setNewClassName('');
                    }}
                    className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add</span>
                  </button>
                </div>
              </div>
            )}

            {/* 4. Commit Options */}
            <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 space-y-2">
              <label className="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoCreateTagsOnCommit}
                  onChange={(e) => setAutoCreateTagsOnCommit(e.target.checked)}
                  className="accent-indigo-500"
                />
                <span>
                  Automatically add detected Car Classes to active Tag Tree when committing pins
                </span>
              </label>
            </div>
          </div>

          {/* Right Nadir Car Crop Grid & Filter Bar */}
          <div className="flex-1 flex flex-col min-h-0 bg-slate-950">
            {/* Top Filter & Sort Bar */}
            <div className="px-4 py-2.5 bg-slate-900/80 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-slate-300">
                  Scanned Panos ({filteredItems.length}/{scannedItems.length})
                </span>
                <select
                  value={filterGen}
                  onChange={(e) => setFilterGen(e.target.value)}
                  className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-200 text-[11px]"
                >
                  <option value="all">All Camera Gens</option>
                  <option value="Gen 4">Gen 4 Only</option>
                  <option value="Gen 3">Gen 3 Only</option>
                  <option value="Gen 2">Gen 2 Only</option>
                </select>
                <select
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as any)}
                  className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-200 text-[11px]"
                >
                  <option value="default">Sort: Scan Order</option>
                  <option value="lowest-confidence">
                    Sort: Lowest Confidence First (Active Learning Review)
                  </option>
                  <option value="year">Sort: Capture Year</option>
                </select>
              </div>

              {scannedItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setScannedItems([])}
                  className="text-[11px] text-slate-400 hover:text-rose-400 cursor-pointer"
                >
                  Clear All Scanned
                </button>
              )}
            </div>

            {/* Grid of Extracted Nadir Car Crops */}
            <div className="flex-1 overflow-y-auto p-4">
              {filteredItems.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-3 text-slate-400">
                  <Cpu className="w-10 h-10 text-slate-600" />
                  <div className="text-sm font-bold text-slate-200">
                    No Street View Panoramas Scanned Yet
                  </div>
                  <p className="text-xs leading-relaxed">
                    Choose one of the curated GeoGuessr Test Benchmarks on the left (e.g.{' '}
                    <strong className="text-slate-200">Botswana</strong>,{' '}
                    <strong className="text-slate-200">Sydney Suburbs</strong>, or{' '}
                    <strong className="text-slate-200">Peru & Bolivia</strong>) and click{' '}
                    <strong className="text-indigo-400">Run Benchmark Scan</strong>, or scan your current map viewport!
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
                  {filteredItems.map((item) => {
                    const modeADef =
                      MODE_A_COLOR_DEFINITIONS.find(
                        (d) => d.id === item.modeAColorId
                      ) || MODE_A_COLOR_DEFINITIONS[0];

                    const activeClassId =
                      item.manualSeedClassId || item.modeBPredictedClassId;
                    const modeBCls = modeBClasses.find(
                      (c) => c.id === activeClassId
                    );

                    const badgeColor =
                      activeMode === 'mode-a'
                        ? modeADef.hex
                        : modeBCls?.color || '#64748b';
                    const badgeLabel =
                      activeMode === 'mode-a'
                        ? modeADef.label
                        : modeBCls?.name || 'Click to Seed';
                    const conf =
                      activeMode === 'mode-a'
                        ? item.modeAConfidence
                        : (item.modeBConfidence ?? 0);

                    return (
                      <div
                        key={item.id}
                        onClick={() => {
                          if (activeMode === 'mode-b') {
                            // Toggle seed assignment for activeBrushClassId
                            setScannedItems((prev) =>
                              prev.map((p) =>
                                p.id === item.id
                                  ? {
                                      ...p,
                                      manualSeedClassId:
                                        p.manualSeedClassId ===
                                        activeBrushClassId
                                          ? undefined
                                          : activeBrushClassId,
                                    }
                                  : p
                              )
                            );
                          } else {
                            onInspectPanoOnMap(item.lat, item.lng, item.panoId);
                          }
                        }}
                        className={`bg-slate-900 border rounded-lg overflow-hidden flex flex-col cursor-pointer transition hover:scale-[1.02] ${
                          item.manualSeedClassId && activeMode === 'mode-b'
                            ? 'border-emerald-400 ring-2 ring-emerald-500/40'
                            : 'border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        <div className="relative aspect-square bg-slate-950">
                          {item.nadirCropDataUrl ? (
                            <img
                              src={item.nadirCropDataUrl}
                              alt={badgeLabel}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-600">
                              No Nadir Tile
                            </div>
                          )}

                          {/* Top-Left Gen & Date Pill */}
                          <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
                            <span className="px-1.5 py-0.5 rounded bg-slate-950/85 border border-slate-700 text-[9px] font-bold text-slate-200">
                              {item.cameraGen}
                            </span>
                            {item.captureDate && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-950/85 border border-slate-700 text-[9px] text-amber-300 font-bold">
                                {item.captureDate}
                              </span>
                            )}
                          </div>

                          {/* Top-Right Inspect in Street View Button */}
                          <button
                            type="button"
                            title="Open this panorama in Coverage Notes Street View"
                            onClick={(e) => {
                              e.stopPropagation();
                              onInspectPanoOnMap(
                                item.lat,
                                item.lng,
                                item.panoId
                              );
                            }}
                            className="absolute top-1.5 right-1.5 p-1 rounded bg-slate-950/85 hover:bg-indigo-600 text-slate-200 hover:text-white border border-slate-700 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                          </button>

                          {/* Seed Badge in Mode B */}
                          {activeMode === 'mode-b' &&
                            item.manualSeedClassId && (
                              <div className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold text-[9px] shadow">
                                SEED
                              </div>
                            )}
                        </div>

                        <div className="p-2 space-y-1 text-[11px]">
                          <div className="flex items-center justify-between gap-1">
                            <span className="flex items-center gap-1.5 font-bold text-slate-100 truncate">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/40"
                                style={{ backgroundColor: badgeColor }}
                              />
                              <span className="truncate">{badgeLabel}</span>
                            </span>
                            {conf > 0 && (
                              <span className="text-[10px] text-slate-400 shrink-0">
                                {Math.round(conf * 100)}%
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {item.roadName ||
                              item.regionName ||
                              `${item.lat.toFixed(3)}, ${item.lng.toFixed(3)}`}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
