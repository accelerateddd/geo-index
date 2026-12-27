export type QuizCategory =
  | 'subdivisions'
  | 'niche-subdivisions'
  | 'flags'
  | 'landscapes'
  | 'cities'
  | 'special'
  | 'mega'
  | 'leisure';

export type QuizMode = 'type-highlighted' | 'click-named' | 'list-all' | 'learn';

export type TypingMatchMode = 'enter-submit' | 'instant-match';

export type CityPopulationBasis = 'metro' | 'city-proper';

export type MegaDisambiguationMode = 'prompt-wider-region' | 'click-active-region';

export type MapDisplayStyle =
  | 'all-outlines' // Standard: subdivision outlines visible (or isolated target if isolateTargetInCountry is true)
  | 'minefield-no-outlines' // Click mode variant: only outer country/continent border visible, no internal outlines
  | 'centroid-dot' // Country outline visible, subdivisions replaced by centroid dots (or single dot if isolateTargetInCountry is true)
  | 'isolated-outline-in-country' // Legacy alias for all-outlines + isolateTargetInCountry=true
  | 'isolated-shape' // No map, just a high-def picture/SVG of the target subdivision shape (Type only)
  | 'unit-vectors' // No shape drawn; unit vectors from centroid to N closest centroids with labels (Type only)
  | 'neighbor-deduction' // Drill mode: list of bordering subdivisions (minimal disambiguating set or all) -> type target
  | 'gmaps-pinpoint'; // Drill mode: standard Google Map with no outlines -> click inside or close to boundary for distance score

export type ListAllDisplayStyle =
  | 'map-outlines' // Standard map with all outlines visible; fills in as you list items
  | 'map-reveal-borders' // No internal borders shown until an item is named, then that region appears
  | 'no-map-list'; // No map at all; items are listed into an on-screen text table

export type ListAllOrderMode =
  | 'named-order' // Default: items appear in the order you name them (1..N)
  | 'alphabetical' // Easier: slots are ordered A-Z so blank slots between named items give alphabetical hints
  | 'blind'; // Hardest: no progress or named list is shown, and quiz only ends when you press Submit

export type FlagDisplayMode = 'standard' | 'filtered' | 'pie-chart';

export type RealWorldFlagScene =
  | 'random'
  | 'flagpole-sky'
  | 'balcony-hang'
  | 'roadside-pole'
  | 'drooping-pole'
  | 'street-bunting'
  | 'window-sill'
  | 'car-window'
  | 'boat-stern'
  | 'desk-stand'
  | 'fence-banner';

export type HangingFlagFoldLevel = 'random' | 'gentle' | 'windy' | 'extreme';

export type FlagFilterId =
  | 'hanging-flag'
  | 'streetview-blur'
  | 'pixelate'
  | 'swirl'
  | 'grayscale'
  | 'colorblind-deuteranopia'
  | 'colorblind-tritanopia'
  | 'invert'
  | 'hue-shift'
  | 'wave'
  | 'kaleidoscope'
  | 'slice-shuffle'
  | 'edge-detect';

export type NativeScriptDisplayMode = 'off' | 'native-only' | 'both';

export interface QuizPlaySettings {
  mode: QuizMode;
  typingMatchMode: TypingMatchMode;
  mapDisplayStyle: MapDisplayStyle;
  /** Sub-setting for 'all-outlines' and 'centroid-dot': only show the active target outline/centroid inside the country border */
  isolateTargetInCountry?: boolean;
  vectorNeighborsCount: number; // Customisable N for unit-vectors mode (1 to totalItems - 1)
  randomRotation?: boolean; // Optional random rotation/alignment for isolated-shape mode
  /** For neighbor-deduction mode: show minimum bordering set needed to disambiguate, or all neighbors */
  neighborDeductionScope?: 'minimal' | 'all';
  // List-All mode settings:
  listAllDisplayStyle?: ListAllDisplayStyle;
  listAllShowOuterBorder?: boolean; // For 'map-reveal-borders': whether to show outer country/continent outline
  listAllOrderMode?: ListAllOrderMode; // For 'no-map-list': 'named-order' | 'alphabetical' | 'blind'
  // Learn mode settings:
  learnClusterCount?: number; // Number of regional bunches/sub-quizzes N (1 = no split, 2..25 = N contiguous regional clusters)
  // Mega quiz settings:
  megaDisambiguationMode?: MegaDisambiguationMode; // 'prompt-wider-region' | 'click-active-region'
  // Flag / License Plate mode settings:
  flagDisplayMode?: FlagDisplayMode; // Display mode for flag/plate type quizzes
  flagFilters?: FlagFilterId[]; // Active layered filters when flagDisplayMode === 'filtered'
  /** Street View camera blur intensity (0..100) */
  flagStreetViewIntensity?: number;
  /** Street View camera pixelation intensity (0..100) */
  flagStreetViewPixelation?: number;
  /** Real-world hanging flag scene selector when 'hanging-flag' filter is active */
  flagRealWorldScene?: RealWorldFlagScene;
  /** Fold/wave intensity when 'hanging-flag' filter is active */
  flagHangingFoldLevel?: HangingFlagFoldLevel;
  /** Max click attempts per target in Click mode (1 = default strict, 0 = infinite) */
  maxClickAttempts?: number;
  /** Optional decoy ratio for Click mode (0 = off, 0.15 = 15%, 0.30 = 30%) */
  clickDecoyRatio?: number;
  /** Which completed regions remain highlighted in Click mode: 'last' (default), 'none', 'mistakes', or 'all' */
  clickCompletedHighlight?: 'last' | 'none' | 'mistakes' | 'all';
  /** In Click mode, split grouped multi-code items (e.g. "404 / 678 / 470") into individual prompts that each click the parent polygon */
  clickSplitGroupedTerms?: boolean;
  /** When clickSplitGroupedTerms is true and a term appears in multiple polygons (e.g. 878 in 412/878 & 724/878): 'all' (default) waits for all matching polygons; 'any' accepts any one */
  clickIndividualTermMatch?: 'all' | 'any';
  /** Auto-reset zoom back out after each click in Google Map Pinpoint mode */
  pinpointResetZoom?: boolean;
  /** Use Google Map Pinpoint distance-based scoring for No-Outlines Minefield */
  minefieldDistanceScoring?: boolean;
  /** For discontinuous polygon datasets (e.g. Argentine Localidades Censales): 'polygons' | 'points' | 'voronoi' */
  discontinuousDisplayMode?: 'polygons' | 'points' | 'voronoi';
  /** When discontinuousDisplayMode === 'points', scale dot radius by population or polygon area */
  discontinuousScaleBySize?: boolean;
  /** When discontinuousDisplayMode === 'voronoi': 'smooth' (clean Lloyd-relaxed centroid covering, default) | 'exact' (boundary-distance Voronoi) */
  voronoiStyle?: 'smooth' | 'exact';
  /** When discontinuousDisplayMode === 'voronoi' on Mega Quiz: true = conform strictly to province borders (default), false = unconstrained cross-border Voronoi */
  voronoiConformBorders?: boolean;
  // Special Top-N Cities Relative Position Quiz settings:
  specialCitiesCount?: number; // N largest cities to plot (3 to 12)
  showCapitalStar?: boolean; // Show star for capital city
  showRelativePopulation?: boolean; // Scale dot radius by sqrt(pop) and display rank #1..#N
  showAbsolutePopulation?: boolean; // Display absolute population of each city (e.g. 5.3M, 420k)
  cityPopulationBasis?: CityPopulationBasis; // 'metro' (default) | 'city-proper'
  scaleCitiesByPopulation?: boolean; // Legacy compatibility flag
  showScaleReference?: boolean; // Show corner non-country geographical reference silhouette at matching scale
  showBroaderRegionBorders?: boolean; // Slightly highlight borders of broader sub-regions (enabled by default)
  /** Show broader dotted outline + faint clickable infill around small or disjoint island/exclave subdivisions */
  showDisjointHalos?: boolean;
  /** Native script / local spelling display mode across Click & Type quizzes */
  nativeScriptMode?: NativeScriptDisplayMode;
  /** Cycle through diverse font styles when Native Script mode is enabled in Click quizzes */
  randomNativeFont?: boolean;
  /** Include parent/higher-level division in item names when natural partitions exist (e.g. "Kota Pekanbaru, Riau") */
  includeParentRegion?: boolean;
  /** Whether to show full parent region name or customizable 2-letter abbreviation when includeParentRegion is on */
  parentRegionFormat?: 'full' | 'abbrev';
  /** Selected digit prefix level for Area Code quizzes (1 = 1st digit e.g. 9s, 2 = 2 digits, 3 = 3 digits) */
  areaCodeDigitLevel?: 1 | 2 | 3;
}

export type QuizFormat =
  | 'map-polygon'
  | 'map-point'
  | 'flag'
  | 'special-country-cities'
  | 'periodic-table'
  | 'script-reading'
  | 'language-id'
  | 'spanish-road-prefixes';

export interface CityPointItem {
  name: string;
  lat: number;
  lng: number;
  stateOrRegion?: string;
  population?: number;
  aliases?: string[];
}

export interface FlagQuizItem {
  name: string;
  imageUrl: string;
  iconUrl?: string;
  code?: string;
  subtext?: string;
  aliases?: string[];
}

export interface SpecialCountryCityEntry {
  name: string;
  lat: number;
  lng: number;
  population: number;
  isCapital: boolean;
}

export interface SpecialCountryCitiesItem {
  iso3: string;
  iso2?: string;
  countryName: string;
  aliases?: string[];
  /** Top cities by Metropolitan Area (default) */
  cities: SpecialCountryCityEntry[];
  /** Top cities by City Proper (administrative municipality boundary) */
  citiesProper?: SpecialCountryCityEntry[];
}

export interface MegaSynthesisSlot {
  slotKey: string;
  slotLabel: string;
  defaultQuizId: string;
  candidateQuizIds: string[];
}

export interface MegaQuizProgressSnapshot {
  quizId: string;
  updatedAt: number;
  elapsedSeconds: number;
  namedOrderList: string[];
  namedTimestamps: Record<string, number>;
  slotOverrides: Record<string, string>;
  activeSlotKey: string | null;
}

export interface QuizConfig {
  id: string;
  title: string;
  category: QuizCategory;
  format?: QuizFormat; // defaults to 'map-polygon'
  countryOrRegion: string;
  /** Path to GeoJSON in public/data or inline custom GeoJSON stored in IndexedDB/localStorage */
  geoJsonUrl?: string;
  /** Optional pre-generated Voronoi covering GeoJSON for discontinuous region quizzes */
  voronoiGeoJsonUrl?: string;
  /** Optional pre-generated clean smooth (Lloyd-relaxed centroid) Voronoi covering GeoJSON */
  smoothVoronoiGeoJsonUrl?: string;
  /** Marks a polygon dataset as discontinuous (enables Polygons / Points / Voronoi Covering display options) */
  isDiscontinuous?: boolean;
  /** Optional background boundary GeoJSON for point/city or river quizzes */
  backgroundGeoJsonUrl?: string;
  /** Optional municipal/city boundary GeoJSON for county seats (rendered inside county polygons) */
  seatBoundariesGeoJsonUrl?: string;
  /** Optional URL for special quiz datasets */
  specialDataUrl?: string;
  /** Key into SCRIPT_DATASETS when format === 'script-reading' */
  scriptDatasetId?: string;
  /** Key into LANGUAGE_ID_PRESETS when format === 'language-id' */
  languagePresetId?: string;
  /** Optional small flag icon path to display next to the quiz in lists/selectors */
  iconFlagUrl?: string;
  customGeoJson?: GeoJSON.FeatureCollection;
  /** Which property inside feature.properties holds the primary name */
  nameProperty?: string;
  /** Optional property filter to slice a single GeoJSON into sub-quizzes (e.g. adm1_name === 'Central') */
  filterProperty?: string;
  filterValue?: string;
  /** Items for city point quizzes */
  cityItems?: CityPointItem[];
  /** Items for flag quizzes */
  flagItems?: FlagQuizItem[];
  /** Optional map of Canonical Name -> accepted alternative spellings / aliases */
  aliases?: Record<string, string[]>;
  /** Initial map center and zoom */
  defaultCenter?: [number, number];
  defaultZoom?: number;
  totalItems: number;
  tags: string[];
  isCustom?: boolean;
  /** Whether this quiz has been human-verified by the site owner */
  verified?: boolean;
  /** True if this is a synthesized Mega Quiz (1000s of items) */
  isMegaQuiz?: boolean;
  /** Synthesis slots defining which existing quizzes compose this Mega Quiz */
  megaSynthesisSlots?: MegaSynthesisSlot[];
  /** Maximum digit level for telephone area code quizzes (e.g. 2 for Brazil DDD, 3 for USA/Mexico) */
  maxDigitLevel?: 1 | 2 | 3;
}

export type DeckDirection = 'type' | 'click';

export type DrillModeId =
  | 'unit-vectors'
  | 'neighbor-deduction'
  | 'gmaps-pinpoint'
  | 'minefield-no-outlines'
  | 'centroid-dot-name';

export interface RevisionDeck {
  id: string;
  name: string;
  quizIds: string[];
  createdAt: number;
}

export interface InProgressDeckReview {
  /** Keyed by `${deckId}::${direction}::${quizId}` */
  key: string;
  deckId: string;
  direction: DeckDirection;
  quizId: string;
  splitMode: 'random' | 'regional' | 'natural';
  /** Frozen shuffled order of all items in this review cycle */
  orderedItemNames: string[];
  /** Items completed in earlier chunks */
  completedItemNames: string[];
  /** Items missed in earlier chunks */
  missedItemNames: string[];
  /** Cumulative seconds spent across earlier chunks */
  accumulatedSeconds: number;
  /** Partition count N for remaining items (auto-decrements after each completed chunk) */
  remainingPartitionsN: number;
  /** Whether this in-progress review is a belated mistakes-only review */
  isMistakeReview?: boolean;
  updatedAt: number;
}

export interface GlobalTrackedDefaults {
  typeMapStyle: MapDisplayStyle;
  clickMapStyle: MapDisplayStyle;
}

export interface QuizAttempt {
  id: string;
  quizId: string;
  /** Deck ID this attempt was recorded under (attempts only affect priority scores for this deck) */
  deckId?: string;
  /** Review direction ('type' = Map->Name, 'click' = Name->Map) */
  direction?: DeckDirection;
  /** Untracked drill attempts never affect deck priority scores */
  isDrill?: boolean;
  /** True when this tracked attempt was a belated mistakes-only review */
  isMistakeReview?: boolean;
  timestamp: number; // ms since epoch
  scorePercent: number; // 0 - 100
  correctCount: number;
  totalCount: number;
  durationSeconds: number;
  missedRegions: string[];
  mode: QuizMode;
  typingMatchMode?: TypingMatchMode;
  mapDisplayStyle?: MapDisplayStyle;
  flagDisplayMode?: FlagDisplayMode;
}

export interface QuizRevisionStats {
  quizId: string;
  attemptsCount: number;
  perfectCount: number; // Number of times scored 100%
  consecutivePerfectStreak: number; // Current streak of 100% scores
  lastPlayedAt: number | null; // ms timestamp
  lastScorePercent: number | null;
  bestScorePercent: number | null;
  fastestPerfectSeconds: number | null;
  /** Frequently missed regions/items across attempts: itemName -> missCount */
  missedFrequency: Record<string, number>;
  /** Estimated memory stability S in days (time until recall probability drops to 90%) */
  stabilityDays?: number | null;
  /** Estimated difficulty / error burden D in [1.0, 10.0] from historical mistakes */
  difficultyScore?: number;
}

export interface RevisionQueueItem {
  quiz: QuizConfig;
  stats: QuizRevisionStats;
  /** Continuous priority weight — higher means higher priority in the endless queue */
  priorityScore: number;
  daysSinceLastPlayed: number | null;
  /** Estimated current probability of a 100% recall run, in [0, 1] */
  retrievability?: number | null;
  /** Days until R(t) drops to 0.90 (negative = overdue) */
  dueInDays?: number | null;
  /** Memory Stability S in days */
  stabilityDays?: number | null;
  /** Error-weighted Difficulty D in [1, 10] */
  difficultyScore?: number | null;
  /** Non-empty when the last tracked full run had mistakes — triggers a belated mistakes-only review on the next cycle */
  pendingMistakeReviewItems?: string[];
}
