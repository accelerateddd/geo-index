import React, { useMemo } from 'react';
import { computeFeaturesBBox } from '../utils/geometry';

interface MistakeReviewMapCardProps {
  mode: 'neighbor-deduction' | 'unit-vectors';
  targetName: string;
  guessedName?: string | null;
  contextNames: string[];
  featuresByName: Record<string, GeoJSON.Feature[]>;
  centroidsByName: Record<string, [number, number]>;
  formatName: (name: string) => string;
  onDismiss?: () => void;
}

function projectRingToSvg(
  ring: number[][],
  minLon: number,
  maxLat: number,
  scaleX: number,
  scaleY: number,
  padX: number,
  padY: number
): string {
  if (ring.length === 0) return '';
  let d = '';
  for (let i = 0; i < ring.length; i++) {
    const x = padX + (ring[i][0] - minLon) * scaleX;
    const y = padY + (maxLat - ring[i][1]) * scaleY;
    d += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
  }
  return `${d}Z`;
}

function featuresToProjectedPath(
  features: GeoJSON.Feature[],
  minLon: number,
  maxLat: number,
  scaleX: number,
  scaleY: number,
  padX: number,
  padY: number
): string {
  const parts: string[] = [];
  for (const f of features) {
    const g = f.geometry;
    if (!g) continue;
    if (g.type === 'Polygon') {
      for (const ring of g.coordinates) {
        parts.push(projectRingToSvg(ring, minLon, maxLat, scaleX, scaleY, padX, padY));
      }
    } else if (g.type === 'MultiPolygon') {
      for (const poly of g.coordinates) {
        for (const ring of poly) {
          parts.push(projectRingToSvg(ring, minLon, maxLat, scaleX, scaleY, padX, padY));
        }
      }
    }
  }
  return parts.join(' ');
}

export const MistakeReviewMapCard: React.FC<MistakeReviewMapCardProps> = ({
  mode,
  targetName,
  guessedName,
  contextNames,
  featuresByName,
  centroidsByName,
  formatName,
  onDismiss,
}) => {
  const W = 520;
  const H = 260;

  const scene = useMemo(() => {
    const focusNames = new Set<string>([targetName, ...contextNames]);
    if (guessedName && featuresByName[guessedName]) {
      focusNames.add(guessedName);
    }

    const focusFeatures: GeoJSON.Feature[] = [];
    for (const n of focusNames) {
      const list = featuresByName[n];
      if (list) focusFeatures.push(...list);
    }
    if (focusFeatures.length === 0) return null;

    const rawBBox = computeFeaturesBBox(focusFeatures);
    const spanLon = Math.max(0.08, rawBBox.maxLon - rawBBox.minLon);
    const spanLat = Math.max(0.08, rawBBox.maxLat - rawBBox.minLat);

    // Add 24% padding around the focus bounding box
    const minLon = rawBBox.minLon - spanLon * 0.24;
    const maxLon = rawBBox.maxLon + spanLon * 0.24;
    const minLat = rawBBox.minLat - spanLat * 0.24;
    const maxLat = rawBBox.maxLat + spanLat * 0.24;

    const midLat = (minLat + maxLat) / 2;
    const cosLat = Math.max(0.2, Math.cos((midLat * Math.PI) / 180));

    const effLonSpan = (maxLon - minLon) * cosLat;
    const effLatSpan = maxLat - minLat;

    const innerW = W - 28;
    const innerH = H - 28;
    const uniformScale = Math.min(innerW / effLonSpan, innerH / effLatSpan);
    const scaleX = uniformScale * cosLat;
    const scaleY = uniformScale;

    const usedW = (maxLon - minLon) * scaleX;
    const usedH = (maxLat - minLat) * scaleY;
    const padX = (W - usedW) / 2;
    const padY = (H - usedH) / 2;

    const toXY = (lat: number, lon: number): [number, number] => [
      padX + (lon - minLon) * scaleX,
      padY + (maxLat - lat) * scaleY,
    ];

    // Background context polygons intersecting our padded view
    const bgPaths: string[] = [];
    for (const [name, feats] of Object.entries(featuresByName)) {
      if (focusNames.has(name)) continue;
      const fb = computeFeaturesBBox(feats);
      if (
        fb.maxLon < minLon ||
        fb.minLon > maxLon ||
        fb.maxLat < minLat ||
        fb.minLat > maxLat
      ) {
        continue;
      }
      bgPaths.push(
        featuresToProjectedPath(feats, minLon, maxLat, scaleX, scaleY, padX, padY)
      );
    }

    const contextPolys = contextNames
      .filter((n) => n !== targetName && n !== guessedName && featuresByName[n])
      .map((n) => ({
        name: n,
        d: featuresToProjectedPath(
          featuresByName[n],
          minLon,
          maxLat,
          scaleX,
          scaleY,
          padX,
          padY
        ),
        pt: centroidsByName[n] ? toXY(centroidsByName[n][0], centroidsByName[n][1]) : null,
      }));

    const targetPoly = featuresByName[targetName]
      ? {
          d: featuresToProjectedPath(
            featuresByName[targetName],
            minLon,
            maxLat,
            scaleX,
            scaleY,
            padX,
            padY
          ),
          pt: centroidsByName[targetName]
            ? toXY(centroidsByName[targetName][0], centroidsByName[targetName][1])
            : null,
        }
      : null;

    const guessedPoly =
      guessedName && featuresByName[guessedName]
        ? {
            d: featuresToProjectedPath(
              featuresByName[guessedName],
              minLon,
              maxLat,
              scaleX,
              scaleY,
              padX,
              padY
            ),
            pt: centroidsByName[guessedName]
              ? toXY(centroidsByName[guessedName][0], centroidsByName[guessedName][1])
              : null,
          }
        : null;

    return { bgPaths, contextPolys, targetPoly, guessedPoly };
  }, [targetName, guessedName, contextNames, featuresByName, centroidsByName]);

  if (!scene) return null;

  return (
    <div className="w-full max-w-xl bg-slate-900 border border-rose-500/40 rounded-xl p-3 space-y-2 shadow-xl">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-3 flex-wrap font-bold">
          <span className="text-emerald-400">
            ● Target: {formatName(targetName)}
          </span>
          {guessedName && (
            <span className="text-rose-400">
              ● Your Guess: {formatName(guessedName)}
            </span>
          )}
          <span className="text-sky-400">
            ● {mode === 'unit-vectors' ? 'Given Vectors' : 'Given Borders'}
          </span>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="text-[10px] text-slate-400 hover:text-white cursor-pointer"
          >
            Hide
          </button>
        )}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto bg-slate-950 rounded-lg border border-slate-800"
      >
        <defs>
          <marker
            id="review-vec-arrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8" />
          </marker>
        </defs>

        {/* Surrounding context outlines */}
        {scene.bgPaths.map((d, i) => (
          <path
            key={i}
            d={d}
            fill="#1e293b"
            fillOpacity={0.35}
            stroke="#334155"
            strokeWidth={0.7}
          />
        ))}

        {/* Given neighboring/vector regions */}
        {scene.contextPolys.map((cp) => (
          <path
            key={cp.name}
            d={cp.d}
            fill="#0284c7"
            fillOpacity={mode === 'neighbor-deduction' ? 0.35 : 0.2}
            stroke="#38bdf8"
            strokeWidth={1.1}
          />
        ))}

        {/* User's incorrect guess */}
        {scene.guessedPoly && (
          <path
            d={scene.guessedPoly.d}
            fill="#f43f5e"
            fillOpacity={0.55}
            stroke="#fda4af"
            strokeWidth={1.8}
          />
        )}

        {/* Correct Target */}
        {scene.targetPoly && (
          <path
            d={scene.targetPoly.d}
            fill="#10b981"
            fillOpacity={0.62}
            stroke="#6ee7b7"
            strokeWidth={2}
          />
        )}

        {/* In Unit Vectors mode, draw vectors & center dots from Target to each given neighbor */}
        {mode === 'unit-vectors' &&
          scene.targetPoly?.pt &&
          scene.contextPolys.map((cp) =>
            cp.pt ? (
              <g key={`vec-${cp.name}`}>
                <line
                  x1={scene.targetPoly!.pt![0]}
                  y1={scene.targetPoly!.pt![1]}
                  x2={cp.pt[0]}
                  y2={cp.pt[1]}
                  stroke="#38bdf8"
                  strokeWidth={1.5}
                  strokeDasharray="3 2"
                  markerEnd="url(#review-vec-arrow)"
                />
                <circle
                  cx={cp.pt[0]}
                  cy={cp.pt[1]}
                  r={3.2}
                  fill="#38bdf8"
                  stroke="#0f172a"
                  strokeWidth={1}
                />
              </g>
            ) : null
          )}

        {/* Labels for context neighbors, guessed region, and target */}
        {scene.contextPolys.map((cp) =>
          cp.pt ? (
            <text
              key={`lbl-${cp.name}`}
              x={cp.pt[0]}
              y={cp.pt[1] - 5}
              textAnchor="middle"
              fill="#bae6fd"
              fontSize={9}
              fontWeight="bold"
              style={{ textShadow: '0 1px 2px #000' }}
            >
              {formatName(cp.name)}
            </text>
          ) : null
        )}

        {scene.guessedPoly?.pt && guessedName && (
          <text
            x={scene.guessedPoly.pt[0]}
            y={scene.guessedPoly.pt[1] + 3}
            textAnchor="middle"
            fill="#fecdd3"
            fontSize={10}
            fontWeight="bold"
            style={{ textShadow: '0 1px 3px #000' }}
          >
            ✗ {formatName(guessedName)}
          </text>
        )}

        {scene.targetPoly?.pt && (
          <text
            x={scene.targetPoly.pt[0]}
            y={scene.targetPoly.pt[1] + 3}
            textAnchor="middle"
            fill="#ffffff"
            fontSize={10.5}
            fontWeight="bold"
            style={{ textShadow: '0 1px 3px #000' }}
          >
            ✓ {formatName(targetName)}
          </text>
        )}
      </svg>
    </div>
  );
};
