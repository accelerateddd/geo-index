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
  pixelationPercent: number = 0
): void {
  const tBlur = Math.max(0, Math.min(1, blurPercent / 100));
  const tPix = Math.max(0, Math.min(1, pixelationPercent / 100));
  if (tBlur <= 0.01 && tPix <= 0.01) return;

  const width = canvas.width;
  const height = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  // Step 1: Gaussian blur + subtle camera haze FIRST (raised ceiling up to 22px for explicit plate blur)
  let blurredCanvas: HTMLCanvasElement = canvas;
  if (tBlur > 0.01) {
    const blurPx = (Math.pow(tBlur, 1.25) * 22).toFixed(2);
    const sat = (1 - tBlur * 0.16).toFixed(2);
    const contrast = (1 - tBlur * 0.14).toFixed(2);

    const out = document.createElement('canvas');
    out.width = width;
    out.height = height;
    const octx = out.getContext('2d');
    if (octx) {
      octx.save();
      octx.filter = `blur(${blurPx}px) saturate(${sat}) contrast(${contrast})`;
      octx.drawImage(canvas, 0, 0, width, height);
      octx.restore();
      blurredCanvas = out;
    }
  }

  // Step 2: Custom pixelation downsampling AFTER blur (raised ceiling up to 32x for explicit plate blur)
  let finalCanvas: HTMLCanvasElement = blurredCanvas;
  if (tPix > 0.01) {
    const downsampleFactor = 1 + Math.pow(tPix, 1.35) * 31; // up to ~32x coarse pixels
    const smallW = Math.max(8, Math.round(width / downsampleFactor));
    const smallH = Math.max(5, Math.round(height / downsampleFactor));

    const tiny = document.createElement('canvas');
    tiny.width = smallW;
    tiny.height = smallH;
    const tctx = tiny.getContext('2d');
    if (tctx) {
      tctx.imageSmoothingEnabled = true;
      tctx.drawImage(blurredCanvas, 0, 0, smallW, smallH);

      const mid = document.createElement('canvas');
      mid.width = width;
      mid.height = height;
      const mctx = mid.getContext('2d');
      if (mctx) {
        mctx.imageSmoothingEnabled = false;
        mctx.drawImage(tiny, 0, 0, smallW, smallH, 0, 0, width, height);
        finalCanvas = mid;
      }
    }
  }

  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = tPix <= 0.01;
  ctx.drawImage(finalCanvas, 0, 0, width, height);
}

export function applyFlagFiltersToCanvas(
  img: HTMLImageElement,
  canvas: HTMLCanvasElement,
  activeFilters: FlagFilterId[],
  width: number = 420,
  height: number = 280,
  streetViewIntensity: number = 55,
  streetViewPixelation: number = 0,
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

  // 7. Street View Distance / Camera Quality Blur + Custom Pixelation (blur runs before pixelate)
  if (filterSet.has('streetview-blur')) {
    applyStreetViewDegradationToCanvas(
      canvas,
      streetViewIntensity,
      streetViewPixelation
    );
  }

  // 8. Pixelate (Low-Res Mosaic Block Grid — applied after blur)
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
}

export const REAL_WORLD_SCENES_LIST: Array<{
  id: RealWorldFlagScene;
  label: string;
}> = [
  { id: 'random', label: 'Random (All 10)' },
  { id: 'flagpole-sky', label: 'Flagpole' },
  { id: 'drooping-pole', label: 'Drooping Pole' },
  { id: 'street-bunting', label: 'Street Bunting' },
  { id: 'balcony-hang', label: 'Balcony' },
  { id: 'window-sill', label: 'Window Hang' },
  { id: 'roadside-pole', label: 'Roadside Bracket' },
  { id: 'car-window', label: 'Car Window' },
  { id: 'boat-stern', label: 'Boat Mast' },
  { id: 'desk-stand', label: 'Desk Stand' },
  { id: 'fence-banner', label: 'Fence Banner' },
];

/**
 * Zero-gap barycentric triangle cloth-mesh rasterizer onto an ImageData buffer.
 * Guarantees 100% solid pixel coverage with zero gaps/streaks even under extreme folds.
 */
function rasterizeTexturedClothMesh(
  frame: ImageData,
  srcData: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  cols: number,
  rows: number,
  project: (u: number, v: number) => { x: number; y: number; shade: number }
): void {
  const W = frame.width;
  const H = frame.height;
  const fd = frame.data;

  interface MeshVert {
    x: number;
    y: number;
    u: number;
    v: number;
    shade: number;
  }

  const grid: MeshVert[][] = [];
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const rowArr: MeshVert[] = [];
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const p = project(u, v);
      rowArr.push({ x: p.x, y: p.y, u, v, shade: p.shade });
    }
    grid.push(rowArr);
  }

  const sampleBilinear = (u: number, v: number): [number, number, number] => {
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
    const lerp = (ch: number) => {
      const top = srcData[i00 + ch] * (1 - tx) + srcData[i10 + ch] * tx;
      const bot = srcData[i01 + ch] * (1 - tx) + srcData[i11 + ch] * tx;
      return top * (1 - ty) + bot * ty;
    };
    return [lerp(0), lerp(1), lerp(2)];
  };

  const drawTri = (a: MeshVert, b: MeshVert, c: MeshVert) => {
    const minX = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
    const maxX = Math.min(W - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
    const minY = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
    const maxY = Math.min(H - 1, Math.ceil(Math.max(a.y, b.y, c.y)));

    const denom = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
    if (Math.abs(denom) < 0.0001) return;
    const invDenom = 1 / denom;

    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const sx = px + 0.5;
        const sy = py + 0.5;
        const w0 = ((b.y - c.y) * (sx - c.x) + (c.x - b.x) * (sy - c.y)) * invDenom;
        if (w0 < -0.002) continue;
        const w1 = ((c.y - a.y) * (sx - c.x) + (a.x - c.x) * (sy - c.y)) * invDenom;
        if (w1 < -0.002) continue;
        const w2 = 1 - w0 - w1;
        if (w2 < -0.002) continue;

        const u = w0 * a.u + w1 * b.u + w2 * c.u;
        const v = w0 * a.v + w1 * b.v + w2 * c.v;
        const shade = w0 * a.shade + w1 * b.shade + w2 * c.shade;
        const [r, g, bl] = sampleBilinear(u, v);
        const idx = (py * W + px) * 4;
        fd[idx] = Math.min(255, Math.max(0, Math.round(r * shade)));
        fd[idx + 1] = Math.min(255, Math.max(0, Math.round(g * shade)));
        fd[idx + 2] = Math.min(255, Math.max(0, Math.round(bl * shade)));
        fd[idx + 3] = 255;
      }
    }
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p00 = grid[r][c];
      const p10 = grid[r][c + 1];
      const p01 = grid[r + 1][c];
      const p11 = grid[r + 1][c + 1];
      drawTri(p00, p10, p11);
      drawTri(p00, p11, p01);
    }
  }
}

/**
 * Projects a flat flag image or pre-filtered canvas onto 10 realistic real-world scenes
 * using a zero-gap barycentric cloth-mesh rasterizer with configurable fold intensity.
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
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  // Deterministic hash from seedKey so Guess vs Target comparison uses the exact same scene & wind phase
  let hash = 2166136261;
  for (let i = 0; i < seedKey.length; i++) {
    hash ^= seedKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const rand01 = (offset: number) => {
    const x = Math.sin((hash + offset * 9973) * 0.0001) * 10000;
    return x - Math.floor(x);
  };

  const FOLD_LEVELS: Array<Exclude<HangingFlagFoldLevel, 'random'>> = [
    'gentle',
    'windy',
    'extreme',
  ];
  const resolvedFoldLevel: Exclude<HangingFlagFoldLevel, 'random'> =
    foldLevel === 'random'
      ? FOLD_LEVELS[Math.abs((hash >>> 3) ^ hash) % FOLD_LEVELS.length]
      : foldLevel;
  const foldMult =
    resolvedFoldLevel === 'extreme' ? 2.25 : resolvedFoldLevel === 'windy' ? 1.35 : 0.75;
  const shadowStrength =
    resolvedFoldLevel === 'extreme' ? 0.36 : resolvedFoldLevel === 'windy' ? 0.24 : 0.14;

  const ALL_SCENES: Array<Exclude<RealWorldFlagScene, 'random'>> = [
    'flagpole-sky',
    'drooping-pole',
    'street-bunting',
    'balcony-hang',
    'window-sill',
    'roadside-pole',
    'car-window',
    'boat-stern',
    'desk-stand',
    'fence-banner',
  ];

  const resolvedScene: Exclude<RealWorldFlagScene, 'random'> =
    scene === 'random'
      ? ALL_SCENES[Math.abs(hash) % ALL_SCENES.length]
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

  const phase = rand01(50) * Math.PI * 2;
  const freq = 2.4 + rand01(51) * 1.1;

  if (resolvedScene === 'flagpole-sky') {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0, '#1d4ed8');
    skyGrad.addColorStop(0.55, '#60a5fa');
    skyGrad.addColorStop(1, '#bfdbfe');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    for (let c = 0; c < 6; c++) {
      ctx.beginPath();
      ctx.ellipse(
        rand01(c + 1) * width,
        35 + rand01(c + 11) * (height * 0.55),
        45 + rand01(c + 21) * 75,
        16 + rand01(c + 31) * 24,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    const poleX = Math.round(width * 0.22);
    const poleTop = Math.round(height * 0.08);
    const poleGrad = ctx.createLinearGradient(poleX - 5, 0, poleX + 6, 0);
    poleGrad.addColorStop(0, '#475569');
    poleGrad.addColorStop(0.4, '#e2e8f0');
    poleGrad.addColorStop(1, '#334155');
    ctx.fillStyle = poleGrad;
    ctx.fillRect(poleX - 4, poleTop + 8, 9, height - poleTop);
    ctx.beginPath();
    ctx.arc(poleX + 0.5, poleTop + 5, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#eab308';
    ctx.fill();

    const flagW = width * 0.56;
    const flagH = flagW * 0.64;
    const flagX0 = poleX + 4;
    const flagY0 = poleTop + 20;
    const waveFreq = freq * (foldLevel === 'extreme' ? 1.5 : 1.0);

    const frame = ctx.getImageData(0, 0, width, height);
    rasterizeTexturedClothMesh(frame, srcData, srcW, srcH, 36, 22, (u, v) => {
      const w1 = Math.sin(u * Math.PI * waveFreq + phase);
      const w2 = Math.sin(u * Math.PI * (waveFreq * 2) + phase * 1.4) * 0.35;
      const dW = Math.cos(u * Math.PI * waveFreq + phase);
      const x = flagX0 + u * flagW * (0.94 - (foldLevel === 'extreme' ? 0.16 : 0.05) * u);
      const y =
        flagY0 +
        v * flagH * (1 - 0.05 * u) +
        u * u * 14 * foldMult +
        (w1 + w2) * 10 * foldMult * Math.pow(u, 0.75) +
        Math.sin((u * waveFreq + v * 0.7) * Math.PI + phase) * 5 * foldMult * u;
      const shade = Math.max(0.42, Math.min(1.18, 0.94 + dW * shadowStrength * Math.pow(u, 0.45)));
      return { x, y, shade };
    });
    ctx.putImageData(frame, 0, 0);
    // Clean grommet rings connecting hoist edge flush to pole
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(poleX - 1, flagY0 + 3, 7, 3);
    ctx.fillRect(poleX - 1, flagY0 + flagH - 7, 7, 3);
  } else if (resolvedScene === 'drooping-pole') {
    // Calm-day limp drooping flag hanging vertically straight down a tall flagpole (partial flag visibility!)
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0, '#0369a1');
    skyGrad.addColorStop(0.65, '#0284c7');
    skyGrad.addColorStop(1, '#38bdf8');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    const poleX = Math.round(width * 0.46);
    const poleTop = Math.round(height * 0.08);
    const poleGrad = ctx.createLinearGradient(poleX - 4, 0, poleX + 5, 0);
    poleGrad.addColorStop(0, '#475569');
    poleGrad.addColorStop(0.5, '#f1f5f9');
    poleGrad.addColorStop(1, '#334155');
    ctx.fillStyle = poleGrad;
    ctx.fillRect(poleX - 4, poleTop + 8, 8, height - poleTop);
    ctx.beginPath();
    ctx.arc(poleX, poleTop + 5, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#facc15';
    ctx.fill();

    // Hoist edge (u=0) stays strictly anchored flush along the pole (poleX + 3) from top clip to bottom clip!
    const hoistTopY = poleTop + 18;
    const dropLen = height * 0.74;
    const hoistH = dropLen * 0.56;
    const maxSpread = width * (foldLevel === 'extreme' ? 0.105 : foldLevel === 'windy' ? 0.145 : 0.175);
    const frame = ctx.getImageData(0, 0, width, height);
    rasterizeTexturedClothMesh(frame, srcData, srcW, srcH, 32, 28, (u, v) => {
      const pleat = Math.sin((u * 4.5 + v * 1.3) * Math.PI + phase);
      const slope = Math.cos((u * 4.5 + v * 1.3) * Math.PI + phase);
      // At u = 0, x is strictly poleX + 3 (flush on pole) and y is hoistTopY + v * hoistH
      const spreadX = u * maxSpread * (0.62 + 0.38 * Math.sin(v * Math.PI * 0.85));
      const x = poleX + 3 + spreadX * (0.55 + 0.45 * Math.abs(pleat)) + pleat * 3.5 * foldMult * u;
      const y = hoistTopY + v * hoistH + Math.pow(u, 0.85) * (dropLen * 0.42) + pleat * 2.5 * u;
      const shade = Math.max(0.36, Math.min(1.16, 0.88 + slope * (shadowStrength + 0.12) * (0.2 + 0.8 * u)));
      return { x, y, shade };
    });
    ctx.putImageData(frame, 0, 0);

    // Metallic clip rings attaching hoist flush to the pole
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(poleX - 3, hoistTopY + 1, 9, 3);
    ctx.fillRect(poleX - 3, hoistTopY + hoistH - 4, 9, 3);
  } else if (resolvedScene === 'street-bunting') {
    // Overhead street bunting: warm sunny buildings + rows of neutral grey flags receding down the street,
    // with ONLY the target flag hanging in full vibrant colour in the foreground!
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0, '#bae6fd');
    skyGrad.addColorStop(0.5, '#e0f2fe');
    skyGrad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    // Left & right sunlit street buildings framing the alley
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(width * 0.24, height * 0.35);
    ctx.lineTo(width * 0.24, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(width, 0);
    ctx.lineTo(width * 0.72, height * 0.32);
    ctx.lineTo(width * 0.72, height);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    // Receding overhead wires with neutral greyed-out bunting flags
    const wires = [
      { yL: height * 0.12, yR: height * 0.22, count: 6, scale: 0.42 },
      { yL: height * 0.28, yR: height * 0.36, count: 5, scale: 0.55 },
      { yL: height * 0.44, yR: height * 0.5, count: 5, scale: 0.34 },
    ];
    for (let wi = 0; wi < wires.length; wi++) {
      const w = wires[wi];
      ctx.strokeStyle = 'rgba(51,65,85,0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, w.yL);
      ctx.quadraticCurveTo(width * 0.5, (w.yL + w.yR) / 2 + 16, width, w.yR);
      ctx.stroke();

      for (let fi = 0; fi < w.count; fi++) {
        const t = (fi + 0.5) / w.count;
        // Skip the hero slot on the middle foreground wire where the coloured target flag goes
        if (wi === 1 && fi === 2) continue;
        const fx = width * (0.14 + t * 0.72);
        const fy = w.yL + (w.yR - w.yL) * t + Math.sin(t * Math.PI) * 14;
        const fw = 46 * w.scale;
        const fh = 34 * w.scale;
        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate((rand01(wi * 20 + fi) - 0.5) * 0.22);
        // Greyed-out neutral bunting flag with subtle monochrome stripe pattern
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(-fw / 2, 0, fw, fh);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(-fw / 2, fh * 0.33, fw, fh * 0.33);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(-fw / 2, fh * 0.66, fw, fh * 0.34);
        ctx.strokeStyle = 'rgba(30,41,59,0.35)';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(-fw / 2, 0, fw, fh);
        ctx.restore();
      }
    }

    // Foreground hero wire + FULL-COLOUR target flag hanging prominently in center!
    const heroX = width * 0.31;
    const heroY = height * 0.24;
    const heroW = width * 0.38;
    const heroH = height * 0.42;
    const frame = ctx.getImageData(0, 0, width, height);
    rasterizeTexturedClothMesh(frame, srcData, srcW, srcH, 32, 22, (u, v) => {
      const wave = Math.sin(u * Math.PI * 3.4 + phase);
      const slope = Math.cos(u * Math.PI * 3.4 + phase);
      const x = heroX + u * heroW + wave * 5 * foldMult * v;
      const y = heroY + v * heroH + u * 10 + Math.sin(u * Math.PI * 2 + phase) * 4 * foldMult * v;
      const shade = Math.max(0.45, Math.min(1.16, 0.94 + slope * shadowStrength * (0.25 + 0.75 * v)));
      return { x, y, shade };
    });
    ctx.putImageData(frame, 0, 0);
  } else if (resolvedScene === 'balcony-hang') {
    const wallGrad = ctx.createLinearGradient(0, 0, width, height);
    wallGrad.addColorStop(0, '#d6c7b2');
    wallGrad.addColorStop(1, '#a89680');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, width, height);

    const winX = Math.round(width * 0.24);
    const winW = Math.round(width * 0.52);
    const winY = Math.round(height * 0.05);
    const winH = Math.round(height * 0.42);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(winX, winY, winW, winH);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 5;
    ctx.strokeRect(winX, winY, winW, winH);

    const railY = Math.round(height * 0.36);
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(Math.round(width * 0.14), railY, Math.round(width * 0.72), 8);
    for (let bx = Math.round(width * 0.16); bx <= width * 0.84; bx += 22) {
      ctx.fillRect(bx, railY + 8, 4, height - railY);
    }

    const flagX0 = width * 0.24;
    const flagW = width * 0.52;
    const flagY0 = railY + 4;
    const flagH = height * 0.56;
    const pleatFreq = foldLevel === 'extreme' ? 7.5 : 4.5;

    const frame = ctx.getImageData(0, 0, width, height);
    rasterizeTexturedClothMesh(frame, srcData, srcW, srcH, 36, 22, (u, v) => {
      const wave = Math.sin(u * Math.PI * pleatFreq + phase);
      const slope = Math.cos(u * Math.PI * pleatFreq + phase);
      const x = flagX0 + u * flagW + wave * 4.5 * foldMult * v;
      const y = flagY0 + v * flagH + Math.sin(u * Math.PI * 2.5 + phase) * 5 * foldMult * v;
      const topAO = v < 0.1 ? 0.72 + (v / 0.1) * 0.28 : 1.0;
      const shade = Math.max(0.42, Math.min(1.16, (0.93 + slope * shadowStrength * (0.3 + 0.7 * v)) * topAO));
      return { x, y, shade };
    });
    ctx.putImageData(frame, 0, 0);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(Math.round(width * 0.14), railY, Math.round(width * 0.72), 6);
  } else if (resolvedScene === 'window-sill') {
    // Flag hanging out of an upstairs wooden-shuttered window
    ctx.fillStyle = '#e7d8c5';
    ctx.fillRect(0, 0, width, height);
    const wx = width * 0.26;
    const wy = height * 0.08;
    const ww = width * 0.48;
    const wh = height * 0.48;
    // Shutters
    ctx.fillStyle = '#365314';
    ctx.fillRect(wx - 44, wy, 40, wh);
    ctx.fillRect(wx + ww + 4, wy, 40, wh);
    // Dark window interior
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(wx, wy, ww, wh);
    // Stone sill
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(wx - 12, wy + wh, ww + 24, 12);

    const flagX0 = wx + ww * 0.1;
    const flagW = ww * 0.8;
    const flagY0 = wy + wh * 0.45;
    const flagH = height * 0.56;
    const frame = ctx.getImageData(0, 0, width, height);
    rasterizeTexturedClothMesh(frame, srcData, srcW, srcH, 32, 24, (u, v) => {
      const wave = Math.sin(u * Math.PI * 4.2 + phase);
      const slope = Math.cos(u * Math.PI * 4.2 + phase);
      const x = flagX0 + u * flagW + wave * 5 * foldMult * v;
      const y = flagY0 + v * flagH + Math.sin(u * Math.PI * 2 + phase) * 6 * foldMult * v;
      const shade = Math.max(0.42, Math.min(1.16, 0.92 + slope * shadowStrength));
      return { x, y, shade };
    });
    ctx.putImageData(frame, 0, 0);
  } else if (resolvedScene === 'roadside-pole') {
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, '#38bdf8');
    bgGrad.addColorStop(0.65, '#bae6fd');
    bgGrad.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, 0, Math.round(width * 0.2), height);
    const bx = width * 0.2;
    const by = height * 0.74;
    const tipX = width * 0.76;
    const tipY = height * 0.12;
    const dropH = height * 0.44;
    const rFreq = foldLevel === 'extreme' ? 5.8 : 3.6;

    const frame = ctx.getImageData(0, 0, width, height);
    rasterizeTexturedClothMesh(frame, srcData, srcW, srcH, 34, 22, (u, v) => {
      const tPole = 0.22 + u * 0.72;
      const ax = bx + (tipX - bx) * tPole;
      const ay = by + (tipY - by) * tPole;
      const wave = Math.sin(u * Math.PI * rFreq + phase);
      const slope = Math.cos(u * Math.PI * rFreq + phase);
      const x = ax - v * (22 * Math.min(1.6, foldMult)) + wave * 8 * foldMult * v;
      const y = ay + v * dropH + Math.cos(u * Math.PI * 2.5 + phase) * 5 * foldMult * v;
      const shade = Math.max(0.42, Math.min(1.16, 0.92 + slope * shadowStrength * (0.25 + 0.75 * v)));
      return { x, y, shade };
    });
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
  } else if (resolvedScene === 'car-window') {
    // Small car-window clip flag fluttering beside a vehicle roof/window
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#60a5fa');
    sky.addColorStop(0.58, '#cbd5e1');
    sky.addColorStop(0.58, '#475569');
    sky.addColorStop(1, '#1e293b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    // Vehicle roof & side window silhouette on left
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(0, height * 0.42);
    ctx.lineTo(width * 0.34, height * 0.42);
    ctx.lineTo(width * 0.42, height * 0.72);
    ctx.lineTo(width * 0.42, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.fillRect(width * 0.04, height * 0.48, width * 0.28, height * 0.22);

    // Plastic window clip staff (tilted slightly back)
    const staffBotX = width * 0.35;
    const staffBotY = height * 0.52;
    const staffTopX = width * 0.37;
    const staffTopY = height * 0.14;

    const flagW = width * 0.42;
    const frame = ctx.getImageData(0, 0, width, height);
    rasterizeTexturedClothMesh(frame, srcData, srcW, srcH, 32, 20, (u, v) => {
      // Anchor u=0 strictly along the tilted staff line from t=0.05 to t=0.88
      const tStaff = 0.05 + v * 0.83;
      const hoistX = staffTopX + (staffBotX - staffTopX) * tStaff;
      const hoistY = staffTopY + (staffBotY - staffTopY) * tStaff;
      const wave = Math.sin(u * Math.PI * 4.2 + phase);
      const slope = Math.cos(u * Math.PI * 4.2 + phase);
      const x = hoistX + 2 + u * flagW;
      const y = hoistY + wave * 7 * foldMult * u;
      const shade = Math.max(0.48, Math.min(1.16, 0.94 + slope * shadowStrength * u));
      return { x, y, shade };
    });
    ctx.putImageData(frame, 0, 0);

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(staffBotX, staffBotY);
    ctx.lineTo(staffTopX, staffTopY);
    ctx.stroke();
  } else if (resolvedScene === 'boat-stern') {
    // Maritime stern flag over ocean water & sunlit horizon
    const sky = ctx.createLinearGradient(0, 0, 0, height * 0.56);
    sky.addColorStop(0, '#0284c7');
    sky.addColorStop(1, '#bae6fd');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height * 0.56);

    const sea = ctx.createLinearGradient(0, height * 0.56, 0, height);
    sea.addColorStop(0, '#0369a1');
    sea.addColorStop(1, '#0c4a6e');
    ctx.fillStyle = sea;
    ctx.fillRect(0, height * 0.56, width, height * 0.44);

    // White yacht stern edge
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(0, height * 0.72);
    ctx.lineTo(width * 0.36, height * 0.78);
    ctx.lineTo(width * 0.3, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    const bx = width * 0.25;
    const by = height * 0.76;
    const tx = width * 0.35;
    const ty = height * 0.16;

    const flagW = width * 0.48;
    const frame = ctx.getImageData(0, 0, width, height);
    rasterizeTexturedClothMesh(frame, srcData, srcW, srcH, 34, 20, (u, v) => {
      // Anchor hoist edge (u=0) strictly flush along the tilted mast line!
      const tMast = 0.04 + v * 0.56;
      const hoistX = tx + (bx - tx) * tMast;
      const hoistY = ty + (by - ty) * tMast;
      const wave = Math.sin(u * Math.PI * 3.8 + phase);
      const slope = Math.cos(u * Math.PI * 3.8 + phase);
      const x = hoistX + 2 + u * flagW;
      const y = hoistY + wave * 9 * foldMult * u + u * u * 8;
      const shade = Math.max(0.45, Math.min(1.18, 0.94 + slope * shadowStrength * u));
      return { x, y, shade };
    });
    ctx.putImageData(frame, 0, 0);

    // Draw mast cleanly along the hoist edge
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(tx, ty, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#eab308';
    ctx.fill();
  } else if (resolvedScene === 'desk-stand') {
    // Indoor miniature diplomatic desk flag on a gold stand
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#334155');
    bg.addColorStop(0.76, '#1e293b');
    bg.addColorStop(0.76, '#78350f');
    bg.addColorStop(1, '#451a03');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const poleX = width * 0.32;
    const baseY = height * 0.84;
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.ellipse(poleX, baseY, 34, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(poleX - 3, height * 0.14, 6, baseY - height * 0.14);
    ctx.beginPath();
    ctx.arc(poleX, height * 0.13, 6, 0, Math.PI * 2);
    ctx.fill();

    const flagW = width * 0.42;
    const flagH = height * 0.36;
    const frame = ctx.getImageData(0, 0, width, height);
    rasterizeTexturedClothMesh(frame, srcData, srcW, srcH, 32, 20, (u, v) => {
      const wave = Math.sin(u * Math.PI * 2.8 + phase);
      const slope = Math.cos(u * Math.PI * 2.8 + phase);
      const x = poleX + 3 + u * flagW * (0.9 - 0.12 * u);
      const y = height * 0.18 + v * flagH + u * u * 26 + wave * 5 * foldMult * u;
      const shade = Math.max(0.46, Math.min(1.16, 0.92 + slope * shadowStrength));
      return { x, y, shade };
    });
    ctx.putImageData(frame, 0, 0);
  } else {
    // fence-banner: Flag tied by corners onto a wooden roadside fence with natural gravity sag
    ctx.fillStyle = '#78716c';
    ctx.fillRect(0, 0, width, height);
    for (let x = 0; x < width; x += 38) {
      ctx.fillStyle = x % 76 === 0 ? '#57534e' : '#6b655f';
      ctx.fillRect(x, 0, 35, height);
    }
    ctx.fillStyle = '#44403c';
    ctx.fillRect(0, height * 0.2, width, 10);
    ctx.fillRect(0, height * 0.78, width, 10);

    const fx = width * 0.16;
    const fy = height * 0.18;
    const fw = width * 0.68;
    const fh = height * 0.64;
    const frame = ctx.getImageData(0, 0, width, height);
    rasterizeTexturedClothMesh(frame, srcData, srcW, srcH, 36, 22, (u, v) => {
      const sag = Math.sin(u * Math.PI) * 14 * (1 - v * 0.5) * foldMult * 0.7;
      const crease = Math.sin((u * 3.5 + v * 2.2) * Math.PI + phase);
      const slope = Math.cos((u * 3.5 + v * 2.2) * Math.PI + phase);
      const x = fx + u * fw + crease * 3 * foldMult * Math.sin(u * Math.PI);
      const y = fy + v * fh + sag + crease * 3 * foldMult;
      const shade = Math.max(0.48, Math.min(1.14, 0.92 + slope * shadowStrength * 0.85));
      return { x, y, shade };
    });
    ctx.putImageData(frame, 0, 0);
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
