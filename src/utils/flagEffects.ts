import type {
  FlagFilterId,
  HangingFlagFoldLevel,
  RealWorldFlagScene,
} from '../types/quiz';

export interface FlagFilterMeta {
  id: FlagFilterId;
  label: string;
  shortDesc: string;
  excludes: FlagFilterId[];
}

export const FLAG_FILTER_DEFINITIONS: FlagFilterMeta[] = [
  {
    id: 'hanging-flag',
    label: 'HANGING FLAG',
    shortDesc: 'Maps the flag onto a flagpole, balcony, or roadside bracket with cloth folds.',
    excludes: [],
  },
  {
    id: 'streetview-blur',
    label: 'STREET VIEW BLUR',
    shortDesc: 'Customizable blur and pixelation to mimic viewing from a distance.',
    excludes: [],
  },
  {
    id: 'pixelate',
    label: 'PIXELATE',
    shortDesc: 'Downsamples flag into a coarse low-resolution mosaic block grid.',
    excludes: [],
  },
  {
    id: 'swirl',
    label: 'SWIRL / VORTEX',
    shortDesc: 'Twists flag geometry in a radial vortex around the center.',
    excludes: [],
  },
  {
    id: 'grayscale',
    label: 'BLACK & WHITE',
    shortDesc: 'Removes all chroma, converting colours to luminance grayscale.',
    excludes: [
      'colorblind-deuteranopia',
      'colorblind-tritanopia',
      'hue-shift',
      'edge-detect',
    ],
  },
  {
    id: 'colorblind-deuteranopia',
    label: 'COLOUR BLIND (RED-GREEN)',
    shortDesc: 'Simulates deuteranopia (red-green colour blindness).',
    excludes: ['grayscale', 'colorblind-tritanopia', 'edge-detect'],
  },
  {
    id: 'colorblind-tritanopia',
    label: 'COLOUR BLIND (BLUE-YELLOW)',
    shortDesc: 'Simulates tritanopia (blue-yellow colour blindness).',
    excludes: ['grayscale', 'colorblind-deuteranopia', 'edge-detect'],
  },
  {
    id: 'invert',
    label: 'INVERT COLOURS',
    shortDesc: 'Inverts RGB channels into a colour/luminance negative.',
    excludes: ['edge-detect'],
  },
  {
    id: 'hue-shift',
    label: 'HUE SHIFT (+180°)',
    shortDesc: 'Rotates all colour hues by 180° in HSL space while keeping lightness.',
    excludes: ['grayscale', 'edge-detect'],
  },
  {
    id: 'wave',
    label: 'WAVE / RIPPLE',
    shortDesc: 'Applies high-amplitude horizontal & vertical sinusoidal waves.',
    excludes: [],
  },
  {
    id: 'kaleidoscope',
    label: 'KALEIDOSCOPE (4-WAY MIRROR)',
    shortDesc: 'Folds and reflects the top-left quadrant across both axes.',
    excludes: [],
  },
  {
    id: 'slice-shuffle',
    label: 'SLICE SHUFFLE (GRID SCRAMBLE)',
    shortDesc: 'Cuts the flag into a 4×3 grid of rectangular tiles and scrambles them.',
    excludes: [],
  },
  {
    id: 'edge-detect',
    label: 'EDGE OUTLINE (SOBEL)',
    shortDesc: 'Strips solid fills, leaving only glowing boundaries between shapes.',
    excludes: [
      'grayscale',
      'colorblind-deuteranopia',
      'colorblind-tritanopia',
      'invert',
      'hue-shift',
    ],
  },
];

export function getConflictingFilter(
  candidateId: FlagFilterId,
  activeFilters: FlagFilterId[]
): FlagFilterId | null {
  const candidateMeta = FLAG_FILTER_DEFINITIONS.find((f) => f.id === candidateId);
  if (!candidateMeta) return null;

  for (const activeId of activeFilters) {
    if (activeId === candidateId) continue;
    if (candidateMeta.excludes.includes(activeId)) return activeId;
    const activeMeta = FLAG_FILTER_DEFINITIONS.find((f) => f.id === activeId);
    if (activeMeta?.excludes.includes(candidateId)) return activeId;
  }
  return null;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  let r: number, g: number, b: number;
  if (s === 0) {
    r = g = b = l;
  } else {
    const hue2rgb = (p: number, q: number, t: number) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

export function applyStreetViewDegradationToCanvas(
  canvas: HTMLCanvasElement,
  blurPercent: number,
  pixelationPercent: number = 40
): void {
  const tBlur = Math.max(0, Math.min(1, blurPercent / 100));
  const tPix = Math.max(0, Math.min(1, pixelationPercent / 100));
  if (tBlur <= 0.01 && tPix <= 0.01) return;

  const width = canvas.width;
  const height = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  // Step 1: Custom pixelation downsampling
  let sourceCanvas: HTMLCanvasElement = canvas;
  if (tPix > 0.01) {
    const downsampleFactor = 1 + tPix * 11.5; // up to ~12.5x coarse pixels
    const smallW = Math.max(10, Math.round(width / downsampleFactor));
    const smallH = Math.max(7, Math.round(height / downsampleFactor));

    const tiny = document.createElement('canvas');
    tiny.width = smallW;
    tiny.height = smallH;
    const tctx = tiny.getContext('2d');
    if (tctx) {
      tctx.imageSmoothingEnabled = true;
      tctx.drawImage(canvas, 0, 0, smallW, smallH);

      const mid = document.createElement('canvas');
      mid.width = width;
      mid.height = height;
      const mctx = mid.getContext('2d');
      if (mctx) {
        mctx.imageSmoothingEnabled = false;
        mctx.drawImage(tiny, 0, 0, smallW, smallH, 0, 0, width, height);
        sourceCanvas = mid;
      }
    }
  }

  // Step 2: Gaussian blur + subtle camera haze
  const blurPx = (tBlur * 9.5).toFixed(2);
  const sat = (1 - tBlur * 0.14).toFixed(2);
  const contrast = (1 - tBlur * 0.12).toFixed(2);

  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const octx = out.getContext('2d');
  if (!octx) return;
  octx.save();
  octx.filter =
    tBlur > 0.01
      ? `blur(${blurPx}px) saturate(${sat}) contrast(${contrast})`
      : 'none';
  octx.drawImage(sourceCanvas, 0, 0, width, height);
  octx.restore();

  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(out, 0, 0, width, height);
}

export function applyFlagFiltersToCanvas(
  img: HTMLImageElement,
  canvas: HTMLCanvasElement,
  activeFilters: FlagFilterId[],
  width: number = 420,
  height: number = 280,
  streetViewIntensity: number = 55,
  streetViewPixelation: number = 40,
  realWorldScene: RealWorldFlagScene = 'random',
  hangingFoldLevel: HangingFlagFoldLevel = 'windy',
  seedKey: string = 'flag'
): void {
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(img, 0, 0, width, height);

  const filterSet = new Set<FlagFilterId>(activeFilters);
  if (filterSet.size === 0) return;

  // 1. Colour channel transforms
  if (
    filterSet.has('grayscale') ||
    filterSet.has('colorblind-deuteranopia') ||
    filterSet.has('colorblind-tritanopia') ||
    filterSet.has('invert') ||
    filterSet.has('hue-shift')
  ) {
    const imgData = ctx.getImageData(0, 0, width, height);
    const d = imgData.data;

    for (let i = 0; i < d.length; i += 4) {
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];

      if (filterSet.has('colorblind-deuteranopia')) {
        const nr = 0.625 * r + 0.375 * g;
        const ng = 0.7 * r + 0.3 * g;
        const nb = 0.3 * g + 0.7 * b;
        r = Math.min(255, Math.max(0, nr));
        g = Math.min(255, Math.max(0, ng));
        b = Math.min(255, Math.max(0, nb));
      } else if (filterSet.has('colorblind-tritanopia')) {
        const nr = 0.95 * r + 0.05 * g;
        const ng = 0.433 * g + 0.567 * b;
        const nb = 0.475 * g + 0.525 * b;
        r = Math.min(255, Math.max(0, nr));
        g = Math.min(255, Math.max(0, ng));
        b = Math.min(255, Math.max(0, nb));
      }

      if (filterSet.has('hue-shift')) {
        const [h, s, l] = rgbToHsl(r, g, b);
        [r, g, b] = hslToRgb((h + 0.5) % 1, s, l);
      }

      if (filterSet.has('grayscale')) {
        const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
        r = g = b = lum;
      }

      if (filterSet.has('invert')) {
        r = 255 - r;
        g = 255 - g;
        b = 255 - b;
      }

      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
    }
    ctx.putImageData(imgData, 0, 0);
  }

  // 2. Kaleidoscope (4-way mirror reflection)
  if (filterSet.has('kaleidoscope')) {
    const src = ctx.getImageData(0, 0, width, height);
    const dst = ctx.createImageData(width, height);
    const sd = src.data;
    const dd = dst.data;
    const halfW = Math.floor(width / 2);
    const halfH = Math.floor(height / 2);

    for (let y = 0; y < height; y++) {
      const sy = y < halfH ? y : height - 1 - y;
      for (let x = 0; x < width; x++) {
        const sx = x < halfW ? x : width - 1 - x;
        const sIdx = (sy * width + sx) * 4;
        const dIdx = (y * width + x) * 4;
        dd[dIdx] = sd[sIdx];
        dd[dIdx + 1] = sd[sIdx + 1];
        dd[dIdx + 2] = sd[sIdx + 2];
        dd[dIdx + 3] = sd[sIdx + 3];
      }
    }
    ctx.putImageData(dst, 0, 0);
  }

  // 3. Slice Shuffle (Deterministic 4x3 tile permutation)
  if (filterSet.has('slice-shuffle')) {
    const cols = 4;
    const rows = 3;
    const tileW = Math.floor(width / cols);
    const tileH = Math.floor(height / rows);
    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const octx = offscreen.getContext('2d');
    if (octx) {
      octx.drawImage(canvas, 0, 0);
      const perm = [7, 2, 11, 0, 9, 4, 1, 10, 5, 8, 3, 6];
      ctx.clearRect(0, 0, width, height);
      for (let idx = 0; idx < cols * rows; idx++) {
        const srcIdx = perm[idx];
        const sx = (srcIdx % cols) * tileW;
        const sy = Math.floor(srcIdx / cols) * tileH;
        const dx = (idx % cols) * tileW;
        const dy = Math.floor(idx / cols) * tileH;
        ctx.drawImage(offscreen, sx, sy, tileW, tileH, dx, dy, tileW, tileH);
      }
    }
  }

  // 4. Swirl / Vortex Distortion
  if (filterSet.has('swirl')) {
    const src = ctx.getImageData(0, 0, width, height);
    const dst = ctx.createImageData(width, height);
    const sd = src.data;
    const dd = dst.data;
    const cx = width / 2;
    const cy = height / 2;
    const maxR = Math.hypot(cx, cy) * 0.95;
    const twistAngle = 3.8;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const r = Math.hypot(dx, dy);
        let sx = x;
        let sy = y;
        if (r < maxR) {
          const factor = 1 - r / maxR;
          const theta = factor * factor * twistAngle;
          const cosT = Math.cos(theta);
          const sinT = Math.sin(theta);
          sx = Math.round(cx + dx * cosT - dy * sinT);
          sy = Math.round(cy + dx * sinT + dy * cosT);
        }
        sx = Math.min(width - 1, Math.max(0, sx));
        sy = Math.min(height - 1, Math.max(0, sy));
        const sIdx = (sy * width + sx) * 4;
        const dIdx = (y * width + x) * 4;
        dd[dIdx] = sd[sIdx];
        dd[dIdx + 1] = sd[sIdx + 1];
        dd[dIdx + 2] = sd[sIdx + 2];
        dd[dIdx + 3] = sd[sIdx + 3];
      }
    }
    ctx.putImageData(dst, 0, 0);
  }

  // 5. Wave / Ripple Distortion
  if (filterSet.has('wave')) {
    const src = ctx.getImageData(0, 0, width, height);
    const dst = ctx.createImageData(width, height);
    const sd = src.data;
    const dd = dst.data;
    const ampX = width * 0.085;
    const ampY = height * 0.085;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const sx = Math.min(
          width - 1,
          Math.max(0, Math.round(x + Math.sin((y / height) * Math.PI * 5) * ampX))
        );
        const sy = Math.min(
          height - 1,
          Math.max(0, Math.round(y + Math.cos((x / width) * Math.PI * 5) * ampY))
        );
        const sIdx = (sy * width + sx) * 4;
        const dIdx = (y * width + x) * 4;
        dd[dIdx] = sd[sIdx];
        dd[dIdx + 1] = sd[sIdx + 1];
        dd[dIdx + 2] = sd[sIdx + 2];
        dd[dIdx + 3] = sd[sIdx + 3];
      }
    }
    ctx.putImageData(dst, 0, 0);
  }

  // 6. Edge Outline Detection (Sobel Gradient)
  if (filterSet.has('edge-detect')) {
    const src = ctx.getImageData(0, 0, width, height);
    const dst = ctx.createImageData(width, height);
    const sd = src.data;
    const dd = dst.data;

    const getLum = (x: number, y: number) => {
      const cx = Math.min(width - 1, Math.max(0, x));
      const cy = Math.min(height - 1, Math.max(0, y));
      const i = (cy * width + cx) * 4;
      return 0.299 * sd[i] + 0.587 * sd[i + 1] + 0.114 * sd[i + 2];
    };

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const gx =
          -getLum(x - 1, y - 1) +
          getLum(x + 1, y - 1) -
          2 * getLum(x - 1, y) +
          2 * getLum(x + 1, y) -
          getLum(x - 1, y + 1) +
          getLum(x + 1, y + 1);
        const gy =
          -getLum(x - 1, y - 1) -
          2 * getLum(x, y - 1) -
          getLum(x + 1, y - 1) +
          getLum(x - 1, y + 1) +
          2 * getLum(x, y + 1) +
          getLum(x + 1, y + 1);
        const mag = Math.min(255, Math.hypot(gx, gy));
        const val = mag > 28 ? Math.min(255, Math.round(mag * 1.4)) : 12;
        const dIdx = (y * width + x) * 4;
        dd[dIdx] = val;
        dd[dIdx + 1] = val;
        dd[dIdx + 2] = Math.min(255, val + 15);
        dd[dIdx + 3] = 255;
      }
    }
    ctx.putImageData(dst, 0, 0);
  }

  // 6b. Real-World Hanging Flag (stackable with any colour/distortion filter above AND blur/pixelate below!)
  if (filterSet.has('hanging-flag')) {
    const processedFlag = document.createElement('canvas');
    processedFlag.width = width;
    processedFlag.height = height;
    const pctx = processedFlag.getContext('2d');
    if (pctx) {
      pctx.drawImage(canvas, 0, 0);
      renderRealWorldFlagScene(
        processedFlag,
        canvas,
        realWorldScene,
        seedKey,
        width,
        height,
        hangingFoldLevel
      );
    }
  }

  // 7. Pixelate (Low-Res Mosaic Block Grid)
  if (filterSet.has('pixelate')) {
    const cols = 12;
    const rows = 8;
    const tiny = document.createElement('canvas');
    tiny.width = cols;
    tiny.height = rows;
    const tctx = tiny.getContext('2d');
    if (tctx) {
      tctx.imageSmoothingEnabled = true;
      tctx.drawImage(canvas, 0, 0, cols, rows);
      ctx.clearRect(0, 0, width, height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tiny, 0, 0, cols, rows, 0, 0, width, height);
    }
  }

  // 8. Street View Distance / Camera Quality Blur + Custom Pixelation
  if (filterSet.has('streetview-blur')) {
    applyStreetViewDegradationToCanvas(
      canvas,
      streetViewIntensity,
      streetViewPixelation
    );
  }
}

/**
 * Projects a flat flag image or pre-filtered canvas onto a realistic 3D waving/draped real-world scene
 * (flagpole against sky, balcony window hanging, or angled roadside storefront pole)
 * with configurable fold/wave intensity ('gentle' | 'windy' | 'extreme').
 */
export function renderRealWorldFlagScene(
  img: HTMLImageElement | HTMLCanvasElement,
  canvas: HTMLCanvasElement,
  scene: RealWorldFlagScene,
  seedKey: string,
  width: number = 460,
  height: number = 310,
  foldLevel: HangingFlagFoldLevel = 'windy'
): void {
  const foldMult =
    foldLevel === 'extreme' ? 2.65 : foldLevel === 'windy' ? 1.55 : 0.85;
  const shadowStrength =
    foldLevel === 'extreme' ? 0.42 : foldLevel === 'windy' ? 0.28 : 0.18;
  const compressFactor =
    foldLevel === 'extreme' ? 0.24 : foldLevel === 'windy' ? 0.08 : 0.04;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  // Deterministic hash from seedKey so each flag picks a consistent scene/wind phase when scene === 'random'
  let hash = 2166136261;
  for (let i = 0; i < seedKey.length; i++) {
    hash ^= seedKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const rand01 = (offset: number) => {
    const x = Math.sin((hash + offset * 9973) * 0.0001) * 10000;
    return x - Math.floor(x);
  };

  const resolvedScene: Exclude<RealWorldFlagScene, 'random'> =
    scene === 'random'
      ? (['flagpole-sky', 'balcony-hang', 'roadside-pole'] as const)[
          Math.abs(hash) % 3
        ]
      : scene;

  // Prepare source flag pixel buffer
  const srcW = 300;
  const srcH = 200;
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = srcW;
  srcCanvas.height = srcH;
  const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!sctx) return;
  sctx.drawImage(img, 0, 0, srcW, srcH);
  const srcData = sctx.getImageData(0, 0, srcW, srcH).data;

  // Helper to sample bilinearly from flag texture (u, v in [0, 1])
  const sampleFlag = (u: number, v: number): [number, number, number] => {
    const fx = Math.max(0, Math.min(srcW - 1.001, u * (srcW - 1)));
    const fy = Math.max(0, Math.min(srcH - 1.001, v * (srcH - 1)));
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const i00 = (y0 * srcW + x0) * 4;
    const i10 = (y0 * srcW + x0 + 1) * 4;
    const i01 = ((y0 + 1) * srcW + x0) * 4;
    const i11 = ((y0 + 1) * srcW + x0 + 1) * 4;
    const lerp = (c: number) => {
      const top = srcData[i00 + c] * (1 - tx) + srcData[i10 + c] * tx;
      const bot = srcData[i01 + c] * (1 - tx) + srcData[i11 + c] * tx;
      return top * (1 - ty) + bot * ty;
    };
    return [lerp(0), lerp(1), lerp(2)];
  };

  if (resolvedScene === 'flagpole-sky') {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0, '#1d4ed8');
    skyGrad.addColorStop(0.55, '#60a5fa');
    skyGrad.addColorStop(1, '#bfdbfe');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    for (let c = 0; c < 6; c++) {
      const cx = rand01(c + 1) * width;
      const cy = 35 + rand01(c + 11) * (height * 0.55);
      const rx = 45 + rand01(c + 21) * 75;
      const ry = 16 + rand01(c + 31) * 24;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const poleX = Math.round(width * 0.22);
    const poleTop = Math.round(height * 0.08);
    const poleGrad = ctx.createLinearGradient(poleX - 5, 0, poleX + 6, 0);
    poleGrad.addColorStop(0, '#475569');
    poleGrad.addColorStop(0.4, '#e2e8f0');
    poleGrad.addColorStop(0.75, '#94a3b8');
    poleGrad.addColorStop(1, '#334155');
    ctx.fillStyle = poleGrad;
    ctx.fillRect(poleX - 4, poleTop + 8, 9, height - poleTop);

    ctx.beginPath();
    ctx.arc(poleX + 0.5, poleTop + 5, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#eab308';
    ctx.fill();
    ctx.strokeStyle = '#854d0e';
    ctx.lineWidth = 1;
    ctx.stroke();

    const flagW = Math.round(width * 0.56);
    const flagH = Math.round(flagW * 0.64);
    const flagX0 = poleX + 4;
    const flagY0 = poleTop + 20;
    const phase = rand01(50) * Math.PI * 2;
    const freq = 2.6 + rand01(51) * 1.1;

    const frame = ctx.getImageData(0, 0, width, height);
    const fd = frame.data;

    for (let uPx = 0; uPx < flagW; uPx++) {
      const u = uPx / (flagW - 1);
      const waveFreq = freq * (foldLevel === 'extreme' ? 1.55 : 1.0);
      const wave1 = Math.sin(u * Math.PI * waveFreq + phase);
      const wave2 = Math.sin(u * Math.PI * (waveFreq * 2.1) + phase * 1.4) * 0.42;
      const dWaveDu =
        Math.cos(u * Math.PI * waveFreq + phase) * Math.PI * waveFreq +
        Math.cos(u * Math.PI * (waveFreq * 2.1) + phase * 1.4) *
          0.42 *
          Math.PI *
          waveFreq *
          2.1;

      const droopY = u * u * (14 * foldMult);
      const ampY = 10 * foldMult * Math.pow(u, 0.72);
      // In extreme folds, cloth bunches horizontally in troughs creating deep self-overlapping creases
      const bunchX =
        foldLevel === 'extreme'
          ? Math.sin(u * Math.PI * waveFreq + phase) * 14 * u
          : 0;
      const screenX = Math.round(
        flagX0 + uPx * (0.94 - compressFactor * u) + bunchX
      );
      if (screenX < 0 || screenX >= width) continue;

      for (let vPx = 0; vPx < flagH; vPx++) {
        const v = vPx / (flagH - 1);
        const diagonalRipple =
          Math.sin((u * waveFreq + v * 0.85) * Math.PI + phase) *
          5.5 *
          foldMult *
          u;
        const screenY = Math.round(
          flagY0 +
            vPx * (1 - 0.05 * u) +
            droopY +
            (wave1 + wave2) * ampY +
            diagonalRipple
        );
        if (screenY < 0 || screenY >= height) continue;

        const [r, g, b] = sampleFlag(u, v);
        const shade = Math.max(
          0.35,
          Math.min(1.2, 0.92 + (dWaveDu / 14) * shadowStrength * Math.pow(u, 0.45))
        );
        const idx = (screenY * width + screenX) * 4;
        fd[idx] = Math.min(255, Math.round(r * shade));
        fd[idx + 1] = Math.min(255, Math.round(g * shade));
        fd[idx + 2] = Math.min(255, Math.round(b * shade));
        fd[idx + 3] = 255;
      }
    }
    ctx.putImageData(frame, 0, 0);

    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(poleX + 1, flagY0 + 3, 5, 3);
    ctx.fillRect(poleX + 1, flagY0 + flagH - 8, 5, 3);
  } else if (resolvedScene === 'balcony-hang') {
    const wallGrad = ctx.createLinearGradient(0, 0, width, height);
    wallGrad.addColorStop(0, '#d6c7b2');
    wallGrad.addColorStop(0.5, '#c8b69e');
    wallGrad.addColorStop(1, '#a89680');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = 'rgba(80,65,50,0.12)';
    ctx.lineWidth = 1;
    for (let y = 24; y < height; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    const winX = Math.round(width * 0.24);
    const winW = Math.round(width * 0.52);
    const winY = Math.round(height * 0.05);
    const winH = Math.round(height * 0.42);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(winX, winY, winW, winH);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 5;
    ctx.strokeRect(winX, winY, winW, winH);
    ctx.beginPath();
    ctx.moveTo(winX + winW / 2, winY);
    ctx.lineTo(winX + winW / 2, winY + winH);
    ctx.stroke();

    const railY = Math.round(height * 0.36);
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(Math.round(width * 0.14), railY, Math.round(width * 0.72), 8);
    for (let bx = Math.round(width * 0.16); bx <= width * 0.84; bx += 22) {
      ctx.fillRect(bx, railY + 8, 4, height - railY);
    }

    const flagX0 = Math.round(width * 0.25);
    const flagW = Math.round(width * 0.5);
    const flagY0 = railY + 4;
    const flagH = Math.round(height * 0.56);
    ctx.fillStyle = 'rgba(15,23,42,0.35)';
    ctx.fillRect(flagX0 + 8, flagY0 + 8, flagW, flagH);

    const phase = rand01(70) * Math.PI * 2;
    const frame = ctx.getImageData(0, 0, width, height);
    const fd = frame.data;

    for (let uPx = 0; uPx < flagW; uPx++) {
      const u = uPx / (flagW - 1);
      const pleatFreq = foldLevel === 'extreme' ? 8.5 : 5.2;
      const foldWave = Math.sin(u * Math.PI * pleatFreq + phase);
      const foldSlope = Math.cos(u * Math.PI * pleatFreq + phase);

      for (let vPx = 0; vPx < flagH; vPx++) {
        const v = vPx / (flagH - 1);
        const swayX = foldWave * 4.5 * foldMult * v;
        const swayY = Math.sin(u * Math.PI * 2.5 + phase) * 5 * foldMult * v;
        const sx = Math.round(flagX0 + uPx + swayX);
        const sy = Math.round(flagY0 + vPx + swayY);
        if (sx < 0 || sx >= width || sy < 0 || sy >= height) continue;

        const [r, g, b] = sampleFlag(u, v);
        const topShadow = v < 0.08 ? 0.68 + (v / 0.08) * 0.32 : 1.0;
        const shade = Math.max(
          0.35,
          Math.min(1.18, (0.91 + foldSlope * shadowStrength * (0.3 + 0.7 * v)) * topShadow)
        );
        const idx = (sy * width + sx) * 4;
        fd[idx] = Math.min(255, Math.round(r * shade));
        fd[idx + 1] = Math.min(255, Math.round(g * shade));
        fd[idx + 2] = Math.min(255, Math.round(b * shade));
        fd[idx + 3] = 255;
      }
    }
    ctx.putImageData(frame, 0, 0);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(Math.round(width * 0.14), railY, Math.round(width * 0.72), 6);
  } else {
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, '#38bdf8');
    bgGrad.addColorStop(0.65, '#bae6fd');
    bgGrad.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, 0, Math.round(width * 0.2), height);
    ctx.fillStyle = '#475569';
    ctx.fillRect(Math.round(width * 0.19), 0, 6, height);

    const bx = Math.round(width * 0.2);
    const by = Math.round(height * 0.74);
    const tipX = Math.round(width * 0.74);
    const tipY = Math.round(height * 0.14);

    const phase = rand01(90) * Math.PI * 2;
    const frame = ctx.getImageData(0, 0, width, height);
    const fd = frame.data;

    const stepsU = 220;
    const stepsV = 150;
    const poleStartU = 0.24;
    const poleEndU = 0.94;
    const dropH = Math.round(height * 0.44);

    for (let iu = 0; iu < stepsU; iu++) {
      const u = iu / (stepsU - 1);
      const tPole = poleStartU + u * (poleEndU - poleStartU);
      const anchorX = bx + (tipX - bx) * tPole;
      const anchorY = by + (tipY - by) * tPole;

      const rFreq = foldLevel === 'extreme' ? 6.5 : 3.8;
      const wave = Math.sin(u * Math.PI * rFreq + phase);
      const slope = Math.cos(u * Math.PI * rFreq + phase);

      for (let iv = 0; iv < stepsV; iv++) {
        const v = iv / (stepsV - 1);
        const px = Math.round(anchorX - v * (24 * foldMult) + wave * 8 * foldMult * v);
        const py = Math.round(
          anchorY + v * dropH + Math.cos(u * Math.PI * 2.5 + phase) * 5 * foldMult * v
        );
        if (px < 0 || px >= width || py < 0 || py >= height) continue;

        const [r, g, b] = sampleFlag(u, v);
        const shade = Math.max(
          0.35,
          Math.min(1.18, 0.9 + slope * shadowStrength * (0.25 + 0.75 * v))
        );
        const idx = (py * width + px) * 4;
        fd[idx] = Math.min(255, Math.round(r * shade));
        fd[idx + 1] = Math.min(255, Math.round(g * shade));
        fd[idx + 2] = Math.min(255, Math.round(b * shade));
        fd[idx + 3] = 255;
      }
    }
    ctx.putImageData(frame, 0, 0);

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(tipX, tipY, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#eab308';
    ctx.fill();
  }
}

export interface ColorPieSlice {
  hex: string;
  r: number;
  g: number;
  b: number;
  percent: number;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.round(Math.min(255, Math.max(0, n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

/**
 * Analyzes a flag's colour distribution while eliminating anti-aliased edge transition pixels
 * (such as pink pixels along the boundary between red and white on Georgia's flag).
 */
export function computeFlagColorPieSlices(img: HTMLImageElement): ColorPieSlice[] {
  const sampleW = 240;
  const sampleH = 160;
  const canvas = document.createElement('canvas');
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, sampleW, sampleH);
  const data = ctx.getImageData(0, 0, sampleW, sampleH).data;

  // Step 1: Collect uniform interior pixels (skipping 1px anti-aliased transition boundaries)
  const bins = new Map<
    string,
    { count: number; r: number; g: number; b: number }
  >();

  let validPixels = 0;

  const isEdgePixel = (x: number, y: number, idx: number): boolean => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const neighbors = [
      ((y - 1) * sampleW + x) * 4,
      ((y + 1) * sampleW + x) * 4,
      (y * sampleW + (x - 1)) * 4,
      (y * sampleW + (x + 1)) * 4,
    ];
    for (const nIdx of neighbors) {
      const dr = Math.abs(r - data[nIdx]);
      const dg = Math.abs(g - data[nIdx + 1]);
      const db = Math.abs(b - data[nIdx + 2]);
      if (dr + dg + db > 36) return true;
    }
    return false;
  };

  for (let y = 1; y < sampleH - 1; y++) {
    for (let x = 1; x < sampleW - 1; x++) {
      const idx = (y * sampleW + x) * 4;
      if (data[idx + 3] < 128) continue;
      if (isEdgePixel(x, y, idx)) continue;

      validPixels++;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      const qr = Math.round(r / 8) * 8;
      const qg = Math.round(g / 8) * 8;
      const qb = Math.round(b / 8) * 8;
      const key = `${qr},${qg},${qb}`;
      const existing = bins.get(key);
      if (existing) {
        existing.count++;
      } else {
        bins.set(key, { count: 1, r, g, b });
      }
    }
  }

  if (validPixels === 0) return [];

  const sortedBins = Array.from(bins.values()).sort((a, b) => b.count - a.count);

  // Step 2: Cluster colours anchored to each cluster's dominant mode colour (no mean drift toward pink!)
  const clusters: Array<{
    count: number;
    r: number;
    g: number;
    b: number;
  }> = [];

  for (const bin of sortedBins) {
    let merged = false;
    for (const cl of clusters) {
      const dr = bin.r - cl.r;
      const dg = bin.g - cl.g;
      const db = bin.b - cl.b;
      const dist = Math.sqrt(2 * dr * dr + 4 * dg * dg + 3 * db * db);
      if (dist < 75) {
        cl.count += bin.count;
        merged = true;
        break;
      }
    }
    if (!merged) {
      clusters.push({
        count: bin.count,
        r: bin.r,
        g: bin.g,
        b: bin.b,
      });
    }
  }

  // Step 3: Collinear anti-alias blend elimination
  // Any minor cluster (< 12% of pixels) that is a linear blend t*C1 + (1-t)*C2 of two major clusters
  // (such as pink between red and white) has its pixel count returned to C1 and C2.
  clusters.sort((a, b) => b.count - a.count);
  const keepFlags = new Array(clusters.length).fill(true);

  for (let k = clusters.length - 1; k >= 2; k--) {
    const ck = clusters[k];
    if (ck.count / validPixels > 0.12) continue;

    let absorbed = false;
    for (let i = 0; i < k && !absorbed; i++) {
      if (!keepFlags[i]) continue;
      for (let j = i + 1; j < k && !absorbed; j++) {
        if (!keepFlags[j]) continue;
        const ci = clusters[i];
        const cj = clusters[j];
        const vx = cj.r - ci.r;
        const vy = cj.g - ci.g;
        const vz = cj.b - ci.b;
        const lenSq = vx * vx + vy * vy + vz * vz;
        if (lenSq < 900) continue;

        const wx = ck.r - ci.r;
        const wy = ck.g - ci.g;
        const wz = ck.b - ci.b;
        const t = (wx * vx + wy * vy + wz * vz) / lenSq;
        if (t > 0.05 && t < 0.95) {
          const px = ci.r + t * vx;
          const py = ci.g + t * vy;
          const pz = ci.b + t * vz;
          const orthoDist = Math.hypot(ck.r - px, ck.g - py, ck.b - pz);
          if (orthoDist < 32) {
            ci.count += Math.round(ck.count * (1 - t));
            cj.count += Math.round(ck.count * t);
            keepFlags[k] = false;
            absorbed = true;
          }
        }
      }
    }
  }

  const cleanedClusters = clusters.filter((_, idx) => keepFlags[idx]);

  let significant = cleanedClusters
    .filter((c) => c.count / validPixels >= 0.01)
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  if (significant.length === 0 && cleanedClusters.length > 0) {
    significant = [cleanedClusters[0]];
  }

  const sigTotal = significant.reduce((acc, c) => acc + c.count, 0);

  return significant.map((c) => {
    const percent = Number(((c.count / sigTotal) * 100).toFixed(1));
    return {
      hex: rgbToHex(c.r, c.g, c.b),
      r: c.r,
      g: c.g,
      b: c.b,
      percent,
    };
  });
}
