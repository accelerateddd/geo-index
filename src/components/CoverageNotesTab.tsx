import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  MapContainer,
  TileLayer,
  Polyline,
  CircleMarker,
  Marker,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import {
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Crosshair,
  Download,
  Eraser,
  Eye,
  EyeOff,
  ExternalLink,
  FileText,
  Filter,
  FolderPlus,
  GitBranch,
  GitCommitHorizontal,
  Image as ImageIcon,
  Layers,
  MapPin,
  Maximize2,
  MousePointer,
  Navigation,
  Pencil,
  Redo2,
  RotateCcw,
  Search,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CameraGeneration,
  CardinalDirectionFilter,
  CoverageAnnotation,
  CoverageNotebook,
  CoverageTagNode,
  CoverageTagTreePreset,
  CoverageToolId,
  DrivingDirectionMode,
  OfficialStreetViewMetadata,
  PoiTagDefinition,
  RoadPointOfInterest,
  RoadSideLineAttachment,
  RoadSnapSubMode,
  SideLineTagDefinition,
} from '../types/coverageNotes';
import {
  computeHemisphereSeason,
  exportNotebookJson,
  fetchOfficialStreetViewAtLatLng,
  fetchSingleClickRoadSection,
  loadActiveTagTreeId,
  loadCoverageNotebooks,
  loadCoverageTagTree,
  loadNotebookAnnotations,
  loadPoiTags,
  loadSideLineTags,
  loadSvCoverageStylePrefs,
  loadTagTreePresets,
  saveActiveTagTreeId,
  saveCoverageNotebooks,
  saveCoverageTagTree,
  saveNotebookAnnotations,
  savePoiTags,
  saveSideLineTags,
  saveSvCoverageStylePrefs,
  saveTagTreePresets,
  snapPathToOfficialCoveredRoad,
  toggleTagWithAutoAncestors,
  type CoverageExportBundle,
} from '../utils/coverageStorage';
import {
  collectAvailableAutoMetadata,
  doesSpanMatchAutoMetaFilters,
  evaluateBooleanQueryString,
  getDescendantIdsInclusive,
  type StructuredAutoMetaFilters,
} from '../utils/coverageFilterEngine';
import {
  PinSketchCanvas,
  StreetViewSphericalViewer,
  buildChevronPolylines,
  computeCompassBearing,
  computeSideOutwardCompassBearing,
  extractSubPolylineByFraction,
  formatCompassDirection,
  hexToRgbNormalized,
  interpolatePointOnPolylineByFraction,
  isAngleWithinCardinalFilter,
  offsetPolylinePerpendicular,
  projectPointOntoRoadStretch,
  resolveSideLineFractions,
} from './CoverageSubComponents';
import {
  CoverageMapGeneratorModal,
  type MapViewportBounds,
} from './CoverageMapGeneratorModal';

const GOOGLE_ROADMAP_TILES =
  'https://mt1.google.com/vt/lyrs=m&hl=en&x={x}&y={y}&z={z}';
const GOOGLE_HYBRID_TILES =
  'https://mt1.google.com/vt/lyrs=y&hl=en&x={x}&y={y}&z={z}';
const GOOGLE_OFFICIAL_SV_COVERAGE_TILES =
  'https://mts1.google.com/vt?pb=!1m4!1m3!1i{z}!2i{x}!3i{y}!2m8!1e2!2ssvv!4m2!1scc!2s*211m3*211e2*212b1*213e2*212b1*214b1!4m2!1ssvl!2s*212b1!3m8!2sen!3sus!5e1105!12m4!1e68!2m2!1sset!2sRoadmap!4e0';

const ANNOTATION_COLORS = [
  { id: '#2563eb', label: 'Blue' },
  { id: '#ec4899', label: 'Pink' },
  { id: '#f97316', label: 'Orange' },
  { id: '#16a34a', label: 'Green' },
  { id: '#dc2626', label: 'Red' },
  { id: '#9333ea', label: 'Purple' },
  { id: '#eab308', label: 'Yellow' },
  { id: '#06b6d4', label: 'Cyan' },
  { id: '#1e293b', label: 'Black' },
];

const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const CAMERA_GEN_OPTIONS: CameraGeneration[] = [
  'Gen 1',
  'Gen 2',
  'Gen 3',
  'Gen 4',
  'Ari/Trekker',
];

const STANDARD_SV_YEARS = Array.from(
  { length: Math.max(2026, new Date().getFullYear()) - 2007 + 1 },
  (_, idx) => Math.max(2026, new Date().getFullYear()) - idx
);

const MapInteractionController: React.FC<{
  activeTool: CoverageToolId;
  roadSnapSubMode: RoadSnapSubMode;
  boxSelectMode: boolean;
  onZoomChange: (zoom: number) => void;
  onBoundsChange: (bounds: MapViewportBounds) => void;
  onMapSingleClick: (lat: number, lng: number, altOrRight: boolean, shiftKey?: boolean) => void;
  onMapDoubleClick: () => void;
  onFinishDragStroke: (pts: Array<[number, number]>) => void;
  onUpdateLiveDrag: (pts: Array<[number, number]>) => void;
  onUpdateBoxSelectRect: (rect: [[number, number], [number, number]] | null) => void;
  onFinishBoxSelectRect: (
    rect: [[number, number], [number, number]],
    additive: boolean
  ) => void;
}> = ({
  activeTool,
  roadSnapSubMode,
  boxSelectMode,
  onZoomChange,
  onBoundsChange,
  onMapSingleClick,
  onMapDoubleClick,
  onFinishDragStroke,
  onUpdateLiveDrag,
  onUpdateBoxSelectRect,
  onFinishBoxSelectRect,
}) => {
  const map = useMap();
  const isDraggingStrokeRef = useRef(false);
  const strokePtsRef = useRef<Array<[number, number]>>([]);
  const isDraggingBoxRef = useRef(false);
  const boxStartPtRef = useRef<[number, number] | null>(null);
  const boxCurrPtRef = useRef<[number, number] | null>(null);
  const boxAdditiveRef = useRef(false);
  const suppressNextClickRef = useRef(false);

  // Automatically invalidate Leaflet map size whenever the map container changes dimensions
  // (e.g. when the right sidebar opens, closes, or changes width), preventing unrendered black areas.
  useEffect(() => {
    const container = map.getContainer();
    if (!container || typeof ResizeObserver === 'undefined') return;

    const syncSizeAndBounds = () => {
      map.invalidateSize({ pan: false });
      window.requestAnimationFrame(() => {
        map.invalidateSize({ pan: false });
        const b = map.getBounds();
        onBoundsChange({
          north: Math.round(b.getNorth() * 10000) / 10000,
          south: Math.round(b.getSouth() * 10000) / 10000,
          east: Math.round(b.getEast() * 10000) / 10000,
          west: Math.round(b.getWest() * 10000) / 10000,
        });
      });
    };

    const ro = new ResizeObserver(syncSizeAndBounds);
    ro.observe(container);
    syncSizeAndBounds();
    return () => ro.disconnect();
  }, [map, onBoundsChange]);

  const isDragDrawingMode =
    activeTool === 'freehand' ||
    activeTool === 'side-line' ||
    (activeTool === 'road-stretch' && roadSnapSubMode === 'freedraw-snap');

  const isBoxDragActive = activeTool === 'select' && boxSelectMode;

  useEffect(() => {
    if (isDragDrawingMode || isBoxDragActive) {
      map.dragging.disable();
      map.doubleClickZoom.disable();
      if (map.boxZoom) map.boxZoom.disable();
    } else if (activeTool === 'road-stretch') {
      map.dragging.enable();
      map.doubleClickZoom.disable();
      if (map.boxZoom) map.boxZoom.disable();
    } else {
      map.dragging.enable();
      map.doubleClickZoom.enable();
      if (map.boxZoom) map.boxZoom.disable();
    }
  }, [map, activeTool, isDragDrawingMode, isBoxDragActive]);

  useMapEvents({
    zoomend: () => {
      onZoomChange(map.getZoom());
      const b = map.getBounds();
      onBoundsChange({
        north: Math.round(b.getNorth() * 10000) / 10000,
        south: Math.round(b.getSouth() * 10000) / 10000,
        east: Math.round(b.getEast() * 10000) / 10000,
        west: Math.round(b.getWest() * 10000) / 10000,
      });
    },
    moveend: () => {
      const b = map.getBounds();
      onBoundsChange({
        north: Math.round(b.getNorth() * 10000) / 10000,
        south: Math.round(b.getSouth() * 10000) / 10000,
        east: Math.round(b.getEast() * 10000) / 10000,
        west: Math.round(b.getWest() * 10000) / 10000,
      });
    },
    click: (e) => {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      const orig = e.originalEvent as MouseEvent;
      if (isDragDrawingMode) return;
      onMapSingleClick(
        e.latlng.lat,
        e.latlng.lng,
        orig.altKey || orig.button === 2,
        orig.shiftKey || orig.ctrlKey || orig.metaKey
      );
    },
    contextmenu: (e) => {
      e.originalEvent.preventDefault();
      onMapSingleClick(e.latlng.lat, e.latlng.lng, true, false);
    },
    dblclick: () => {
      if (activeTool === 'road-stretch' && roadSnapSubMode === 'point-to-point') {
        onMapDoubleClick();
      }
    },
    mousedown: (e) => {
      const orig = e.originalEvent as MouseEvent;
      if (orig.button !== 0 || orig.altKey) return;
      if (activeTool === 'select' && (boxSelectMode || orig.shiftKey)) {
        map.dragging.disable();
        isDraggingBoxRef.current = true;
        boxAdditiveRef.current = Boolean(orig.shiftKey || orig.ctrlKey || orig.metaKey);
        const startPt: [number, number] = [e.latlng.lat, e.latlng.lng];
        boxStartPtRef.current = startPt;
        boxCurrPtRef.current = startPt;
        onUpdateBoxSelectRect([startPt, startPt]);
        return;
      }
      if (!isDragDrawingMode) return;
      isDraggingStrokeRef.current = true;
      const startPt: [number, number] = [e.latlng.lat, e.latlng.lng];
      strokePtsRef.current = [startPt];
      onUpdateLiveDrag([startPt]);
    },
    mousemove: (e) => {
      if (isDraggingBoxRef.current && boxStartPtRef.current) {
        const currPt: [number, number] = [e.latlng.lat, e.latlng.lng];
        boxCurrPtRef.current = currPt;
        onUpdateBoxSelectRect([boxStartPtRef.current, currPt]);
        return;
      }
      if (!isDraggingStrokeRef.current) return;
      const nextPt: [number, number] = [e.latlng.lat, e.latlng.lng];
      const prev = strokePtsRef.current[strokePtsRef.current.length - 1];
      if (
        !prev ||
        Math.hypot(nextPt[0] - prev[0], nextPt[1] - prev[1]) > 0.00004
      ) {
        strokePtsRef.current.push(nextPt);
        onUpdateLiveDrag([...strokePtsRef.current]);
      }
    },
    mouseup: () => {
      if (isDraggingBoxRef.current) {
        isDraggingBoxRef.current = false;
        const p1 = boxStartPtRef.current;
        const p2 = boxCurrPtRef.current;
        boxStartPtRef.current = null;
        boxCurrPtRef.current = null;
        onUpdateBoxSelectRect(null);
        if (!boxSelectMode) {
          map.dragging.enable();
        }
        if (
          p1 &&
          p2 &&
          (Math.abs(p1[0] - p2[0]) > 0.00005 || Math.abs(p1[1] - p2[1]) > 0.00005)
        ) {
          suppressNextClickRef.current = true;
          onFinishBoxSelectRect([p1, p2], boxAdditiveRef.current);
        }
        return;
      }
      if (!isDraggingStrokeRef.current) return;
      isDraggingStrokeRef.current = false;
      const pts = [...strokePtsRef.current];
      strokePtsRef.current = [];
      onUpdateLiveDrag([]);
      if (pts.length >= 1) {
        onFinishDragStroke(pts);
      }
    },
  });

  return null;
};

const MapFlyController: React.FC<{
  target: { center: [number, number]; zoom: number; seq: number } | null;
}> = ({ target }) => {
  const map = useMap();
  useEffect(() => {
    if (!target) return;
    map.setView(target.center, target.zoom, { animate: true });
  }, [map, target]);
  return null;
};

export const CoverageNotesTab: React.FC = () => {
  const [notebooks, setNotebooks] = useState<CoverageNotebook[]>(() =>
    loadCoverageNotebooks()
  );
  const [activeNotebookId, setActiveNotebookId] = useState<string>(
    () => loadCoverageNotebooks()[0]?.id || 'nb-default'
  );
  const activeNotebook = useMemo(
    () => notebooks.find((n) => n.id === activeNotebookId) || notebooks[0],
    [notebooks, activeNotebookId]
  );

  const [annotations, setAnnotations] = useState<CoverageAnnotation[]>(() =>
    loadNotebookAnnotations(activeNotebookId)
  );
  const [undoStack, setUndoStack] = useState<CoverageAnnotation[][]>([]);
  const [redoStack, setRedoStack] = useState<CoverageAnnotation[][]>([]);

  // Multiple Named Tag Trees (each preset bundles Road Tags, Side Line Tags & POI Tags)
  const [tagTreePresets, setTagTreePresets] = useState<CoverageTagTreePreset[]>(
    () => loadTagTreePresets()
  );
  const [activeTagTreeId, setActiveTagTreeId] = useState<string>(() => {
    const presets = loadTagTreePresets();
    const savedId = loadActiveTagTreeId(presets);
    return presets.some((p) => p.id === savedId)
      ? savedId
      : presets[0]?.id || 'tt-default';
  });

  const activeTagTreePreset = useMemo(
    () =>
      tagTreePresets.find((p) => p.id === activeTagTreeId) || tagTreePresets[0],
    [tagTreePresets, activeTagTreeId]
  );

  // Hierarchical Tag Trees: Road Tags, Side Line Tags & POI Tags
  const [tagTree, setTagTree] = useState<CoverageTagNode[]>(() => {
    const presets = loadTagTreePresets();
    const savedId = loadActiveTagTreeId(presets);
    const active = presets.find((p) => p.id === savedId) || presets[0];
    return active ? active.roadTags : loadCoverageTagTree();
  });
  const [sideLineTags, setSideLineTags] = useState<SideLineTagDefinition[]>(
    () => {
      const presets = loadTagTreePresets();
      const savedId = loadActiveTagTreeId(presets);
      const active = presets.find((p) => p.id === savedId) || presets[0];
      return active ? active.sideLineTags : loadSideLineTags();
    }
  );
  const [poiTags, setPoiTags] = useState<PoiTagDefinition[]>(() => {
    const presets = loadTagTreePresets();
    const savedId = loadActiveTagTreeId(presets);
    const active = presets.find((p) => p.id === savedId) || presets[0];
    return active ? active.poiTags : loadPoiTags();
  });
  const [activeSideLineTagId, setActiveSideLineTagId] = useState<string>('');
  const [collapsedTagIds, setCollapsedTagIds] = useState<Record<string, boolean>>(
    {}
  );

  const toggleTagCollapse = useCallback((id: string) => {
    setCollapsedTagIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const syncActivePresetData = useCallback(
    (
      nextRoadTags: CoverageTagNode[],
      nextSideTags: SideLineTagDefinition[],
      nextPoiTags: PoiTagDefinition[]
    ) => {
      setTagTreePresets((prev) => {
        const nextPresets = prev.map((p) =>
          p.id === activeTagTreeId
            ? {
                ...p,
                roadTags: nextRoadTags,
                sideLineTags: nextSideTags,
                poiTags: nextPoiTags,
              }
            : p
        );
        saveTagTreePresets(nextPresets);
        return nextPresets;
      });
    },
    [activeTagTreeId]
  );

  const handleSelectTagTreePreset = useCallback(
    (presetId: string) => {
      const target = tagTreePresets.find((p) => p.id === presetId);
      if (!target) return;
      setActiveTagTreeId(target.id);
      saveActiveTagTreeId(target.id);
      setTagTree(target.roadTags);
      setSideLineTags(target.sideLineTags);
      setPoiTags(target.poiTags);
      saveCoverageTagTree(target.roadTags);
      saveSideLineTags(target.sideLineTags);
      savePoiTags(target.poiTags);
      setSelectedFilterTagIds([]);
      setAutoSelectedFilterTagIds([]);
      setSelectedFilterPoiTagIds([]);
      setAutoSelectedFilterPoiTagIds([]);
      setSelectedFilterSideLineTagId('all');
    },
    [tagTreePresets]
  );

  const handleCreateTagTreePreset = () => {
    const name = window.prompt('New Tag Tree Name:');
    if (!name || !name.trim()) return;
    const newPreset: CoverageTagTreePreset = {
      id: `tagtree-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: name.trim(),
      roadTags: [],
      sideLineTags: [],
      poiTags: [],
    };
    const nextPresets = [...tagTreePresets, newPreset];
    setTagTreePresets(nextPresets);
    saveTagTreePresets(nextPresets);
    setActiveTagTreeId(newPreset.id);
    saveActiveTagTreeId(newPreset.id);
    setTagTree([]);
    setSideLineTags([]);
    setPoiTags([]);
    saveCoverageTagTree([]);
    saveSideLineTags([]);
    savePoiTags([]);
    setSelectedFilterTagIds([]);
    setAutoSelectedFilterTagIds([]);
    setSelectedFilterPoiTagIds([]);
    setAutoSelectedFilterPoiTagIds([]);
    setSelectedFilterSideLineTagId('all');
  };

  const handleRenameActiveTagTreePreset = () => {
    if (!activeTagTreePreset) return;
    const name = window.prompt(
      'Rename Tag Tree:',
      activeTagTreePreset.name
    );
    if (!name || !name.trim()) return;
    const nextPresets = tagTreePresets.map((p) =>
      p.id === activeTagTreePreset.id
        ? { ...p, name: name.trim() }
        : p
    );
    setTagTreePresets(nextPresets);
    saveTagTreePresets(nextPresets);
  };

  const handleDeleteActiveTagTreePreset = () => {
    if (tagTreePresets.length <= 1 || !activeTagTreePreset) return;
    if (
      !window.confirm(
        `Delete tag tree "${activeTagTreePreset.name}"?`
      )
    ) {
      return;
    }
    const nextPresets = tagTreePresets.filter(
      (p) => p.id !== activeTagTreePreset.id
    );
    const fallback = nextPresets[0];
    setTagTreePresets(nextPresets);
    saveTagTreePresets(nextPresets);
    if (fallback) {
      setActiveTagTreeId(fallback.id);
      saveActiveTagTreeId(fallback.id);
      setTagTree(fallback.roadTags);
      setSideLineTags(fallback.sideLineTags);
      setPoiTags(fallback.poiTags);
      saveCoverageTagTree(fallback.roadTags);
      saveSideLineTags(fallback.sideLineTags);
      savePoiTags(fallback.poiTags);
    }
  };

  useEffect(() => {
    if (
      sideLineTags.length > 0 &&
      !sideLineTags.some((t) => t.id === activeSideLineTagId)
    ) {
      setActiveSideLineTagId(sideLineTags[0].id);
    }
  }, [sideLineTags, activeSideLineTagId]);

  // Customizable Official SV Coverage Style + Side Line & POI Min Zoom
  const initialSvPrefs = useMemo(() => loadSvCoverageStylePrefs(), []);
  const [baseLayer, setBaseLayer] = useState<'roadmap' | 'hybrid' | 'osm'>(
    'roadmap'
  );
  const [showOfficialCoverage, setShowOfficialCoverage] = useState<boolean>(
    initialSvPrefs.visible
  );
  const [coverageOpacity, setCoverageOpacity] = useState<number>(
    initialSvPrefs.opacity
  );
  const [svLineColor, setSvLineColor] = useState<string>(initialSvPrefs.color);
  const [sideLineMinZoom, setSideLineMinZoom] = useState<number>(
    initialSvPrefs.sideLineMinZoom
  );
  const [poiMinZoom, setPoiMinZoom] = useState<number>(
    initialSvPrefs.poiMinZoom
  );
  const [roadNameMinZoom, setRoadNameMinZoom] = useState<number>(
    initialSvPrefs.roadNameMinZoom ?? 10
  );
  const [directionMinZoom, setDirectionMinZoom] = useState<number>(
    initialSvPrefs.directionMinZoom ?? 6
  );
  const [hideAllAnnotations, setHideAllAnnotations] = useState<boolean>(false);
  const [showInspectorDetails, setShowInspectorDetails] = useState<boolean>(false);

  useEffect(() => {
    saveSvCoverageStylePrefs({
      color: svLineColor,
      opacity: coverageOpacity,
      visible: showOfficialCoverage,
      sideLineMinZoom,
      poiMinZoom,
      roadNameMinZoom,
      directionMinZoom,
    });
  }, [
    svLineColor,
    coverageOpacity,
    showOfficialCoverage,
    sideLineMinZoom,
    poiMinZoom,
    roadNameMinZoom,
    directionMinZoom,
  ]);

  // Default tool is 'select' (Select / Edit), placed first and slightly highlighted
  const [activeTool, setActiveTool] = useState<CoverageToolId>('select');
  const [roadSnapSubMode, setRoadSnapSubMode] =
    useState<RoadSnapSubMode>('freedraw-snap');
  const [activeColor, setActiveColor] = useState<string>('#2563eb');
  const [activeStrokeWidth, setActiveStrokeWidth] = useState<number>(4);
  const [activeDirection, setActiveDirection] =
    useState<DrivingDirectionMode>('forward');
  const [autoDetectCarDir, setAutoDetectCarDir] = useState<boolean>(false);
  const [freehandArrowEnd, setFreehandArrowEnd] = useState<boolean>(false);

  // Map Zoom, Viewport Bounds & Live Drawing States
  const [mapZoom, setMapZoom] = useState<number>(activeNotebook.defaultZoom);
  const [currentViewportBounds, setCurrentViewportBounds] =
    useState<MapViewportBounds | null>(null);
  const [draftPoints, setDraftPoints] = useState<Array<[number, number]>>([]);
  const [liveDragPoints, setLiveDragPoints] = useState<Array<[number, number]>>(
    []
  );
  const [snapStatusMsg, setSnapStatusMsg] = useState<string | null>(null);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<
    string | null
  >(null);
  const [selectedAnnotationIds, setSelectedAnnotationIds] = useState<string[]>(
    []
  );
  const [boxSelectMode, setBoxSelectMode] = useState<boolean>(false);
  const [liveBoxSelectRect, setLiveBoxSelectRect] = useState<
    [[number, number], [number, number]] | null
  >(null);
  const [bulkTagIdToApply, setBulkTagIdToApply] = useState<string>('');

  // Split-Screen Street View Panorama States & Customizable / Auto-Expanding Panel Size
  // Default to Google Embed (`useIframeFallback = true`) as preferred by user
  const [svMeta, setSvMeta] = useState<OfficialStreetViewMetadata | null>(null);
  const [svViewHeading, setSvViewHeading] = useState<number>(0);
  const [svViewPitch, setSvViewPitch] = useState<number>(0);
  const [svLoading, setSvLoading] = useState<boolean>(false);
  const [svStatusMessage, setSvStatusMessage] = useState<string | null>(null);
  const [showStreetViewPanel, setShowStreetViewPanel] =
    useState<boolean>(false);
  const [useIframeFallback, setUseIframeFallback] = useState<boolean>(true);
  const [sidebarSize, setSidebarSize] = useState<
    'compact' | 'standard' | 'wide' | 'custom'
  >('standard');
  const [customSidebarWidthPx, setCustomSidebarWidthPx] = useState<number>(560);
  const preSvSidebarSizeRef = useRef<
    'compact' | 'standard' | 'wide' | 'custom' | null
  >(null);
  const isResizingSidebarRef = useRef<boolean>(false);

  // Meta Map Image Generator Modal State
  const [showImageGeneratorModal, setShowImageGeneratorModal] =
    useState<boolean>(false);

  // Tags & Filters Panel + Boolean Expression + Auto-Meta Filters
  const [showTagManagerPanel, setShowTagManagerPanel] =
    useState<boolean>(false);
  const [booleanQuery, setBooleanQuery] = useState<string>('');
  const [selectedFilterTagIds, setSelectedFilterTagIds] = useState<string[]>(
    []
  );
  const [autoSelectedFilterTagIds, setAutoSelectedFilterTagIds] = useState<
    string[]
  >([]);
  const [selectedFilterPoiTagIds, setSelectedFilterPoiTagIds] = useState<
    string[]
  >([]);
  const [autoSelectedFilterPoiTagIds, setAutoSelectedFilterPoiTagIds] =
    useState<string[]>([]);
  const [filterCombinationMode, setFilterCombinationMode] = useState<
    'AND' | 'OR'
  >('AND');

  // Native Multi-Select Gen / Month / Year + Auto-Metadata & Side-Line Cardinal Filters
  const [filterYears, setFilterYears] = useState<number[]>([]);
  const [filterMonths, setFilterMonths] = useState<number[]>([]);
  const [filterCameraGens, setFilterCameraGens] = useState<CameraGeneration[]>(
    []
  );
  const [filterSeason, setFilterSeason] = useState<string>('all');
  const [filterCountry, setFilterCountry] = useState<string>('all');
  const [filterRegion, setFilterRegion] = useState<string>('all');
  const [filterCarColor, setFilterCarColor] = useState<string>('all');
  const [filterAnnotationType, setFilterAnnotationType] =
    useState<string>('all');
  const [selectedFilterSideLineTagId, setSelectedFilterSideLineTagId] =
    useState<string>('all');
  const [cardinalDirectionFilter, setCardinalDirectionFilter] =
    useState<CardinalDirectionFilter>('all');

  const toggleFilterCameraGen = useCallback((gen: CameraGeneration) => {
    setFilterCameraGens((prev) =>
      prev.includes(gen) ? prev.filter((g) => g !== gen) : [...prev, gen]
    );
  }, []);

  const toggleFilterMonth = useCallback((monthNum: number) => {
    setFilterMonths((prev) =>
      prev.includes(monthNum)
        ? prev.filter((m) => m !== monthNum)
        : [...prev, monthNum].sort((a, b) => a - b)
    );
  }, []);

  const toggleFilterYear = useCallback((yearNum: number) => {
    setFilterYears((prev) =>
      prev.includes(yearNum)
        ? prev.filter((y) => y !== yearNum)
        : [...prev, yearNum].sort((a, b) => a - b)
    );
  }, []);

  const clearGenMonthYearFilters = useCallback(() => {
    setFilterCameraGens([]);
    setFilterMonths([]);
    setFilterYears([]);
  }, []);

  // Tag Creation Inputs (Road Tag Tree)
  const [newTagName, setNewTagName] = useState<string>('');
  const [newTagParentId, setNewTagParentId] = useState<string>('');
  const [newTagColor, setNewTagColor] = useState<string>('#38bdf8');

  // Side Line Tag Creation Inputs (Side Line Tag Tree)
  const [newSideLineTagName, setNewSideLineTagName] = useState<string>('');
  const [newSideLineTagParentId, setNewSideLineTagParentId] =
    useState<string>('');
  const [newSideLineTagColor, setNewSideLineTagColor] =
    useState<string>('#ef4444');

  // POI Tag Creation Inputs (POI Tag Tree)
  const [newPoiTagName, setNewPoiTagName] = useState<string>('');
  const [newPoiTagParentId, setNewPoiTagParentId] = useState<string>('');
  const [newPoiTagColor, setNewPoiTagColor] = useState<string>('#f59e0b');

  // Place Search & Fly Controller
  const [placeQuery, setPlaceQuery] = useState<string>('');
  const [flyTarget, setFlyTarget] = useState<{
    center: [number, number];
    zoom: number;
    seq: number;
  } | null>(null);

  useEffect(() => {
    const loaded = loadNotebookAnnotations(activeNotebookId);
    setAnnotations(loaded);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedAnnotationId(null);
    setDraftPoints([]);
  }, [activeNotebookId]);

  const commitAnnotations = useCallback(
    (next: CoverageAnnotation[]) => {
      setUndoStack((prev) => [...prev.slice(-35), annotations]);
      setRedoStack([]);
      setAnnotations(next);
      saveNotebookAnnotations(activeNotebookId, next);
    },
    [annotations, activeNotebookId]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, annotations]);
    setUndoStack((u) => u.slice(0, -1));
    setAnnotations(prev);
    saveNotebookAnnotations(activeNotebookId, prev);
  }, [undoStack, annotations, activeNotebookId]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, annotations]);
    setRedoStack((r) => r.slice(0, -1));
    setAnnotations(next);
    saveNotebookAnnotations(activeNotebookId, next);
  }, [redoStack, annotations, activeNotebookId]);

  const selectedAnnotation = useMemo(
    () => annotations.find((a) => a.id === selectedAnnotationId) || null,
    [annotations, selectedAnnotationId]
  );

  const effectiveSelectedIds = useMemo(() => {
    const set = new Set<string>(selectedAnnotationIds);
    if (selectedAnnotationId) set.add(selectedAnnotationId);
    return Array.from(set);
  }, [selectedAnnotationId, selectedAnnotationIds]);

  const selectedAnnotationsList = useMemo(() => {
    if (effectiveSelectedIds.length === 0) return [];
    const set = new Set(effectiveSelectedIds);
    return annotations.filter((a) => set.has(a.id));
  }, [annotations, effectiveSelectedIds]);

  const handleSelectAnnotationClick = useCallback(
    (id: string, origEvent?: MouseEvent) => {
      if (origEvent && (origEvent.shiftKey || origEvent.ctrlKey || origEvent.metaKey)) {
        setSelectedAnnotationIds((prev) => {
          const base = new Set(prev);
          if (selectedAnnotationId) base.add(selectedAnnotationId);
          if (base.has(id)) {
            base.delete(id);
          } else {
            base.add(id);
          }
          const arr = Array.from(base);
          setSelectedAnnotationId(arr.length === 1 ? arr[0] : arr[arr.length - 1] || null);
          return arr;
        });
      } else {
        setSelectedAnnotationId(id);
        setSelectedAnnotationIds([id]);
      }
    },
    [selectedAnnotationId]
  );

  const updateSelectedAnnotation = (patch: Partial<CoverageAnnotation>) => {
    if (effectiveSelectedIds.length === 0) return;
    const idSet = new Set(effectiveSelectedIds);
    const next = annotations.map((a) =>
      idSet.has(a.id)
        ? { ...a, ...patch, updatedAt: Date.now() }
        : a
    );
    commitAnnotations(next);
  };

  const deleteAnnotationById = (id: string) => {
    const next = annotations.filter((a) => a.id !== id);
    commitAnnotations(next);
    if (selectedAnnotationId === id) {
      setSelectedAnnotationId(null);
    }
    setSelectedAnnotationIds((prev) => prev.filter((item) => item !== id));
  };

  const deleteSelectedAnnotations = useCallback(() => {
    if (effectiveSelectedIds.length === 0) return;
    const idSet = new Set(effectiveSelectedIds);
    const next = annotations.filter((a) => !idSet.has(a.id));
    commitAnnotations(next);
    setSelectedAnnotationId(null);
    setSelectedAnnotationIds([]);
  }, [effectiveSelectedIds, annotations, commitAnnotations]);

  const deleteAllAutoScannerItems = useCallback(() => {
    const isAutoPin = (a: CoverageAnnotation) =>
      a.id.startsWith('pin-auto-') ||
      a.id.startsWith('pin-scan-') ||
      Boolean(a.autoCarColor);
    const autoPinCount = annotations.filter(isAutoPin).length;
    const autoRoadTagSet = new Set(
      tagTree
        .filter((t) => t.id.startsWith('tag-auto-') || t.name.startsWith('Car: ') || t.name.startsWith('AI: '))
        .map((t) => t.id)
    );
    const autoPoiTagSet = new Set(
      poiTags
        .filter((t) => t.id.startsWith('ptag-auto-') || t.name.startsWith('Car: ') || t.name.startsWith('AI: '))
        .map((t) => t.id)
    );
    const taggedRoadsCount = annotations.filter(
      (a) =>
        (a.tagIds || []).some((id) => autoRoadTagSet.has(id)) ||
        (a.poiTagIds || []).some((id) => autoPoiTagSet.has(id))
    ).length;

    if (
      autoPinCount === 0 &&
      taggedRoadsCount === 0 &&
      autoRoadTagSet.size === 0 &&
      autoPoiTagSet.size === 0
    ) {
      window.alert('No Auto-Scanner pins or auto-tags found in this notebook.');
      return;
    }

    if (
      !window.confirm(
        `Remove ${autoPinCount} Auto-Scanner pin(s), strip auto-tags from ${taggedRoadsCount} road(s)/item(s), and delete ${
          autoRoadTagSet.size + autoPoiTagSet.size
        } auto-created tag definition(s)?`
      )
    ) {
      return;
    }

    const nextAnnotations = annotations
      .filter((a) => !isAutoPin(a))
      .map((a) => {
        const nextTagIds = (a.tagIds || []).filter((id) => !autoRoadTagSet.has(id));
        const nextAutoTagIds = (a.autoSelectedTagIds || []).filter(
          (id) => !autoRoadTagSet.has(id)
        );
        const nextPoiTagIds = (a.poiTagIds || []).filter((id) => !autoPoiTagSet.has(id));
        const nextAutoPoiTagIds = (a.autoSelectedPoiTagIds || []).filter(
          (id) => !autoPoiTagSet.has(id)
        );
        return {
          ...a,
          tagIds: nextTagIds,
          autoSelectedTagIds: nextAutoTagIds,
          poiTagIds: nextPoiTagIds,
          autoSelectedPoiTagIds: nextAutoPoiTagIds,
        };
      });

    commitAnnotations(nextAnnotations);

    let nextTree = tagTree;
    let nextPoi = poiTags;
    if (autoRoadTagSet.size > 0) {
      nextTree = tagTree.filter((t) => !autoRoadTagSet.has(t.id));
      setTagTree(nextTree);
      saveCoverageTagTree(nextTree);
    }
    if (autoPoiTagSet.size > 0) {
      nextPoi = poiTags.filter((t) => !autoPoiTagSet.has(t.id));
      setPoiTags(nextPoi);
      savePoiTags(nextPoi);
    }
    if (autoRoadTagSet.size > 0 || autoPoiTagSet.size > 0) {
      syncActivePresetData(nextTree, sideLineTags, nextPoi);
    }
    setSelectedAnnotationId(null);
    setSelectedAnnotationIds([]);
  }, [annotations, tagTree, sideLineTags, poiTags, commitAnnotations]);

  const bulkApplyTagToSelected = useCallback(
    (tagId: string) => {
      if (!tagId || effectiveSelectedIds.length === 0) return;
      const idSet = new Set(effectiveSelectedIds);
      const tagDef = tagTree.find((t) => t.id === tagId);
      const next = annotations.map((a) => {
        if (!idSet.has(a.id)) return a;
        const alreadyHas = (a.tagIds || []).includes(tagId) && !(a.autoSelectedTagIds || []).includes(tagId);
        const { selectedIds, autoSelectedIds } = alreadyHas
          ? {
              selectedIds: a.tagIds || [],
              autoSelectedIds: a.autoSelectedTagIds || [],
            }
          : toggleTagWithAutoAncestors(
              tagId,
              a.tagIds || [],
              a.autoSelectedTagIds || [],
              tagTree
            );
        return {
          ...a,
          tagIds: selectedIds,
          autoSelectedTagIds: autoSelectedIds,
          color: tagDef?.color || a.color,
          updatedAt: Date.now(),
        };
      });
      commitAnnotations(next);
    },
    [effectiveSelectedIds, annotations, tagTree, commitAnnotations]
  );

  const bulkClearTagsOnSelected = useCallback(() => {
    if (effectiveSelectedIds.length === 0) return;
    const idSet = new Set(effectiveSelectedIds);
    const next = annotations.map((a) =>
      idSet.has(a.id)
        ? {
            ...a,
            tagIds: [],
            autoSelectedTagIds: [],
            poiTagIds: [],
            autoSelectedPoiTagIds: [],
            updatedAt: Date.now(),
          }
        : a
    );
    commitAnnotations(next);
  }, [effectiveSelectedIds, annotations, commitAnnotations]);

  // Close Street View and automatically restore previous panel width if it was auto-expanded
  const closeTemporaryStreetView = useCallback(() => {
    setShowStreetViewPanel(false);
    setSvMeta(null);
    setSvStatusMessage(null);
    if (preSvSidebarSizeRef.current !== null) {
      setSidebarSize(preSvSidebarSizeRef.current);
      preSvSidebarSizeRef.current = null;
    }
  }, []);

  const markedSphereForActivePano = useMemo(() => {
    if (!svMeta) return null;
    return (
      annotations.find(
        (a) => a.type === 'sphere' && a.panoId === svMeta.panoId
      ) || null
    );
  }, [annotations, svMeta]);

  const handleMarkOrUnmarkActiveSphere = () => {
    if (!svMeta) return;
    if (markedSphereForActivePano) {
      deleteAnnotationById(markedSphereForActivePano.id);
      return;
    }
    const newSphere: CoverageAnnotation = {
      id: `sph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      notebookId: activeNotebookId,
      type: 'sphere',
      position: [svMeta.lat, svMeta.lng],
      color: '#f59e0b',
      panoId: svMeta.panoId,
      carHeadingDeg: svMeta.carHeadingDeg,
      viewHeadingDeg: svViewHeading,
      viewPitchDeg: svViewPitch,
      captureDate: svMeta.captureDate,
      year: svMeta.year,
      month: svMeta.month,
      season: svMeta.season,
      cameraGen: svMeta.cameraGen,
      countryCode: svMeta.countryCode,
      regionName: svMeta.regionName,
      elevationMeters: svMeta.elevationMeters,
      label: '',
      notes: '',
      tagIds: [],
      autoSelectedTagIds: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    commitAnnotations([...annotations, newSphere]);
    setSelectedAnnotationId(newSphere.id);
  };

  const openStreetViewAt = async (lat: number, lng: number) => {
    setSvLoading(true);
    setSvStatusMessage('Locating official Google Street View coverage...');
    setShowStreetViewPanel(true);

    // Automatically expand sidebar to 'wide' when opening Street View if it wasn't already large
    if (
      sidebarSize !== 'wide' &&
      !(sidebarSize === 'custom' && customSidebarWidthPx >= 640) &&
      preSvSidebarSizeRef.current === null
    ) {
      preSvSidebarSizeRef.current = sidebarSize;
      setSidebarSize('wide');
    }

    const found = await fetchOfficialStreetViewAtLatLng(lat, lng, 5000, false, {
      progressiveFallback: true,
      allowDefaultSourceFallback: true,
    });

    setSvLoading(false);
    if (!found) {
      setSvStatusMessage(
        'No Street View coverage found within 5km of this point.'
      );
      setSvMeta(null);
      return;
    }

    setSvStatusMessage(null);
    setSvMeta(found);
    setSvViewHeading(found.carHeadingDeg);
    setSvViewPitch(0);
  };

  /**
   * Snaps a Road Stretch strictly to roads with official Google Street View coverage
   * and attaches per-segment `autoMetaSpans` (year, month, season, cameraGen, country, region).
   */
  const createSnappedRoadStretch = async (
    rawPoints: Array<[number, number]>
  ) => {
    if (rawPoints.length < 2) return;
    setSnapStatusMsg(
      'Verifying official Street View coverage & extracting metadata...'
    );
    const result = await snapPathToOfficialCoveredRoad(rawPoints, mapZoom);

    if (!result || result.points.length < 2) {
      setSnapStatusMsg(
        'Rejected: No official Street View coverage on that road section.'
      );
      window.setTimeout(() => setSnapStatusMsg(null), 3200);
      setDraftPoints([]);
      return;
    }

    const snappedPoints = result.points;
    const primary = result.primaryMeta;
    let directionToUse: DrivingDirectionMode = activeDirection;

    if (
      autoDetectCarDir &&
      primary.carHeadingDeg !== undefined &&
      snappedPoints.length >= 2
    ) {
      const startPt = snappedPoints[0];
      const endPt = snappedPoints[snappedPoints.length - 1];
      const drawnBearing = computeCompassBearing(
        startPt[0],
        startPt[1],
        endPt[0],
        endPt[1]
      );
      const angleDiff = Math.abs(
        (((primary.carHeadingDeg - drawnBearing) % 360) + 540) % 360 - 180
      );
      directionToUse = angleDiff <= 90 ? 'forward' : 'reverse';
    }

    setSnapStatusMsg(null);

    const newStretch: CoverageAnnotation = {
      id: `rs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      notebookId: activeNotebookId,
      type: 'road-stretch',
      points: snappedPoints,
      color: activeColor,
      strokeWidth: activeStrokeWidth,
      direction: directionToUse,
      label: '',
      notes: '',
      tagIds: [],
      autoSelectedTagIds: [],
      roadPois: [],
      sideLines: [],
      autoMetaSpans: result.autoMetaSpans,
      panoId: primary.panoId,
      carHeadingDeg: primary.carHeadingDeg,
      captureDate: primary.captureDate,
      year: primary.year,
      month: primary.month,
      season: primary.season,
      cameraGen: primary.cameraGen,
      countryCode: primary.countryCode,
      regionName: primary.regionName,
      elevationMeters: primary.elevationMeters,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    commitAnnotations([...annotations, newStretch]);
    setSelectedAnnotationId(newStretch.id);
    setDraftPoints([]);
  };

  const addPointOfInterestOnRoadStretch = (lat: number, lng: number) => {
    const roadStretches = annotations.filter(
      (a) => a.type === 'road-stretch' && a.points && a.points.length >= 2
    );
    if (roadStretches.length === 0) {
      setSnapStatusMsg('Mark a road stretch first before adding a Road POI.');
      window.setTimeout(() => setSnapStatusMsg(null), 2600);
      return;
    }

    let bestStretch: CoverageAnnotation | null = null;
    let bestProj: ReturnType<typeof projectPointOntoRoadStretch> | null = null;

    for (const rs of roadStretches) {
      const proj = projectPointOntoRoadStretch(lat, lng, rs.points!);
      if (!bestProj || proj.distanceDeg < bestProj.distanceDeg) {
        bestProj = proj;
        bestStretch = rs;
      }
    }

    if (!bestStretch || !bestProj) return;

    const existingPois = bestStretch.roadPois || [];
    const newPoi: RoadPointOfInterest = {
      id: `poi-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      label: `P${existingPois.length + 1}`,
      frac: Math.round(bestProj.frac * 1000) / 1000,
      position: bestProj.snappedPos,
      color: activeColor,
    };

    const nextAnnotations = annotations.map((a) =>
      a.id === bestStretch!.id
        ? {
            ...a,
            roadPois: [...existingPois, newPoi].sort((x, y) => x.frac - y.frac),
            updatedAt: Date.now(),
          }
        : a
    );
    commitAnnotations(nextAnnotations);
    setSelectedAnnotationId(bestStretch.id);
  };

  const attachSideLineFromStroke = (strokePts: Array<[number, number]>) => {
    let tagId = activeSideLineTagId;
    if (!tagId) {
      const defaultTag: SideLineTagDefinition = {
        id: `slt-${Date.now()}`,
        name: newSideLineTagName.trim() || 'Side Line 1',
        parentId: null,
        color: newSideLineTagColor,
      };
      const nextTags = [...sideLineTags, defaultTag];
      setSideLineTags(nextTags);
      saveSideLineTags(nextTags);
      syncActivePresetData(tagTree, nextTags, poiTags);
      tagId = defaultTag.id;
      setActiveSideLineTagId(tagId);
    }

    const roadStretches = annotations.filter(
      (a) => a.type === 'road-stretch' && a.points && a.points.length >= 2
    );
    if (roadStretches.length === 0) return;

    const firstPt = strokePts[0];
    const lastPt = strokePts[strokePts.length - 1];

    let bestStretch: CoverageAnnotation | null = null;
    let bestDist = Infinity;
    for (const rs of roadStretches) {
      const proj = projectPointOntoRoadStretch(
        firstPt[0],
        firstPt[1],
        rs.points!
      );
      if (proj.distanceDeg < bestDist) {
        bestDist = proj.distanceDeg;
        bestStretch = rs;
      }
    }

    if (!bestStretch || !bestStretch.points) return;

    const projStart = projectPointOntoRoadStretch(
      firstPt[0],
      firstPt[1],
      bestStretch.points
    );
    const projEnd = projectPointOntoRoadStretch(
      lastPt[0],
      lastPt[1],
      bestStretch.points
    );

    const sortedPois = [...(bestStretch.roadPois || [])].sort(
      (a, b) => a.frac - b.frac
    );

    const isSingleClick =
      strokePts.length === 1 ||
      Math.abs(projEnd.frac - projStart.frac) < 0.025;

    let startFrac = 0;
    let endFrac = 1;
    let startPoiId: string | undefined;
    let endPoiId: string | undefined;

    if (isSingleClick) {
      if (sortedPois.length > 0) {
        const clickF = projStart.frac;
        const prevPoi = [...sortedPois].reverse().find((p) => p.frac <= clickF);
        const nextPoi = sortedPois.find((p) => p.frac > clickF);
        if (prevPoi) {
          startFrac = prevPoi.frac;
          startPoiId = prevPoi.id;
        }
        if (nextPoi) {
          endFrac = nextPoi.frac;
          endPoiId = nextPoi.id;
        }
      }
    } else {
      const rawStart = Math.max(0, Math.min(projStart.frac, projEnd.frac));
      const rawEnd = Math.min(1, Math.max(projStart.frac, projEnd.frac));
      startFrac = rawStart;
      endFrac = rawEnd;

      const nearStartPoi = sortedPois.find(
        (p) => Math.abs(p.frac - rawStart) <= 0.04
      );
      if (nearStartPoi) {
        startFrac = nearStartPoi.frac;
        startPoiId = nearStartPoi.id;
      }
      const nearEndPoi = sortedPois.find(
        (p) =>
          p.id !== nearStartPoi?.id && Math.abs(p.frac - rawEnd) <= 0.04
      );
      if (nearEndPoi) {
        endFrac = nearEndPoi.frac;
        endPoiId = nearEndPoi.id;
      }
    }

    const autoSel = toggleTagWithAutoAncestors(tagId, [], [], sideLineTags);

    const newAttachment: RoadSideLineAttachment = {
      id: `sl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sideLineTagId: tagId,
      tagIds: autoSel.selectedIds,
      autoSelectedTagIds: autoSel.autoSelectedIds,
      side: projStart.side,
      startFrac: Math.round(startFrac * 1000) / 1000,
      endFrac: Math.round(endFrac * 1000) / 1000,
      startPoiId,
      endPoiId,
    };

    const nextAnnotations = annotations.map((a) =>
      a.id === bestStretch!.id
        ? {
            ...a,
            sideLines: [...(a.sideLines || []), newAttachment],
            updatedAt: Date.now(),
          }
        : a
    );
    commitAnnotations(nextAnnotations);
    setSelectedAnnotationId(bestStretch.id);
  };

  const handleFinishDragStroke = async (pts: Array<[number, number]>) => {
    if (activeTool === 'road-stretch' && roadSnapSubMode === 'freedraw-snap') {
      if (pts.length >= 2) {
        await createSnappedRoadStretch(pts);
      }
      return;
    }

    if (activeTool === 'side-line') {
      attachSideLineFromStroke(pts);
      return;
    }

    if (activeTool === 'freehand' && pts.length >= 2) {
      const newFreehand: CoverageAnnotation = {
        id: `fh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        notebookId: activeNotebookId,
        type: 'freehand',
        points: pts,
        color: activeColor,
        strokeWidth: activeStrokeWidth,
        direction: freehandArrowEnd ? 'forward' : 'none',
        label: '',
        notes: '',
        tagIds: [],
        autoSelectedTagIds: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      commitAnnotations([...annotations, newFreehand]);
      setSelectedAnnotationId(newFreehand.id);
    }
  };

  const handleMapSingleClick = async (
    lat: number,
    lng: number,
    altOrRight: boolean
  ) => {
    if (altOrRight || activeTool === 'inspect') {
      await openStreetViewAt(lat, lng);
      return;
    }

    if (svMeta && !markedSphereForActivePano) {
      closeTemporaryStreetView();
    }

    if (activeTool === 'select') {
      setSelectedAnnotationId(null);
      return;
    }

    if (activeTool === 'road-poi') {
      addPointOfInterestOnRoadStretch(lat, lng);
      return;
    }

    if (activeTool === 'road-stretch') {
      if (roadSnapSubMode === 'single-section') {
        setSnapStatusMsg(
          'Verifying official Street View coverage & snapping section...'
        );
        const section = await fetchSingleClickRoadSection(lat, lng, mapZoom);
        if (!section || section.points.length < 2) {
          setSnapStatusMsg(
            'Rejected: No official Street View coverage at that location.'
          );
          window.setTimeout(() => setSnapStatusMsg(null), 3200);
          return;
        }
        setSnapStatusMsg(null);
        const primary = section.primaryMeta;
        const newStretch: CoverageAnnotation = {
          id: `rs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          notebookId: activeNotebookId,
          type: 'road-stretch',
          points: section.points,
          color: activeColor,
          strokeWidth: activeStrokeWidth,
          direction: activeDirection,
          autoMetaSpans: section.autoMetaSpans,
          panoId: primary.panoId,
          carHeadingDeg: primary.carHeadingDeg,
          captureDate: primary.captureDate,
          year: primary.year,
          month: primary.month,
          season: primary.season,
          cameraGen: primary.cameraGen,
          countryCode: primary.countryCode,
          regionName: primary.regionName,
          elevationMeters: primary.elevationMeters,
          label: '',
          notes: '',
          tagIds: [],
          autoSelectedTagIds: [],
          roadPois: [],
          sideLines: [],
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        commitAnnotations([...annotations, newStretch]);
        setSelectedAnnotationId(newStretch.id);
        return;
      }

      if (roadSnapSubMode === 'point-to-point') {
        setDraftPoints((prev) => [...prev, [lat, lng]]);
        return;
      }
    }

    if (activeTool === 'text') {
      const newText: CoverageAnnotation = {
        id: `txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        notebookId: activeNotebookId,
        type: 'text',
        position: [lat, lng],
        color: activeColor,
        label: 'Label',
        notes: '',
        tagIds: [],
        autoSelectedTagIds: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      commitAnnotations([...annotations, newText]);
      setSelectedAnnotationId(newText.id);
      return;
    }

    if (activeTool === 'pin') {
      setSnapStatusMsg('Checking nearby Street View metadata for Pin...');
      const sv = await fetchOfficialStreetViewAtLatLng(lat, lng, 5000, false, {
        progressiveFallback: true,
        allowDefaultSourceFallback: true,
      });
      setSnapStatusMsg(null);
      const distMeters = sv
        ? Math.hypot(
            (sv.lat - lat) * 111320,
            (sv.lng - lng) * 111320 * Math.max(0.2, Math.cos((lat * Math.PI) / 180))
          )
        : Infinity;
      const pinPos: [number, number] =
        sv && distMeters <= 600 ? [sv.lat, sv.lng] : [lat, lng];
      const newPin: CoverageAnnotation = {
        id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        notebookId: activeNotebookId,
        type: 'pin',
        position: pinPos,
        color: activeColor,
        label: sv?.description || '',
        notes: '',
        tagIds: [],
        autoSelectedTagIds: [],
        poiTagIds: [],
        autoSelectedPoiTagIds: [],
        panoId: sv?.panoId,
        carHeadingDeg: sv?.carHeadingDeg,
        captureDate: sv?.captureDate,
        year: sv?.year,
        month: sv?.month,
        season: sv?.season,
        cameraGen: sv?.cameraGen,
        countryCode: sv?.countryCode,
        regionName: sv?.regionName,
        roadName: sv?.description,
        elevationMeters: sv?.elevationMeters,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      commitAnnotations([...annotations, newPin]);
      setSelectedAnnotationId(newPin.id);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (
        e.key === 'Enter' &&
        activeTool === 'road-stretch' &&
        draftPoints.length >= 2
      ) {
        e.preventDefault();
        createSnappedRoadStretch(draftPoints);
      } else if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        effectiveSelectedIds.length > 0
      ) {
        e.preventDefault();
        deleteSelectedAnnotations();
      } else if (e.key === 'Escape') {
        setDraftPoints([]);
        setSelectedAnnotationId(null);
        setSelectedAnnotationIds([]);
        setBoxSelectMode(false);
        closeTemporaryStreetView();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleUndo,
    handleRedo,
    activeTool,
    draftPoints,
    effectiveSelectedIds,
    deleteSelectedAnnotations,
    closeTemporaryStreetView,
  ]);

  const availableAutoMeta = useMemo(
    () => collectAvailableAutoMetadata(annotations),
    [annotations]
  );

  const sideLineTagById = useMemo(() => {
    const map = new Map<string, SideLineTagDefinition>();
    for (const t of sideLineTags) map.set(t.id, t);
    return map;
  }, [sideLineTags]);

  const formatSideLineHierarchicalLabel = useCallback(
    (tag: SideLineTagDefinition): string => {
      const parts = [tag.name];
      let curr = tag;
      const visited = new Set<string>([tag.id]);
      while (curr.parentId && !visited.has(curr.parentId)) {
        visited.add(curr.parentId);
        const parent = sideLineTagById.get(curr.parentId);
        if (!parent) break;
        parts.unshift(parent.name);
        curr = parent;
      }
      return parts.join(' › ');
    },
    [sideLineTagById]
  );

  const poiTagById = useMemo(() => {
    const map = new Map<string, PoiTagDefinition>();
    for (const t of poiTags) map.set(t.id, t);
    return map;
  }, [poiTags]);

  const formatPoiTagHierarchicalLabel = useCallback(
    (tag: PoiTagDefinition): string => {
      const parts = [tag.name];
      let curr = tag;
      const visited = new Set<string>([tag.id]);
      while (curr.parentId && !visited.has(curr.parentId)) {
        visited.add(curr.parentId);
        const parent = poiTagById.get(curr.parentId);
        if (!parent) break;
        parts.unshift(parent.name);
        curr = parent;
      }
      return parts.join(' › ');
    },
    [poiTagById]
  );

  // Explicit filter tags (ignoring auto-selected parent tags when checking AND combinations)
  const explicitFilterTagIds = useMemo(() => {
    const autoSet = new Set(autoSelectedFilterTagIds);
    return selectedFilterTagIds.filter((id) => !autoSet.has(id));
  }, [selectedFilterTagIds, autoSelectedFilterTagIds]);

  const explicitFilterPoiTagIds = useMemo(() => {
    const autoSet = new Set(autoSelectedFilterPoiTagIds);
    return selectedFilterPoiTagIds.filter((id) => !autoSet.has(id));
  }, [selectedFilterPoiTagIds, autoSelectedFilterPoiTagIds]);

  const structuredAutoFilters: StructuredAutoMetaFilters = useMemo(
    () => ({
      year: filterYears.length === 1 ? String(filterYears[0]) : 'all',
      month: filterMonths.length === 1 ? String(filterMonths[0]) : 'all',
      season: filterSeason,
      cameraGen: filterCameraGens.length === 1 ? filterCameraGens[0] : 'all',
      years: filterYears,
      months: filterMonths,
      cameraGens: filterCameraGens,
      country: filterCountry,
      region: filterRegion,
      carColor: filterCarColor,
      annotationType: filterAnnotationType,
      sideLineTagId: selectedFilterSideLineTagId,
      cardinalDirection: cardinalDirectionFilter,
    }),
    [
      filterYears,
      filterMonths,
      filterSeason,
      filterCameraGens,
      filterCountry,
      filterRegion,
      filterCarColor,
      filterAnnotationType,
      selectedFilterSideLineTagId,
      cardinalDirectionFilter,
    ]
  );

  const hasGenMonthYearFilter =
    filterYears.length > 0 ||
    filterMonths.length > 0 ||
    filterCameraGens.length > 0;

  const hasAnyActiveFilter =
    booleanQuery.trim().length > 0 ||
    explicitFilterTagIds.length > 0 ||
    explicitFilterPoiTagIds.length > 0 ||
    hasGenMonthYearFilter ||
    filterSeason !== 'all' ||
    filterCountry !== 'all' ||
    filterRegion !== 'all' ||
    filterCarColor !== 'all' ||
    filterAnnotationType !== 'all' ||
    selectedFilterSideLineTagId !== 'all' ||
    cardinalDirectionFilter !== 'all';

  /**
   * Evaluates all active filters (Boolean Expression, Tag Tree checkboxes with AND/OR,
   * POI Tag Tree checkboxes, Auto-Metadata filters per road sub-span, and Side-Line Cardinal filters).
   * Returns both the matching annotations AND the exact sub-polylines of road stretches
   * and side lines that match!
   */
  const filteredRenderItems = useMemo(() => {
    const hasSideLineFilter =
      selectedFilterSideLineTagId !== 'all' || cardinalDirectionFilter !== 'all';
    const allowedSideLineTagIds =
      selectedFilterSideLineTagId !== 'all'
        ? getDescendantIdsInclusive(selectedFilterSideLineTagId, sideLineTags)
        : null;

    const hasSpanLevelAutoFilter =
      filterYears.length > 0 ||
      filterMonths.length > 0 ||
      filterSeason !== 'all' ||
      filterCameraGens.length > 0 ||
      filterCountry !== 'all' ||
      filterRegion !== 'all' ||
      filterCarColor !== 'all' ||
      filterAnnotationType !== 'all';

    return annotations
      .map((ann) => {
        // 1. Check Road Tag Tree Checkbox Filter (explicit selections combined via AND or OR)
        if (explicitFilterTagIds.length > 0) {
          const annTagSet = new Set(ann.tagIds || []);
          const checkSingleTag = (filterTagId: string) => {
            const descIds = getDescendantIdsInclusive(filterTagId, tagTree);
            for (const id of descIds) {
              if (annTagSet.has(id)) return true;
            }
            return false;
          };
          const matchesTags =
            filterCombinationMode === 'AND'
              ? explicitFilterTagIds.every(checkSingleTag)
              : explicitFilterTagIds.some(checkSingleTag);
          if (!matchesTags) return null;
        }

        // 1b. Check POI Tag Tree Checkbox Filter
        if (explicitFilterPoiTagIds.length > 0) {
          const checkPoiTag = (filterPoiTagId: string) => {
            const descIds = getDescendantIdsInclusive(filterPoiTagId, poiTags);
            if ((ann.poiTagIds || []).some((id) => descIds.has(id))) {
              return true;
            }
            return (ann.roadPois || []).some((p) =>
              (p.tagIds || []).some((id) => descIds.has(id))
            );
          };
          const matchesPoiTags =
            filterCombinationMode === 'AND'
              ? explicitFilterPoiTagIds.every(checkPoiTag)
              : explicitFilterPoiTagIds.some(checkPoiTag);
          if (!matchesPoiTags) return null;
        }

        // 2. Check Sub-Span Auto-Metadata + Boolean Query
        let matchingRoadSubPolylines: Array<Array<[number, number]>> | null =
          null;

        if (
          ann.type === 'road-stretch' &&
          ann.points &&
          ann.points.length >= 2 &&
          ann.autoMetaSpans &&
          ann.autoMetaSpans.length > 0 &&
          (hasSpanLevelAutoFilter || booleanQuery.trim().length > 0)
        ) {
          const matchingSpans = ann.autoMetaSpans.filter((span) => {
            if (!doesSpanMatchAutoMetaFilters(ann, span, structuredAutoFilters)) {
              return false;
            }
            if (booleanQuery.trim().length > 0) {
              return evaluateBooleanQueryString(booleanQuery, {
                ann,
                span,
                tagTree,
                sideLineTags,
                poiTags,
              });
            }
            return true;
          });

          if (matchingSpans.length === 0) return null;

          // If only a subset of the road stretch's spans matched, extract those exact sub-polylines!
          if (matchingSpans.length < ann.autoMetaSpans.length) {
            matchingRoadSubPolylines = matchingSpans
              .map((sp) =>
                extractSubPolylineByFraction(
                  ann.points!,
                  sp.startFrac,
                  sp.endFrac
                )
              )
              .filter((pts) => pts.length >= 2);
            if (matchingRoadSubPolylines.length === 0) return null;
          }
        } else {
          // Annotation without multi-spans
          if (
            hasSpanLevelAutoFilter &&
            !doesSpanMatchAutoMetaFilters(ann, undefined, structuredAutoFilters)
          ) {
            return null;
          }
          if (
            booleanQuery.trim().length > 0 &&
            !evaluateBooleanQueryString(booleanQuery, {
              ann,
              tagTree,
              sideLineTags,
              poiTags,
            })
          ) {
            return null;
          }
        }

        // 3. Check Side-Line & Cardinal Side-of-Road Filter
        if (!hasSideLineFilter) {
          return {
            ann,
            matchingRoadSubPolylines,
            matchingSideSegments: null,
          };
        }

        if (
          ann.type !== 'road-stretch' ||
          !ann.points ||
          ann.points.length < 2 ||
          !ann.sideLines ||
          ann.sideLines.length === 0
        ) {
          return null;
        }

        const matchingSideSegments: Array<{
          id: string;
          color: string;
          label?: string;
          points: Array<[number, number]>;
        }> = [];

        ann.sideLines.forEach((sl, idx) => {
          const slTagIds =
            sl.tagIds && sl.tagIds.length > 0
              ? sl.tagIds
              : [sl.sideLineTagId];
          if (
            allowedSideLineTagIds &&
            !slTagIds.some((id) => allowedSideLineTagIds.has(id))
          ) {
            return;
          }
          const explicitLeafIds = slTagIds.filter(
            (id) => !(sl.autoSelectedTagIds || []).includes(id)
          );
          const primaryTagId = explicitLeafIds[0] || sl.sideLineTagId;
          const slDef = sideLineTagById.get(primaryTagId);
          const color = sl.customColor || slDef?.color || '#f43f5e';
          const [resolvedStart, resolvedEnd] = resolveSideLineFractions(
            sl,
            ann.roadPois
          );
          const subPts = extractSubPolylineByFraction(
            ann.points!,
            resolvedStart,
            resolvedEnd
          );
          if (subPts.length < 2) return;

          const sidesToRender: Array<'left' | 'right' | 'on-road'> =
            sl.side === 'both' ? ['left', 'right'] : [sl.side];

          for (const singleSide of sidesToRender) {
            const offsetPts = offsetPolylinePerpendicular(
              subPts,
              singleSide,
              singleSide === 'on-road' ? 0 : 7 + (idx % 4) * 4.5,
              mapZoom
            );

            if (cardinalDirectionFilter === 'all') {
              matchingSideSegments.push({
                id: `${sl.id}-${singleSide}`,
                color,
                label: sl.label,
                points: offsetPts,
              });
              continue;
            }

            let currentRun: Array<[number, number]> = [];
            for (let i = 0; i < subPts.length - 1; i++) {
              const outwardBearing = computeSideOutwardCompassBearing(
                subPts[i],
                subPts[i + 1],
                singleSide
              );
              const matchesCardinal = isAngleWithinCardinalFilter(
                outwardBearing,
                cardinalDirectionFilter
              );
              if (matchesCardinal) {
                if (currentRun.length === 0) {
                  currentRun.push(offsetPts[i]);
                }
                currentRun.push(offsetPts[i + 1]);
              } else if (currentRun.length >= 2) {
                matchingSideSegments.push({
                  id: `${sl.id}-${singleSide}-${i}`,
                  color,
                  label: sl.label,
                  points: currentRun,
                });
                currentRun = [];
              } else {
                currentRun = [];
              }
            }
            if (currentRun.length >= 2) {
              matchingSideSegments.push({
                id: `${sl.id}-${singleSide}-end`,
                color,
                label: sl.label,
                points: currentRun,
              });
            }
          }
        });

        if (matchingSideSegments.length === 0) return null;
        return {
          ann,
          matchingRoadSubPolylines,
          matchingSideSegments,
        };
      })
      .filter(
        (
          item
        ): item is {
          ann: CoverageAnnotation;
          matchingRoadSubPolylines: Array<Array<[number, number]>> | null;
          matchingSideSegments: Array<{
            id: string;
            color: string;
            label?: string;
            points: Array<[number, number]>;
          }> | null;
        } => item !== null
      );
  }, [
    annotations,
    explicitFilterTagIds,
    explicitFilterPoiTagIds,
    filterCombinationMode,
    booleanQuery,
    structuredAutoFilters,
    selectedFilterSideLineTagId,
    cardinalDirectionFilter,
    tagTree,
    sideLineTags,
    poiTags,
    sideLineTagById,
    mapZoom,
    filterYears,
    filterMonths,
    filterSeason,
    filterCameraGens,
    filterCountry,
    filterRegion,
    filterCarColor,
    filterAnnotationType,
  ]);

  const handleFinishBoxSelectRect = useCallback(
    (rect: [[number, number], [number, number]], additive: boolean) => {
      const minLat = Math.min(rect[0][0], rect[1][0]);
      const maxLat = Math.max(rect[0][0], rect[1][0]);
      const minLng = Math.min(rect[0][1], rect[1][1]);
      const maxLng = Math.max(rect[0][1], rect[1][1]);

      if (maxLat - minLat < 0.00001 && maxLng - minLng < 0.00001) return;

      const isPtInside = (pt: [number, number]) =>
        pt[0] >= minLat &&
        pt[0] <= maxLat &&
        pt[1] >= minLng &&
        pt[1] <= maxLng;

      const hitIds: string[] = [];
      for (const { ann } of filteredRenderItems) {
        if (ann.position && isPtInside(ann.position)) {
          hitIds.push(ann.id);
          continue;
        }
        if (ann.points && ann.points.some(isPtInside)) {
          hitIds.push(ann.id);
        }
      }

      setSelectedAnnotationIds((prev) => {
        const nextSet = additive ? new Set(prev) : new Set<string>();
        if (additive && selectedAnnotationId) nextSet.add(selectedAnnotationId);
        for (const id of hitIds) nextSet.add(id);
        const arr = Array.from(nextSet);
        setSelectedAnnotationId(arr.length === 1 ? arr[0] : arr[arr.length - 1] || null);
        return arr;
      });
    },
    [filteredRenderItems, selectedAnnotationId]
  );

  const selectAllFilteredAnnotations = useCallback(() => {
    const allIds = filteredRenderItems.map((item) => item.ann.id);
    setSelectedAnnotationIds(allIds);
    setSelectedAnnotationId(allIds.length === 1 ? allIds[0] : allIds[allIds.length - 1] || null);
  }, [filteredRenderItems]);

  const handleAddTagNode = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTagName.trim();
    if (!trimmed) return;
    const node: CoverageTagNode = {
      id: `tag-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: trimmed,
      parentId: newTagParentId || null,
      color: newTagColor,
    };
    const next = [...tagTree, node];
    setTagTree(next);
    saveCoverageTagTree(next);
    syncActivePresetData(next, sideLineTags, poiTags);
    setNewTagName('');
  };

  const handleUpdateTagNode = (
    tagId: string,
    patch: Partial<CoverageTagNode>
  ) => {
    const next = tagTree.map((t) => (t.id === tagId ? { ...t, ...patch } : t));
    setTagTree(next);
    saveCoverageTagTree(next);
    syncActivePresetData(next, sideLineTags, poiTags);
  };

  const handleDeleteTagNode = (tagId: string) => {
    const toRemove = getDescendantIdsInclusive(tagId, tagTree);
    const next = tagTree.filter((t) => !toRemove.has(t.id));
    setTagTree(next);
    saveCoverageTagTree(next);
    syncActivePresetData(next, sideLineTags, poiTags);
    setSelectedFilterTagIds((prev) => prev.filter((id) => !toRemove.has(id)));
  };

  const handleAddSideLineTag = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSideLineTagName.trim();
    if (!trimmed) return;
    const def: SideLineTagDefinition = {
      id: `slt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: trimmed,
      parentId: newSideLineTagParentId || null,
      color: newSideLineTagColor,
    };
    const next = [...sideLineTags, def];
    setSideLineTags(next);
    saveSideLineTags(next);
    syncActivePresetData(tagTree, next, poiTags);
    setActiveSideLineTagId(def.id);
    setNewSideLineTagName('');
  };

  const handleUpdateSideLineTag = (
    id: string,
    patch: Partial<SideLineTagDefinition>
  ) => {
    const next = sideLineTags.map((t) =>
      t.id === id ? { ...t, ...patch } : t
    );
    setSideLineTags(next);
    saveSideLineTags(next);
    syncActivePresetData(tagTree, next, poiTags);
  };

  const handleDeleteSideLineTag = (id: string) => {
    const toRemove = getDescendantIdsInclusive(id, sideLineTags);
    const next = sideLineTags.filter((t) => !toRemove.has(t.id));
    setSideLineTags(next);
    saveSideLineTags(next);
    syncActivePresetData(tagTree, next, poiTags);
    if (toRemove.has(selectedFilterSideLineTagId)) {
      setSelectedFilterSideLineTagId('all');
    }
  };

  const handleAddPoiTag = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPoiTagName.trim();
    if (!trimmed) return;
    const def: PoiTagDefinition = {
      id: `ptag-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: trimmed,
      parentId: newPoiTagParentId || null,
      color: newPoiTagColor,
    };
    const next = [...poiTags, def];
    setPoiTags(next);
    savePoiTags(next);
    syncActivePresetData(tagTree, sideLineTags, next);
    setNewPoiTagName('');
  };

  const handleUpdatePoiTag = (
    id: string,
    patch: Partial<PoiTagDefinition>
  ) => {
    const next = poiTags.map((t) => (t.id === id ? { ...t, ...patch } : t));
    setPoiTags(next);
    savePoiTags(next);
    syncActivePresetData(tagTree, sideLineTags, next);
  };

  const handleDeletePoiTag = (id: string) => {
    const toRemove = getDescendantIdsInclusive(id, poiTags);
    const next = poiTags.filter((t) => !toRemove.has(t.id));
    setPoiTags(next);
    savePoiTags(next);
    syncActivePresetData(tagTree, sideLineTags, next);
    setSelectedFilterPoiTagIds((prev) =>
      prev.filter((tid) => !toRemove.has(tid))
    );
  };

  const insertTokenIntoBooleanQuery = (token: string) => {
    setBooleanQuery((prev) => {
      const trimmed = prev.trimEnd();
      if (!trimmed) return token;
      if (trimmed.endsWith('(')) return `${trimmed}${token}`;
      return `${trimmed} ${token}`;
    });
  };

  const handlePlaceSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = placeQuery.trim();
    if (!q) return;
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
          q
        )}`
      );
      if (!res.ok) return;
      const items = await res.json();
      if (Array.isArray(items) && items.length > 0) {
        const lat = Number(items[0].lat);
        const lon = Number(items[0].lon);
        if (Number.isFinite(lat) && Number.isFinite(lon)) {
          setFlyTarget({ center: [lat, lon], zoom: 11, seq: Date.now() });
        }
      }
    } catch {
      // ignore
    }
  };

  const handleCreateNotebook = () => {
    const name = window.prompt('Notebook Name:');
    if (!name || !name.trim()) return;
    const nb: CoverageNotebook = {
      id: `nb-${Date.now()}`,
      name: name.trim(),
      countryOrRegion: name.trim(),
      defaultCenter: [20, 0],
      defaultZoom: 3,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const next = [...notebooks, nb];
    setNotebooks(next);
    saveCoverageNotebooks(next);
    setActiveNotebookId(nb.id);
  };

  const handleExportJson = () => {
    const json = exportNotebookJson(
      activeNotebook,
      annotations,
      tagTree,
      sideLineTags,
      poiTags
    );
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeNotebook.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')}-coverage.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as CoverageExportBundle;
        if (Array.isArray(parsed.annotations)) {
          commitAnnotations(parsed.annotations);
        }
        const nextRoad = Array.isArray(parsed.tagTree)
          ? parsed.tagTree
          : tagTree;
        const nextSide = Array.isArray(parsed.sideLineTags)
          ? parsed.sideLineTags
          : sideLineTags;
        const nextPoi = Array.isArray(parsed.poiTags)
          ? parsed.poiTags
          : poiTags;
        if (Array.isArray(parsed.tagTree)) {
          setTagTree(nextRoad);
          saveCoverageTagTree(nextRoad);
        }
        if (Array.isArray(parsed.sideLineTags)) {
          setSideLineTags(nextSide);
          saveSideLineTags(nextSide);
        }
        if (Array.isArray(parsed.poiTags)) {
          setPoiTags(nextPoi);
          savePoiTags(nextPoi);
        }
        syncActivePresetData(nextRoad, nextSide, nextPoi);
      } catch {
        window.alert('Invalid Coverage Notes JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const [svR, svG, svB] = useMemo(
    () => hexToRgbNormalized(svLineColor),
    [svLineColor]
  );

  // Recursive Road Tag Tree Renderer with Auto-Selected Ancestor Propagation + Collapsible Parent Toggle + Inline Re-color & Rename
  const renderTagTreeNodes = (
    parentId: string | null,
    depth: number,
    mode: 'filter' | 'assign'
  ): React.ReactNode => {
    const children = tagTree.filter((t) => (t.parentId || null) === parentId);
    if (children.length === 0) return null;

    return children.map((node) => {
      const hasChildren = tagTree.some((t) => t.parentId === node.id);
      const isCollapsed = Boolean(collapsedTagIds[node.id]);
      const currentSelected =
        mode === 'filter'
          ? selectedFilterTagIds
          : selectedAnnotation?.tagIds || [];
      const currentAuto =
        mode === 'filter'
          ? autoSelectedFilterTagIds
          : selectedAnnotation?.autoSelectedTagIds || [];

      const isChecked = currentSelected.includes(node.id);
      const isAutoAncestor = currentAuto.includes(node.id);

      return (
        <div
          key={node.id}
          style={{ paddingLeft: depth * 12 }}
          className="space-y-0.5"
        >
          <div className="flex items-center justify-between gap-1.5 py-0.5 px-1.5 rounded hover:bg-slate-800/70">
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              {hasChildren ? (
                <button
                  type="button"
                  onClick={() => toggleTagCollapse(node.id)}
                  title={isCollapsed ? 'Expand subtags' : 'Collapse subtags'}
                  className="w-3.5 h-3.5 flex items-center justify-center rounded text-[9px] text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
                >
                  {isCollapsed ? '▶' : '▼'}
                </button>
              ) : (
                <span className="w-3.5 shrink-0" />
              )}
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => {
                  const res = toggleTagWithAutoAncestors(
                    node.id,
                    currentSelected,
                    currentAuto,
                    tagTree
                  );
                  if (mode === 'filter') {
                    setSelectedFilterTagIds(res.selectedIds);
                    setAutoSelectedFilterTagIds(res.autoSelectedIds);
                  } else if (selectedAnnotation) {
                    updateSelectedAnnotation({
                      tagIds: res.selectedIds,
                      autoSelectedTagIds: res.autoSelectedIds,
                    });
                  }
                }}
                className="accent-indigo-500 cursor-pointer"
              />
              {mode === 'filter' ? (
                <input
                  type="color"
                  value={node.color}
                  onChange={(e) =>
                    handleUpdateTagNode(node.id, { color: e.target.value })
                  }
                  title="Change tag color"
                  className="w-3.5 h-3.5 rounded bg-transparent border-0 cursor-pointer shrink-0"
                />
              ) : (
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: node.color }}
                />
              )}
              {mode === 'filter' ? (
                <input
                  type="text"
                  value={node.name}
                  onChange={(e) =>
                    handleUpdateTagNode(node.id, { name: e.target.value })
                  }
                  className={`bg-transparent text-[11px] outline-none border-b border-transparent focus:border-slate-600 flex-1 min-w-0 ${
                    isAutoAncestor ? 'text-slate-400 italic' : 'text-slate-100'
                  }`}
                />
              ) : (
                <span
                  className={`truncate text-[11px] ${
                    isAutoAncestor ? 'text-slate-400 italic' : 'text-slate-100'
                  }`}
                >
                  {node.name}
                </span>
              )}
              {isAutoAncestor && (
                <span className="text-[9px] px-1 rounded bg-slate-800 text-slate-400">
                  auto
                </span>
              )}
            </div>
            {mode === 'filter' && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  title="Insert into Boolean Query"
                  onClick={() =>
                    insertTokenIntoBooleanQuery(
                      node.name.includes(' ') ? `"${node.name}"` : node.name
                    )
                  }
                  className="px-1 text-[9px] rounded bg-slate-800 hover:bg-emerald-600 text-slate-300 hover:text-white cursor-pointer"
                >
                  +Expr
                </button>
                <button
                  type="button"
                  title={`Add subtag under "${node.name}"`}
                  onClick={() => setNewTagParentId(node.id)}
                  className="px-1 text-[10px] rounded bg-slate-800 hover:bg-indigo-600 text-slate-300 hover:text-white cursor-pointer"
                >
                  +Sub
                </button>
                <button
                  type="button"
                  title="Delete tag"
                  onClick={() => handleDeleteTagNode(node.id)}
                  className="text-slate-500 hover:text-rose-400 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
          {!isCollapsed && renderTagTreeNodes(node.id, depth + 1, mode)}
        </div>
      );
    });
  };

  // Recursive Side Line Tag Tree Renderer with Auto-Selected Ancestor Propagation + Collapsible Parent Toggle
  const renderSideLineTagTreeNodes = (
    parentId: string | null,
    depth: number,
    mode: 'filter' | 'assign-sideline' = 'filter',
    targetSideLine?: RoadSideLineAttachment
  ): React.ReactNode => {
    const children = sideLineTags.filter(
      (t) => (t.parentId || null) === parentId
    );
    if (children.length === 0) return null;

    return children.map((node) => {
      const hasChildren = sideLineTags.some((t) => t.parentId === node.id);
      const isCollapsed = Boolean(collapsedTagIds[node.id]);

      const currentSelected =
        mode === 'assign-sideline' && targetSideLine
          ? targetSideLine.tagIds && targetSideLine.tagIds.length > 0
            ? targetSideLine.tagIds
            : targetSideLine.sideLineTagId
            ? [targetSideLine.sideLineTagId]
            : []
          : selectedFilterSideLineTagId === node.id
          ? [node.id]
          : [];
      const currentAuto =
        mode === 'assign-sideline' && targetSideLine
          ? targetSideLine.autoSelectedTagIds || []
          : [];

      const isChecked =
        mode === 'assign-sideline'
          ? currentSelected.includes(node.id)
          : selectedFilterSideLineTagId === node.id;
      const isAutoAncestor = currentAuto.includes(node.id);

      return (
        <div
          key={node.id}
          style={{ paddingLeft: depth * 12 }}
          className="space-y-0.5"
        >
          <div className="flex items-center justify-between gap-1.5 py-0.5 px-1.5 rounded hover:bg-slate-800/70 text-[11px]">
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              {hasChildren ? (
                <button
                  type="button"
                  onClick={() => toggleTagCollapse(node.id)}
                  title={isCollapsed ? 'Expand subtags' : 'Collapse subtags'}
                  className="w-3.5 h-3.5 flex items-center justify-center rounded text-[9px] text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
                >
                  {isCollapsed ? '▶' : '▼'}
                </button>
              ) : (
                <span className="w-3.5 shrink-0" />
              )}
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => {
                  if (mode === 'filter') {
                    setSelectedFilterSideLineTagId((prev) =>
                      prev === node.id ? 'all' : node.id
                    );
                  } else if (
                    mode === 'assign-sideline' &&
                    targetSideLine &&
                    selectedAnnotation
                  ) {
                    const res = toggleTagWithAutoAncestors(
                      node.id,
                      currentSelected,
                      currentAuto,
                      sideLineTags
                    );
                    const explicitLeafIds = res.selectedIds.filter(
                      (id) => !res.autoSelectedIds.includes(id)
                    );
                    const primaryId =
                      explicitLeafIds[0] ||
                      res.selectedIds[0] ||
                      targetSideLine.sideLineTagId;
                    const nextSideLines = (
                      selectedAnnotation.sideLines || []
                    ).map((item) =>
                      item.id === targetSideLine.id
                        ? {
                            ...item,
                            sideLineTagId: primaryId,
                            tagIds: res.selectedIds,
                            autoSelectedTagIds: res.autoSelectedIds,
                          }
                        : item
                    );
                    updateSelectedAnnotation({ sideLines: nextSideLines });
                  }
                }}
                title={
                  mode === 'filter'
                    ? 'Filter map by this side line tag'
                    : 'Assign side line tag'
                }
                className="accent-emerald-500 cursor-pointer"
              />
              {mode === 'filter' ? (
                <input
                  type="color"
                  value={node.color}
                  onChange={(e) =>
                    handleUpdateSideLineTag(node.id, { color: e.target.value })
                  }
                  title="Change side line tag color"
                  className="w-3.5 h-3.5 rounded bg-transparent border-0 cursor-pointer shrink-0"
                />
              ) : (
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: node.color }}
                />
              )}
              {mode === 'filter' ? (
                <input
                  type="text"
                  value={node.name}
                  onChange={(e) =>
                    handleUpdateSideLineTag(node.id, { name: e.target.value })
                  }
                  className={`bg-transparent text-[11px] outline-none border-b border-transparent focus:border-slate-600 flex-1 min-w-0 ${
                    isChecked ? 'text-emerald-300 font-bold' : 'text-slate-200'
                  }`}
                />
              ) : (
                <span
                  className={`truncate ${
                    isAutoAncestor ? 'text-slate-400 italic' : 'text-slate-100'
                  }`}
                >
                  {node.name}
                </span>
              )}
              {isAutoAncestor && (
                <span className="text-[9px] px-1 rounded bg-slate-800 text-slate-400">
                  auto
                </span>
              )}
            </div>
            {mode === 'filter' && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  title="Insert into Boolean Query"
                  onClick={() =>
                    insertTokenIntoBooleanQuery(
                      `sideline:${
                        node.name.includes(' ') ? `"${node.name}"` : node.name
                      }`
                    )
                  }
                  className="px-1 text-[9px] rounded bg-slate-800 hover:bg-emerald-600 text-slate-300 hover:text-white cursor-pointer"
                >
                  +Expr
                </button>
                <button
                  type="button"
                  title={`Add subtag under "${node.name}"`}
                  onClick={() => setNewSideLineTagParentId(node.id)}
                  className="px-1 text-[10px] rounded bg-slate-800 hover:bg-indigo-600 text-slate-300 hover:text-white cursor-pointer"
                >
                  +Sub
                </button>
                <button
                  type="button"
                  title="Delete side line tag"
                  onClick={() => handleDeleteSideLineTag(node.id)}
                  className="text-slate-500 hover:text-rose-400 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
          {!isCollapsed &&
            renderSideLineTagTreeNodes(
              node.id,
              depth + 1,
              mode,
              targetSideLine
            )}
        </div>
      );
    });
  };

  // Recursive POI Tag Tree Renderer (with Auto-Selected Ancestor Propagation + Collapsible Parent Toggle)
  const renderPoiTagTreeNodes = (
    parentId: string | null,
    depth: number,
    mode: 'filter' | 'assign-poi' | 'assign-pin',
    targetPoi?: RoadPointOfInterest
  ): React.ReactNode => {
    const children = poiTags.filter((t) => (t.parentId || null) === parentId);
    if (children.length === 0) return null;

    return children.map((node) => {
      const hasChildren = poiTags.some((t) => t.parentId === node.id);
      const isCollapsed = Boolean(collapsedTagIds[node.id]);
      const currentSelected =
        mode === 'filter'
          ? selectedFilterPoiTagIds
          : mode === 'assign-poi'
          ? targetPoi?.tagIds || []
          : selectedAnnotation?.poiTagIds || [];
      const currentAuto =
        mode === 'filter'
          ? autoSelectedFilterPoiTagIds
          : mode === 'assign-poi'
          ? targetPoi?.autoSelectedTagIds || []
          : selectedAnnotation?.autoSelectedPoiTagIds || [];

      const isChecked = currentSelected.includes(node.id);
      const isAutoAncestor = currentAuto.includes(node.id);

      return (
        <div
          key={node.id}
          style={{ paddingLeft: depth * 12 }}
          className="space-y-0.5"
        >
          <div className="flex items-center justify-between gap-1.5 py-0.5 px-1.5 rounded hover:bg-slate-800/70 text-[11px]">
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              {hasChildren ? (
                <button
                  type="button"
                  onClick={() => toggleTagCollapse(node.id)}
                  title={isCollapsed ? 'Expand subtags' : 'Collapse subtags'}
                  className="w-3.5 h-3.5 flex items-center justify-center rounded text-[9px] text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
                >
                  {isCollapsed ? '▶' : '▼'}
                </button>
              ) : (
                <span className="w-3.5 shrink-0" />
              )}
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => {
                  const res = toggleTagWithAutoAncestors(
                    node.id,
                    currentSelected,
                    currentAuto,
                    poiTags
                  );
                  if (mode === 'filter') {
                    setSelectedFilterPoiTagIds(res.selectedIds);
                    setAutoSelectedFilterPoiTagIds(res.autoSelectedIds);
                  } else if (
                    mode === 'assign-poi' &&
                    targetPoi &&
                    selectedAnnotation
                  ) {
                    const nextPois = (selectedAnnotation.roadPois || []).map(
                      (p) =>
                        p.id === targetPoi.id
                          ? {
                              ...p,
                              tagIds: res.selectedIds,
                              autoSelectedTagIds: res.autoSelectedIds,
                            }
                          : p
                    );
                    updateSelectedAnnotation({ roadPois: nextPois });
                  } else if (mode === 'assign-pin' && selectedAnnotation) {
                    updateSelectedAnnotation({
                      poiTagIds: res.selectedIds,
                      autoSelectedPoiTagIds: res.autoSelectedIds,
                    });
                  }
                }}
                className="accent-amber-500 cursor-pointer"
              />
              {mode === 'filter' ? (
                <input
                  type="color"
                  value={node.color}
                  onChange={(e) =>
                    handleUpdatePoiTag(node.id, { color: e.target.value })
                  }
                  className="w-3.5 h-3.5 rounded bg-transparent border-0 cursor-pointer shrink-0"
                />
              ) : (
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: node.color }}
                />
              )}
              {mode === 'filter' ? (
                <input
                  type="text"
                  value={node.name}
                  onChange={(e) =>
                    handleUpdatePoiTag(node.id, { name: e.target.value })
                  }
                  className={`bg-transparent text-[11px] outline-none border-b border-transparent focus:border-slate-600 flex-1 min-w-0 ${
                    isAutoAncestor ? 'text-slate-400 italic' : 'text-slate-100'
                  }`}
                />
              ) : (
                <span
                  className={`truncate ${
                    isAutoAncestor ? 'text-slate-400 italic' : 'text-slate-100'
                  }`}
                >
                  {node.name}
                </span>
              )}
              {isAutoAncestor && (
                <span className="text-[9px] px-1 rounded bg-slate-800 text-slate-400">
                  auto
                </span>
              )}
            </div>
            {mode === 'filter' && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  title="Insert into Boolean Query"
                  onClick={() =>
                    insertTokenIntoBooleanQuery(
                      `poi:${
                        node.name.includes(' ') ? `"${node.name}"` : node.name
                      }`
                    )
                  }
                  className="px-1 text-[9px] rounded bg-slate-800 hover:bg-emerald-600 text-slate-300 hover:text-white cursor-pointer"
                >
                  +Expr
                </button>
                <button
                  type="button"
                  title={`Add subtag under "${node.name}"`}
                  onClick={() => setNewPoiTagParentId(node.id)}
                  className="px-1 text-[10px] rounded bg-slate-800 hover:bg-indigo-600 text-slate-300 hover:text-white cursor-pointer"
                >
                  +Sub
                </button>
                <button
                  type="button"
                  title="Delete POI tag"
                  onClick={() => handleDeletePoiTag(node.id)}
                  className="text-slate-500 hover:text-rose-400 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
          {!isCollapsed &&
            renderPoiTagTreeNodes(node.id, depth + 1, mode, targetPoi)}
        </div>
      );
    });
  };

  const showRightSidebar =
    showTagManagerPanel ||
    showStreetViewPanel ||
    Boolean(selectedAnnotation) ||
    effectiveSelectedIds.length > 0;

  const sidebarWidthClass =
    sidebarSize === 'compact'
      ? 'w-full lg:w-[360px]'
      : sidebarSize === 'wide'
      ? 'w-full lg:w-[56vw] xl:w-[60vw]'
      : sidebarSize === 'custom'
      ? 'w-full'
      : 'w-full lg:w-[460px] xl:w-[520px]';

  // Side lines, POIs, road names & driving directions zoom gating
  const shouldRenderSideLines =
    mapZoom >= sideLineMinZoom ||
    selectedFilterSideLineTagId !== 'all' ||
    cardinalDirectionFilter !== 'all';

  const shouldRenderPois =
    mapZoom >= poiMinZoom || explicitFilterPoiTagIds.length > 0;

  // Directions have a significantly more generous zoom threshold (default 6) as they are small and useful
  const shouldRenderDirections = mapZoom >= directionMinZoom;

  // Road names show only when sufficiently zoomed in (default 10)
  const shouldRenderRoadNames = mapZoom >= roadNameMinZoom;

  return (
    <div className="h-[calc(100dvh-3.5rem)] flex flex-col bg-slate-950 text-slate-100 select-none overflow-hidden">
      {/* Hidden SVG Filter that recolors the official Google Street View coverage tiles */}
      <svg className="w-0 h-0 absolute pointer-events-none" aria-hidden="true">
        <defs>
          <filter id="sv-custom-line-color" colorInterpolationFilters="sRGB">
            <feColorMatrix
              type="matrix"
              values={`0 0 0 0 ${svR}  0 0 0 0 ${svG}  0 0 0 0 ${svB}  0 0 0 1 0`}
            />
          </filter>
        </defs>
      </svg>
      <style>{`
        .sv-coverage-custom-tiles img.leaflet-tile {
          filter: url(#sv-custom-line-color);
        }
        .coverage-clean-text-icon {
          background: transparent !important;
          border: none !important;
        }
      `}</style>

      {/* Top Control & Tool Bar */}
      <div className="border-b border-slate-800 bg-slate-900/95 px-3 py-2 flex flex-wrap items-center justify-between gap-2 z-30">
        {/* Left: Notebook Selector & Search */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1">
            <Compass className="w-3.5 h-3.5 text-indigo-400" />
            <select
              value={activeNotebookId}
              onChange={(e) => {
                const nextId = e.target.value;
                setActiveNotebookId(nextId);
                const nb = notebooks.find((n) => n.id === nextId);
                if (nb) {
                  setFlyTarget({
                    center: nb.defaultCenter,
                    zoom: nb.defaultZoom,
                    seq: Date.now(),
                  });
                }
              }}
              className="bg-transparent text-xs font-bold text-white outline-none cursor-pointer"
            >
              {notebooks.map((nb) => (
                <option key={nb.id} value={nb.id} className="bg-slate-900">
                  {nb.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleCreateNotebook}
              title="New Notebook"
              className="ml-1 p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* High-Level Active Tag Tree Selector */}
          <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1">
            <GitBranch className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-[10px] text-slate-400 font-bold">Tag Tree:</span>
            <select
              value={activeTagTreeId}
              onChange={(e) => handleSelectTagTreePreset(e.target.value)}
              className="bg-transparent text-xs font-bold text-emerald-300 outline-none cursor-pointer"
              title="Select Active Tag Tree (used across Road Tagging, Side Lines, POIs, Filters & Image Generator)"
            >
              {tagTreePresets.map((preset) => (
                <option
                  key={preset.id}
                  value={preset.id}
                  className="bg-slate-900 text-white"
                >
                  {preset.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleCreateTagTreePreset}
              title="Create a new separate Tag Tree"
              className="px-1.5 py-0.5 rounded bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300 text-[10px] font-bold cursor-pointer"
            >
              +Tree
            </button>
            <button
              type="button"
              onClick={handleRenameActiveTagTreePreset}
              title="Rename active Tag Tree"
              className="px-1 py-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white text-[10px] cursor-pointer"
            >
              Rename
            </button>
            {tagTreePresets.length > 1 && (
              <button
                type="button"
                onClick={handleDeleteActiveTagTreePreset}
                title="Delete active Tag Tree"
                className="p-0.5 rounded hover:bg-slate-800 text-slate-500 hover:text-rose-400 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>

          <form onSubmit={handlePlaceSearch} className="relative">
            <Search className="w-3 h-3 text-slate-500 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={placeQuery}
              onChange={(e) => setPlaceQuery(e.target.value)}
              placeholder="Search place..."
              className="w-36 sm:w-44 pl-6 pr-2 py-1 rounded bg-slate-950 border border-slate-800 text-xs text-white outline-none focus:border-indigo-500"
            />
          </form>
        </div>

        {/* Center/Right: Map Layer, Customizable SV Coverage Color & Opacity, Tags & Filters */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded bg-slate-950 p-0.5 border border-slate-800 text-[11px]">
            {(
              [
                { id: 'roadmap', label: 'Google Map' },
                { id: 'hybrid', label: 'Satellite' },
                { id: 'osm', label: 'OSM' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setBaseLayer(m.id)}
                className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                  baseLayer === m.id
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Customizable SV Coverage Line Color & Opacity */}
          <div className="flex items-center gap-1.5 bg-slate-950 px-2 py-1 rounded border border-slate-800">
            <button
              type="button"
              onClick={() => setShowOfficialCoverage((v) => !v)}
              className={`inline-flex items-center gap-1 font-bold text-[11px] cursor-pointer ${
                showOfficialCoverage ? 'text-white' : 'text-slate-500'
              }`}
              title="Toggle Official Google Street View Coverage Overlay"
            >
              <Layers
                className="w-3.5 h-3.5"
                style={{ color: showOfficialCoverage ? svLineColor : undefined }}
              />
              <span>SV Lines</span>
            </button>
            {showOfficialCoverage && (
              <>
                <input
                  type="color"
                  value={svLineColor}
                  onChange={(e) => setSvLineColor(e.target.value)}
                  title="Customize Street View Coverage Line Color"
                  className="w-4 h-4 rounded border-0 bg-transparent cursor-pointer"
                />
                <input
                  type="range"
                  min={0.08}
                  max={1}
                  step={0.04}
                  value={coverageOpacity}
                  onChange={(e) => setCoverageOpacity(Number(e.target.value))}
                  title={`Coverage Line Opacity: ${Math.round(coverageOpacity * 100)}%`}
                  className="w-14 accent-indigo-500 cursor-pointer"
                />
                <span className="text-[10px] text-slate-400 w-7 text-right">
                  {Math.round(coverageOpacity * 100)}%
                </span>
              </>
            )}
          </div>

          {/* Tags & Filters Sidebar Toggle */}
          <button
            type="button"
            onClick={() => setShowTagManagerPanel((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-bold cursor-pointer ${
              showTagManagerPanel || hasAnyActiveFilter
                ? 'bg-indigo-600 border-indigo-400 text-white'
                : 'bg-slate-950 border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Tags & Filters</span>
            {hasAnyActiveFilter && (
              <span className="px-1 rounded bg-amber-400 text-slate-950 text-[10px]">
                Active
              </span>
            )}
          </button>

          {/* Meta Map / Infographic Image Generator Button */}
          <button
            type="button"
            onClick={() => setShowImageGeneratorModal(true)}
            title="Generate clean shareable Meta Maps & Infographics for Countries, Subdivisions, or Custom Regions"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-emerald-500/50 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-[11px] font-bold cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Generate Map Image</span>
          </button>

          <button
            type="button"
            onClick={() => setHideAllAnnotations((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-bold cursor-pointer ${
              hideAllAnnotations
                ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                : 'bg-slate-950 border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            {hideAllAnnotations ? (
              <>
                <EyeOff className="w-3.5 h-3.5" />
                <span>Notes Hidden</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" />
                <span>Hide Notes</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            title="Export Notebook, Tag Tree & Side Line Tags JSON"
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-950 border border-slate-800 text-slate-300 hover:text-white text-[11px] font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Export</span>
          </button>
          <label
            title="Import Notebook JSON"
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-950 border border-slate-800 text-slate-300 hover:text-white text-[11px] font-bold cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Import</span>
            <input
              type="file"
              accept=".json"
              onChange={handleImportJson}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* Second Row: Annotation Tools (Select / Edit First and Highlighted) & Active Tool Options */}
      <div className="border-b border-slate-800 bg-slate-900/75 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-1 flex-wrap">
          {(
            [
              {
                id: 'select',
                label: 'Select / Edit',
                icon: MousePointer,
                primary: true,
                tip: 'Primary Tool: Select and edit any road stretch, POI, side line, sphere, text, or pin',
              },
              {
                id: 'inspect',
                label: 'Street View',
                icon: Navigation,
                primary: false,
                tip: 'Click any covered road to open 360° Street View (Alt+Click works in any tool)',
              },
              {
                id: 'road-stretch',
                label: 'Road Stretch',
                icon: GitCommitHorizontal,
                primary: false,
                tip: 'Snap road stretches strictly to roads with official Street View coverage',
              },
              {
                id: 'road-poi',
                label: 'Road POI',
                icon: Crosshair,
                primary: false,
                tip: 'Click along any marked road stretch to add a Point of Interest (usable as a Side Line boundary)',
              },
              {
                id: 'side-line',
                label: 'Road Side Line',
                icon: GitBranch,
                primary: false,
                tip: 'Click or drag along either side of a marked road stretch to attach a side line',
              },
              {
                id: 'freehand',
                label: 'Freehand Pen',
                icon: Pencil,
                primary: false,
                tip: 'Draw freehand lines on the map',
              },
              {
                id: 'text',
                label: 'Text Label',
                icon: Type,
                primary: false,
                tip: 'Place clean text on the map',
              },
              {
                id: 'pin',
                label: 'Pin',
                icon: MapPin,
                primary: false,
                tip: 'Drop a pin with optional sketch canvas',
              },
              {
                id: 'eraser',
                label: 'Eraser',
                icon: Eraser,
                primary: false,
                tip: 'Click any road stretch, POI, side line, marked sphere, text, or pin to delete it',
              },
            ] as const
          ).map((tool) => {
            const Icon = tool.icon;
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                title={tool.tip}
                onClick={() => {
                  setActiveTool(tool.id);
                  setDraftPoints([]);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  active
                    ? tool.primary
                      ? 'bg-amber-500 text-slate-950 shadow-md ring-2 ring-amber-300/60'
                      : 'bg-indigo-600 text-white shadow'
                    : tool.primary
                    ? 'bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 border border-amber-500/40'
                    : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tool.label}</span>
              </button>
            );
          })}
        </div>

        {/* Sub-options for the active tool */}
        <div className="flex items-center gap-2 flex-wrap">
          {activeTool === 'select' && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setBoxSelectMode((v) => !v)}
                title="Drag a selection rectangle on the map (or hold Shift + Drag anytime in Select mode)"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-bold cursor-pointer ${
                  boxSelectMode
                    ? 'bg-sky-500/20 border-sky-400 text-sky-300 shadow'
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                <Maximize2 className="w-3 h-3" />
                <span>Box Select: {boxSelectMode ? 'ON (Drag)' : 'Off'}</span>
              </button>

              <button
                type="button"
                onClick={selectAllFilteredAnnotations}
                disabled={filteredRenderItems.length === 0}
                title="Select all currently visible / filtered annotations on the map"
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-950 border border-slate-800 text-slate-300 hover:text-white disabled:opacity-40 text-[11px] font-bold cursor-pointer"
              >
                <Check className="w-3 h-3 text-emerald-400" />
                <span>Select All Shown ({filteredRenderItems.length})</span>
              </button>

              <button
                type="button"
                onClick={deleteAllAutoScannerItems}
                title="Remove all Auto-Scanner pins and strip auto-created car/AI tags from roads"
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-500/15 border border-amber-500/40 text-amber-300 hover:bg-amber-500/25 text-[11px] font-bold cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>Strip Auto-Tags / Pins</span>
              </button>

              {effectiveSelectedIds.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={deleteSelectedAnnotations}
                    title="Delete all selected items (Delete / Backspace)"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold shadow cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete Selected ({effectiveSelectedIds.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAnnotationId(null);
                      setSelectedAnnotationIds([]);
                    }}
                    className="px-2 py-1 rounded bg-slate-950 border border-slate-800 text-slate-400 hover:text-white text-[11px] font-bold cursor-pointer"
                  >
                    Clear Selection
                  </button>
                </>
              )}
            </div>
          )}

          {activeTool === 'road-stretch' && (
            <>
              <div className="inline-flex items-center rounded bg-slate-950 p-0.5 border border-slate-800 text-[11px]">
                {(
                  [
                    { id: 'freedraw-snap', label: 'Freedraw Snap' },
                    { id: 'single-section', label: '1-Click Section' },
                    { id: 'point-to-point', label: 'Click Points' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setRoadSnapSubMode(m.id);
                      setDraftPoints([]);
                    }}
                    className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                      roadSnapSubMode === m.id
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center rounded bg-slate-950 p-0.5 border border-slate-800 text-[11px]">
                {(
                  [
                    { id: 'forward', label: 'A → B' },
                    { id: 'reverse', label: 'B ← A' },
                    { id: 'both', label: 'A ↔ B' },
                    { id: 'none', label: 'No Arrow' },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setActiveDirection(d.id)}
                    className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                      activeDirection === d.id
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setAutoDetectCarDir((v) => !v)}
                title="Automatically orient the driving arrow to match the official Google car direction"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-bold cursor-pointer ${
                  autoDetectCarDir
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                <span>Auto Car Dir: {autoDetectCarDir ? 'On' : 'Off'}</span>
              </button>

              {roadSnapSubMode === 'point-to-point' && draftPoints.length >= 2 && (
                <button
                  type="button"
                  onClick={() => createSnappedRoadStretch(draftPoints)}
                  className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                >
                  Snap Road ({draftPoints.length} pts)
                </button>
              )}
            </>
          )}

          {activeTool === 'side-line' && (
            <div className="flex items-center gap-1.5 bg-slate-950 px-2 py-1 rounded border border-slate-800 text-[11px]">
              <span className="text-slate-400 font-bold">Side Line Tag:</span>
              {sideLineTags.length > 0 ? (
                <select
                  value={activeSideLineTagId}
                  onChange={(e) => setActiveSideLineTagId(e.target.value)}
                  className="bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-white font-bold cursor-pointer"
                >
                  {sideLineTags.map((t) => (
                    <option key={t.id} value={t.id}>
                      {formatSideLineHierarchicalLabel(t)}
                    </option>
                  ))}
                </select>
              ) : null}
              <input
                type="text"
                value={newSideLineTagName}
                onChange={(e) => setNewSideLineTagName(e.target.value)}
                placeholder="New side line tag..."
                className="w-28 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-white text-[11px] outline-none"
              />
              <input
                type="color"
                value={newSideLineTagColor}
                onChange={(e) => setNewSideLineTagColor(e.target.value)}
                className="w-4 h-4 rounded bg-transparent border-0 cursor-pointer"
              />
              <button
                type="button"
                onClick={handleAddSideLineTag}
                className="px-1.5 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[10px] cursor-pointer"
              >
                +Add
              </button>
            </div>
          )}

          {activeTool === 'freehand' && (
            <button
              type="button"
              onClick={() => setFreehandArrowEnd((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-bold cursor-pointer ${
                freehandArrowEnd
                  ? 'bg-indigo-500/20 border-indigo-400 text-indigo-300'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>Arrowhead: {freehandArrowEnd ? 'On' : 'Off'}</span>
            </button>
          )}

          {/* Color Swatches & Stroke Width */}
          <div className="flex items-center gap-1 bg-slate-950 px-2 py-1 rounded border border-slate-800">
            {ANNOTATION_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                title={c.label}
                onClick={() => {
                  setActiveColor(c.id);
                  if (effectiveSelectedIds.length > 0) {
                    updateSelectedAnnotation({ color: c.id });
                  }
                }}
                className={`w-4 h-4 rounded-full border transition cursor-pointer ${
                  activeColor === c.id
                    ? 'border-white scale-125 shadow'
                    : 'border-slate-700 opacity-80 hover:opacity-100'
                }`}
                style={{ backgroundColor: c.id }}
              />
            ))}
            <select
              value={activeStrokeWidth}
              onChange={(e) => {
                const w = Number(e.target.value);
                setActiveStrokeWidth(w);
                if (effectiveSelectedIds.length > 0) {
                  updateSelectedAnnotation({ strokeWidth: w });
                }
              }}
              className="ml-1 bg-slate-900 border border-slate-800 rounded px-1 py-0.5 text-[10px] text-slate-300 cursor-pointer"
            >
              <option value={2.5}>Thin</option>
              <option value={4}>Med</option>
              <option value={6}>Thick</option>
            </select>
          </div>

          {/* Undo / Redo / Clear */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              title="Undo (Ctrl+Z)"
              className="p-1 rounded bg-slate-950 border border-slate-800 text-slate-300 hover:text-white disabled:opacity-35 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              title="Redo (Ctrl+Y)"
              className="p-1 rounded bg-slate-950 border border-slate-800 text-slate-300 hover:text-white disabled:opacity-35 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    `Clear all annotations in "${activeNotebook.name}"?`
                  )
                ) {
                  commitAnnotations([]);
                  setSelectedAnnotationId(null);
                }
              }}
              title="Clear All Annotations"
              className="p-1 rounded bg-slate-950 border border-slate-800 text-rose-400 hover:bg-rose-500/15 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Third Row: Native Gen / Month / Year Coverage Filter Bar */}
      <div className="border-b border-slate-800 bg-slate-950/90 px-3 py-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] z-20">
        {/* Camera Generation Multi-Select Toggle Pills */}
        <div className="flex items-center gap-1 flex-wrap">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide mr-0.5">
            Gen:
          </span>
          <button
            type="button"
            onClick={() => setFilterCameraGens([])}
            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-pointer transition ${
              filterCameraGens.length === 0
                ? 'bg-indigo-600 border-indigo-400 text-white'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            All
          </button>
          {CAMERA_GEN_OPTIONS.map((gen) => {
            const active = filterCameraGens.includes(gen);
            return (
              <button
                key={gen}
                type="button"
                onClick={() => toggleFilterCameraGen(gen)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-pointer transition ${
                  active
                    ? 'bg-indigo-600 border-indigo-400 text-white shadow-sm'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
                }`}
              >
                {gen}
              </button>
            );
          })}
        </div>

        {/* Month Multi-Select Toggle Pills */}
        <div className="flex items-center gap-0.5 flex-wrap">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide mr-1">
            Month:
          </span>
          <button
            type="button"
            onClick={() => setFilterMonths([])}
            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-pointer transition ${
              filterMonths.length === 0
                ? 'bg-emerald-600 border-emerald-400 text-white'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            All
          </button>
          {MONTH_LABELS.map((mName, idx) => {
            const monthNum = idx + 1;
            const active = filterMonths.includes(monthNum);
            return (
              <button
                key={mName}
                type="button"
                onClick={() => toggleFilterMonth(monthNum)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-pointer transition ${
                  active
                    ? 'bg-emerald-600 border-emerald-400 text-white shadow-sm'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                }`}
              >
                {mName}
              </button>
            );
          })}
        </div>

        {/* Year Multi-Select Pills + Quick Year Picker */}
        <div className="flex items-center gap-1 flex-wrap">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">
            Year:
          </span>
          <button
            type="button"
            onClick={() => setFilterYears([])}
            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-pointer transition ${
              filterYears.length === 0
                ? 'bg-sky-600 border-sky-400 text-white'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            All
          </button>
          {Array.from(new Set([...availableAutoMeta.years, ...filterYears]))
            .sort((a, b) => a - b)
            .map((yr) => {
              const active = filterYears.includes(yr);
              return (
                <button
                  key={yr}
                  type="button"
                  onClick={() => toggleFilterYear(yr)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-pointer transition ${
                    active
                      ? 'bg-sky-600 border-sky-400 text-white shadow-sm'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
                  }`}
                >
                  {yr}
                </button>
              );
            })}
          <select
            value=""
            onChange={(e) => {
              const yr = Number(e.target.value);
              if (Number.isFinite(yr) && yr > 0) {
                toggleFilterYear(yr);
              }
            }}
            title="Toggle any capture year"
            className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-[10px] text-slate-300 outline-none cursor-pointer"
          >
            <option value="">+ Year...</option>
            {STANDARD_SV_YEARS.map((yr) => (
              <option key={yr} value={yr}>
                {filterYears.includes(yr) ? `✓ ${yr}` : yr}
              </option>
            ))}
          </select>
        </div>

        {/* Active Match Counter + Clear + Raster Tile Notice */}
        <div className="flex items-center gap-2 ml-auto flex-wrap">
          <span className="text-[10px] text-slate-400 font-semibold">
            Showing{' '}
            <span className="text-white font-bold">
              {filteredRenderItems.length}
            </span>
            /{annotations.length} lines &amp; notes
          </span>
          {hasGenMonthYearFilter && (
            <button
              type="button"
              onClick={clearGenMonthYearFilters}
              className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 hover:bg-amber-500/30 text-[10px] font-bold cursor-pointer"
            >
              Clear Gen/Date
            </button>
          )}
        </div>

        {hasGenMonthYearFilter && showOfficialCoverage && (
          <div className="w-full text-[10px] text-amber-300/90 bg-amber-500/10 border border-amber-500/25 rounded px-2 py-1">
            Note: Google&apos;s raster SV blue-line tiles do not carry per-tile date/gen metadata; all vector/SVG coverage lines and logged coverage notes are strictly filtered by Gen + Month + Year.
          </div>
        )}
      </div>

      {/* Main Split Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 relative overflow-hidden">
        {/* Left / Main Map Canvas */}
        <div className="flex-1 relative min-h-[320px]">
          <MapContainer
            center={activeNotebook.defaultCenter}
            zoom={activeNotebook.defaultZoom}
            minZoom={2}
            maxZoom={20}
            zoomSnap={0.25}
            zoomDelta={0.25}
            wheelPxPerZoomLevel={120}
            zoomControl={true}
            className="w-full h-full bg-slate-900"
          >
            <MapFlyController target={flyTarget} />
            <MapInteractionController
              activeTool={activeTool}
              roadSnapSubMode={roadSnapSubMode}
              boxSelectMode={boxSelectMode}
              onZoomChange={setMapZoom}
              onBoundsChange={setCurrentViewportBounds}
              onMapSingleClick={handleMapSingleClick}
              onMapDoubleClick={() => createSnappedRoadStretch(draftPoints)}
              onFinishDragStroke={handleFinishDragStroke}
              onUpdateLiveDrag={setLiveDragPoints}
              onUpdateBoxSelectRect={setLiveBoxSelectRect}
              onFinishBoxSelectRect={handleFinishBoxSelectRect}
            />

            {baseLayer === 'roadmap' && (
              <TileLayer
                key="google-roadmap"
                url={GOOGLE_ROADMAP_TILES}
                maxZoom={20}
                attribution="&copy; Google Maps"
              />
            )}
            {baseLayer === 'hybrid' && (
              <TileLayer
                key="google-hybrid"
                url={GOOGLE_HYBRID_TILES}
                maxZoom={20}
                attribution="&copy; Google Maps"
              />
            )}
            {baseLayer === 'osm' && (
              <TileLayer
                key="osm-standard"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                maxZoom={19}
                attribution="&copy; OpenStreetMap"
              />
            )}

            {showOfficialCoverage && (
              <TileLayer
                key="official-sv-coverage"
                className="sv-coverage-custom-tiles"
                url={GOOGLE_OFFICIAL_SV_COVERAGE_TILES}
                opacity={coverageOpacity}
                maxZoom={20}
                zIndex={250}
              />
            )}

            {/* Native Leaflet Vector Layers */}
            {!hideAllAnnotations &&
              filteredRenderItems.map(
                ({ ann, matchingRoadSubPolylines, matchingSideSegments }) => {
                  const isSelected =
                    ann.id === selectedAnnotationId ||
                    selectedAnnotationIds.includes(ann.id);

                  if (
                    (ann.type === 'road-stretch' || ann.type === 'freehand') &&
                    ann.points &&
                    ann.points.length >= 2
                  ) {
                    const roadPolylinesToRender = matchingRoadSubPolylines || [
                      ann.points,
                    ];

                    const chevrons = roadPolylinesToRender.flatMap((segPts) =>
                      buildChevronPolylines(
                        segPts,
                        ann.direction || 'none',
                        mapZoom
                      )
                    );
                    const midPt = ann.points[Math.floor(ann.points.length / 2)];

                    const sidePolylines: Array<{
                      id: string;
                      color: string;
                      label?: string;
                      points: Array<[number, number]>;
                    }> = !shouldRenderSideLines
                      ? []
                      : matchingSideSegments !== null
                      ? matchingSideSegments
                      : (ann.sideLines || []).flatMap((sl, idx) => {
                          const slTagIds =
                            sl.tagIds && sl.tagIds.length > 0
                              ? sl.tagIds
                              : [sl.sideLineTagId];
                          const explicitLeafIds = slTagIds.filter(
                            (id) => !(sl.autoSelectedTagIds || []).includes(id)
                          );
                          const primaryTagId =
                            explicitLeafIds[0] || sl.sideLineTagId;
                          const def = sideLineTagById.get(primaryTagId);
                          const [resolvedStart, resolvedEnd] =
                            resolveSideLineFractions(sl, ann.roadPois);
                          const subPts = extractSubPolylineByFraction(
                            ann.points!,
                            resolvedStart,
                            resolvedEnd
                          );
                          if (subPts.length < 2) return [];
                          const sides: Array<'left' | 'right' | 'on-road'> =
                            sl.side === 'both' ? ['left', 'right'] : [sl.side];
                          return sides.map((singleSide) => ({
                            id: `${sl.id}-${singleSide}`,
                            color: sl.customColor || def?.color || '#f43f5e',
                            label: sl.label,
                            points: offsetPolylinePerpendicular(
                              subPts,
                              singleSide,
                              singleSide === 'on-road' ? 0 : 7 + (idx % 4) * 4.5,
                              mapZoom
                            ),
                          }));
                        });

                    return (
                      <React.Fragment key={ann.id}>
                        {isSelected && (
                          <Polyline
                            positions={ann.points}
                            pathOptions={{
                              color: '#38bdf8',
                              weight: (ann.strokeWidth || 4) + 6,
                              opacity: 0.45,
                            }}
                          />
                        )}

                        {/* When sub-span filtering is active and only part of the road stretch matches, dim the full road slightly and render matching sub-spans at full brightness */}
                        {matchingRoadSubPolylines && (
                          <Polyline
                            positions={ann.points}
                            pathOptions={{
                              color: ann.color,
                              weight: Math.max(2, (ann.strokeWidth || 4) - 1),
                              opacity: 0.22,
                              dashArray: '4 4',
                            }}
                            interactive={false}
                          />
                        )}

                        {roadPolylinesToRender.map((segPts, sIdx) => (
                          <Polyline
                            key={`${ann.id}-seg-${sIdx}`}
                            positions={segPts}
                            pathOptions={{
                              color: ann.color,
                              weight: ann.strokeWidth || 4,
                              opacity:
                                cardinalDirectionFilter !== 'all' ? 0.45 : 0.95,
                            }}
                            eventHandlers={{
                              click: (e) => {
                                const orig = e.originalEvent as MouseEvent;
                                L.DomEvent.stopPropagation(e);
                                if (activeTool === 'inspect' || orig?.altKey) {
                                  openStreetViewAt(e.latlng.lat, e.latlng.lng);
                                  return;
                                }
                                if (activeTool === 'eraser') {
                                  deleteAnnotationById(ann.id);
                                } else if (activeTool === 'road-poi') {
                                  addPointOfInterestOnRoadStretch(
                                    e.latlng.lat,
                                    e.latlng.lng
                                  );
                                } else {
                                  handleSelectAnnotationClick(ann.id, orig);
                                }
                              },
                            }}
                          />
                        ))}

                        {chevrons.length > 0 && (shouldRenderDirections || isSelected) && (
                          <Polyline
                            positions={chevrons}
                            pathOptions={{
                              color: ann.color,
                              weight: Math.max(
                                2.5,
                                (ann.strokeWidth || 4) * 0.85
                              ),
                              opacity:
                                cardinalDirectionFilter !== 'all' ? 0.45 : 0.95,
                            }}
                            interactive={false}
                          />
                        )}

                        {/* Attached Road Side Lines (only shown when zoomed in >= sideLineMinZoom or filtered) */}
                        {sidePolylines.map((sl) => {
                          const slMid =
                            sl.points[Math.floor(sl.points.length / 2)];
                          return (
                            <React.Fragment key={sl.id}>
                              {cardinalDirectionFilter !== 'all' && (
                                <Polyline
                                  positions={sl.points}
                                  pathOptions={{
                                    color: sl.color,
                                    weight: 10,
                                    opacity: 0.35,
                                  }}
                                  interactive={false}
                                />
                              )}
                              <Polyline
                                positions={sl.points}
                                pathOptions={{
                                  color: sl.color,
                                  weight:
                                    cardinalDirectionFilter !== 'all' ? 4.5 : 3,
                                  opacity: 1,
                                }}
                                eventHandlers={{
                                  click: (e) => {
                                    const orig = e.originalEvent as MouseEvent;
                                    L.DomEvent.stopPropagation(e);
                                    if (
                                      activeTool === 'inspect' ||
                                      orig?.altKey
                                    ) {
                                      openStreetViewAt(
                                        e.latlng.lat,
                                        e.latlng.lng
                                      );
                                      return;
                                    }
                                    if (activeTool === 'eraser') {
                                      const nextSideLines = (
                                        ann.sideLines || []
                                      ).filter(
                                        (item) => !sl.id.startsWith(item.id)
                                      );
                                      const nextAnns = annotations.map((a) =>
                                        a.id === ann.id
                                          ? { ...a, sideLines: nextSideLines }
                                          : a
                                      );
                                      commitAnnotations(nextAnns);
                                    } else {
                                      setSelectedAnnotationId(ann.id);
                                    }
                                  },
                                }}
                              />
                              {sl.label && slMid && (
                                <Marker
                                  position={slMid}
                                  icon={L.divIcon({
                                    className: 'coverage-clean-text-icon',
                                    html: `<div style="transform:translate(-50%,-115%);white-space:nowrap;font-weight:800;font-size:10px;color:${sl.color};text-shadow:0 0 3px #ffffff,0 0 3px #ffffff;">${sl.label}</div>`,
                                  })}
                                  interactive={false}
                                />
                              )}
                            </React.Fragment>
                          );
                        })}

                        {/* Points of Interest (POIs) along this Road Stretch — Only shown when zoomed in >= poiMinZoom (or selected / filtered) */}
                        {(shouldRenderPois || isSelected) &&
                          (ann.roadPois || []).map((poi) => (
                            <React.Fragment key={poi.id}>
                              <CircleMarker
                                center={poi.position}
                                radius={5.5}
                                pathOptions={{
                                  fillColor: poi.color || '#ffffff',
                                  fillOpacity: 1,
                                  color: '#0f172a',
                                  weight: 2,
                                }}
                                eventHandlers={{
                                  click: (e) => {
                                    const orig = e.originalEvent as MouseEvent;
                                    L.DomEvent.stopPropagation(e);
                                    if (
                                      activeTool === 'inspect' ||
                                      orig?.altKey
                                    ) {
                                      openStreetViewAt(
                                        poi.position[0],
                                        poi.position[1]
                                      );
                                      return;
                                    }
                                    if (activeTool === 'eraser') {
                                      const nextPois = (
                                        ann.roadPois || []
                                      ).filter((p) => p.id !== poi.id);
                                      const nextAnns = annotations.map((a) =>
                                        a.id === ann.id
                                          ? { ...a, roadPois: nextPois }
                                          : a
                                      );
                                      commitAnnotations(nextAnns);
                                    } else {
                                      setSelectedAnnotationId(ann.id);
                                    }
                                  },
                                }}
                              />
                              {poi.label && (
                                <Marker
                                  position={poi.position}
                                  icon={L.divIcon({
                                    className: 'coverage-clean-text-icon',
                                    html: `<div style="transform:translate(-50%,-135%);white-space:nowrap;font-weight:800;font-size:11px;color:${
                                      poi.color || '#0f172a'
                                    };text-shadow:0 0 4px #ffffff,0 0 4px #ffffff,0 0 3px #ffffff;">${
                                      poi.label
                                    }</div>`,
                                  })}
                                  interactive={false}
                                />
                              )}
                            </React.Fragment>
                          ))}

                        {ann.label && (shouldRenderRoadNames || isSelected) && (
                          <Marker
                            position={midPt}
                            icon={L.divIcon({
                              className: 'coverage-clean-text-icon',
                              html: `<div style="transform:translate(-50%,-120%);white-space:nowrap;font-weight:800;font-size:12px;color:${ann.color};text-shadow:0 0 4px #ffffff,0 0 4px #ffffff,0 0 3px #ffffff;">${ann.label}</div>`,
                            })}
                            eventHandlers={{
                              click: (e) => {
                                L.DomEvent.stopPropagation(e);
                                if (activeTool === 'eraser') {
                                  deleteAnnotationById(ann.id);
                                } else {
                                  setSelectedAnnotationId(ann.id);
                                }
                              },
                            }}
                          />
                        )}
                      </React.Fragment>
                    );
                  }

                  if (ann.type === 'text' && ann.position) {
                    return (
                      <Marker
                        key={ann.id}
                        position={ann.position}
                        icon={L.divIcon({
                          className: 'coverage-clean-text-icon',
                          html: `<div style="transform:translate(-50%,-50%);white-space:nowrap;font-weight:800;font-size:13px;color:${
                            ann.color
                          };text-shadow:0 0 4px #ffffff,0 0 4px #ffffff,0 0 3px #ffffff;${
                            isSelected
                              ? 'outline:2px dashed #38bdf8;padding:1px 4px;border-radius:4px;'
                              : ''
                          }">${ann.label || 'Text'}</div>`,
                        })}
                        eventHandlers={{
                          click: (e) => {
                            const orig = e.originalEvent as MouseEvent;
                            L.DomEvent.stopPropagation(e);
                            if (activeTool === 'eraser') {
                              deleteAnnotationById(ann.id);
                            } else {
                              handleSelectAnnotationClick(ann.id, orig);
                            }
                          },
                        }}
                      />
                    );
                  }

                  if (ann.type === 'sphere' && ann.position) {
                    const heading =
                      ann.viewHeadingDeg ?? ann.carHeadingDeg ?? 0;
                    const conePolylines = buildChevronPolylines(
                      [
                        ann.position,
                        [
                          ann.position[0] +
                            0.0002 * Math.cos((heading * Math.PI) / 180),
                          ann.position[1] +
                            0.0002 * Math.sin((heading * Math.PI) / 180),
                        ],
                      ],
                      'forward',
                      mapZoom
                    );
                    return (
                      <React.Fragment key={ann.id}>
                        {conePolylines.length > 0 && (
                          <Polyline
                            positions={conePolylines}
                            pathOptions={{
                              color: ann.color || '#f59e0b',
                              weight: 3,
                              opacity: 0.9,
                            }}
                            interactive={false}
                          />
                        )}
                        <CircleMarker
                          center={ann.position}
                          radius={isSelected ? 8 : 6}
                          pathOptions={{
                            fillColor: ann.color || '#f59e0b',
                            fillOpacity: 0.95,
                            color: isSelected ? '#38bdf8' : '#ffffff',
                            weight: 2,
                          }}
                          eventHandlers={{
                            click: (e) => {
                              L.DomEvent.stopPropagation(e);
                              if (activeTool === 'eraser') {
                                deleteAnnotationById(ann.id);
                                return;
                              }
                              setSelectedAnnotationId(ann.id);
                              openStreetViewAt(
                                ann.position![0],
                                ann.position![1]
                              );
                            },
                          }}
                        />
                      </React.Fragment>
                    );
                  }

                  if (ann.type === 'pin' && ann.position) {
                    const explicitRoadLeafIds = (ann.tagIds || []).filter(
                      (id) => !(ann.autoSelectedTagIds || []).includes(id)
                    );
                    const explicitPoiLeafIds = (ann.poiTagIds || []).filter(
                      (id) => !(ann.autoSelectedPoiTagIds || []).includes(id)
                    );
                    const pinTagColors: string[] = [];
                    for (const tid of explicitRoadLeafIds) {
                      const tNode = tagTree.find((t) => t.id === tid);
                      if (tNode?.color) pinTagColors.push(tNode.color);
                    }
                    for (const pid of explicitPoiLeafIds) {
                      const pNode = poiTags.find((t) => t.id === pid);
                      if (pNode?.color) pinTagColors.push(pNode.color);
                    }
                    const primaryPinColor =
                      pinTagColors[0] || ann.color || '#dc2626';
                    const secondaryPinColor = pinTagColors[1];

                    return (
                      <React.Fragment key={ann.id}>
                        {secondaryPinColor && (
                          <CircleMarker
                            center={ann.position}
                            radius={isSelected ? 12 : 10}
                            pathOptions={{
                              fillColor: secondaryPinColor,
                              fillOpacity: 0.9,
                              color: isSelected ? '#38bdf8' : '#0f172a',
                              weight: 1.5,
                            }}
                            interactive={false}
                          />
                        )}
                        <CircleMarker
                          center={ann.position}
                          radius={isSelected ? 8.5 : 6.5}
                          pathOptions={{
                            fillColor: primaryPinColor,
                            fillOpacity: 0.96,
                            color: isSelected ? '#38bdf8' : '#ffffff',
                            weight: 2,
                          }}
                          eventHandlers={{
                            click: (e) => {
                              const orig = e.originalEvent as MouseEvent;
                              L.DomEvent.stopPropagation(e);
                              if (activeTool === 'eraser') {
                                deleteAnnotationById(ann.id);
                              } else {
                                handleSelectAnnotationClick(ann.id, orig);
                              }
                            },
                          }}
                        />
                      </React.Fragment>
                    );
                  }

                  return null;
                }
              )}

            {/* Live Box-Select Drag Rectangle */}
            {liveBoxSelectRect && (
              <Polyline
                positions={[
                  [liveBoxSelectRect[0][0], liveBoxSelectRect[0][1]],
                  [liveBoxSelectRect[0][0], liveBoxSelectRect[1][1]],
                  [liveBoxSelectRect[1][0], liveBoxSelectRect[1][1]],
                  [liveBoxSelectRect[1][0], liveBoxSelectRect[0][1]],
                  [liveBoxSelectRect[0][0], liveBoxSelectRect[0][1]],
                ]}
                pathOptions={{
                  color: '#38bdf8',
                  weight: 2,
                  dashArray: '6 4',
                  fill: true,
                  fillColor: '#38bdf8',
                  fillOpacity: 0.14,
                }}
                interactive={false}
              />
            )}

            {/* Point-to-point Draft Preview */}
            {draftPoints.length >= 1 && (
              <>
                {draftPoints.length >= 2 && (
                  <Polyline
                    positions={draftPoints}
                    pathOptions={{
                      color: activeColor,
                      weight: activeStrokeWidth,
                      dashArray: '6 4',
                    }}
                  />
                )}
                {draftPoints.map((pt, i) => (
                  <CircleMarker
                    key={i}
                    center={pt}
                    radius={4}
                    pathOptions={{
                      fillColor: '#ffffff',
                      fillOpacity: 1,
                      color: activeColor,
                      weight: 2,
                    }}
                  />
                ))}
              </>
            )}

            {/* Live Dragging Stroke Preview */}
            {liveDragPoints.length >= 2 && (
              <Polyline
                positions={liveDragPoints}
                pathOptions={{
                  color:
                    activeTool === 'side-line'
                      ? sideLineTagById.get(activeSideLineTagId)?.color ||
                        newSideLineTagColor
                      : activeColor,
                  weight: activeStrokeWidth,
                  dashArray:
                    activeTool === 'road-stretch' ? '6 4' : undefined,
                }}
              />
            )}

            {/* Active Coverage Sphere + Live Rotating Headlight Cone (Cone only shown in Custom 360° viewer; Google Embed shows only the location dot) */}
            {svMeta && (
              <Marker
                position={[svMeta.lat, svMeta.lng]}
                icon={L.divIcon({
                  className: 'coverage-clean-text-icon',
                  html: `<div style="position:relative;width:64px;height:64px;transform:translate(-32px,-32px);pointer-events:none;">
                    <svg width="64" height="64" viewBox="-32 -32 64 64">
                      ${
                        !useIframeFallback
                          ? `<g transform="rotate(${svViewHeading - 90})">
                              <polygon points="0,0 30,-14 30,14" fill="#f59e0b" fill-opacity="0.45" stroke="#f59e0b" stroke-width="1.5" />
                            </g>`
                          : ''
                      }
                      <circle cx="0" cy="0" r="7" fill="#f59e0b" stroke="#ffffff" stroke-width="2.5" />
                    </svg>
                  </div>`,
                })}
              />
            )}
          </MapContainer>

          {/* Status Banner for Coverage Verification / Road Snapping */}
          {snapStatusMsg && (
            <div className="absolute bottom-3 left-3 z-[1000] px-3 py-1.5 rounded-lg bg-slate-900/95 border border-indigo-500/60 text-xs font-bold text-indigo-200 shadow-xl pointer-events-none">
              {snapStatusMsg}
            </div>
          )}
        </div>

        {/* Right Sidebar: Tags & Filters, Split-Screen Street View & Annotation Inspector */}
        {showRightSidebar && (
          <div
            style={
              sidebarSize === 'custom'
                ? { width: `${customSidebarWidthPx}px`, flexShrink: 0 }
                : undefined
            }
            className={`relative ${sidebarWidthClass} border-t lg:border-t-0 lg:border-l border-slate-800 bg-slate-900 flex flex-col max-h-[62dvh] lg:max-h-none z-30 overflow-y-auto transition-all`}
          >
            {/* Left-edge Drag Handle for Custom Panel Width */}
            <div
              onPointerDown={(e) => {
                e.preventDefault();
                isResizingSidebarRef.current = true;
                const onMove = (ev: PointerEvent) => {
                  if (!isResizingSidebarRef.current) return;
                  const newWidth = Math.max(
                    320,
                    Math.min(window.innerWidth - 260, window.innerWidth - ev.clientX)
                  );
                  setCustomSidebarWidthPx(newWidth);
                  setSidebarSize('custom');
                };
                const onUp = () => {
                  isResizingSidebarRef.current = false;
                  window.removeEventListener('pointermove', onMove);
                  window.removeEventListener('pointerup', onUp);
                };
                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
              }}
              title="Drag left edge to customize panel width"
              className="hidden lg:block absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-indigo-500/60 z-40"
            />

            {/* Sidebar Width Toggle Header */}
            <div className="px-3 py-1.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between text-[10px] text-slate-400">
              <div className="flex items-center gap-1 flex-wrap">
                <Maximize2 className="w-3 h-3 text-slate-500" />
                <span>Panel Width:</span>
                {(
                  [
                    { id: 'compact', label: 'Compact' },
                    { id: 'standard', label: 'Standard' },
                    { id: 'wide', label: 'Wide (58%)' },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSidebarSize(s.id)}
                    className={`px-1.5 py-0.5 rounded font-bold cursor-pointer ${
                      sidebarSize === s.id
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
                {sidebarSize === 'custom' && (
                  <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white font-bold">
                    {customSidebarWidthPx}px
                  </span>
                )}
              </div>
              {hasAnyActiveFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setBooleanQuery('');
                    setSelectedFilterTagIds([]);
                    setAutoSelectedFilterTagIds([]);
                    setSelectedFilterPoiTagIds([]);
                    setAutoSelectedFilterPoiTagIds([]);
                    setFilterYears([]);
                    setFilterMonths([]);
                    setFilterSeason('all');
                    setFilterCameraGens([]);
                    setFilterCountry('all');
                    setFilterRegion('all');
                    setFilterCarColor('all');
                    setFilterAnnotationType('all');
                    setSelectedFilterSideLineTagId('all');
                    setCardinalDirectionFilter('all');
                  }}
                  className="text-amber-300 hover:underline font-bold cursor-pointer"
                >
                  Reset All Filters
                </button>
              )}
            </div>

            {/* Section A: Tags & Filters Manager */}
            {showTagManagerPanel && (
              <div className="p-3 border-b border-slate-800 bg-slate-900 space-y-3 text-xs">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <Filter className="w-3.5 h-3.5 text-indigo-400" />
                    TAGS, LOGICAL QUERY & AUTO-META FILTERS
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowTagManagerPanel(false)}
                    className="p-1 rounded bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* 1. Technical Boolean Query Expression Bar */}
                <div className="space-y-1.5 bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-200">
                      BOOLEAN FILTER EXPRESSION
                    </span>
                    <div className="flex items-center gap-1">
                      {(['(', ')', 'AND', 'OR', 'NOT'] as const).map((op) => (
                        <button
                          key={op}
                          type="button"
                          onClick={() => insertTokenIntoBooleanQuery(op)}
                          className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-indigo-600 text-[10px] font-bold text-slate-200 hover:text-white cursor-pointer"
                        >
                          {op}
                        </button>
                      ))}
                      {booleanQuery && (
                        <button
                          type="button"
                          onClick={() => setBooleanQuery('')}
                          className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-bold cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="text"
                    value={booleanQuery}
                    onChange={(e) => setBooleanQuery(e.target.value)}
                    placeholder="(tag1 AND tag2) OR tag3, year:2012 AND NOT tag4..."
                    className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white text-xs font-mono outline-none focus:border-indigo-500"
                  />
                  <div className="text-[10px] text-slate-500 leading-relaxed">
                    Supports <code>AND</code>, <code>OR</code>, <code>NOT</code>, parentheses <code>(...)</code>, tag names, <code>sideline:name</code>, <code>poi:name</code>, <code>year:YYYY</code>, <code>month:1..12</code>, <code>season:winter</code>, <code>gen:3</code>, <code>country:XX</code>, <code>region:name</code>. Click <code>+Expr</code> on any tag below to insert it.
                  </div>
                </div>

                {/* 2. Automatic Street View Metadata Filters (Sub-Segment Aware) */}
                <div className="space-y-2 bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-200">
                      AUTOMATIC COVERAGE METADATA FILTERS
                    </span>
                    <span className="text-[10px] text-emerald-400">
                      Sub-segment aware
                    </span>
                  </div>

                  <div className="space-y-2 text-[11px]">
                    {/* Multi-select Camera Gen Pills */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] text-slate-400">
                          Camera Generation (Multi-select)
                        </label>
                        {filterCameraGens.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setFilterCameraGens([])}
                            className="text-[10px] text-indigo-400 hover:underline cursor-pointer"
                          >
                            All
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {CAMERA_GEN_OPTIONS.map((g) => {
                          const active = filterCameraGens.includes(g);
                          return (
                            <button
                              key={g}
                              type="button"
                              onClick={() => toggleFilterCameraGen(g)}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                active
                                  ? 'bg-indigo-600 border-indigo-400 text-white'
                                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                              }`}
                            >
                              {g}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Multi-select Month Pills */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] text-slate-400">
                          Month (Multi-select)
                        </label>
                        {filterMonths.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setFilterMonths([])}
                            className="text-[10px] text-emerald-400 hover:underline cursor-pointer"
                          >
                            All
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-6 gap-1">
                        {MONTH_LABELS.map((mName, idx) => {
                          const monthNum = idx + 1;
                          const active = filterMonths.includes(monthNum);
                          return (
                            <button
                              key={mName}
                              type="button"
                              onClick={() => toggleFilterMonth(monthNum)}
                              className={`py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                active
                                  ? 'bg-emerald-600 border-emerald-400 text-white'
                                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                              }`}
                            >
                              {mName}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Multi-select Year Pills + Picker */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] text-slate-400">
                          Capture Year (Multi-select)
                        </label>
                        {filterYears.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setFilterYears([])}
                            className="text-[10px] text-sky-400 hover:underline cursor-pointer"
                          >
                            All
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {Array.from(
                          new Set([...availableAutoMeta.years, ...filterYears])
                        )
                          .sort((a, b) => a - b)
                          .map((y) => {
                            const active = filterYears.includes(y);
                            return (
                              <button
                                key={y}
                                type="button"
                                onClick={() => toggleFilterYear(y)}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                  active
                                    ? 'bg-sky-600 border-sky-400 text-white'
                                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                                }`}
                              >
                                {y}
                              </button>
                            );
                          })}
                        <select
                          value=""
                          onChange={(e) => {
                            const yr = Number(e.target.value);
                            if (Number.isFinite(yr) && yr > 0) {
                              toggleFilterYear(yr);
                            }
                          }}
                          className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-white text-[10px] cursor-pointer"
                        >
                          <option value="">+ Add Year</option>
                          {STANDARD_SV_YEARS.map((y) => (
                            <option key={y} value={y}>
                              {filterYears.includes(y) ? `✓ ${y}` : y}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[11px] pt-1">
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">
                        Season
                      </label>
                      <select
                        value={filterSeason}
                        onChange={(e) => setFilterSeason(e.target.value)}
                        className="w-full px-1.5 py-1 rounded bg-slate-900 border border-slate-700 text-white"
                      >
                        <option value="all">All Seasons</option>
                        {(['Summer', 'Autumn', 'Winter', 'Spring'] as const).map(
                          (s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          )
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">
                        Country
                      </label>
                      <select
                        value={filterCountry}
                        onChange={(e) => setFilterCountry(e.target.value)}
                        className="w-full px-1.5 py-1 rounded bg-slate-900 border border-slate-700 text-white"
                      >
                        <option value="all">All Countries</option>
                        {availableAutoMeta.countries.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">
                        Region
                      </label>
                      <select
                        value={filterRegion}
                        onChange={(e) => setFilterRegion(e.target.value)}
                        className="w-full px-1.5 py-1 rounded bg-slate-900 border border-slate-700 text-white"
                      >
                        <option value="all">All Regions</option>
                        {availableAutoMeta.regions.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">
                        Car / Blur Meta
                      </label>
                      <select
                        value={filterCarColor}
                        onChange={(e) => setFilterCarColor(e.target.value)}
                        className="w-full px-1.5 py-1 rounded bg-slate-900 border border-slate-700 text-white"
                      >
                        <option value="all">All Car Types</option>
                        {availableAutoMeta.carColors.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">
                        Annotation Type
                      </label>
                      <select
                        value={filterAnnotationType}
                        onChange={(e) => setFilterAnnotationType(e.target.value)}
                        className="w-full px-1.5 py-1 rounded bg-slate-900 border border-slate-700 text-white"
                      >
                        <option value="all">All Items (Roads + Pins)</option>
                        <option value="road-stretch">Road Stretches Only</option>
                        <option value="pin">Location Pins Only</option>
                        <option value="sphere">Marked Spheres Only</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* 3. Hierarchical Road Tag Tree */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-300">
                      ROAD TAG TREE
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-slate-400">Match:</span>
                      {(['AND', 'OR'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setFilterCombinationMode(m)}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                            filterCombinationMode === m
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-950 text-slate-400'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                      {selectedFilterTagIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFilterTagIds([]);
                            setAutoSelectedFilterTagIds([]);
                          }}
                          className="text-[10px] text-indigo-400 hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>

                  {tagTree.length === 0 ? (
                    <div className="text-[11px] text-slate-500 bg-slate-950 p-2 rounded border border-slate-800">
                      No tags created yet. Add root tags and subtags below.
                    </div>
                  ) : (
                    <div className="bg-slate-950 p-2 rounded border border-slate-800 max-h-44 overflow-y-auto space-y-0.5">
                      {renderTagTreeNodes(null, 0, 'filter')}
                    </div>
                  )}

                  <form onSubmit={handleAddTagNode} className="space-y-1.5 pt-1">
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={newTagName}
                        onChange={(e) => setNewTagName(e.target.value)}
                        placeholder="New tag name..."
                        className="flex-1 px-2 py-1 rounded bg-slate-950 border border-slate-800 text-white text-[11px] outline-none"
                      />
                      <input
                        type="color"
                        value={newTagColor}
                        onChange={(e) => setNewTagColor(e.target.value)}
                        className="w-5 h-5 rounded bg-transparent border-0 cursor-pointer"
                      />
                    </div>
                    <div className="flex items-center gap-1">
                      <select
                        value={newTagParentId}
                        onChange={(e) => setNewTagParentId(e.target.value)}
                        className="flex-1 px-2 py-1 rounded bg-slate-950 border border-slate-800 text-slate-300 text-[11px]"
                      >
                        <option value="">Root Tag (No Parent)</option>
                        {tagTree.map((t) => (
                          <option key={t.id} value={t.id}>
                            Subtag of: {t.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[11px] cursor-pointer"
                      >
                        +Add Tag
                      </button>
                    </div>
                  </form>
                </div>

                {/* 4. Hierarchical Side Line Tag Tree & Cardinal Filter */}
                <div className="border-t border-slate-800 pt-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-300">
                      SIDE LINE TAG TREE & CARDINAL FILTER
                    </span>
                    <div className="flex items-center gap-2 text-[10px] text-slate-400">
                      <span>Min Zoom: {sideLineMinZoom}</span>
                      <input
                        type="range"
                        min={5}
                        max={14}
                        step={1}
                        value={sideLineMinZoom}
                        onChange={(e) =>
                          setSideLineMinZoom(Number(e.target.value))
                        }
                        title="Minimum map zoom level to display side lines"
                        className="w-14 accent-indigo-500"
                      />
                    </div>
                  </div>

                  {sideLineTags.length === 0 ? (
                    <div className="text-[11px] text-slate-500 bg-slate-950 p-2 rounded border border-slate-800">
                      No side line tags created yet. Add root or nested side line tags below.
                    </div>
                  ) : (
                    <div className="bg-slate-950 p-2 rounded border border-slate-800 max-h-40 overflow-y-auto space-y-0.5">
                      {renderSideLineTagTreeNodes(null, 0)}
                    </div>
                  )}

                  <form
                    onSubmit={handleAddSideLineTag}
                    className="space-y-1.5 pt-1"
                  >
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={newSideLineTagName}
                        onChange={(e) => setNewSideLineTagName(e.target.value)}
                        placeholder="New side line tag..."
                        className="flex-1 px-2 py-1 rounded bg-slate-950 border border-slate-800 text-white text-[11px] outline-none"
                      />
                      <input
                        type="color"
                        value={newSideLineTagColor}
                        onChange={(e) => setNewSideLineTagColor(e.target.value)}
                        className="w-5 h-5 rounded bg-transparent border-0 cursor-pointer"
                      />
                    </div>
                    <div className="flex items-center gap-1">
                      <select
                        value={newSideLineTagParentId}
                        onChange={(e) =>
                          setNewSideLineTagParentId(e.target.value)
                        }
                        className="flex-1 px-2 py-1 rounded bg-slate-950 border border-slate-800 text-slate-300 text-[11px]"
                      >
                        <option value="">Root Side Line Tag (No Parent)</option>
                        {sideLineTags.map((t) => (
                          <option key={t.id} value={t.id}>
                            Subtag of: {formatSideLineHierarchicalLabel(t)}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[11px] cursor-pointer"
                      >
                        +Add
                      </button>
                    </div>
                  </form>

                  <div className="space-y-1 pt-1">
                    <label className="block text-[10px] text-slate-400">
                      Show where Side Line is on Cardinal Side of Road:
                    </label>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          'all',
                          'N',
                          'S',
                          'E',
                          'W',
                          'NE',
                          'NW',
                          'SE',
                          'SW',
                        ] as const
                      ).map((dir) => (
                        <button
                          key={dir}
                          type="button"
                          onClick={() => setCardinalDirectionFilter(dir)}
                          className={`px-2 py-1 rounded border text-[10px] font-bold cursor-pointer ${
                            cardinalDirectionFilter === dir
                              ? 'bg-emerald-600 border-emerald-400 text-white'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          {dir === 'all' ? 'All Sides' : `${dir} of Road`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 5. Hierarchical POI Tag Tree & Min Zoom */}
                <div className="border-t border-slate-800 pt-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-300">
                      POI TAG TREE & VISIBILITY ZOOM
                    </span>
                    <div className="flex items-center gap-2 text-[10px] text-slate-400">
                      <span>Min Zoom: {poiMinZoom}</span>
                      <input
                        type="range"
                        min={5}
                        max={14}
                        step={1}
                        value={poiMinZoom}
                        onChange={(e) => setPoiMinZoom(Number(e.target.value))}
                        title="Minimum map zoom level to display POIs"
                        className="w-14 accent-indigo-500"
                      />
                      {selectedFilterPoiTagIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFilterPoiTagIds([]);
                            setAutoSelectedFilterPoiTagIds([]);
                          }}
                          className="text-indigo-400 hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>

                  {poiTags.length === 0 ? (
                    <div className="text-[11px] text-slate-500 bg-slate-950 p-2 rounded border border-slate-800">
                      No POI tags created yet. Add POI tags below to tag locations and filter or plot them on generated maps.
                    </div>
                  ) : (
                    <div className="bg-slate-950 p-2 rounded border border-slate-800 max-h-36 overflow-y-auto space-y-0.5">
                      {renderPoiTagTreeNodes(null, 0, 'filter')}
                    </div>
                  )}

                  <form onSubmit={handleAddPoiTag} className="space-y-1.5 pt-1">
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={newPoiTagName}
                        onChange={(e) => setNewPoiTagName(e.target.value)}
                        placeholder="New POI tag name..."
                        className="flex-1 px-2 py-1 rounded bg-slate-950 border border-slate-800 text-white text-[11px] outline-none"
                      />
                      <input
                        type="color"
                        value={newPoiTagColor}
                        onChange={(e) => setNewPoiTagColor(e.target.value)}
                        className="w-5 h-5 rounded bg-transparent border-0 cursor-pointer"
                      />
                    </div>
                    <div className="flex items-center gap-1">
                      <select
                        value={newPoiTagParentId}
                        onChange={(e) => setNewPoiTagParentId(e.target.value)}
                        className="flex-1 px-2 py-1 rounded bg-slate-950 border border-slate-800 text-slate-300 text-[11px]"
                      >
                        <option value="">Root POI Tag (No Parent)</option>
                        {poiTags.map((t) => (
                          <option key={t.id} value={t.id}>
                            Subtag of: {formatPoiTagHierarchicalLabel(t)}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[11px] cursor-pointer"
                      >
                        +Add POI Tag
                      </button>
                    </div>
                  </form>
                </div>

                {/* 6. Map Zoom Visibility Thresholds */}
                <div className="border-t border-slate-800 pt-2.5 space-y-2">
                  <div className="text-[11px] font-bold text-slate-300">
                    MAP DETAIL VISIBILITY ZOOM THRESHOLDS
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400 bg-slate-950 p-2 rounded border border-slate-800">
                    <div className="space-y-1">
                      <div className="flex justify-between">
                        <span>Road Names:</span>
                        <span className="text-white font-mono">Zoom ≥ {roadNameMinZoom}</span>
                      </div>
                      <input
                        type="range"
                        min={6}
                        max={14}
                        step={1}
                        value={roadNameMinZoom}
                        onChange={(e) => setRoadNameMinZoom(Number(e.target.value))}
                        title="Minimum map zoom to display road names (always visible when road is selected)"
                        className="w-full accent-indigo-500"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between">
                        <span>Driving Arrows:</span>
                        <span className="text-white font-mono">Zoom ≥ {directionMinZoom}</span>
                      </div>
                      <input
                        type="range"
                        min={3}
                        max={12}
                        step={1}
                        value={directionMinZoom}
                        onChange={(e) => setDirectionMinZoom(Number(e.target.value))}
                        title="Minimum map zoom to display driving direction chevrons (always visible when road is selected)"
                        className="w-full accent-indigo-500"
                      />
                    </div>
                  </div>
                </div>

                {/* 7. Filtered Coverage Notes & Vector Lines List */}
                <div className="border-t border-slate-800 pt-2.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-300">
                      MATCHING COVERAGE NOTES &amp; LINES ({filteredRenderItems.length}/{annotations.length})
                    </span>
                  </div>
                  {filteredRenderItems.length === 0 ? (
                    <div className="text-[11px] text-slate-500 bg-slate-950 p-2 rounded border border-slate-800">
                      No coverage notes or vector lines match the active filters.
                    </div>
                  ) : (
                    <div className="bg-slate-950 p-1.5 rounded border border-slate-800 max-h-44 overflow-y-auto space-y-1">
                      {filteredRenderItems.map(({ ann }) => {
                        const targetCoord =
                          ann.position ||
                          (ann.points && ann.points[Math.floor(ann.points.length / 2)]);
                        const displayMonth =
                          ann.month !== undefined && ann.month >= 1 && ann.month <= 12
                            ? MONTH_LABELS[ann.month - 1]
                            : undefined;
                        const displayDate =
                          ann.captureDate ||
                          (displayMonth && ann.year
                            ? `${displayMonth} ${ann.year}`
                            : ann.year
                            ? String(ann.year)
                            : undefined);
                        return (
                          <button
                            key={ann.id}
                            type="button"
                            onClick={() => {
                              setSelectedAnnotationId(ann.id);
                              setSelectedAnnotationIds([ann.id]);
                              if (targetCoord) {
                                setFlyTarget({
                                  center: targetCoord,
                                  zoom: Math.max(mapZoom, 12),
                                  seq: Date.now(),
                                });
                              }
                            }}
                            className={`w-full text-left px-2 py-1 rounded border text-[10px] flex items-center justify-between gap-2 cursor-pointer transition ${
                              selectedAnnotationId === ann.id
                                ? 'bg-indigo-600/25 border-indigo-400 text-white'
                                : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: ann.color || '#38bdf8' }}
                              />
                              <span className="truncate font-semibold">
                                {ann.label ||
                                  ann.notes?.slice(0, 32) ||
                                  ann.roadName ||
                                  ann.type.replace('-', ' ')}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {ann.cameraGen && ann.cameraGen !== 'Unknown' && (
                                <span className="px-1 py-0.2 rounded bg-indigo-500/20 text-indigo-300 font-bold">
                                  {ann.cameraGen}
                                </span>
                              )}
                              {displayDate && (
                                <span className="px-1 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                                  {displayDate}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Section B: Official Street View Panorama Panel */}
            {showStreetViewPanel && (
              <div className="flex-1 flex flex-col min-h-[320px] border-b border-slate-800">
                <div className="px-3 py-2 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0" />
                    <div className="truncate">
                      <div className="text-xs font-bold text-white truncate">
                        {svMeta
                          ? svMeta.description ||
                            `${svMeta.lat.toFixed(5)}, ${svMeta.lng.toFixed(5)}`
                          : 'Official Street View'}
                      </div>
                      {svMeta && (
                        <div className="text-[10px] text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          {svMeta.captureDate && (
                            <span className="text-emerald-400 font-bold">
                              {svMeta.captureDate}
                              {svMeta.season ? ` (${svMeta.season})` : ''}
                            </span>
                          )}
                          {svMeta.cameraGen && svMeta.cameraGen !== 'Unknown' && (
                            <span className="text-indigo-300 font-bold">
                              {svMeta.cameraGen}
                            </span>
                          )}
                          {svMeta.regionName && (
                            <span className="text-slate-300">
                              {svMeta.regionName}
                              {svMeta.countryCode
                                ? ` [${svMeta.countryCode}]`
                                : ''}
                            </span>
                          )}
                          <span className="text-sky-300 font-bold">
                            Car: {formatCompassDirection(svMeta.carHeadingDeg)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {svMeta && (
                      <>
                        <button
                          type="button"
                          onClick={handleMarkOrUnmarkActiveSphere}
                          title={
                            markedSphereForActivePano
                              ? 'Delete Marked Coverage Sphere from Map'
                              : 'Mark (Keep) this Coverage Sphere on the Map'
                          }
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[10px] font-bold cursor-pointer ${
                            markedSphereForActivePano
                              ? 'bg-rose-500/20 border-rose-500/40 text-rose-300 hover:bg-rose-500/30'
                              : 'bg-amber-500/20 border-amber-500/40 text-amber-300 hover:bg-amber-500/30'
                          }`}
                        >
                          {markedSphereForActivePano ? (
                            <>
                              <Trash2 className="w-3 h-3" />
                              <span>Delete Sphere</span>
                            </>
                          ) : (
                            <>
                              <Bookmark className="w-3 h-3" />
                              <span>Mark Sphere</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setUseIframeFallback((v) => !v)}
                          title="Switch between Google Embed (Default) and Custom Spherical Viewer"
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold cursor-pointer"
                        >
                          {useIframeFallback ? 'Custom 360°' : 'Google Embed'}
                        </button>

                        <a
                          href={`https://www.google.com/maps/@?api=1&map_action=pano&pano=${encodeURIComponent(
                            svMeta.panoId
                          )}&viewpoint=${svMeta.lat},${
                            svMeta.lng
                          }&heading=${Math.round(svViewHeading)}&pitch=${Math.round(
                            svViewPitch
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold"
                        >
                          <span>Maps</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={closeTemporaryStreetView}
                      title="Close Street View (restores panel width if auto-expanded)"
                      className="p-1 rounded bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Road Step & Headlight Compass Controls for Embed Mode */}
                {svMeta && useIframeFallback && (
                  <div className="px-3 py-1.5 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[10px]">
                    <div className="flex items-center gap-1 flex-wrap">
                      <span className="text-slate-400 font-bold">Step Along Road:</span>
                      {(svMeta.neighborLinks || []).length === 0 ? (
                        <span className="text-slate-500">Single sphere</span>
                      ) : (
                        svMeta.neighborLinks.map((n) => (
                          <button
                            key={n.panoId}
                            type="button"
                            onClick={async () => {
                              if (n.lat !== undefined && n.lng !== undefined) {
                                await openStreetViewAt(n.lat, n.lng);
                              }
                            }}
                            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-indigo-600 text-slate-200 hover:text-white font-bold cursor-pointer"
                          >
                            Step {formatCompassDirection(n.headingDeg)}
                          </button>
                        ))
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-slate-400">Aim:</span>
                      {[
                        { label: 'N', deg: 0 },
                        { label: 'E', deg: 90 },
                        { label: 'S', deg: 180 },
                        { label: 'W', deg: 270 },
                        { label: 'Car', deg: svMeta.carHeadingDeg },
                      ].map((b) => (
                        <button
                          key={b.label}
                          type="button"
                          onClick={() => setSvViewHeading(b.deg)}
                          className={`px-1.5 py-0.5 rounded font-bold cursor-pointer ${
                            Math.abs(((svViewHeading - b.deg + 540) % 360) - 180) < 15
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-slate-800 text-slate-300 hover:text-white'
                          }`}
                        >
                          {b.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex-1 relative bg-slate-950 min-h-[280px]">
                  {svLoading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-slate-950/80 z-10 text-xs text-slate-300">
                      Loading official Google Street View panorama...
                    </div>
                  )}
                  {!svLoading && svStatusMessage && (
                    <div className="p-4 text-xs text-amber-300">
                      {svStatusMessage}
                    </div>
                  )}
                  {svMeta && !useIframeFallback && (
                    <StreetViewSphericalViewer
                      panoId={svMeta.panoId}
                      carHeadingDeg={svMeta.carHeadingDeg}
                      panoNorthDeg={svMeta.panoNorthDeg}
                      viewHeadingDeg={svViewHeading}
                      viewPitchDeg={svViewPitch}
                      worldSize={svMeta.worldSize}
                      neighborLinks={svMeta.neighborLinks}
                      onChangeViewAngle={(h, p) => {
                        setSvViewHeading(h);
                        setSvViewPitch(p);
                        if (markedSphereForActivePano) {
                          const next = annotations.map((a) =>
                            a.id === markedSphereForActivePano.id
                              ? { ...a, viewHeadingDeg: h, viewPitchDeg: p }
                              : a
                          );
                          setAnnotations(next);
                          saveNotebookAnnotations(activeNotebookId, next);
                        }
                      }}
                      onNavigateNeighbor={async (n) => {
                        if (n.lat !== undefined && n.lng !== undefined) {
                          await openStreetViewAt(n.lat, n.lng);
                        }
                      }}
                    />
                  )}
                  {svMeta && useIframeFallback && (
                    <iframe
                      key={`${svMeta.panoId}-${Math.round(svViewHeading)}`}
                      title="Google Street View Panorama"
                      src={`https://www.google.com/maps/embed?pb=!4v1700000000000!6m8!1m7!1s${encodeURIComponent(
                        svMeta.panoId
                      )}!2m2!1d${svMeta.lat}!2d${svMeta.lng}!3f${Math.round(
                        svViewHeading
                      )}!4f0!5f0.7820865974627469`}
                      className="w-full h-full border-0"
                      allowFullScreen
                    />
                  )}
                </div>
              </div>
            )}

            {/* Section C-Multi: Bulk Multi-Selection Inspector */}
            {selectedAnnotationsList.length > 1 && (
              <div className="p-3 space-y-3 text-xs border-b border-slate-800 bg-slate-950/60">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <div className="font-bold text-sky-300 uppercase flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      MULTI-SELECT ({selectedAnnotationsList.length} ITEMS)
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={deleteSelectedAnnotations}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold shadow cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete All ({selectedAnnotationsList.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAnnotationId(null);
                        setSelectedAnnotationIds([]);
                      }}
                      className="p-1 rounded bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Bulk Colour & Stroke Width */}
                <div className="space-y-1.5 bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                  <div className="text-[11px] font-bold text-slate-300">
                    Bulk Colour & Direction
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {ANNOTATION_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        title={`Set all selected to ${c.label}`}
                        onClick={() => updateSelectedAnnotation({ color: c.id })}
                        className="w-5 h-5 rounded-full border border-slate-700 hover:scale-110 transition cursor-pointer"
                        style={{ backgroundColor: c.id }}
                      />
                    ))}
                    <input
                      type="color"
                      defaultValue={activeColor}
                      onChange={(e) =>
                        updateSelectedAnnotation({ color: e.target.value })
                      }
                      title="Custom colour for all selected"
                      className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                    />
                  </div>
                  <div className="grid grid-cols-4 gap-1 pt-1">
                    {(
                      [
                        { id: 'forward', label: 'A → B' },
                        { id: 'reverse', label: 'B ← A' },
                        { id: 'both', label: 'A ↔ B' },
                        { id: 'none', label: 'No Arrow' },
                      ] as const
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() =>
                          updateSelectedAnnotation({ direction: d.id })
                        }
                        className="py-1 rounded font-bold text-[10px] border bg-slate-900 border-slate-800 text-slate-300 hover:text-white cursor-pointer"
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Bulk Tag Assignment & Strip Tags */}
                <div className="space-y-1.5 bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                  <div className="text-[11px] font-bold text-slate-300">
                    Bulk Tagging ({selectedAnnotationsList.length} selected)
                  </div>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={bulkTagIdToApply}
                      onChange={(e) => setBulkTagIdToApply(e.target.value)}
                      className="flex-1 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white text-[11px] outline-none"
                    >
                      <option value="">Choose Road Tag to apply...</option>
                      {tagTree.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!bulkTagIdToApply}
                      onClick={() => bulkApplyTagToSelected(bulkTagIdToApply)}
                      className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-bold text-[11px] cursor-pointer"
                    >
                      Apply Tag
                    </button>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={bulkClearTagsOnSelected}
                      className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300 text-[10px] font-bold cursor-pointer"
                    >
                      Clear All Tags on Selected
                    </button>
                    <button
                      type="button"
                      onClick={deleteAllAutoScannerItems}
                      className="px-2 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-[10px] font-bold cursor-pointer"
                    >
                      Strip Auto-Scanner Tags/Pins
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Section C: Selected Annotation Inspector */}
            {selectedAnnotation && selectedAnnotationsList.length <= 1 && (
              <div className="p-3 space-y-3 text-xs">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <div className="font-bold text-white uppercase">
                    {selectedAnnotation.type.replace('-', ' ')} INSPECTOR
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => deleteAnnotationById(selectedAnnotation.id)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25 text-[11px] font-bold cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedAnnotationId(null)}
                      className="p-1 rounded bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* 1. Road Notes Section FRONT & CENTER at the Top */}
                <div className="space-y-1.5 bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5" />
                      ROAD NOTES
                    </label>
                    {selectedAnnotation.notes && (
                      <span className="text-[10px] text-emerald-400 font-bold">
                        Saved
                      </span>
                    )}
                  </div>
                  <textarea
                    rows={4}
                    value={selectedAnnotation.notes || ''}
                    onChange={(e) =>
                      updateSelectedAnnotation({ notes: e.target.value })
                    }
                    placeholder="Road notes, observations, seasonal clues, poles, landscape..."
                    className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white outline-none focus:border-indigo-500 resize-y text-xs leading-relaxed"
                  />

                  {/* Coverage Gen / Month / Year Metadata Editor */}
                  <div className="grid grid-cols-3 gap-1.5 pt-1 text-[10px]">
                    <div>
                      <label className="block text-slate-400 mb-0.5">
                        Camera Gen
                      </label>
                      <select
                        value={selectedAnnotation.cameraGen || 'Unknown'}
                        onChange={(e) =>
                          updateSelectedAnnotation({
                            cameraGen: e.target.value as CameraGeneration,
                          })
                        }
                        className="w-full px-1.5 py-1 rounded bg-slate-900 border border-slate-700 text-white outline-none"
                      >
                        <option value="Unknown">Unknown</option>
                        {CAMERA_GEN_OPTIONS.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-0.5">
                        Month
                      </label>
                      <select
                        value={selectedAnnotation.month ?? ''}
                        onChange={(e) => {
                          const nextMonth = e.target.value
                            ? Number(e.target.value)
                            : undefined;
                          const effYear =
                            selectedAnnotation.year ??
                            (selectedAnnotation.captureDate
                              ? Number(selectedAnnotation.captureDate.split('-')[0])
                              : undefined);
                          const refLat =
                            selectedAnnotation.position?.[0] ??
                            selectedAnnotation.points?.[0]?.[0] ??
                            0;
                          updateSelectedAnnotation({
                            month: nextMonth,
                            captureDate:
                              effYear && nextMonth
                                ? `${effYear}-${String(nextMonth).padStart(2, '0')}`
                                : effYear
                                ? String(effYear)
                                : undefined,
                            season: nextMonth
                              ? computeHemisphereSeason(nextMonth, refLat)
                              : undefined,
                          });
                        }}
                        className="w-full px-1.5 py-1 rounded bg-slate-900 border border-slate-700 text-white outline-none"
                      >
                        <option value="">—</option>
                        {MONTH_LABELS.map((mName, idx) => (
                          <option key={mName} value={idx + 1}>
                            {idx + 1} - {mName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-0.5">
                        Year
                      </label>
                      <select
                        value={selectedAnnotation.year ?? ''}
                        onChange={(e) => {
                          const nextYear = e.target.value
                            ? Number(e.target.value)
                            : undefined;
                          const effMonth =
                            selectedAnnotation.month ??
                            (selectedAnnotation.captureDate
                              ? Number(selectedAnnotation.captureDate.split('-')[1])
                              : undefined);
                          updateSelectedAnnotation({
                            year: nextYear,
                            captureDate:
                              nextYear && effMonth && Number.isFinite(effMonth)
                                ? `${nextYear}-${String(effMonth).padStart(2, '0')}`
                                : nextYear
                                ? String(nextYear)
                                : undefined,
                          });
                        }}
                        className="w-full px-1.5 py-1 rounded bg-slate-900 border border-slate-700 text-white outline-none"
                      >
                        <option value="">—</option>
                        {STANDARD_SV_YEARS.map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* 2. Expandable Tagging, Direction, Side Lines & Details Drawer */}
                <div className="border border-slate-800 rounded-lg overflow-hidden bg-slate-950/60">
                  <button
                    type="button"
                    onClick={() => setShowInspectorDetails((v) => !v)}
                    className="w-full px-3 py-2 bg-slate-950 hover:bg-slate-900/80 flex items-center justify-between text-left font-bold text-slate-300 text-xs cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Tagging, Direction & Side Lines</span>
                    </div>
                    <div className="flex items-center gap-1 text-[11px] text-slate-400">
                      <span>{showInspectorDetails ? 'Collapse' : 'Expand'}</span>
                      {showInspectorDetails ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </div>
                  </button>

                  {showInspectorDetails && (
                    <div className="p-3 space-y-3 bg-slate-900/90 border-t border-slate-800">
                      {/* Label & Custom Color Input */}
                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-slate-300">
                          Label & Colour
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="color"
                            value={selectedAnnotation.color || '#38bdf8'}
                            onChange={(e) =>
                              updateSelectedAnnotation({ color: e.target.value })
                            }
                            title="Change annotation colour"
                            className="w-7 h-7 rounded bg-transparent border-0 cursor-pointer shrink-0"
                          />
                          <input
                            type="text"
                            value={selectedAnnotation.label || ''}
                            onChange={(e) =>
                              updateSelectedAnnotation({ label: e.target.value })
                            }
                            placeholder="Label..."
                            className="flex-1 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 text-white outline-none focus:border-indigo-500"
                          />
                        </div>
                      </div>

                      {/* Driving Direction Arrows */}
                      {(selectedAnnotation.type === 'road-stretch' ||
                        selectedAnnotation.type === 'freehand') && (
                        <div className="space-y-1">
                          <label className="block text-[11px] font-bold text-slate-300">
                            Driving Direction Arrows
                          </label>
                          <div className="grid grid-cols-4 gap-1">
                            {(
                              [
                                { id: 'forward', label: 'A → B' },
                                { id: 'reverse', label: 'B ← A' },
                                { id: 'both', label: 'A ↔ B' },
                                { id: 'none', label: 'None' },
                              ] as const
                            ).map((d) => (
                              <button
                                key={d.id}
                                type="button"
                                onClick={() =>
                                  updateSelectedAnnotation({ direction: d.id })
                                }
                                className={`py-1 rounded font-bold text-[11px] border cursor-pointer ${
                                  (selectedAnnotation.direction || 'none') === d.id
                                    ? 'bg-indigo-600 border-indigo-400 text-white'
                                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                                }`}
                              >
                                {d.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Points of Interest (POIs) Manager on Road Stretch */}
                      {selectedAnnotation.type === 'road-stretch' &&
                        selectedAnnotation.points && (
                          <div className="space-y-2 bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-slate-300">
                                POINTS OF INTEREST (
                                {(selectedAnnotation.roadPois || []).length})
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const existing = selectedAnnotation.roadPois || [];
                                  const frac = 0.5;
                                  const pos = interpolatePointOnPolylineByFraction(
                                    selectedAnnotation.points!,
                                    frac
                                  );
                                  const nextPoi: RoadPointOfInterest = {
                                    id: `poi-${Date.now()}`,
                                    label: `P${existing.length + 1}`,
                                    frac,
                                    position: pos,
                                    color: activeColor,
                                    tagIds: [],
                                    autoSelectedTagIds: [],
                                  };
                                  updateSelectedAnnotation({
                                    roadPois: [...existing, nextPoi].sort(
                                      (a, b) => a.frac - b.frac
                                    ),
                                  });
                                }}
                                className="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold cursor-pointer"
                              >
                                +Add POI
                              </button>
                            </div>

                            {(selectedAnnotation.roadPois || []).length === 0 ? (
                              <div className="text-[10px] text-slate-500">
                                Use the "Road POI" tool to click on this road stretch,
                                or click "+Add POI" above.
                              </div>
                            ) : (
                              <div className="space-y-1.5">
                                {(selectedAnnotation.roadPois || []).map((poi) => (
                                  <div
                                    key={poi.id}
                                    className="p-2 rounded bg-slate-900 border border-slate-800 space-y-1.5 text-[11px]"
                                  >
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="color"
                                        value={poi.color || '#ffffff'}
                                        onChange={(e) => {
                                          const next = (
                                            selectedAnnotation.roadPois || []
                                          ).map((p) =>
                                            p.id === poi.id
                                              ? { ...p, color: e.target.value }
                                              : p
                                          );
                                          updateSelectedAnnotation({ roadPois: next });
                                        }}
                                        className="w-4 h-4 rounded bg-transparent border-0 cursor-pointer"
                                      />
                                      <input
                                        type="text"
                                        value={poi.label}
                                        onChange={(e) => {
                                          const next = (
                                            selectedAnnotation.roadPois || []
                                          ).map((p) =>
                                            p.id === poi.id
                                              ? { ...p, label: e.target.value }
                                              : p
                                          );
                                          updateSelectedAnnotation({ roadPois: next });
                                        }}
                                        placeholder="POI label..."
                                        className="flex-1 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-white text-[11px] outline-none"
                                      />
                                      <span className="text-[10px] text-slate-400">
                                        {Math.round(poi.frac * 100)}%
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const next = (
                                            selectedAnnotation.roadPois || []
                                          ).filter((p) => p.id !== poi.id);
                                          updateSelectedAnnotation({ roadPois: next });
                                        }}
                                        className="text-slate-500 hover:text-rose-400 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                    <input
                                      type="range"
                                      min={0}
                                      max={1}
                                      step={0.01}
                                      value={poi.frac}
                                      onChange={(e) => {
                                        const f = Number(e.target.value);
                                        const pos =
                                          interpolatePointOnPolylineByFraction(
                                            selectedAnnotation.points!,
                                            f
                                          );
                                        const next = (
                                          selectedAnnotation.roadPois || []
                                        )
                                          .map((p) =>
                                            p.id === poi.id
                                              ? { ...p, frac: f, position: pos }
                                              : p
                                          )
                                          .sort((a, b) => a.frac - b.frac);
                                        updateSelectedAnnotation({ roadPois: next });
                                      }}
                                      className="w-full accent-indigo-500"
                                    />
                                    {poiTags.length > 0 && (
                                      <div className="pt-1 border-t border-slate-800/80">
                                        <div className="text-[10px] text-slate-400 mb-1">
                                          POI Tags:
                                        </div>
                                        <div className="max-h-24 overflow-y-auto space-y-0.5">
                                          {renderPoiTagTreeNodes(
                                            null,
                                            0,
                                            'assign-poi',
                                            poi
                                          )}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                      {/* Road Stretch Side Lines Manager */}
                      {selectedAnnotation.type === 'road-stretch' && (
                        <div className="space-y-2 bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                          <div className="flex items-center justify-between flex-wrap gap-1">
                            <span className="text-[11px] font-bold text-slate-300">
                              SIDE LINES ({(selectedAnnotation.sideLines || []).length})
                            </span>
                            {sideLineTags.length > 0 && (
                              <div className="flex items-center gap-1 flex-wrap">
                                {(
                                  [
                                    { side: 'left', label: '+Left' },
                                    { side: 'right', label: '+Right' },
                                    { side: 'both', label: '+Both Sides' },
                                    { side: 'on-road', label: '+Along Road' },
                                  ] as const
                                ).map((btn) => (
                                  <button
                                    key={btn.side}
                                    type="button"
                                    onClick={() => {
                                      const tagId =
                                        activeSideLineTagId || sideLineTags[0].id;
                                      const autoSel = toggleTagWithAutoAncestors(
                                        tagId,
                                        [],
                                        [],
                                        sideLineTags
                                      );
                                      const nextSl: RoadSideLineAttachment = {
                                        id: `sl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                                        sideLineTagId: tagId,
                                        tagIds: autoSel.selectedIds,
                                        autoSelectedTagIds: autoSel.autoSelectedIds,
                                        side: btn.side,
                                        startFrac: 0,
                                        endFrac: 1,
                                      };
                                      updateSelectedAnnotation({
                                        sideLines: [
                                          ...(selectedAnnotation.sideLines || []),
                                          nextSl,
                                        ],
                                      });
                                    }}
                                    className="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold cursor-pointer"
                                  >
                                    {btn.label}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          {(selectedAnnotation.sideLines || []).map((sl) => {
                            const slTagIds =
                              sl.tagIds && sl.tagIds.length > 0
                                ? sl.tagIds
                                : [sl.sideLineTagId];
                            const explicitLeafIds = slTagIds.filter(
                              (id) => !(sl.autoSelectedTagIds || []).includes(id)
                            );
                            const primaryTagId =
                              explicitLeafIds[0] || sl.sideLineTagId;
                            const def = sideLineTagById.get(primaryTagId);
                            const effectiveColor =
                              sl.customColor || def?.color || '#ffffff';
                            const pois = selectedAnnotation.roadPois || [];
                            const [effStart, effEnd] = resolveSideLineFractions(
                              sl,
                              pois
                            );

                            return (
                              <div
                                key={sl.id}
                                className="p-2 rounded bg-slate-900 border border-slate-800 space-y-2 text-[11px]"
                                style={{
                                  borderLeft: `4px solid ${effectiveColor}`,
                                }}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="inline-flex rounded bg-slate-950 p-0.5 border border-slate-800 text-[10px]">
                                    {(
                                      [
                                        { id: 'left', label: 'Left' },
                                        { id: 'right', label: 'Right' },
                                        { id: 'both', label: 'Both Sides' },
                                        { id: 'on-road', label: 'Along Road' },
                                      ] as const
                                    ).map((sOpt) => (
                                      <button
                                        key={sOpt.id}
                                        type="button"
                                        onClick={() => {
                                          const next = (
                                            selectedAnnotation.sideLines || []
                                          ).map((item) =>
                                            item.id === sl.id
                                              ? { ...item, side: sOpt.id }
                                              : item
                                          );
                                          updateSelectedAnnotation({
                                            sideLines: next,
                                          });
                                        }}
                                        className={`px-1.5 py-0.5 rounded font-bold cursor-pointer ${
                                          sl.side === sOpt.id
                                            ? 'bg-indigo-600 text-white'
                                            : 'text-slate-400 hover:text-white'
                                        }`}
                                      >
                                        {sOpt.label}
                                      </button>
                                    ))}
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = (
                                        selectedAnnotation.sideLines || []
                                      ).filter((item) => item.id !== sl.id);
                                      updateSelectedAnnotation({ sideLines: next });
                                    }}
                                    className="text-slate-500 hover:text-rose-400 cursor-pointer shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                {/* Side Line Tag Tree Checkboxes (unified with Road Tags) */}
                                <div className="bg-slate-950 p-1.5 rounded border border-slate-800 max-h-32 overflow-y-auto space-y-0.5">
                                  {renderSideLineTagTreeNodes(
                                    null,
                                    0,
                                    'assign-sideline',
                                    sl
                                  )}
                                </div>

                                {/* Custom Name / Label & Custom Colour Override for this Side Line */}
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="color"
                                    value={effectiveColor}
                                    onChange={(e) => {
                                      const next = (
                                        selectedAnnotation.sideLines || []
                                      ).map((item) =>
                                        item.id === sl.id
                                          ? { ...item, customColor: e.target.value }
                                          : item
                                      );
                                      updateSelectedAnnotation({ sideLines: next });
                                    }}
                                    title="Re-colour this side line"
                                    className="w-5 h-5 rounded bg-transparent border-0 cursor-pointer shrink-0"
                                  />
                                  <input
                                    type="text"
                                    value={sl.label ?? ''}
                                    onChange={(e) => {
                                      const next = (
                                        selectedAnnotation.sideLines || []
                                      ).map((item) =>
                                        item.id === sl.id
                                          ? { ...item, label: e.target.value }
                                          : item
                                      );
                                      updateSelectedAnnotation({ sideLines: next });
                                    }}
                                    placeholder={
                                      def
                                        ? `Custom name (default: ${def.name})...`
                                        : 'Side line name...'
                                    }
                                    className="flex-1 px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-white text-[11px] outline-none"
                                  />
                                  {sl.customColor && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const next = (
                                          selectedAnnotation.sideLines || []
                                        ).map((item) =>
                                          item.id === sl.id
                                            ? { ...item, customColor: undefined }
                                            : item
                                        );
                                        updateSelectedAnnotation({ sideLines: next });
                                      }}
                                      title="Reset to tag default colour"
                                      className="text-[10px] text-slate-400 hover:text-white cursor-pointer"
                                    >
                                      Reset
                                    </button>
                                  )}
                                </div>

                                {pois.length > 0 && (
                                  <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                                    <div>
                                      <span className="text-slate-400 block mb-0.5">
                                        From Boundary:
                                      </span>
                                      <select
                                        value={
                                          sl.startPoiId
                                            ? `poi:${sl.startPoiId}`
                                            : sl.startFrac === 0
                                            ? 'start'
                                            : 'custom'
                                        }
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          const next = (
                                            selectedAnnotation.sideLines || []
                                          ).map((item) => {
                                            if (item.id !== sl.id) return item;
                                            if (val === 'start') {
                                              return {
                                                ...item,
                                                startPoiId: undefined,
                                                startFrac: 0,
                                              };
                                            }
                                            if (val.startsWith('poi:')) {
                                              const pid = val.slice(4);
                                              const found = pois.find(
                                                (p) => p.id === pid
                                              );
                                              return {
                                                ...item,
                                                startPoiId: pid,
                                                startFrac: found
                                                  ? found.frac
                                                  : item.startFrac,
                                              };
                                            }
                                            return { ...item, startPoiId: undefined };
                                          });
                                          updateSelectedAnnotation({ sideLines: next });
                                        }}
                                        className="w-full bg-slate-950 border border-slate-700 rounded px-1 py-0.5 text-white"
                                      >
                                        <option value="start">Road Start (0%)</option>
                                        {pois.map((p) => (
                                          <option key={p.id} value={`poi:${p.id}`}>
                                            POI: {p.label} ({Math.round(p.frac * 100)}%)
                                          </option>
                                        ))}
                                        <option value="custom">
                                          Custom % ({Math.round(effStart * 100)}%)
                                        </option>
                                      </select>
                                    </div>

                                    <div>
                                      <span className="text-slate-400 block mb-0.5">
                                        To Boundary:
                                      </span>
                                      <select
                                        value={
                                          sl.endPoiId
                                            ? `poi:${sl.endPoiId}`
                                            : sl.endFrac === 1
                                            ? 'end'
                                            : 'custom'
                                        }
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          const next = (
                                            selectedAnnotation.sideLines || []
                                          ).map((item) => {
                                            if (item.id !== sl.id) return item;
                                            if (val === 'end') {
                                              return {
                                                ...item,
                                                endPoiId: undefined,
                                                endFrac: 1,
                                              };
                                            }
                                            if (val.startsWith('poi:')) {
                                              const pid = val.slice(4);
                                              const found = pois.find(
                                                (p) => p.id === pid
                                              );
                                              return {
                                                ...item,
                                                endPoiId: pid,
                                                endFrac: found
                                                  ? found.frac
                                                  : item.endFrac,
                                              };
                                            }
                                            return { ...item, endPoiId: undefined };
                                          });
                                          updateSelectedAnnotation({ sideLines: next });
                                        }}
                                        className="w-full bg-slate-950 border border-slate-700 rounded px-1 py-0.5 text-white"
                                      >
                                        <option value="end">Road End (100%)</option>
                                        {pois.map((p) => (
                                          <option key={p.id} value={`poi:${p.id}`}>
                                            POI: {p.label} ({Math.round(p.frac * 100)}%)
                                          </option>
                                        ))}
                                        <option value="custom">
                                          Custom % ({Math.round(effEnd * 100)}%)
                                        </option>
                                      </select>
                                    </div>
                                  </div>
                                )}

                                <div className="flex items-center gap-2 text-[10px] text-slate-400">
                                  <span>Start {Math.round(effStart * 100)}%</span>
                                  <input
                                    type="range"
                                    min={0}
                                    max={0.98}
                                    step={0.01}
                                    value={effStart}
                                    onChange={(e) => {
                                      const v = Math.min(
                                        Number(e.target.value),
                                        effEnd - 0.01
                                      );
                                      const next = (
                                        selectedAnnotation.sideLines || []
                                      ).map((item) =>
                                        item.id === sl.id
                                          ? {
                                              ...item,
                                              startPoiId: undefined,
                                              startFrac: v,
                                            }
                                          : item
                                      );
                                      updateSelectedAnnotation({ sideLines: next });
                                    }}
                                    className="flex-1 accent-indigo-500"
                                  />
                                  <span>End {Math.round(effEnd * 100)}%</span>
                                  <input
                                    type="range"
                                    min={0.02}
                                    max={1}
                                    step={0.01}
                                    value={effEnd}
                                    onChange={(e) => {
                                      const v = Math.max(
                                        Number(e.target.value),
                                        effStart + 0.01
                                      );
                                      const next = (
                                        selectedAnnotation.sideLines || []
                                      ).map((item) =>
                                        item.id === sl.id
                                          ? {
                                              ...item,
                                              endPoiId: undefined,
                                              endFrac: v,
                                            }
                                          : item
                                      );
                                      updateSelectedAnnotation({ sideLines: next });
                                    }}
                                    className="flex-1 accent-indigo-500"
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Auto-Pre-Tags, Nadir Crop, Sketch Canvas & POI Tags for Pins */}
                      {selectedAnnotation.type === 'pin' && (
                        <>
                          <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-bold text-indigo-300 uppercase">
                                Auto-Detected Coverage Pre-Tags
                              </span>
                              {selectedAnnotation.position && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openStreetViewAt(
                                      selectedAnnotation.position![0],
                                      selectedAnnotation.position![1]
                                    )
                                  }
                                  className="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  Open Street View
                                </button>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                              {selectedAnnotation.cameraGen && (
                                <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 font-bold">
                                  {selectedAnnotation.cameraGen}
                                </span>
                              )}
                              {selectedAnnotation.captureDate && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold">
                                  {selectedAnnotation.captureDate}
                                  {selectedAnnotation.season
                                    ? ` · ${selectedAnnotation.season}`
                                    : ''}
                                </span>
                              )}
                              {selectedAnnotation.carHeadingDeg !== undefined && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-500/40 text-sky-300 font-bold">
                                  Car: {formatCompassDirection(selectedAnnotation.carHeadingDeg)}
                                </span>
                              )}
                              {(selectedAnnotation.autoCarLabel ||
                                selectedAnnotation.autoCarColor) && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold">
                                  {selectedAnnotation.autoCarLabel ||
                                    selectedAnnotation.autoCarColor}
                                </span>
                              )}
                              {(selectedAnnotation.regionName ||
                                selectedAnnotation.countryCode) && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
                                  {[
                                    selectedAnnotation.regionName,
                                    selectedAnnotation.countryCode,
                                  ]
                                    .filter(Boolean)
                                    .join(', ')}
                                </span>
                              )}
                            </div>

                            {selectedAnnotation.nadirCropDataUrl && (
                              <div className="flex items-center gap-2 pt-1">
                                <img
                                  src={selectedAnnotation.nadirCropDataUrl}
                                  alt="Car Nadir"
                                  className="w-12 h-12 rounded border border-slate-700 object-cover"
                                />
                                <div className="text-[10px] text-slate-400">
                                  <div>Car-Aligned Nadir Crop (128×128)</div>
                                  {selectedAnnotation.autoCarConfidence !== undefined && (
                                    <div className="text-emerald-400 font-bold">
                                      Confidence:{' '}
                                      {Math.round(selectedAnnotation.autoCarConfidence * 100)}%
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>

                          <PinSketchCanvas
                            value={selectedAnnotation.sketchDataUrl}
                            onChange={(dataUrl) =>
                              updateSelectedAnnotation({ sketchDataUrl: dataUrl })
                            }
                          />
                          {poiTags.length > 0 && (
                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-slate-300">
                                Assigned POI Tags
                              </label>
                              <div className="bg-slate-950 p-2 rounded border border-slate-800 max-h-28 overflow-y-auto">
                                {renderPoiTagTreeNodes(null, 0, 'assign-pin')}
                              </div>
                            </div>
                          )}
                        </>
                      )}

                      {/* Assign Tags from Tag Tree */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-bold text-slate-300">
                            Assigned Road Tags
                          </label>
                          <button
                            type="button"
                            onClick={() => setShowTagManagerPanel(true)}
                            className="text-[10px] text-indigo-400 hover:underline cursor-pointer"
                          >
                            Open Tags & Filters
                          </button>
                        </div>
                        {tagTree.length === 0 ? (
                          <div className="text-[11px] text-slate-500">
                            Open "Tags & Filters" to create your Tag Tree.
                          </div>
                        ) : (
                          <div className="bg-slate-950 p-2 rounded border border-slate-800 max-h-36 overflow-y-auto">
                            {renderTagTreeNodes(null, 0, 'assign')}
                          </div>
                        )}
                      </div>

                      {/* Automatically Extracted Official Metadata Spans along Road Stretch */}
                      {selectedAnnotation.autoMetaSpans &&
                        selectedAnnotation.autoMetaSpans.length > 0 && (
                          <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 space-y-1.5">
                            <div className="text-[10px] font-bold text-slate-400 uppercase">
                              Auto-Detected Official Coverage Spans (
                              {selectedAnnotation.autoMetaSpans.length})
                            </div>
                            <div className="space-y-1 max-h-28 overflow-y-auto">
                              {selectedAnnotation.autoMetaSpans.map((sp, i) => (
                                <div
                                  key={`${sp.panoId}-${i}`}
                                  className="flex flex-wrap items-center justify-between gap-1 text-[10px] bg-slate-900 px-2 py-1 rounded border border-slate-800"
                                >
                                  <span className="font-bold text-slate-300">
                                    {Math.round(sp.startFrac * 100)}%–
                                    {Math.round(sp.endFrac * 100)}%
                                  </span>
                                  <span className="text-emerald-400 font-bold">
                                    {sp.captureDate || 'Unknown Date'}
                                    {sp.season ? ` · ${sp.season}` : ''}
                                  </span>
                                  <span className="text-indigo-300 font-bold">
                                    {sp.cameraGen || ''}
                                  </span>
                                  <span className="text-slate-400 truncate max-w-[160px]">
                                    {[sp.regionName, sp.countryCode]
                                      .filter(Boolean)
                                      .join(', ')}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Meta Map & Infographic Image Generator Modal */}
      <CoverageMapGeneratorModal
        isOpen={showImageGeneratorModal}
        onClose={() => setShowImageGeneratorModal(false)}
        annotations={annotations}
        tagTree={tagTree}
        sideLineTags={sideLineTags}
        poiTags={poiTags}
        currentViewportBounds={currentViewportBounds}
      />
    </div>
  );
};
