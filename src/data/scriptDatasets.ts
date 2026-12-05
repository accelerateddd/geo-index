export interface ScriptCharItem {
  id: string;
  /** Displayed glyph (e.g. 'Ж ж', 'Δ δ', 'ก', 'क', 'ক', 'க', 'ක') */
  glyph: string;
  /** Primary short Latin transliteration (e.g. 'zh', 'd', 'k', 'ka') */
  roman: string;
  /** All acceptable typed Latin transliterations (lowercase, e.g. ['zh', 'j']) */
  accepted: string[];
  /** Group for Learn Mode & Character Drill filtering */
  group: 'lookalike' | 'vowel' | 'consonant' | 'regional' | 'digraph';
  /** Concise 1-line phonetic note or GeoGuessr tip */
  tip: string;
}

export interface ScriptWordItem {
  /** Native script word (NON-PLACE everyday/sign word so user cannot guess from a known city name) */
  script: string;
  /** Primary Latin transliteration */
  roman: string;
  /** Acceptable phonetic variants */
  accepted: string[];
  /** Brief English gloss shown AFTER answering/revealing (optional) */
  gloss?: string;
}

export interface ScriptDataset {
  id: string;
  title: string;
  shortName: string;
  scriptFamily: string;
  description: string;
  chars: ScriptCharItem[];
  /** 30–50 real, everyday NON-PLACE words (road signs, shop words, common nouns/adjectives — NOT city names!) */
  realWords: ScriptWordItem[];
  /** Generates a fresh, pronounceable, 100% unpredictable pseudo-word of 2–4 syllables in this script */
  generatePseudoWord: (syllableCount?: number) => ScriptWordItem;
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function normalizeBasic(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function normalizeStripped(value: string): string {
  return normalizeBasic(value).replace(/[\s\-_'’.,]+/g, '');
}

/**
 * Checks whether a user's typed Latin transliteration matches the target item's
 * primary romanization or any of its accepted phonetic variants.
 */
export function isTransliterationMatch(
  input: string,
  item: { roman: string; accepted: string[] }
): boolean {
  const rawInput = normalizeBasic(input);
  if (!rawInput) return false;

  const candidates = [item.roman, ...item.accepted];
  for (const candidate of candidates) {
    if (normalizeBasic(candidate) === rawInput) {
      return true;
    }
  }

  const strippedInput = normalizeStripped(input);
  if (!strippedInput) return false;

  for (const candidate of candidates) {
    const strippedCandidate = normalizeStripped(candidate);
    if (strippedCandidate && strippedCandidate === strippedInput) {
      return true;
    }
  }

  return false;
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function resolveSyllableCount(
  syllableCount: number | undefined,
  min: number,
  max: number
): number {
  if (typeof syllableCount === 'number' && Number.isFinite(syllableCount)) {
    return Math.max(min, Math.min(max, Math.round(syllableCount)));
  }
  return min + Math.floor(Math.random() * (max - min + 1));
}

function combineVariants(
  parts: readonly (readonly string[])[],
  maxVariants = 256
): string[] {
  let acc: string[] = [''];
  for (const options of parts) {
    const next = new Set<string>();
    for (const prefix of acc) {
      for (const opt of options) {
        next.add(prefix + opt);
        if (next.size >= maxVariants) break;
      }
      if (next.size >= maxVariants) break;
    }
    acc = Array.from(next);
  }
  return acc;
}

interface PhonemeUnit {
  glyph: string;
  variants: readonly string[];
}

/* -------------------------------------------------------------------------- */
/* 1. CYRILLIC                                                                */
/* -------------------------------------------------------------------------- */

const CYRILLIC_CHARS: ScriptCharItem[] = [
  // Lookalikes (False friends — highest priority for learners!)
  { id: 'cyr-v', glyph: 'В в', roman: 'v', accepted: ['v', 'w'], group: 'lookalike', tip: 'Looks like Latin B, sounds like V (as in vine).' },
  { id: 'cyr-n', glyph: 'Н н', roman: 'n', accepted: ['n'], group: 'lookalike', tip: 'Looks like Latin H, sounds like N (as in north).' },
  { id: 'cyr-r', glyph: 'Р р', roman: 'r', accepted: ['r'], group: 'lookalike', tip: 'Looks like Latin P, sounds like rolled R.' },
  { id: 'cyr-s', glyph: 'С с', roman: 's', accepted: ['s'], group: 'lookalike', tip: 'Looks like Latin C, always sounds like S (never K).' },
  { id: 'cyr-u', glyph: 'У у', roman: 'u', accepted: ['u', 'oo'], group: 'lookalike', tip: 'Looks like Latin Y, sounds like OO in moon.' },
  { id: 'cyr-kh', glyph: 'Х х', roman: 'kh', accepted: ['kh', 'h', 'x', 'ch'], group: 'lookalike', tip: 'Looks like Latin X, sounds like raspy H (ch in loch).' },
  { id: 'cyr-i', glyph: 'И и', roman: 'i', accepted: ['i', 'ee'], group: 'lookalike', tip: 'Backwards N; sounds like EE in meet.' },
  { id: 'cyr-p', glyph: 'П п', roman: 'p', accepted: ['p'], group: 'lookalike', tip: 'Doorway / Greek Pi shape; sounds like P.' },
  { id: 'cyr-g', glyph: 'Г г', roman: 'g', accepted: ['g', 'h'], group: 'lookalike', tip: 'Upside-down L; hard G in Russian, soft H in Ukrainian.' },

  // Standard Vowels
  { id: 'cyr-a', glyph: 'А а', roman: 'a', accepted: ['a'], group: 'vowel', tip: 'Same as Latin A (as in father).' },
  { id: 'cyr-ye', glyph: 'Е е', roman: 'ye', accepted: ['ye', 'e', 'je'], group: 'vowel', tip: 'Sounds like YE in yes (or E after consonants).' },
  { id: 'cyr-yo', glyph: 'Ё ё', roman: 'yo', accepted: ['yo', 'jo', 'e'], group: 'vowel', tip: 'Always stressed YO (dots are often omitted on signs).' },
  { id: 'cyr-o', glyph: 'О о', roman: 'o', accepted: ['o'], group: 'vowel', tip: 'Same as Latin O (reduces toward A when unstressed in Russian).' },
  { id: 'cyr-y', glyph: 'Ы ы', roman: 'y', accepted: ['y', 'i', 'ui'], group: 'vowel', tip: 'Deep throat I/Y sound; common in Russian/Belarusian, absent in Ukrainian.' },
  { id: 'cyr-e', glyph: 'Э э', roman: 'e', accepted: ['e'], group: 'vowel', tip: 'Backwards C with a tongue; hard E as in met.' },
  { id: 'cyr-yu', glyph: 'Ю ю', roman: 'yu', accepted: ['yu', 'ju', 'u'], group: 'vowel', tip: 'I joined to O; sounds like YOU.' },
  { id: 'cyr-ya', glyph: 'Я я', roman: 'ya', accepted: ['ya', 'ja'], group: 'vowel', tip: 'Backwards R; sounds like YA in yard.' },

  // Standard Consonants & Signs
  { id: 'cyr-b', glyph: 'Б б', roman: 'b', accepted: ['b'], group: 'consonant', tip: 'Looks like a 6 with a top bar; sounds like B.' },
  { id: 'cyr-d', glyph: 'Д д', roman: 'd', accepted: ['d'], group: 'consonant', tip: 'House/tent with little legs; sounds like D.' },
  { id: 'cyr-zh', glyph: 'Ж ж', roman: 'zh', accepted: ['zh', 'j', 'z'], group: 'consonant', tip: 'Looks like a beetle; sounds like S in measure.' },
  { id: 'cyr-z', glyph: 'З з', roman: 'z', accepted: ['z'], group: 'consonant', tip: 'Looks like the digit 3; sounds like Z.' },
  { id: 'cyr-j', glyph: 'Й й', roman: 'y', accepted: ['y', 'j', 'i'], group: 'consonant', tip: 'И with a breve; short Y as in boy.' },
  { id: 'cyr-k', glyph: 'К к', roman: 'k', accepted: ['k'], group: 'consonant', tip: 'Same as Latin K.' },
  { id: 'cyr-l', glyph: 'Л л', roman: 'l', accepted: ['l'], group: 'consonant', tip: 'Pointed tent or curved legs; sounds like L.' },
  { id: 'cyr-m', glyph: 'М м', roman: 'm', accepted: ['m'], group: 'consonant', tip: 'Same as Latin M.' },
  { id: 'cyr-t', glyph: 'Т т', roman: 't', accepted: ['t'], group: 'consonant', tip: 'Same as Latin T (italic lowercase т looks like m!).' },
  { id: 'cyr-f', glyph: 'Ф ф', roman: 'f', accepted: ['f'], group: 'consonant', tip: 'Circle pierced by a line (Greek Phi); sounds like F.' },
  { id: 'cyr-ts', glyph: 'Ц ц', roman: 'ts', accepted: ['ts', 'c', 'tz'], group: 'consonant', tip: 'Square U with a right tail; sounds like TS in cats.' },
  { id: 'cyr-ch', glyph: 'Ч ч', roman: 'ch', accepted: ['ch', 'c'], group: 'consonant', tip: 'Looks like an upside-down chair / 4; sounds like CH in church.' },
  { id: 'cyr-sh', glyph: 'Ш ш', roman: 'sh', accepted: ['sh', 's'], group: 'consonant', tip: 'Three-pronged fork; sounds like SH in shop.' },
  { id: 'cyr-shch', glyph: 'Щ щ', roman: 'shch', accepted: ['shch', 'sch', 'sh'], group: 'consonant', tip: 'Ш with a tail; soft SHCH (or SHT in Bulgarian).' },
  { id: 'cyr-hard', glyph: 'Ъ ъ', roman: 'hard', accepted: ['hard', "''", "'", '-', 'none'], group: 'consonant', tip: 'Hard sign (silent separator in Russian; vowel "uh" in Bulgarian!).' },
  { id: 'cyr-soft', glyph: 'Ь ь', roman: 'soft', accepted: ['soft', "'", 'y', 'j', 'none'], group: 'consonant', tip: 'Soft sign (palatalizes the preceding consonant).' },

  // Regional Street View Letters
  { id: 'cyr-uk-yi', glyph: 'Ї ї', roman: 'yi', accepted: ['yi', 'ji', 'i'], group: 'regional', tip: 'Unique to Ukrainian! Sounds like YEE.' },
  { id: 'cyr-uk-ye', glyph: 'Є є', roman: 'ye', accepted: ['ye', 'je', 'e'], group: 'regional', tip: 'Unique to Ukrainian! Rounded E with bar; sounds like YE.' },
  { id: 'cyr-uk-g', glyph: 'Ґ ґ', roman: 'g', accepted: ['g'], group: 'regional', tip: 'Ukrainian hard G (upturned hook on Г).' },
  { id: 'cyr-reg-i', glyph: 'І і', roman: 'i', accepted: ['i'], group: 'regional', tip: 'Dotted I used in Ukrainian, Belarusian & Kazakh (not Russian).' },
  { id: 'cyr-sr-dj', glyph: 'Ђ ђ', roman: 'dj', accepted: ['dj', 'd', 'j'], group: 'regional', tip: 'Serbian/Montenegrin soft DJ sound.' },
  { id: 'cyr-sr-c', glyph: 'Ћ ћ', roman: 'c', accepted: ['c', 'ch', 'tj'], group: 'regional', tip: 'Serbian/Montenegrin soft CH (like ć in Latin).' },
  { id: 'cyr-sr-dz', glyph: 'Џ џ', roman: 'dz', accepted: ['dz', 'dzh', 'j'], group: 'regional', tip: 'Serbian & North Macedonian J/DZH sound (like J in jam).' },
  { id: 'cyr-sr-lj', glyph: 'Љ љ', roman: 'lj', accepted: ['lj', 'ly'], group: 'regional', tip: 'Serbian & North Macedonian ligature for LJ.' },
  { id: 'cyr-sr-nj', glyph: 'Њ њ', roman: 'nj', accepted: ['nj', 'ny'], group: 'regional', tip: 'Serbian & North Macedonian ligature for NJ.' },
  { id: 'cyr-mk-kj', glyph: 'Ќ ќ', roman: 'kj', accepted: ['kj', 'k', 'ky'], group: 'regional', tip: 'Unique to North Macedonia! Soft KJ sound.' },
  { id: 'cyr-mk-gj', glyph: 'Ѓ ѓ', roman: 'gj', accepted: ['gj', 'g', 'gy'], group: 'regional', tip: 'Unique to North Macedonia! Soft GJ sound.' },
  { id: 'cyr-kz-q', glyph: 'Қ қ', roman: 'q', accepted: ['q', 'k', 'kh'], group: 'regional', tip: 'Kazakh deep uvular Q/K (К with descender).' },
  { id: 'cyr-kz-ng', glyph: 'Ң ң', roman: 'ng', accepted: ['ng', 'n'], group: 'regional', tip: 'Kazakh & Kyrgyz NG (Н with descender).' },
  { id: 'cyr-kz-u', glyph: 'Ү ү', roman: 'u', accepted: ['u', 'ue', 'y'], group: 'regional', tip: 'Straight Y-shaped U used in Kazakhstan, Kyrgyzstan & Mongolia.' },
  { id: 'cyr-kz-o', glyph: 'Ө ө', roman: 'o', accepted: ['o', 'oe'], group: 'regional', tip: 'Barred O (sounds like German ö); Kazakhstan, Kyrgyzstan & Mongolia.' },
  { id: 'cyr-kz-gh', glyph: 'Ғ ғ', roman: 'gh', accepted: ['gh', 'g'], group: 'regional', tip: 'Kazakh barred Г; voiced GH sound.' },
  { id: 'cyr-kz-h', glyph: 'Һ һ', roman: 'h', accepted: ['h'], group: 'regional', tip: 'Kazakh lowercase-h glyph; breathy H sound.' },
];

const CYRILLIC_REAL_WORDS: ScriptWordItem[] = [
  { script: 'дорога', roman: 'doroga', accepted: ['doroga'], gloss: 'road' },
  { script: 'магазин', roman: 'magazin', accepted: ['magazin'], gloss: 'shop / store' },
  { script: 'школа', roman: 'shkola', accepted: ['shkola', 'skola'], gloss: 'school' },
  { script: 'вокзал', roman: 'vokzal', accepted: ['vokzal'], gloss: 'train station' },
  { script: 'аптека', roman: 'apteka', accepted: ['apteka'], gloss: 'pharmacy' },
  { script: 'молоко', roman: 'moloko', accepted: ['moloko'], gloss: 'milk' },
  { script: 'хлеб', roman: 'khleb', accepted: ['khleb', 'hleb', 'xleb'], gloss: 'bread' },
  { script: 'мост', roman: 'most', accepted: ['most'], gloss: 'bridge' },
  { script: 'река', roman: 'reka', accepted: ['reka', 'ryeka'], gloss: 'river' },
  { script: 'лес', roman: 'les', accepted: ['les', 'lyes'], gloss: 'forest' },
  { script: 'улица', roman: 'ulitsa', accepted: ['ulitsa', 'ulica', 'ulitza'], gloss: 'street' },
  { script: 'площадь', roman: 'ploshchad', accepted: ['ploshchad', 'ploshad', 'ploschad', "ploshchad'"], gloss: 'square / plaza' },
  { script: 'рынок', roman: 'rynok', accepted: ['rynok', 'rinok'], gloss: 'market' },
  { script: 'театр', roman: 'teatr', accepted: ['teatr', 'tyeatr'], gloss: 'theater' },
  { script: 'музей', roman: 'muzey', accepted: ['muzey', 'muzej', 'muzei'], gloss: 'museum' },
  { script: 'почта', roman: 'pochta', accepted: ['pochta', 'pocta'], gloss: 'post office' },
  { script: 'больница', roman: 'bolnitsa', accepted: ['bolnitsa', 'bolnica', "bol'nitsa"], gloss: 'hospital' },
  { script: 'гостиница', roman: 'gostinitsa', accepted: ['gostinitsa', 'gostinica'], gloss: 'hotel' },
  { script: 'стадион', roman: 'stadion', accepted: ['stadion'], gloss: 'stadium' },
  { script: 'библиотека', roman: 'biblioteka', accepted: ['biblioteka'], gloss: 'library' },
  { script: 'переход', roman: 'perekhod', accepted: ['perekhod', 'perehod', 'perexod'], gloss: 'crossing / crosswalk' },
  { script: 'поворот', roman: 'povorot', accepted: ['povorot'], gloss: 'turn / bend' },
  { script: 'скорость', roman: 'skorost', accepted: ['skorost', "skorost'"], gloss: 'speed' },
  { script: 'остановка', roman: 'ostanovka', accepted: ['ostanovka'], gloss: 'bus stop' },
  { script: 'железный', roman: 'zheleznyy', accepted: ['zheleznyy', 'zhelezny', 'zheleznij', 'jeleznyy', 'jelezny'], gloss: 'iron (adj.)' },
  { script: 'красный', roman: 'krasnyy', accepted: ['krasnyy', 'krasny', 'krasnij', 'krasniy'], gloss: 'red' },
  { script: 'зеленый', roman: 'zelenyy', accepted: ['zelenyy', 'zeleny', 'zelyonyy', 'zelyony', 'zeleniy'], gloss: 'green' },
  { script: 'северный', roman: 'severnyy', accepted: ['severnyy', 'severny', 'severniy', 'severnij'], gloss: 'northern' },
  { script: 'южный', roman: 'yuzhnyy', accepted: ['yuzhnyy', 'yuzhny', 'juzhnyy', 'juzhny', 'yuzhniy'], gloss: 'southern' },
  { script: 'западный', roman: 'zapadnyy', accepted: ['zapadnyy', 'zapadny', 'zapadniy', 'zapadnij'], gloss: 'western' },
  { script: 'восточный', roman: 'vostochnyy', accepted: ['vostochnyy', 'vostochny', 'vostochniy', 'vostocny'], gloss: 'eastern' },
  { script: 'новый', roman: 'novyy', accepted: ['novyy', 'novy', 'noviy', 'novij'], gloss: 'new' },
  { script: 'старый', roman: 'staryy', accepted: ['staryy', 'stary', 'stariy', 'starij'], gloss: 'old' },
  { script: 'большой', roman: 'bolshoy', accepted: ['bolshoy', 'bolshoj', 'bolshoi', "bol'shoy"], gloss: 'big' },
  { script: 'маленький', roman: 'malenkiy', accepted: ['malenkiy', 'malenkij', 'malenky', "malen'kiy"], gloss: 'small' },
  { script: 'высокий', roman: 'vysokiy', accepted: ['vysokiy', 'vysokij', 'visokiy', 'vysoky'], gloss: 'high / tall' },
  { script: 'быстрый', roman: 'bystryy', accepted: ['bystryy', 'bystry', 'bistryy', 'bistry', 'bystriy'], gloss: 'fast' },
  { script: 'тихий', roman: 'tikhiy', accepted: ['tikhiy', 'tihiy', 'tixiy', 'tikhij', 'tikhy'], gloss: 'quiet' },
  { script: 'теплый', roman: 'teplyy', accepted: ['teplyy', 'teply', 'tyoplyy', 'tyoply', 'tepliy'], gloss: 'warm' },
  { script: 'светлый', roman: 'svetlyy', accepted: ['svetlyy', 'svetly', 'svetliy', 'svetlij'], gloss: 'bright / light' },
  { script: 'продукты', roman: 'produkty', accepted: ['produkty', 'produkti'], gloss: 'groceries' },
  { script: 'ремонт', roman: 'remont', accepted: ['remont'], gloss: 'repair' },
];

const CYR_CONSONANTS: readonly PhonemeUnit[] = [
  { glyph: 'б', variants: ['b'] },
  { glyph: 'в', variants: ['v'] },
  { glyph: 'г', variants: ['g'] },
  { glyph: 'д', variants: ['d'] },
  { glyph: 'ж', variants: ['zh', 'j'] },
  { glyph: 'з', variants: ['z'] },
  { glyph: 'к', variants: ['k'] },
  { glyph: 'л', variants: ['l'] },
  { glyph: 'м', variants: ['m'] },
  { glyph: 'н', variants: ['n'] },
  { glyph: 'п', variants: ['p'] },
  { glyph: 'р', variants: ['r'] },
  { glyph: 'с', variants: ['s'] },
  { glyph: 'т', variants: ['t'] },
  { glyph: 'ф', variants: ['f'] },
  { glyph: 'х', variants: ['kh', 'h', 'x'] },
  { glyph: 'ц', variants: ['ts', 'c'] },
  { glyph: 'ч', variants: ['ch', 'c'] },
  { glyph: 'ш', variants: ['sh', 's'] },
];

const CYR_VOWELS: readonly PhonemeUnit[] = [
  { glyph: 'а', variants: ['a'] },
  { glyph: 'о', variants: ['o'] },
  { glyph: 'у', variants: ['u'] },
  { glyph: 'и', variants: ['i'] },
  { glyph: 'е', variants: ['e', 'ye'] },
  { glyph: 'я', variants: ['ya', 'ja'] },
  { glyph: 'ю', variants: ['yu', 'ju'] },
];

const CYR_CODAS: readonly PhonemeUnit[] = [
  { glyph: 'н', variants: ['n'] },
  { glyph: 'р', variants: ['r'] },
  { glyph: 'с', variants: ['s'] },
  { glyph: 'к', variants: ['k'] },
  { glyph: 'м', variants: ['m'] },
  { glyph: 'л', variants: ['l'] },
  { glyph: 'т', variants: ['t'] },
  { glyph: 'в', variants: ['v'] },
];

function generateCyrillicPseudoWord(syllableCount?: number): ScriptWordItem {
  const count = resolveSyllableCount(syllableCount, 2, 4);
  let script = '';
  const variantParts: (readonly string[])[] = [];
  let prevConsonant = '';

  for (let i = 0; i < count; i++) {
    let c = pickRandom(CYR_CONSONANTS);
    if (c.glyph === prevConsonant) c = pickRandom(CYR_CONSONANTS);
    prevConsonant = c.glyph;

    const v = pickRandom(CYR_VOWELS);
    script += c.glyph + v.glyph;
    variantParts.push(c.variants, v.variants);

    // Occasional CVC ending on final syllable
    if (i === count - 1 && Math.random() < 0.45) {
      const coda = pickRandom(CYR_CODAS);
      script += coda.glyph;
      variantParts.push(coda.variants);
    }
  }

  const accepted = combineVariants(variantParts);
  return { script, roman: accepted[0], accepted };
}

/* -------------------------------------------------------------------------- */
/* 2. GREEK                                                                   */
/* -------------------------------------------------------------------------- */

const GREEK_CHARS: ScriptCharItem[] = [
  // Lookalikes
  { id: 'grk-beta', glyph: 'Β β', roman: 'v', accepted: ['v', 'b'], group: 'lookalike', tip: 'Beta: sounds like V in Modern Greek (not B!).' },
  { id: 'grk-eta', glyph: 'Η η', roman: 'i', accepted: ['i', 'ee', 'e'], group: 'lookalike', tip: 'Eta: capital looks like H, sounds like EE in meet.' },
  { id: 'grk-nu', glyph: 'Ν ν', roman: 'n', accepted: ['n'], group: 'lookalike', tip: 'Nu: lowercase ν looks like v, sounds like N.' },
  { id: 'grk-rho', glyph: 'Ρ ρ', roman: 'r', accepted: ['r'], group: 'lookalike', tip: 'Rho: looks like P, sounds like rolled R.' },
  { id: 'grk-chi', glyph: 'Χ χ', roman: 'ch', accepted: ['ch', 'kh', 'h', 'x'], group: 'lookalike', tip: 'Chi: looks like X, sounds like raspy H/CH.' },
  { id: 'grk-pi', glyph: 'Π π', roman: 'p', accepted: ['p'], group: 'lookalike', tip: 'Pi: doorway shape, sounds like P.' },
  { id: 'grk-gamma', glyph: 'Γ γ', roman: 'g', accepted: ['g', 'gh', 'y'], group: 'lookalike', tip: 'Gamma: soft G (or Y before e/i sounds).' },
  { id: 'grk-delta', glyph: 'Δ δ', roman: 'd', accepted: ['d', 'dh', 'th'], group: 'lookalike', tip: 'Delta: triangle shape; sounds like TH in this (transliterated d/dh).' },

  // Vowels
  { id: 'grk-alpha', glyph: 'Α α', roman: 'a', accepted: ['a'], group: 'vowel', tip: 'Alpha: sounds like A in father.' },
  { id: 'grk-epsilon', glyph: 'Ε ε', roman: 'e', accepted: ['e'], group: 'vowel', tip: 'Epsilon: sounds like E in met.' },
  { id: 'grk-iota', glyph: 'Ι ι', roman: 'i', accepted: ['i', 'ee'], group: 'vowel', tip: 'Iota: sounds like EE in meet.' },
  { id: 'grk-omicron', glyph: 'Ο ο', roman: 'o', accepted: ['o'], group: 'vowel', tip: 'Omicron: short O as in more.' },
  { id: 'grk-upsilon', glyph: 'Υ υ', roman: 'i', accepted: ['i', 'y', 'u'], group: 'vowel', tip: 'Upsilon: sounds like EE in Modern Greek (often transliterated y/i).' },
  { id: 'grk-omega', glyph: 'Ω ω', roman: 'o', accepted: ['o', 'oo'], group: 'vowel', tip: 'Omega: sounds like O (same as omicron in Modern Greek).' },

  // Consonants
  { id: 'grk-zeta', glyph: 'Ζ ζ', roman: 'z', accepted: ['z'], group: 'consonant', tip: 'Zeta: sounds like Z.' },
  { id: 'grk-theta', glyph: 'Θ θ', roman: 'th', accepted: ['th'], group: 'consonant', tip: 'Theta: sounds like TH in think.' },
  { id: 'grk-kappa', glyph: 'Κ κ', roman: 'k', accepted: ['k'], group: 'consonant', tip: 'Kappa: sounds like K.' },
  { id: 'grk-lambda', glyph: 'Λ λ', roman: 'l', accepted: ['l'], group: 'consonant', tip: 'Lambda: inverted V; sounds like L.' },
  { id: 'grk-mu', glyph: 'Μ μ', roman: 'm', accepted: ['m'], group: 'consonant', tip: 'Mu: sounds like M.' },
  { id: 'grk-xi', glyph: 'Ξ ξ', roman: 'x', accepted: ['x', 'ks'], group: 'consonant', tip: 'Xi: three horizontal bars; sounds like KS/X.' },
  { id: 'grk-sigma', glyph: 'Σ σ/ς', roman: 's', accepted: ['s'], group: 'consonant', tip: 'Sigma: sounds like S (uses ς at the end of a word).' },
  { id: 'grk-tau', glyph: 'Τ τ', roman: 't', accepted: ['t'], group: 'consonant', tip: 'Tau: sounds like T.' },
  { id: 'grk-phi', glyph: 'Φ φ', roman: 'f', accepted: ['f', 'ph'], group: 'consonant', tip: 'Phi: circle with vertical line; sounds like F.' },
  { id: 'grk-psi', glyph: 'Ψ ψ', roman: 'ps', accepted: ['ps'], group: 'consonant', tip: 'Psi: trident shape; sounds like PS in lapse.' },

  // Modern Greek Digraphs
  { id: 'grk-dg-ai', glyph: 'ΑΙ αι', roman: 'e', accepted: ['e', 'ai', 'ae'], group: 'digraph', tip: 'Modern Greek digraph pronounced E (as in met).' },
  { id: 'grk-dg-ei', glyph: 'ΕΙ ει', roman: 'i', accepted: ['i', 'ei', 'ee'], group: 'digraph', tip: 'Modern Greek digraph pronounced EE.' },
  { id: 'grk-dg-oi', glyph: 'ΟΙ οι', roman: 'i', accepted: ['i', 'oi', 'ee'], group: 'digraph', tip: 'Modern Greek digraph pronounced EE.' },
  { id: 'grk-dg-ou', glyph: 'ΟΥ ου', roman: 'ou', accepted: ['ou', 'u', 'oo'], group: 'digraph', tip: 'Pronounced OO as in moon.' },
  { id: 'grk-dg-mp', glyph: 'ΜΠ μπ', roman: 'b', accepted: ['b', 'mp', 'mb'], group: 'digraph', tip: 'How Modern Greek writes the B sound (e.g. μπαρ = bar).' },
  { id: 'grk-dg-nt', glyph: 'ΝΤ ντ', roman: 'd', accepted: ['d', 'nt', 'nd'], group: 'digraph', tip: 'How Modern Greek writes hard D (as in door).' },
  { id: 'grk-dg-gk', glyph: 'ΓΚ γκ', roman: 'g', accepted: ['g', 'gk', 'ng'], group: 'digraph', tip: 'How Modern Greek writes hard G (as in go).' },
  { id: 'grk-dg-ts', glyph: 'ΤΣ τσ', roman: 'ts', accepted: ['ts', 'c'], group: 'digraph', tip: 'Pronounced TS as in cats.' },
];

const GREEK_REAL_WORDS: ScriptWordItem[] = [
  { script: 'δρόμος', roman: 'dromos', accepted: ['dromos', 'dhromos'], gloss: 'road / street' },
  { script: 'λιμάνι', roman: 'limani', accepted: ['limani'], gloss: 'port / harbor' },
  { script: 'πλατεία', roman: 'plateia', accepted: ['plateia', 'platia'], gloss: 'square / plaza' },
  { script: 'σταθμός', roman: 'stathmos', accepted: ['stathmos'], gloss: 'station' },
  { script: 'αγορά', roman: 'agora', accepted: ['agora'], gloss: 'market' },
  { script: 'κέντρο', roman: 'kentro', accepted: ['kentro', 'kedro'], gloss: 'center' },
  { script: 'παραλία', roman: 'paralia', accepted: ['paralia'], gloss: 'beach' },
  { script: 'βουνό', roman: 'vouno', accepted: ['vouno', 'vuno'], gloss: 'mountain' },
  { script: 'ποτάμι', roman: 'potami', accepted: ['potami'], gloss: 'river' },
  { script: 'γέφυρα', roman: 'gefyra', accepted: ['gefyra', 'gefira', 'yefira', 'yefyra'], gloss: 'bridge' },
  { script: 'σχολείο', roman: 'scholeio', accepted: ['scholeio', 'scholio', 'sholio', 'skolio', 'skoleio'], gloss: 'school' },
  { script: 'νοσοκομείο', roman: 'nosokomeio', accepted: ['nosokomeio', 'nosokomio'], gloss: 'hospital' },
  { script: 'φαρμακείο', roman: 'farmakeio', accepted: ['farmakeio', 'farmakio', 'pharmakeio'], gloss: 'pharmacy' },
  { script: 'φούρνος', roman: 'fournos', accepted: ['fournos', 'furnos'], gloss: 'bakery' },
  { script: 'ταβέρνα', roman: 'taverna', accepted: ['taverna'], gloss: 'tavern' },
  { script: 'καφενείο', roman: 'kafeneio', accepted: ['kafeneio', 'kafenio'], gloss: 'coffeehouse' },
  { script: 'ξενοδοχείο', roman: 'xenodocheio', accepted: ['xenodocheio', 'xenodochio', 'xenodohio', 'ksenodohio'], gloss: 'hotel' },
  { script: 'μουσείο', roman: 'mouseio', accepted: ['mouseio', 'mousio', 'musio'], gloss: 'museum' },
  { script: 'εκκλησία', roman: 'ekklisia', accepted: ['ekklisia', 'eklisia'], gloss: 'church' },
  { script: 'πάρκο', roman: 'parko', accepted: ['parko'], gloss: 'park' },
  { script: 'βόρειος', roman: 'voreios', accepted: ['voreios', 'vorios'], gloss: 'northern' },
  { script: 'νότιος', roman: 'notios', accepted: ['notios'], gloss: 'southern' },
  { script: 'ανατολή', roman: 'anatoli', accepted: ['anatoli'], gloss: 'east / sunrise' },
  { script: 'δύση', roman: 'dysi', accepted: ['dysi', 'disi', 'dhisi'], gloss: 'west / sunset' },
  { script: 'μεγάλος', roman: 'megalos', accepted: ['megalos'], gloss: 'big / great' },
  { script: 'μικρός', roman: 'mikros', accepted: ['mikros'], gloss: 'small' },
  { script: 'παλιός', roman: 'palios', accepted: ['palios'], gloss: 'old' },
  { script: 'νέος', roman: 'neos', accepted: ['neos'], gloss: 'new' },
  { script: 'κόκκινος', roman: 'kokkinos', accepted: ['kokkinos', 'kokinos'], gloss: 'red' },
  { script: 'πράσινος', roman: 'prasinos', accepted: ['prasinos'], gloss: 'green' },
  { script: 'λευκός', roman: 'lefkos', accepted: ['lefkos', 'leukos'], gloss: 'white' },
  { script: 'μαύρος', roman: 'mavros', accepted: ['mavros', 'mauros'], gloss: 'black' },
  { script: 'καλός', roman: 'kalos', accepted: ['kalos'], gloss: 'good' },
  { script: 'γρήγορος', roman: 'grigoros', accepted: ['grigoros'], gloss: 'fast' },
  { script: 'ήσυχος', roman: 'isychos', accepted: ['isychos', 'isichos', 'isihos'], gloss: 'quiet' },
  { script: 'θάλασσα', roman: 'thalassa', accepted: ['thalassa', 'thalasa'], gloss: 'sea' },
];

const GRK_CONSONANTS: readonly PhonemeUnit[] = [
  { glyph: 'β', variants: ['v'] },
  { glyph: 'γ', variants: ['g', 'gh'] },
  { glyph: 'δ', variants: ['d', 'dh'] },
  { glyph: 'ζ', variants: ['z'] },
  { glyph: 'θ', variants: ['th'] },
  { glyph: 'κ', variants: ['k'] },
  { glyph: 'λ', variants: ['l'] },
  { glyph: 'μ', variants: ['m'] },
  { glyph: 'ν', variants: ['n'] },
  { glyph: 'π', variants: ['p'] },
  { glyph: 'ρ', variants: ['r'] },
  { glyph: 'σ', variants: ['s'] },
  { glyph: 'τ', variants: ['t'] },
  { glyph: 'φ', variants: ['f', 'ph'] },
  { glyph: 'χ', variants: ['ch', 'kh', 'h'] },
];

const GRK_VOWELS: readonly PhonemeUnit[] = [
  { glyph: 'α', variants: ['a'] },
  { glyph: 'ε', variants: ['e'] },
  { glyph: 'η', variants: ['i'] },
  { glyph: 'ι', variants: ['i'] },
  { glyph: 'ο', variants: ['o'] },
  { glyph: 'ω', variants: ['o'] },
  { glyph: 'ου', variants: ['ou', 'u'] },
];

const GRK_ENDINGS: readonly PhonemeUnit[] = [
  { glyph: 'ς', variants: ['s'] },
  { glyph: 'ν', variants: ['n'] },
];

function generateGreekPseudoWord(syllableCount?: number): ScriptWordItem {
  const count = resolveSyllableCount(syllableCount, 2, 4);
  let script = '';
  const variantParts: (readonly string[])[] = [];
  let prevC = '';

  for (let i = 0; i < count; i++) {
    let c = pickRandom(GRK_CONSONANTS);
    if (c.glyph === prevC) c = pickRandom(GRK_CONSONANTS);
    prevC = c.glyph;

    const v = pickRandom(GRK_VOWELS);
    script += c.glyph + v.glyph;
    variantParts.push(c.variants, v.variants);

    if (i === count - 1 && Math.random() < 0.45) {
      const end = pickRandom(GRK_ENDINGS);
      script += end.glyph;
      variantParts.push(end.variants);
    }
  }

  const accepted = combineVariants(variantParts);
  return { script, roman: accepted[0], accepted };
}

/* -------------------------------------------------------------------------- */
/* 3. THAI                                                                    */
/* -------------------------------------------------------------------------- */

const THAI_CHARS: ScriptCharItem[] = [
  // Core Consonants
  { id: 'th-ko', glyph: 'ก', roman: 'k', accepted: ['k', 'g', 'ko'], group: 'consonant', tip: 'Ko kai (chicken) — the only common Thai consonant with NO loop!' },
  { id: 'th-kho1', glyph: 'ข', roman: 'kh', accepted: ['kh', 'k', 'kho'], group: 'consonant', tip: 'Kho khai (egg) — aspirated K with inward top loop.' },
  { id: 'th-kho2', glyph: 'ค', roman: 'kh', accepted: ['kh', 'k', 'kho'], group: 'consonant', tip: 'Kho khwai (buffalo) — aspirated K, loop on left.' },
  { id: 'th-ngo', glyph: 'ง', roman: 'ng', accepted: ['ng', 'ngo'], group: 'consonant', tip: 'Ngo ngu (snake) — NG as in sing (also used initially!).' },
  { id: 'th-cho1', glyph: 'จ', roman: 'ch', accepted: ['ch', 'j', 'cho'], group: 'consonant', tip: 'Cho chan (plate) — unaspirated CH/J.' },
  { id: 'th-cho2', glyph: 'ช', roman: 'ch', accepted: ['ch', 'cho'], group: 'consonant', tip: 'Cho chang (elephant) — aspirated CH, looks like ข with a tail.' },
  { id: 'th-so1', glyph: 'ซ', roman: 's', accepted: ['s', 'so'], group: 'consonant', tip: 'So so (chain) — S sound, jagged top like a chain.' },
  { id: 'th-do', glyph: 'ด', roman: 'd', accepted: ['d', 'do'], group: 'consonant', tip: 'Do dek (child) — D sound, loop faces inward.' },
  { id: 'th-to', glyph: 'ต', roman: 't', accepted: ['t', 'to'], group: 'consonant', tip: 'To tao (turtle) — like ด with a notched turtle-shell top.' },
  { id: 'th-tho', glyph: 'ท', roman: 'th', accepted: ['th', 't', 'tho'], group: 'consonant', tip: 'Tho thahan (soldier) — aspirated T (as in Thailand).' },
  { id: 'th-no', glyph: 'น', roman: 'n', accepted: ['n', 'no'], group: 'consonant', tip: 'No nu (mouse) — N sound, loop at bottom-right.' },
  { id: 'th-bo', glyph: 'บ', roman: 'b', accepted: ['b', 'bo'], group: 'consonant', tip: 'Bo baimai (leaf) — boxy U-shape, sounds like B.' },
  { id: 'th-po', glyph: 'ป', roman: 'p', accepted: ['p', 'po'], group: 'consonant', tip: 'Po pla (fish) — like บ with a tall right tail; unaspirated P.' },
  { id: 'th-pho1', glyph: 'ผ', roman: 'ph', accepted: ['ph', 'p', 'pho'], group: 'consonant', tip: 'Pho phueng (bee) — aspirated P, inward loop.' },
  { id: 'th-fo1', glyph: 'ฝ', roman: 'f', accepted: ['f', 'fo'], group: 'consonant', tip: 'Fo fa (lid) — like ผ with a tall right tail; F sound.' },
  { id: 'th-pho2', glyph: 'พ', roman: 'ph', accepted: ['ph', 'p', 'pho'], group: 'consonant', tip: 'Pho phan (tray) — W-shape with outward loop; aspirated P.' },
  { id: 'th-fo2', glyph: 'ฟ', roman: 'f', accepted: ['f', 'fo'], group: 'consonant', tip: 'Fo fan (teeth) — like พ with a tall right tail; F sound.' },
  { id: 'th-mo', glyph: 'ม', roman: 'm', accepted: ['m', 'mo'], group: 'consonant', tip: 'Mo ma (horse) — M sound, loop at bottom-left.' },
  { id: 'th-yo', glyph: 'ย', roman: 'y', accepted: ['y', 'yo'], group: 'consonant', tip: 'Yo yak (giant) — Y sound, notched left side.' },
  { id: 'th-ro', glyph: 'ร', roman: 'r', accepted: ['r', 'ro'], group: 'consonant', tip: 'Ro ruea (boat) — curved S-like shape; R sound.' },
  { id: 'th-lo', glyph: 'ล', roman: 'l', accepted: ['l', 'lo'], group: 'consonant', tip: 'Lo ling (monkey) — L sound.' },
  { id: 'th-wo', glyph: 'ว', roman: 'w', accepted: ['w', 'v', 'wo'], group: 'consonant', tip: 'Wo waen (ring) — C-curve with bottom loop; W sound.' },
  { id: 'th-so2', glyph: 'ส', roman: 's', accepted: ['s', 'so'], group: 'consonant', tip: 'So suea (tiger) — like ล with a whisker on top-right; S sound.' },
  { id: 'th-ho', glyph: 'ห', roman: 'h', accepted: ['h', 'ho'], group: 'consonant', tip: 'Ho hip (chest) — H sound (also acts as silent tone-raiser).' },
  { id: 'th-o', glyph: 'อ', roman: 'o', accepted: ['o', 'a'], group: 'consonant', tip: 'O ang (basin) — silent vowel carrier / long O vowel.' },

  // Essential Vowel Marks (including leading vowels!)
  { id: 'th-v-aa', glyph: '–า', roman: 'aa', accepted: ['aa', 'a'], group: 'vowel', tip: 'Trailing vowel: long A (written AFTER the consonant).' },
  { id: 'th-v-i', glyph: '–ิ', roman: 'i', accepted: ['i'], group: 'vowel', tip: 'Above vowel: short I (written ABOVE the consonant).' },
  { id: 'th-v-ii', glyph: '–ี', roman: 'ii', accepted: ['ii', 'i', 'ee'], group: 'vowel', tip: 'Above vowel: long EE (has a vertical tick on top).' },
  { id: 'th-v-u', glyph: '–ุ', roman: 'u', accepted: ['u'], group: 'vowel', tip: 'Below vowel: short U (written BELOW the consonant).' },
  { id: 'th-v-uu', glyph: '–ู', roman: 'uu', accepted: ['uu', 'u', 'oo'], group: 'vowel', tip: 'Below vowel: long OO (written BELOW the consonant).' },
  { id: 'th-v-e', glyph: 'เ–', roman: 'e', accepted: ['e', 'ee', 'ay'], group: 'vowel', tip: 'LEADING vowel written BEFORE the consonant, pronounced AFTER it (long E).' },
  { id: 'th-v-ae', glyph: 'แ–', roman: 'ae', accepted: ['ae', 'e'], group: 'vowel', tip: 'LEADING vowel (double เ) written BEFORE the consonant; sounds like A in cat.' },
  { id: 'th-v-o', glyph: 'โ–', roman: 'o', accepted: ['o', 'oo'], group: 'vowel', tip: 'LEADING tall curved vowel written BEFORE the consonant; long O.' },
  { id: 'th-v-ai1', glyph: 'ไ–', roman: 'ai', accepted: ['ai', 'ay', 'i'], group: 'vowel', tip: 'LEADING vowel (mai malai) written BEFORE the consonant; sounds like AI/eye.' },
  { id: 'th-v-ai2', glyph: 'ใ–', roman: 'ai', accepted: ['ai', 'ay', 'i'], group: 'vowel', tip: 'LEADING curled vowel (mai muan) written BEFORE the consonant; sounds like AI.' },
  { id: 'th-v-a', glyph: '–ั', roman: 'a', accepted: ['a'], group: 'vowel', tip: 'Mai han-akat: short A above consonant in closed syllables.' },
  { id: 'th-v-am', glyph: '–ำ', roman: 'am', accepted: ['am'], group: 'vowel', tip: 'Sara am (circle + า): sounds like AM (e.g. น้ำ = nam).' },
];

const THAI_REAL_WORDS: ScriptWordItem[] = [
  { script: 'ถนน', roman: 'thanon', accepted: ['thanon', 'tanon'], gloss: 'road / street' },
  { script: 'ตลาด', roman: 'talat', accepted: ['talat', 'talad'], gloss: 'market' },
  { script: 'โรงเรียน', roman: 'rongrian', accepted: ['rongrian', 'rongrean'], gloss: 'school' },
  { script: 'โรงพยาบาล', roman: 'rongphayaban', accepted: ['rongphayaban', 'rongpayaban', 'rongphayabal'], gloss: 'hospital' },
  { script: 'สถานี', roman: 'sathani', accepted: ['sathani', 'sathanee', 'satani'], gloss: 'station' },
  { script: 'สะพาน', roman: 'saphan', accepted: ['saphan', 'sapan'], gloss: 'bridge' },
  { script: 'วัด', roman: 'wat', accepted: ['wat', 'wad'], gloss: 'temple' },
  { script: 'บ้าน', roman: 'ban', accepted: ['ban', 'baan'], gloss: 'house / village' },
  { script: 'เมือง', roman: 'mueang', accepted: ['mueang', 'muang', 'meuang'], gloss: 'city / town' },
  { script: 'ร้าน', roman: 'ran', accepted: ['ran', 'raan'], gloss: 'shop' },
  { script: 'อาหาร', roman: 'ahan', accepted: ['ahan', 'ahaan'], gloss: 'food' },
  { script: 'กาแฟ', roman: 'kafae', accepted: ['kafae', 'gafae', 'kafe'], gloss: 'coffee' },
  { script: 'น้ำ', roman: 'nam', accepted: ['nam', 'naam'], gloss: 'water' },
  { script: 'ทะเล', roman: 'thale', accepted: ['thale', 'tale', 'talay', 'thalay'], gloss: 'sea' },
  { script: 'ภูเขา', roman: 'phukhao', accepted: ['phukhao', 'pukao', 'phukao'], gloss: 'mountain' },
  { script: 'แม่น้ำ', roman: 'maenam', accepted: ['maenam', 'menam'], gloss: 'river' },
  { script: 'สวน', roman: 'suan', accepted: ['suan'], gloss: 'garden / park' },
  { script: 'ป่า', roman: 'pa', accepted: ['pa', 'paa'], gloss: 'forest' },
  { script: 'เหนือ', roman: 'nuea', accepted: ['nuea', 'nua', 'neua'], gloss: 'north' },
  { script: 'ใต้', roman: 'tai', accepted: ['tai', 'dai'], gloss: 'south' },
  { script: 'ตะวันออก', roman: 'tawanok', accepted: ['tawanok', 'tawanook'], gloss: 'east' },
  { script: 'ตะวันตก', roman: 'tawantok', accepted: ['tawantok'], gloss: 'west' },
  { script: 'ใหม่', roman: 'mai', accepted: ['mai'], gloss: 'new' },
  { script: 'เก่า', roman: 'kao', accepted: ['kao', 'gao'], gloss: 'old' },
  { script: 'ใหญ่', roman: 'yai', accepted: ['yai'], gloss: 'big' },
  { script: 'เล็ก', roman: 'lek', accepted: ['lek'], gloss: 'small' },
  { script: 'แดง', roman: 'daeng', accepted: ['daeng', 'deng'], gloss: 'red' },
  { script: 'เขียว', roman: 'khiao', accepted: ['khiao', 'kiao', 'kiew', 'khiew'], gloss: 'green' },
  { script: 'ขาว', roman: 'khao', accepted: ['khao', 'kao'], gloss: 'white' },
  { script: 'ดำ', roman: 'dam', accepted: ['dam'], gloss: 'black' },
  { script: 'ดี', roman: 'di', accepted: ['di', 'dee', 'dii'], gloss: 'good' },
  { script: 'เร็ว', roman: 'reo', accepted: ['reo', 'rew'], gloss: 'fast' },
  { script: 'ช้า', roman: 'cha', accepted: ['cha', 'chaa'], gloss: 'slow' },
  { script: 'สวย', roman: 'suai', accepted: ['suai', 'suay'], gloss: 'beautiful' },
  { script: 'ร้อน', roman: 'ron', accepted: ['ron', 'rawn'], gloss: 'hot' },
];

const THAI_PSEUDO_CONSONANTS: readonly PhonemeUnit[] = [
  { glyph: 'ก', variants: ['k', 'g'] },
  { glyph: 'ค', variants: ['kh', 'k'] },
  { glyph: 'ง', variants: ['ng'] },
  { glyph: 'จ', variants: ['ch', 'j'] },
  { glyph: 'ช', variants: ['ch'] },
  { glyph: 'ด', variants: ['d'] },
  { glyph: 'ต', variants: ['t', 'd'] },
  { glyph: 'ท', variants: ['th', 't'] },
  { glyph: 'น', variants: ['n'] },
  { glyph: 'บ', variants: ['b'] },
  { glyph: 'ป', variants: ['p', 'b'] },
  { glyph: 'พ', variants: ['ph', 'p'] },
  { glyph: 'ฟ', variants: ['f'] },
  { glyph: 'ม', variants: ['m'] },
  { glyph: 'ย', variants: ['y'] },
  { glyph: 'ร', variants: ['r'] },
  { glyph: 'ล', variants: ['l'] },
  { glyph: 'ว', variants: ['w'] },
  { glyph: 'ส', variants: ['s'] },
  { glyph: 'ห', variants: ['h'] },
];

interface ThaiVowelUnit {
  glyph: string;
  position: 'before' | 'on' | 'after';
  variants: readonly string[];
}

const THAI_PSEUDO_VOWELS: readonly ThaiVowelUnit[] = [
  { glyph: 'า', position: 'after', variants: ['a', 'aa'] },
  { glyph: 'ิ', position: 'on', variants: ['i'] },
  { glyph: 'ี', position: 'on', variants: ['i', 'ii', 'ee'] },
  { glyph: 'ุ', position: 'on', variants: ['u'] },
  { glyph: 'ู', position: 'on', variants: ['u', 'uu', 'oo'] },
  { glyph: 'เ', position: 'before', variants: ['e', 'ee'] },
  { glyph: 'แ', position: 'before', variants: ['ae', 'e'] },
  { glyph: 'โ', position: 'before', variants: ['o', 'oo'] },
  { glyph: 'ไ', position: 'before', variants: ['ai', 'ay'] },
];

function generateThaiPseudoWord(syllableCount?: number): ScriptWordItem {
  const count = resolveSyllableCount(syllableCount, 2, 3);
  let script = '';
  const variantParts: (readonly string[])[] = [];
  let prevC = '';

  for (let i = 0; i < count; i++) {
    let c = pickRandom(THAI_PSEUDO_CONSONANTS);
    if (c.glyph === prevC) c = pickRandom(THAI_PSEUDO_CONSONANTS);
    prevC = c.glyph;

    const v = pickRandom(THAI_PSEUDO_VOWELS);
    if (v.position === 'before') {
      script += v.glyph + c.glyph;
    } else {
      script += c.glyph + v.glyph;
    }
    variantParts.push(c.variants, v.variants);
  }

  const accepted = combineVariants(variantParts);
  return { script, roman: accepted[0], accepted };
}

/* -------------------------------------------------------------------------- */
/* 4. DEVANAGARI (Hindi / Marathi / Nepali)                                   */
/* -------------------------------------------------------------------------- */

const DEVANAGARI_CHARS: ScriptCharItem[] = [
  // Independent Vowels
  { id: 'dev-a', glyph: 'अ', roman: 'a', accepted: ['a'], group: 'vowel', tip: 'Independent short A (like u in but).' },
  { id: 'dev-aa', glyph: 'आ', roman: 'aa', accepted: ['aa', 'a'], group: 'vowel', tip: 'Independent long A (अ + vertical bar).' },
  { id: 'dev-i', glyph: 'इ', roman: 'i', accepted: ['i'], group: 'vowel', tip: 'Independent short I (as in sit).' },
  { id: 'dev-ii', glyph: 'ई', roman: 'ii', accepted: ['ii', 'i', 'ee'], group: 'vowel', tip: 'Independent long EE (इ with top curl).' },
  { id: 'dev-u', glyph: 'उ', roman: 'u', accepted: ['u'], group: 'vowel', tip: 'Independent short U (like a 3 under the top bar).' },
  { id: 'dev-uu', glyph: 'ऊ', roman: 'uu', accepted: ['uu', 'u', 'oo'], group: 'vowel', tip: 'Independent long OO (उ with a tail).' },
  { id: 'dev-e', glyph: 'ए', roman: 'e', accepted: ['e', 'ay'], group: 'vowel', tip: 'Independent E (as in gate).' },
  { id: 'dev-ai', glyph: 'ऐ', roman: 'ai', accepted: ['ai', 'ae'], group: 'vowel', tip: 'Independent AI (ए with a top flag).' },
  { id: 'dev-o', glyph: 'ओ', roman: 'o', accepted: ['o'], group: 'vowel', tip: 'Independent O (आ with a top flag).' },
  { id: 'dev-au', glyph: 'औ', roman: 'au', accepted: ['au', 'aw', 'ou'], group: 'vowel', tip: 'Independent AU (आ with two top flags).' },

  // Matra Vowel Signs
  { id: 'dev-m-aa', glyph: '◌ा', roman: 'aa', accepted: ['aa', 'a'], group: 'digraph', tip: 'Matra (vowel sign) after consonant: long AA.' },
  { id: 'dev-m-i', glyph: '◌ि', roman: 'i', accepted: ['i'], group: 'digraph', tip: 'Matra written BEFORE the consonant with an arch: short I.' },
  { id: 'dev-m-ii', glyph: '◌ी', roman: 'ii', accepted: ['ii', 'i', 'ee'], group: 'digraph', tip: 'Matra written AFTER the consonant with an arch: long EE.' },
  { id: 'dev-m-u', glyph: '◌ु', roman: 'u', accepted: ['u'], group: 'digraph', tip: 'Matra below consonant curling left: short U.' },
  { id: 'dev-m-uu', glyph: '◌ू', roman: 'uu', accepted: ['uu', 'u', 'oo'], group: 'digraph', tip: 'Matra below consonant curling right: long OO.' },
  { id: 'dev-m-e', glyph: '◌े', roman: 'e', accepted: ['e', 'ay'], group: 'digraph', tip: 'Single flag above consonant: E.' },
  { id: 'dev-m-ai', glyph: '◌ै', roman: 'ai', accepted: ['ai', 'ae'], group: 'digraph', tip: 'Double flag above consonant: AI.' },
  { id: 'dev-m-o', glyph: '◌ो', roman: 'o', accepted: ['o'], group: 'digraph', tip: 'Bar + single flag after consonant: O.' },
  { id: 'dev-m-au', glyph: '◌ौ', roman: 'au', accepted: ['au', 'aw', 'ou'], group: 'digraph', tip: 'Bar + double flag after consonant: AU.' },

  // Core Consonants
  { id: 'dev-k', glyph: 'क', roman: 'k', accepted: ['k', 'ka'], group: 'consonant', tip: 'Unaspirated K (inherent vowel a → ka).' },
  { id: 'dev-kh', glyph: 'ख', roman: 'kh', accepted: ['kh', 'kha'], group: 'consonant', tip: 'Aspirated KH.' },
  { id: 'dev-g', glyph: 'ग', roman: 'g', accepted: ['g', 'ga'], group: 'consonant', tip: 'Hard G (as in go).' },
  { id: 'dev-gh', glyph: 'घ', roman: 'gh', accepted: ['gh', 'gha'], group: 'consonant', tip: 'Aspirated GH.' },
  { id: 'dev-ch', glyph: 'च', roman: 'ch', accepted: ['ch', 'cha', 'c'], group: 'consonant', tip: 'Unaspirated CH (as in chair).' },
  { id: 'dev-chh', glyph: 'छ', roman: 'chh', accepted: ['chh', 'chha', 'ch'], group: 'consonant', tip: 'Aspirated CHH.' },
  { id: 'dev-j', glyph: 'ज', roman: 'j', accepted: ['j', 'ja'], group: 'consonant', tip: 'J (as in jam).' },
  { id: 'dev-jh', glyph: 'झ', roman: 'jh', accepted: ['jh', 'jha'], group: 'consonant', tip: 'Aspirated JH.' },
  { id: 'dev-tt', glyph: 'ट', roman: 't', accepted: ['t', 'ta'], group: 'consonant', tip: 'Retroflex T (curled tongue).' },
  { id: 'dev-tth', glyph: 'ठ', roman: 'th', accepted: ['th', 'tha'], group: 'consonant', tip: 'Retroflex aspirated TH (circle under stem).' },
  { id: 'dev-dd', glyph: 'ड', roman: 'd', accepted: ['d', 'da'], group: 'consonant', tip: 'Retroflex D (S-shape; with dot ड़ = flapped R).' },
  { id: 'dev-ddh', glyph: 'ढ', roman: 'dh', accepted: ['dh', 'dha'], group: 'consonant', tip: 'Retroflex aspirated DH.' },
  { id: 'dev-nn', glyph: 'ण', roman: 'n', accepted: ['n', 'na'], group: 'consonant', tip: 'Retroflex N (U + vertical bar).' },
  { id: 'dev-t', glyph: 'त', roman: 't', accepted: ['t', 'ta'], group: 'consonant', tip: 'Dental T (very common in signs).' },
  { id: 'dev-th', glyph: 'थ', roman: 'th', accepted: ['th', 'tha'], group: 'consonant', tip: 'Dental aspirated TH.' },
  { id: 'dev-d', glyph: 'द', roman: 'd', accepted: ['d', 'da'], group: 'consonant', tip: 'Dental D.' },
  { id: 'dev-dh', glyph: 'ध', roman: 'dh', accepted: ['dh', 'dha'], group: 'consonant', tip: 'Dental aspirated DH.' },
  { id: 'dev-n', glyph: 'न', roman: 'n', accepted: ['n', 'na'], group: 'consonant', tip: 'Dental N (horizontal stem with small loop).' },
  { id: 'dev-p', glyph: 'प', roman: 'p', accepted: ['p', 'pa'], group: 'consonant', tip: 'Unaspirated P.' },
  { id: 'dev-ph', glyph: 'फ', roman: 'ph', accepted: ['ph', 'pha', 'f', 'fa'], group: 'consonant', tip: 'Aspirated PH (often F in loanwords with dot फ़).' },
  { id: 'dev-b', glyph: 'ब', roman: 'b', accepted: ['b', 'ba'], group: 'consonant', tip: 'B (circle with diagonal slash + bar).' },
  { id: 'dev-bh', glyph: 'भ', roman: 'bh', accepted: ['bh', 'bha'], group: 'consonant', tip: 'Aspirated BH.' },
  { id: 'dev-m', glyph: 'म', roman: 'm', accepted: ['m', 'ma'], group: 'consonant', tip: 'M (very frequent in Hindi/Marathi).' },
  { id: 'dev-y', glyph: 'य', roman: 'y', accepted: ['y', 'ya'], group: 'consonant', tip: 'Y (as in yes).' },
  { id: 'dev-r', glyph: 'र', roman: 'r', accepted: ['r', 'ra'], group: 'consonant', tip: 'Tapped R (looks like a 2 under the bar).' },
  { id: 'dev-l', glyph: 'ल', roman: 'l', accepted: ['l', 'la'], group: 'consonant', tip: 'L (double arch next to vertical bar).' },
  { id: 'dev-v', glyph: 'व', roman: 'v', accepted: ['v', 'w', 'va', 'wa'], group: 'consonant', tip: 'V/W (like ब without the diagonal slash).' },
  { id: 'dev-sh', glyph: 'श', roman: 'sh', accepted: ['sh', 'sha', 's'], group: 'consonant', tip: 'Palatal SH (as in shop).' },
  { id: 'dev-ss', glyph: 'ष', roman: 'sh', accepted: ['sh', 'sha', 's'], group: 'consonant', tip: 'Retroflex SH (like प with a slash).' },
  { id: 'dev-s', glyph: 'स', roman: 's', accepted: ['s', 'sa'], group: 'consonant', tip: 'Dental S (looks like र + vertical bar).' },
  { id: 'dev-h', glyph: 'ह', roman: 'h', accepted: ['h', 'ha'], group: 'consonant', tip: 'H sound.' },
];

const DEVANAGARI_REAL_WORDS: ScriptWordItem[] = [
  { script: 'सड़क', roman: 'sadak', accepted: ['sadak', 'sarak'], gloss: 'road' },
  { script: 'बाज़ार', roman: 'bazaar', accepted: ['bazaar', 'bazar', 'bajaar', 'bajar'], gloss: 'market' },
  { script: 'विद्यालय', roman: 'vidyalay', accepted: ['vidyalay', 'vidyalaya', 'widyalay'], gloss: 'school' },
  { script: 'अस्पताल', roman: 'aspatal', accepted: ['aspatal', 'aspataal'], gloss: 'hospital' },
  { script: 'स्टेशन', roman: 'steshan', accepted: ['steshan', 'station', 'stesan'], gloss: 'station' },
  { script: 'पुल', roman: 'pul', accepted: ['pul'], gloss: 'bridge' },
  { script: 'नदी', roman: 'nadi', accepted: ['nadi', 'nadii', 'nadee'], gloss: 'river' },
  { script: 'पहाड़', roman: 'pahad', accepted: ['pahad', 'pahaad', 'pahar', 'pahaar'], gloss: 'mountain / hill' },
  { script: 'जंगल', roman: 'jangal', accepted: ['jangal', 'jungle'], gloss: 'forest' },
  { script: 'मंदिर', roman: 'mandir', accepted: ['mandir'], gloss: 'temple' },
  { script: 'घर', roman: 'ghar', accepted: ['ghar'], gloss: 'house / home' },
  { script: 'नगर', roman: 'nagar', accepted: ['nagar'], gloss: 'town / city' },
  { script: 'गाँव', roman: 'gaon', accepted: ['gaon', 'ganv', 'gaav', 'gav', 'gaw'], gloss: 'village' },
  { script: 'दुकान', roman: 'dukan', accepted: ['dukan', 'dukaan'], gloss: 'shop' },
  { script: 'पानी', roman: 'pani', accepted: ['pani', 'paani', 'paanee'], gloss: 'water' },
  { script: 'चाय', roman: 'chai', accepted: ['chai', 'chay', 'chaay'], gloss: 'tea' },
  { script: 'रोटी', roman: 'roti', accepted: ['roti', 'rotee', 'rotii'], gloss: 'flatbread' },
  { script: 'दूध', roman: 'dudh', accepted: ['dudh', 'doodh', 'duudh'], gloss: 'milk' },
  { script: 'फल', roman: 'phal', accepted: ['phal', 'fal'], gloss: 'fruit' },
  { script: 'फूल', roman: 'phul', accepted: ['phul', 'phool', 'ful', 'fool'], gloss: 'flower' },
  { script: 'उत्तर', roman: 'uttar', accepted: ['uttar', 'utar'], gloss: 'north' },
  { script: 'दक्षिण', roman: 'dakshin', accepted: ['dakshin', 'daksin'], gloss: 'south' },
  { script: 'पूर्व', roman: 'purv', accepted: ['purv', 'purva', 'poorv', 'poorva', 'purw'], gloss: 'east' },
  { script: 'पश्चिम', roman: 'pashchim', accepted: ['pashchim', 'paschim', 'pashim'], gloss: 'west' },
  { script: 'नया', roman: 'naya', accepted: ['naya', 'nayaa'], gloss: 'new' },
  { script: 'पुराना', roman: 'purana', accepted: ['purana', 'puraana'], gloss: 'old' },
  { script: 'बड़ा', roman: 'bada', accepted: ['bada', 'badaa', 'bara', 'baraa'], gloss: 'big' },
  { script: 'छोटा', roman: 'chhota', accepted: ['chhota', 'chota', 'chhotaa'], gloss: 'small' },
  { script: 'लाल', roman: 'lal', accepted: ['lal', 'laal'], gloss: 'red' },
  { script: 'हरा', roman: 'hara', accepted: ['hara', 'haraa'], gloss: 'green' },
  { script: 'सफेद', roman: 'safed', accepted: ['safed', 'saphed'], gloss: 'white' },
  { script: 'काला', roman: 'kala', accepted: ['kala', 'kaala', 'kaalaa'], gloss: 'black' },
  { script: 'अच्छा', roman: 'achha', accepted: ['achha', 'achcha', 'achchha', 'accha'], gloss: 'good' },
  { script: 'तेज़', roman: 'tez', accepted: ['tez', 'tej'], gloss: 'fast' },
  { script: 'शांत', roman: 'shant', accepted: ['shant', 'shaant', 'sant'], gloss: 'quiet / peaceful' },
];

const DEV_PSEUDO_CONSONANTS: readonly PhonemeUnit[] = [
  { glyph: 'क', variants: ['k'] },
  { glyph: 'ख', variants: ['kh'] },
  { glyph: 'ग', variants: ['g'] },
  { glyph: 'च', variants: ['ch'] },
  { glyph: 'ज', variants: ['j'] },
  { glyph: 'ट', variants: ['t'] },
  { glyph: 'ड', variants: ['d'] },
  { glyph: 'त', variants: ['t'] },
  { glyph: 'द', variants: ['d'] },
  { glyph: 'न', variants: ['n'] },
  { glyph: 'प', variants: ['p'] },
  { glyph: 'फ', variants: ['ph', 'f'] },
  { glyph: 'ब', variants: ['b'] },
  { glyph: 'भ', variants: ['bh'] },
  { glyph: 'म', variants: ['m'] },
  { glyph: 'य', variants: ['y'] },
  { glyph: 'र', variants: ['r'] },
  { glyph: 'ल', variants: ['l'] },
  { glyph: 'व', variants: ['v', 'w'] },
  { glyph: 'श', variants: ['sh', 's'] },
  { glyph: 'स', variants: ['s'] },
  { glyph: 'ह', variants: ['h'] },
];

const DEV_PSEUDO_MATRAS: readonly PhonemeUnit[] = [
  { glyph: '', variants: ['a'] },
  { glyph: 'ा', variants: ['a', 'aa'] },
  { glyph: 'ि', variants: ['i'] },
  { glyph: 'ी', variants: ['i', 'ii', 'ee'] },
  { glyph: 'ु', variants: ['u'] },
  { glyph: 'ू', variants: ['u', 'uu', 'oo'] },
  { glyph: 'े', variants: ['e'] },
  { glyph: 'ो', variants: ['o'] },
];

function generateDevanagariPseudoWord(syllableCount?: number): ScriptWordItem {
  const count = resolveSyllableCount(syllableCount, 2, 4);
  let script = '';
  const variantParts: (readonly string[])[] = [];
  let prevC = '';

  for (let i = 0; i < count; i++) {
    let c = pickRandom(DEV_PSEUDO_CONSONANTS);
    if (c.glyph === prevC) c = pickRandom(DEV_PSEUDO_CONSONANTS);
    prevC = c.glyph;

    const m = pickRandom(DEV_PSEUDO_MATRAS);
    script += c.glyph + m.glyph;
    variantParts.push(c.variants);
    // Final inherent schwa is commonly dropped in Hindi (e.g. नगर = nagar or nagara)
    if (i === count - 1 && m.glyph === '') {
      variantParts.push(['', 'a']);
    } else {
      variantParts.push(m.variants);
    }
  }

  const accepted = combineVariants(variantParts);
  return { script, roman: accepted[0], accepted };
}

/* -------------------------------------------------------------------------- */
/* 5. BENGALI (Bangladesh & West Bengal)                                      */
/* -------------------------------------------------------------------------- */

const BENGALI_CHARS: ScriptCharItem[] = [
  // Independent Vowels
  { id: 'ben-o', glyph: 'অ', roman: 'o', accepted: ['o', 'a'], group: 'vowel', tip: 'Independent inherent vowel O/A.' },
  { id: 'ben-a', glyph: 'আ', roman: 'a', accepted: ['a', 'aa'], group: 'vowel', tip: 'Independent A (অ + vertical bar).' },
  { id: 'ben-i', glyph: 'ই', roman: 'i', accepted: ['i'], group: 'vowel', tip: 'Independent short I.' },
  { id: 'ben-u', glyph: 'উ', roman: 'u', accepted: ['u'], group: 'vowel', tip: 'Independent short U.' },
  { id: 'ben-e', glyph: 'এ', roman: 'e', accepted: ['e'], group: 'vowel', tip: 'Independent E.' },
  { id: 'ben-oo', glyph: 'ও', roman: 'o', accepted: ['o', 'oo'], group: 'vowel', tip: 'Independent O.' },

  // Vowel Signs (Kars)
  { id: 'ben-k-a', glyph: '◌া', roman: 'a', accepted: ['a', 'aa'], group: 'digraph', tip: 'A-kar: vertical bar after consonant.' },
  { id: 'ben-k-i', glyph: '◌ি', roman: 'i', accepted: ['i'], group: 'digraph', tip: 'I-kar: written BEFORE consonant with top arch.' },
  { id: 'ben-k-ii', glyph: '◌ী', roman: 'ii', accepted: ['ii', 'i', 'ee'], group: 'digraph', tip: 'Long I-kar: written AFTER consonant with top arch.' },
  { id: 'ben-k-u', glyph: '◌ু', roman: 'u', accepted: ['u'], group: 'digraph', tip: 'U-kar: small hook below consonant.' },
  { id: 'ben-k-uu', glyph: '◌ূ', roman: 'uu', accepted: ['uu', 'u', 'oo'], group: 'digraph', tip: 'Long U-kar: curved loop below consonant.' },
  { id: 'ben-k-e', glyph: '◌ে', roman: 'e', accepted: ['e'], group: 'digraph', tip: 'E-kar: curved flourish written BEFORE consonant.' },
  { id: 'ben-k-o', glyph: '◌ো', roman: 'o', accepted: ['o'], group: 'digraph', tip: 'O-kar: surrounds the consonant (ে + া).' },

  // Core Consonants
  { id: 'ben-k', glyph: 'ক', roman: 'k', accepted: ['k', 'ko', 'ka'], group: 'consonant', tip: 'Triangle-loop consonant K (very distinctive Bengali shape).' },
  { id: 'ben-kh', glyph: 'খ', roman: 'kh', accepted: ['kh', 'kho', 'kha'], group: 'consonant', tip: 'Aspirated KH (no top matra bar).' },
  { id: 'ben-g', glyph: 'গ', roman: 'g', accepted: ['g', 'go', 'ga'], group: 'consonant', tip: 'Hard G (no top matra bar).' },
  { id: 'ben-gh', glyph: 'ঘ', roman: 'gh', accepted: ['gh', 'gho', 'gha'], group: 'consonant', tip: 'Aspirated GH.' },
  { id: 'ben-ch', glyph: 'চ', roman: 'ch', accepted: ['ch', 'c', 'cho', 'cha'], group: 'consonant', tip: 'Unaspirated CH.' },
  { id: 'ben-j', glyph: 'জ', roman: 'j', accepted: ['j', 'jo', 'ja'], group: 'consonant', tip: 'J sound (as in jam).' },
  { id: 'ben-tt', glyph: 'ট', roman: 't', accepted: ['t', 'to', 'ta'], group: 'consonant', tip: 'Retroflex T (top curl).' },
  { id: 'ben-dd', glyph: 'ড', roman: 'd', accepted: ['d', 'do', 'da'], group: 'consonant', tip: 'Retroflex D (with dot ড় = flapped R).' },
  { id: 'ben-t', glyph: 'ত', roman: 't', accepted: ['t', 'to', 'ta'], group: 'consonant', tip: 'Dental T (looks like a rounded 3).' },
  { id: 'ben-d', glyph: 'দ', roman: 'd', accepted: ['d', 'do', 'da'], group: 'consonant', tip: 'Dental D.' },
  { id: 'ben-n', glyph: 'ন', roman: 'n', accepted: ['n', 'no', 'na'], group: 'consonant', tip: 'Dental N.' },
  { id: 'ben-p', glyph: 'প', roman: 'p', accepted: ['p', 'po', 'pa'], group: 'consonant', tip: 'Unaspirated P.' },
  { id: 'ben-ph', glyph: 'ফ', roman: 'ph', accepted: ['ph', 'f', 'pho', 'fa'], group: 'consonant', tip: 'Aspirated PH / F.' },
  { id: 'ben-b', glyph: 'ব', roman: 'b', accepted: ['b', 'bo', 'ba', 'v'], group: 'consonant', tip: 'Triangle under top bar: B (also transliterates V).' },
  { id: 'ben-bh', glyph: 'ভ', roman: 'bh', accepted: ['bh', 'bho', 'bha', 'v'], group: 'consonant', tip: 'Aspirated BH.' },
  { id: 'ben-m', glyph: 'ম', roman: 'm', accepted: ['m', 'mo', 'ma'], group: 'consonant', tip: 'M sound.' },
  { id: 'ben-y', glyph: 'য', roman: 'j', accepted: ['j', 'y', 'jo', 'yo'], group: 'consonant', tip: 'Pronounced J in Bengali (with dot য় = Y).' },
  { id: 'ben-r', glyph: 'র', roman: 'r', accepted: ['r', 'ro', 'ra'], group: 'consonant', tip: 'Like ব with a dot underneath: R!' },
  { id: 'ben-l', glyph: 'ল', roman: 'l', accepted: ['l', 'lo', 'la'], group: 'consonant', tip: 'L sound.' },
  { id: 'ben-sh', glyph: 'শ', roman: 'sh', accepted: ['sh', 's', 'sho'], group: 'consonant', tip: 'SH sound (very frequent in Bengali).' },
  { id: 'ben-s', glyph: 'স', roman: 's', accepted: ['s', 'sh', 'so', 'sho'], group: 'consonant', tip: 'S/SH sound.' },
  { id: 'ben-h', glyph: 'হ', roman: 'h', accepted: ['h', 'ho', 'ha'], group: 'consonant', tip: 'H sound (looks like a 2 with a top bar).' },
];

const BENGALI_REAL_WORDS: ScriptWordItem[] = [
  { script: 'রাস্তা', roman: 'rasta', accepted: ['rasta', 'raasta'], gloss: 'road / street' },
  { script: 'বাজার', roman: 'bazar', accepted: ['bazar', 'bazaar', 'bajar'], gloss: 'market' },
  { script: 'বিদ্যালয়', roman: 'bidyaloy', accepted: ['bidyaloy', 'bidyalay', 'vidyaloy', 'vidyalaya'], gloss: 'school' },
  { script: 'হাসপাতাল', roman: 'haspatal', accepted: ['haspatal', 'haaspataal'], gloss: 'hospital' },
  { script: 'স্টেশন', roman: 'steshon', accepted: ['steshon', 'steshan', 'station'], gloss: 'station' },
  { script: 'সেতু', roman: 'setu', accepted: ['setu', 'shetu'], gloss: 'bridge' },
  { script: 'নদী', roman: 'nodi', accepted: ['nodi', 'nadi', 'nodee'], gloss: 'river' },
  { script: 'পাহাড়', roman: 'pahar', accepted: ['pahar', 'pahad', 'pahaar'], gloss: 'hill / mountain' },
  { script: 'বন', roman: 'bon', accepted: ['bon', 'ban'], gloss: 'forest' },
  { script: 'বাড়ি', roman: 'bari', accepted: ['bari', 'badi', 'baari'], gloss: 'house / home' },
  { script: 'শহর', roman: 'shohor', accepted: ['shohor', 'shahar', 'sohor'], gloss: 'city' },
  { script: 'গ্রাম', roman: 'gram', accepted: ['gram', 'graam'], gloss: 'village' },
  { script: 'দোকান', roman: 'dokan', accepted: ['dokan', 'dokaan'], gloss: 'shop' },
  { script: 'জল', roman: 'jol', accepted: ['jol', 'jal'], gloss: 'water' },
  { script: 'চা', roman: 'cha', accepted: ['cha', 'chaa'], gloss: 'tea' },
  { script: 'ভাত', roman: 'bhat', accepted: ['bhat', 'bhaat', 'vat'], gloss: 'rice' },
  { script: 'মাছ', roman: 'machh', accepted: ['machh', 'mach', 'maach'], gloss: 'fish' },
  { script: 'ফল', roman: 'phol', accepted: ['phol', 'fol', 'phal'], gloss: 'fruit' },
  { script: 'ফুল', roman: 'phul', accepted: ['phul', 'ful', 'phool'], gloss: 'flower' },
  { script: 'উত্তর', roman: 'uttor', accepted: ['uttor', 'uttar', 'utor'], gloss: 'north' },
  { script: 'দক্ষিণ', roman: 'dokkhin', accepted: ['dokkhin', 'dakshin', 'dokshin'], gloss: 'south' },
  { script: 'পূর্ব', roman: 'purbo', accepted: ['purbo', 'purba', 'poorbo'], gloss: 'east' },
  { script: 'পশ্চিম', roman: 'poshchim', accepted: ['poshchim', 'paschim', 'poschim'], gloss: 'west' },
  { script: 'নতুন', roman: 'notun', accepted: ['notun', 'natun'], gloss: 'new' },
  { script: 'পুরাতন', roman: 'puraton', accepted: ['puraton', 'puratan'], gloss: 'old' },
  { script: 'বড়', roman: 'boro', accepted: ['boro', 'bodo', 'bara'], gloss: 'big' },
  { script: 'ছোট', roman: 'chhoto', accepted: ['chhoto', 'choto', 'chhota'], gloss: 'small' },
  { script: 'লাল', roman: 'lal', accepted: ['lal', 'laal'], gloss: 'red' },
  { script: 'সবুজ', roman: 'sobuj', accepted: ['sobuj', 'shobuj', 'sabuj'], gloss: 'green' },
  { script: 'সাদা', roman: 'sada', accepted: ['sada', 'shada', 'saada'], gloss: 'white' },
  { script: 'কালো', roman: 'kalo', accepted: ['kalo', 'kaalo'], gloss: 'black' },
  { script: 'ভালো', roman: 'bhalo', accepted: ['bhalo', 'valo'], gloss: 'good' },
];

const BEN_PSEUDO_CONSONANTS: readonly PhonemeUnit[] = [
  { glyph: 'ক', variants: ['k'] },
  { glyph: 'খ', variants: ['kh'] },
  { glyph: 'গ', variants: ['g'] },
  { glyph: 'চ', variants: ['ch'] },
  { glyph: 'জ', variants: ['j'] },
  { glyph: 'ট', variants: ['t'] },
  { glyph: 'ড', variants: ['d'] },
  { glyph: 'ত', variants: ['t'] },
  { glyph: 'দ', variants: ['d'] },
  { glyph: 'ন', variants: ['n'] },
  { glyph: 'প', variants: ['p'] },
  { glyph: 'ফ', variants: ['ph', 'f'] },
  { glyph: 'ব', variants: ['b'] },
  { glyph: 'ভ', variants: ['bh', 'v'] },
  { glyph: 'ম', variants: ['m'] },
  { glyph: 'র', variants: ['r'] },
  { glyph: 'ল', variants: ['l'] },
  { glyph: 'শ', variants: ['sh', 's'] },
  { glyph: 'স', variants: ['s', 'sh'] },
  { glyph: 'হ', variants: ['h'] },
];

const BEN_PSEUDO_KARS: readonly PhonemeUnit[] = [
  { glyph: '', variants: ['o', 'a'] },
  { glyph: 'া', variants: ['a', 'aa'] },
  { glyph: 'ি', variants: ['i'] },
  { glyph: 'ী', variants: ['i', 'ii'] },
  { glyph: 'ু', variants: ['u'] },
  { glyph: 'ে', variants: ['e'] },
  { glyph: 'ো', variants: ['o'] },
];

function generateBengaliPseudoWord(syllableCount?: number): ScriptWordItem {
  const count = resolveSyllableCount(syllableCount, 2, 4);
  let script = '';
  const variantParts: (readonly string[])[] = [];
  let prevC = '';

  for (let i = 0; i < count; i++) {
    let c = pickRandom(BEN_PSEUDO_CONSONANTS);
    if (c.glyph === prevC) c = pickRandom(BEN_PSEUDO_CONSONANTS);
    prevC = c.glyph;

    const k = pickRandom(BEN_PSEUDO_KARS);
    script += c.glyph + k.glyph;
    variantParts.push(c.variants);
    if (i === count - 1 && k.glyph === '') {
      variantParts.push(['', 'o', 'a']);
    } else {
      variantParts.push(k.variants);
    }
  }

  const accepted = combineVariants(variantParts);
  return { script, roman: accepted[0], accepted };
}

/* -------------------------------------------------------------------------- */
/* 6. TAMIL (Tamil Nadu & Sri Lanka)                                          */
/* -------------------------------------------------------------------------- */

const TAMIL_CHARS: ScriptCharItem[] = [
  // Independent Vowels
  { id: 'tam-a', glyph: 'அ', roman: 'a', accepted: ['a'], group: 'vowel', tip: 'Independent short A.' },
  { id: 'tam-aa', glyph: 'ஆ', roman: 'aa', accepted: ['aa', 'a'], group: 'vowel', tip: 'Independent long AA (அ with extra bottom loop).' },
  { id: 'tam-i', glyph: 'இ', roman: 'i', accepted: ['i'], group: 'vowel', tip: 'Independent short I.' },
  { id: 'tam-ii', glyph: 'ஈ', roman: 'ii', accepted: ['ii', 'i', 'ee'], group: 'vowel', tip: 'Independent long EE (vertical stem with two dots).' },
  { id: 'tam-u', glyph: 'உ', roman: 'u', accepted: ['u'], group: 'vowel', tip: 'Independent short U (looks like a looped 2).' },
  { id: 'tam-uu', glyph: 'ஊ', roman: 'uu', accepted: ['uu', 'u', 'oo'], group: 'vowel', tip: 'Independent long OO.' },
  { id: 'tam-e', glyph: 'எ', roman: 'e', accepted: ['e'], group: 'vowel', tip: 'Independent short E.' },
  { id: 'tam-ee', glyph: 'ஏ', roman: 'ee', accepted: ['ee', 'e', 'ae'], group: 'vowel', tip: 'Independent long E (எ with diagonal stroke).' },
  { id: 'tam-ai', glyph: 'ஐ', roman: 'ai', accepted: ['ai'], group: 'vowel', tip: 'Independent AI.' },
  { id: 'tam-o', glyph: 'ஒ', roman: 'o', accepted: ['o'], group: 'vowel', tip: 'Independent short O.' },
  { id: 'tam-oo', glyph: 'ஓ', roman: 'oo', accepted: ['oo', 'o'], group: 'vowel', tip: 'Independent long O.' },

  // Vowel Signs
  { id: 'tam-v-aa', glyph: '◌ா', roman: 'aa', accepted: ['aa', 'a'], group: 'digraph', tip: 'Long AA sign (written after consonant).' },
  { id: 'tam-v-i', glyph: '◌ி', roman: 'i', accepted: ['i'], group: 'digraph', tip: 'Short I hook attached to top-right.' },
  { id: 'tam-v-ii', glyph: '◌ீ', roman: 'ii', accepted: ['ii', 'i', 'ee'], group: 'digraph', tip: 'Long EE loop on top of consonant.' },
  { id: 'tam-v-u', glyph: '◌ு', roman: 'u', accepted: ['u'], group: 'digraph', tip: 'Short U stroke.' },
  { id: 'tam-v-uu', glyph: '◌ூ', roman: 'uu', accepted: ['uu', 'u', 'oo'], group: 'digraph', tip: 'Long OO stroke.' },
  { id: 'tam-v-e', glyph: '◌ெ', roman: 'e', accepted: ['e'], group: 'digraph', tip: 'Short E sign written BEFORE the consonant.' },
  { id: 'tam-v-ee', glyph: '◌ே', roman: 'ee', accepted: ['ee', 'e'], group: 'digraph', tip: 'Long E sign (with top loop) written BEFORE the consonant.' },
  { id: 'tam-v-ai', glyph: '◌ை', roman: 'ai', accepted: ['ai'], group: 'digraph', tip: 'Double-loop AI sign written BEFORE the consonant.' },
  { id: 'tam-v-o', glyph: '◌ொ', roman: 'o', accepted: ['o'], group: 'digraph', tip: 'Short O surrounds consonant (ெ + ா).' },
  { id: 'tam-v-oo', glyph: '◌ோ', roman: 'oo', accepted: ['oo', 'o'], group: 'digraph', tip: 'Long O surrounds consonant (ே + ா).' },

  // All 18 Tamil Consonants
  { id: 'tam-k', glyph: 'க', roman: 'k', accepted: ['k', 'g', 'ka', 'ga'], group: 'consonant', tip: 'K initially, G/H between vowels.' },
  { id: 'tam-ng', glyph: 'ங', roman: 'ng', accepted: ['ng', 'nga'], group: 'consonant', tip: 'NG sound (as in sing).' },
  { id: 'tam-ch', glyph: 'ச', roman: 'ch', accepted: ['ch', 's', 'cha', 'sa'], group: 'consonant', tip: 'CH or S (often S initially or between vowels).' },
  { id: 'tam-nj', glyph: 'ஞ', roman: 'nj', accepted: ['nj', 'ny', 'nja'], group: 'consonant', tip: 'NJ / NY sound (as in canyon).' },
  { id: 'tam-tt', glyph: 'ட', roman: 't', accepted: ['t', 'd', 'ta', 'da'], group: 'consonant', tip: 'Square L-corner shape: retroflex T/D.' },
  { id: 'tam-nn', glyph: 'ண', roman: 'n', accepted: ['n', 'na'], group: 'consonant', tip: 'Three-loop retroflex N.' },
  { id: 'tam-th', glyph: 'த', roman: 'th', accepted: ['th', 't', 'd', 'tha', 'ta'], group: 'consonant', tip: 'Dental TH/T (voiced D between vowels).' },
  { id: 'tam-n1', glyph: 'ந', roman: 'n', accepted: ['n', 'na'], group: 'consonant', tip: 'Dental N (like த with an open bottom).' },
  { id: 'tam-p', glyph: 'ப', roman: 'p', accepted: ['p', 'b', 'pa', 'ba'], group: 'consonant', tip: 'Boxy U-shape: P initially, B between vowels.' },
  { id: 'tam-m', glyph: 'ம', roman: 'm', accepted: ['m', 'ma'], group: 'consonant', tip: 'Like ப with an inward curl: M.' },
  { id: 'tam-y', glyph: 'ய', roman: 'y', accepted: ['y', 'ya'], group: 'consonant', tip: 'Rounded W-shape: Y.' },
  { id: 'tam-r1', glyph: 'ர', roman: 'r', accepted: ['r', 'ra'], group: 'consonant', tip: 'Soft tapped R.' },
  { id: 'tam-l1', glyph: 'ல', roman: 'l', accepted: ['l', 'la'], group: 'consonant', tip: 'Dental L.' },
  { id: 'tam-v', glyph: 'வ', roman: 'v', accepted: ['v', 'w', 'va', 'wa'], group: 'consonant', tip: 'V/W sound (very common on signs).' },
  { id: 'tam-zh', glyph: 'ழ', roman: 'zh', accepted: ['zh', 'l', 'zha', 'la'], group: 'consonant', tip: 'Signature Tamil retroflex ZH/L (as in Tamil / Tamizh!).' },
  { id: 'tam-l2', glyph: 'ள', roman: 'l', accepted: ['l', 'la'], group: 'consonant', tip: 'Retroflex L.' },
  { id: 'tam-r2', glyph: 'ற', roman: 'r', accepted: ['r', 'tr', 'ra'], group: 'consonant', tip: 'Hard trilled R (sounds like TR when doubled ற்ற).' },
  { id: 'tam-n2', glyph: 'ன', roman: 'n', accepted: ['n', 'na'], group: 'consonant', tip: 'Two-loop alveolar N.' },
];

const TAMIL_REAL_WORDS: ScriptWordItem[] = [
  { script: 'சாலை', roman: 'salai', accepted: ['salai', 'saalai', 'chalai'], gloss: 'road / street' },
  { script: 'சந்தை', roman: 'santhai', accepted: ['santhai', 'santai', 'sandhai'], gloss: 'market' },
  { script: 'பள்ளி', roman: 'palli', accepted: ['palli'], gloss: 'school' },
  { script: 'மருத்துவமனை', roman: 'maruthuvamanai', accepted: ['maruthuvamanai', 'maruttuvamanai', 'maruthuvamane'], gloss: 'hospital' },
  { script: 'நிலையம்', roman: 'nilaiyam', accepted: ['nilaiyam', 'nilayam'], gloss: 'station' },
  { script: 'பாலம்', roman: 'palam', accepted: ['palam', 'paalam'], gloss: 'bridge' },
  { script: 'ஆறு', roman: 'aru', accepted: ['aru', 'aaru'], gloss: 'river' },
  { script: 'மலை', roman: 'malai', accepted: ['malai'], gloss: 'mountain / hill' },
  { script: 'காடு', roman: 'kadu', accepted: ['kadu', 'kaadu', 'katu', 'kaatu'], gloss: 'forest' },
  { script: 'கோவில்', roman: 'kovil', accepted: ['kovil', 'koovil', 'kowil'], gloss: 'temple' },
  { script: 'வீடு', roman: 'vidu', accepted: ['vidu', 'veedu', 'viidu', 'vitu'], gloss: 'house / home' },
  { script: 'நகரம்', roman: 'nagaram', accepted: ['nagaram', 'nakaram'], gloss: 'city / town' },
  { script: 'கிராமம்', roman: 'kiramam', accepted: ['kiramam', 'gramam', 'giramam', 'kiraamam'], gloss: 'village' },
  { script: 'கடை', roman: 'kadai', accepted: ['kadai', 'katai'], gloss: 'shop' },
  { script: 'தண்ணீர்', roman: 'thannir', accepted: ['thannir', 'thanneer', 'tannir', 'tanneer'], gloss: 'water' },
  { script: 'தேநீர்', roman: 'thenir', accepted: ['thenir', 'theeneer', 'tenner', 'theneer'], gloss: 'tea' },
  { script: 'பழம்', roman: 'pazham', accepted: ['pazham', 'palam'], gloss: 'fruit' },
  { script: 'பூ', roman: 'pu', accepted: ['pu', 'poo', 'puu'], gloss: 'flower' },
  { script: 'வடக்கு', roman: 'vadakku', accepted: ['vadakku', 'vatakku', 'vadaku'], gloss: 'north' },
  { script: 'தெற்கு', roman: 'therku', accepted: ['therku', 'terku', 'therkku'], gloss: 'south' },
  { script: 'கிழக்கு', roman: 'kizhakku', accepted: ['kizhakku', 'kilakku', 'kizhaku'], gloss: 'east' },
  { script: 'மேற்கு', roman: 'merku', accepted: ['merku', 'meerku', 'merkku'], gloss: 'west' },
  { script: 'புதிய', roman: 'puthiya', accepted: ['puthiya', 'putiya', 'pudhiya'], gloss: 'new' },
  { script: 'பழைய', roman: 'pazhaiya', accepted: ['pazhaiya', 'palaiya', 'pazhaya'], gloss: 'old' },
  { script: 'பெரிய', roman: 'periya', accepted: ['periya'], gloss: 'big' },
  { script: 'சிறிய', roman: 'siriya', accepted: ['siriya', 'chiriya'], gloss: 'small' },
  { script: 'சிவப்பு', roman: 'sivappu', accepted: ['sivappu', 'chivappu', 'sivapu'], gloss: 'red' },
  { script: 'பச்சை', roman: 'pachai', accepted: ['pachai', 'pachchai'], gloss: 'green' },
  { script: 'வெள்ளை', roman: 'vellai', accepted: ['vellai', 'velai'], gloss: 'white' },
  { script: 'கருப்பு', roman: 'karuppu', accepted: ['karuppu', 'karupu'], gloss: 'black' },
];

const TAM_PSEUDO_CONSONANTS: readonly PhonemeUnit[] = [
  { glyph: 'க', variants: ['k', 'g'] },
  { glyph: 'ச', variants: ['s', 'ch'] },
  { glyph: 'ட', variants: ['t', 'd'] },
  { glyph: 'த', variants: ['th', 't', 'd'] },
  { glyph: 'ந', variants: ['n'] },
  { glyph: 'ப', variants: ['p', 'b'] },
  { glyph: 'ம', variants: ['m'] },
  { glyph: 'ய', variants: ['y'] },
  { glyph: 'ர', variants: ['r'] },
  { glyph: 'ல', variants: ['l'] },
  { glyph: 'வ', variants: ['v', 'w'] },
  { glyph: 'ழ', variants: ['zh', 'l'] },
  { glyph: 'ள', variants: ['l'] },
  { glyph: 'ன', variants: ['n'] },
];

const TAM_PSEUDO_VOWELS: readonly PhonemeUnit[] = [
  { glyph: '', variants: ['a'] },
  { glyph: 'ா', variants: ['a', 'aa'] },
  { glyph: 'ி', variants: ['i'] },
  { glyph: 'ீ', variants: ['i', 'ii', 'ee'] },
  { glyph: 'ு', variants: ['u'] },
  { glyph: 'ெ', variants: ['e'] },
  { glyph: 'ே', variants: ['e', 'ee'] },
  { glyph: 'ை', variants: ['ai'] },
  { glyph: 'ொ', variants: ['o'] },
  { glyph: 'ோ', variants: ['o', 'oo'] },
];

function generateTamilPseudoWord(syllableCount?: number): ScriptWordItem {
  const count = resolveSyllableCount(syllableCount, 2, 4);
  let script = '';
  const variantParts: (readonly string[])[] = [];
  let prevC = '';

  for (let i = 0; i < count; i++) {
    let c = pickRandom(TAM_PSEUDO_CONSONANTS);
    if (c.glyph === prevC) c = pickRandom(TAM_PSEUDO_CONSONANTS);
    prevC = c.glyph;

    const v = pickRandom(TAM_PSEUDO_VOWELS);
    script += c.glyph + v.glyph;
    variantParts.push(c.variants, v.variants);
  }

  const accepted = combineVariants(variantParts);
  return { script, roman: accepted[0], accepted };
}

/* -------------------------------------------------------------------------- */
/* 7. SINHALA (Sri Lanka)                                                     */
/* -------------------------------------------------------------------------- */

const SINHALA_CHARS: ScriptCharItem[] = [
  // Independent Vowels
  { id: 'sin-a', glyph: 'අ', roman: 'a', accepted: ['a'], group: 'vowel', tip: 'Independent short A (curly pretzel shape).' },
  { id: 'sin-aa', glyph: 'ආ', roman: 'aa', accepted: ['aa', 'a'], group: 'vowel', tip: 'Independent long AA (අ + aela-pilla).' },
  { id: 'sin-ae', glyph: 'ඇ', roman: 'ae', accepted: ['ae', 'a', 'e'], group: 'vowel', tip: 'Independent AE (as in cat).' },
  { id: 'sin-i', glyph: 'ඉ', roman: 'i', accepted: ['i'], group: 'vowel', tip: 'Independent short I.' },
  { id: 'sin-ii', glyph: 'ඊ', roman: 'ii', accepted: ['ii', 'i', 'ee'], group: 'vowel', tip: 'Independent long EE.' },
  { id: 'sin-u', glyph: 'උ', roman: 'u', accepted: ['u'], group: 'vowel', tip: 'Independent short U.' },
  { id: 'sin-e', glyph: 'එ', roman: 'e', accepted: ['e'], group: 'vowel', tip: 'Independent E.' },
  { id: 'sin-o', glyph: 'ඔ', roman: 'o', accepted: ['o'], group: 'vowel', tip: 'Independent O.' },

  // Vowel Signs (Pilla)
  { id: 'sin-p-aa', glyph: '◌ා', roman: 'aa', accepted: ['aa', 'a'], group: 'digraph', tip: 'Aela-pilla: long AA sign after consonant.' },
  { id: 'sin-p-ae', glyph: '◌ැ', roman: 'ae', accepted: ['ae', 'a', 'e'], group: 'digraph', tip: 'Aeda-pilla: AE sound (as in cat) after consonant.' },
  { id: 'sin-p-i', glyph: '◌ි', roman: 'i', accepted: ['i'], group: 'digraph', tip: 'Ispilla: short I arch above consonant.' },
  { id: 'sin-p-ii', glyph: '◌ී', roman: 'ii', accepted: ['ii', 'i', 'ee'], group: 'digraph', tip: 'Diga ispilla: long EE arch with inner dot/loop.' },
  { id: 'sin-p-u', glyph: '◌ු', roman: 'u', accepted: ['u'], group: 'digraph', tip: 'Papilla: short U hook below consonant.' },
  { id: 'sin-p-uu', glyph: '◌ූ', roman: 'uu', accepted: ['uu', 'u', 'oo'], group: 'digraph', tip: 'Diga papilla: long OO curl below consonant.' },
  { id: 'sin-p-e', glyph: '◌ෙ', roman: 'e', accepted: ['e'], group: 'digraph', tip: 'Kombuwa: spiral written BEFORE the consonant for E.' },
  { id: 'sin-p-ee', glyph: '◌ේ', roman: 'ee', accepted: ['ee', 'e'], group: 'digraph', tip: 'Long E (kombuwa before + al-lakuna flag on consonant).' },
  { id: 'sin-p-o', glyph: '◌ො', roman: 'o', accepted: ['o'], group: 'digraph', tip: 'O surrounds consonant (kombuwa ෙ + aela-pilla ා).' },

  // Core Sinhala Consonants
  { id: 'sin-k', glyph: 'ක', roman: 'k', accepted: ['k', 'ka'], group: 'consonant', tip: 'Round double-loop K (looks like a stylized pretzel).' },
  { id: 'sin-g', glyph: 'ග', roman: 'g', accepted: ['g', 'ga'], group: 'consonant', tip: 'Arch-shaped G.' },
  { id: 'sin-ch', glyph: 'ච', roman: 'ch', accepted: ['ch', 'c', 'cha'], group: 'consonant', tip: 'CH sound (as in chair).' },
  { id: 'sin-j', glyph: 'ජ', roman: 'j', accepted: ['j', 'ja'], group: 'consonant', tip: 'J sound (as in jam).' },
  { id: 'sin-tt', glyph: 'ට', roman: 't', accepted: ['t', 'ta'], group: 'consonant', tip: 'Retroflex T (open curled top).' },
  { id: 'sin-dd', glyph: 'ඩ', roman: 'd', accepted: ['d', 'da'], group: 'consonant', tip: 'Retroflex D.' },
  { id: 'sin-th', glyph: 'ත', roman: 'th', accepted: ['th', 't', 'tha', 'ta'], group: 'consonant', tip: 'Dental TH/T (very common on Sri Lankan signs).' },
  { id: 'sin-d', glyph: 'ද', roman: 'd', accepted: ['d', 'da'], group: 'consonant', tip: 'Dental D (looks like an upside-down heart).' },
  { id: 'sin-n', glyph: 'න', roman: 'n', accepted: ['n', 'na'], group: 'consonant', tip: 'Dental N (like ත with a lower curve).' },
  { id: 'sin-p', glyph: 'ප', roman: 'p', accepted: ['p', 'pa'], group: 'consonant', tip: 'Rounded U-shape: P.' },
  { id: 'sin-b', glyph: 'බ', roman: 'b', accepted: ['b', 'ba'], group: 'consonant', tip: 'Double-bump B.' },
  { id: 'sin-m', glyph: 'ම', roman: 'm', accepted: ['m', 'ma'], group: 'consonant', tip: 'Looped M (very frequent in Sinhala).' },
  { id: 'sin-y', glyph: 'ය', roman: 'y', accepted: ['y', 'ya'], group: 'consonant', tip: 'Rounded W-shape: Y.' },
  { id: 'sin-r', glyph: 'ර', roman: 'r', accepted: ['r', 'ra'], group: 'consonant', tip: 'Small open circle: R.' },
  { id: 'sin-l', glyph: 'ල', roman: 'l', accepted: ['l', 'la'], group: 'consonant', tip: 'Curled L.' },
  { id: 'sin-v', glyph: 'ව', roman: 'v', accepted: ['v', 'w', 'va', 'wa'], group: 'consonant', tip: 'V/W sound (looks like a rounded 9).' },
  { id: 'sin-s', glyph: 'ස', roman: 's', accepted: ['s', 'sa'], group: 'consonant', tip: 'S sound.' },
  { id: 'sin-h', glyph: 'හ', roman: 'h', accepted: ['h', 'ha'], group: 'consonant', tip: 'H sound (double loop).' },
];

const SINHALA_REAL_WORDS: ScriptWordItem[] = [
  { script: 'පාර', roman: 'para', accepted: ['para', 'paara'], gloss: 'road / street' },
  { script: 'වෙළඳපොළ', roman: 'velandapola', accepted: ['velandapola', 'welandapola', 'veladapola', 'weladapola'], gloss: 'market' },
  { script: 'පාසල', roman: 'pasala', accepted: ['pasala', 'paasala'], gloss: 'school' },
  { script: 'රෝහල', roman: 'rohala', accepted: ['rohala', 'roohala'], gloss: 'hospital' },
  { script: 'දුම්රියපොළ', roman: 'dumriyapola', accepted: ['dumriyapola'], gloss: 'train station' },
  { script: 'පාලම', roman: 'palama', accepted: ['palama', 'paalama'], gloss: 'bridge' },
  { script: 'ගඟ', roman: 'ganga', accepted: ['ganga'], gloss: 'river' },
  { script: 'කන්ද', roman: 'kanda', accepted: ['kanda'], gloss: 'mountain / hill' },
  { script: 'වනාන්තරය', roman: 'vanantharaya', accepted: ['vanantharaya', 'wanantharaya', 'vanantaraya', 'wanantaraya'], gloss: 'forest' },
  { script: 'පන්සල', roman: 'pansala', accepted: ['pansala'], gloss: 'temple' },
  { script: 'ගෙදර', roman: 'gedara', accepted: ['gedara'], gloss: 'home / house' },
  { script: 'නගරය', roman: 'nagaraya', accepted: ['nagaraya'], gloss: 'city / town' },
  { script: 'ගම', roman: 'gama', accepted: ['gama'], gloss: 'village' },
  { script: 'කඩේ', roman: 'kade', accepted: ['kade', 'kadee'], gloss: 'shop' },
  { script: 'වතුර', roman: 'vathura', accepted: ['vathura', 'wathura', 'vatura', 'watura'], gloss: 'water' },
  { script: 'තේ', roman: 'the', accepted: ['the', 'thee', 'te', 'tee'], gloss: 'tea' },
  { script: 'බත්', roman: 'bath', accepted: ['bath', 'bat'], gloss: 'rice' },
  { script: 'පළතුරු', roman: 'palathuru', accepted: ['palathuru', 'palaturu'], gloss: 'fruit' },
  { script: 'මල', roman: 'mala', accepted: ['mala'], gloss: 'flower' },
  { script: 'උතුර', roman: 'uthura', accepted: ['uthura', 'utura'], gloss: 'north' },
  { script: 'දකුණ', roman: 'dakuna', accepted: ['dakuna'], gloss: 'south' },
  { script: 'නැගෙනහිර', roman: 'naegenahira', accepted: ['naegenahira', 'nagenahira', 'negenahira'], gloss: 'east' },
  { script: 'බටහිර', roman: 'batahira', accepted: ['batahira'], gloss: 'west' },
  { script: 'අලුත්', roman: 'aluth', accepted: ['aluth', 'alut'], gloss: 'new' },
  { script: 'පරණ', roman: 'parana', accepted: ['parana'], gloss: 'old' },
  { script: 'ලොකු', roman: 'loku', accepted: ['loku'], gloss: 'big' },
  { script: 'පොඩි', roman: 'podi', accepted: ['podi'], gloss: 'small' },
  { script: 'රතු', roman: 'rathu', accepted: ['rathu', 'ratu'], gloss: 'red' },
  { script: 'කොළ', roman: 'kola', accepted: ['kola'], gloss: 'green' },
  { script: 'සුදු', roman: 'sudu', accepted: ['sudu'], gloss: 'white' },
  { script: 'කළු', roman: 'kalu', accepted: ['kalu'], gloss: 'black' },
  { script: 'හොඳ', roman: 'honda', accepted: ['honda', 'hoda'], gloss: 'good' },
];

const SIN_PSEUDO_CONSONANTS: readonly PhonemeUnit[] = [
  { glyph: 'ක', variants: ['k'] },
  { glyph: 'ග', variants: ['g'] },
  { glyph: 'ච', variants: ['ch'] },
  { glyph: 'ජ', variants: ['j'] },
  { glyph: 'ට', variants: ['t'] },
  { glyph: 'ඩ', variants: ['d'] },
  { glyph: 'ත', variants: ['th', 't'] },
  { glyph: 'ද', variants: ['d'] },
  { glyph: 'න', variants: ['n'] },
  { glyph: 'ප', variants: ['p'] },
  { glyph: 'බ', variants: ['b'] },
  { glyph: 'ම', variants: ['m'] },
  { glyph: 'ය', variants: ['y'] },
  { glyph: 'ර', variants: ['r'] },
  { glyph: 'ල', variants: ['l'] },
  { glyph: 'ව', variants: ['v', 'w'] },
  { glyph: 'ස', variants: ['s'] },
  { glyph: 'හ', variants: ['h'] },
];

const SIN_PSEUDO_VOWELS: readonly PhonemeUnit[] = [
  { glyph: '', variants: ['a'] },
  { glyph: 'ා', variants: ['a', 'aa'] },
  { glyph: 'ැ', variants: ['ae', 'a', 'e'] },
  { glyph: 'ි', variants: ['i'] },
  { glyph: 'ී', variants: ['i', 'ii', 'ee'] },
  { glyph: 'ු', variants: ['u'] },
  { glyph: 'ෙ', variants: ['e'] },
  { glyph: 'ේ', variants: ['e', 'ee'] },
  { glyph: 'ො', variants: ['o'] },
];

function generateSinhalaPseudoWord(syllableCount?: number): ScriptWordItem {
  const count = resolveSyllableCount(syllableCount, 2, 4);
  let script = '';
  const variantParts: (readonly string[])[] = [];
  let prevC = '';

  for (let i = 0; i < count; i++) {
    let c = pickRandom(SIN_PSEUDO_CONSONANTS);
    if (c.glyph === prevC) c = pickRandom(SIN_PSEUDO_CONSONANTS);
    prevC = c.glyph;

    const v = pickRandom(SIN_PSEUDO_VOWELS);
    script += c.glyph + v.glyph;
    variantParts.push(c.variants, v.variants);
  }

  const accepted = combineVariants(variantParts);
  return { script, roman: accepted[0], accepted };
}

/* -------------------------------------------------------------------------- */
/* Exported Registry                                                          */
/* -------------------------------------------------------------------------- */

export const SCRIPT_DATASETS: Record<string, ScriptDataset> = {
  cyrillic: {
    id: 'cyrillic',
    title: 'Cyrillic: Standard & Regional Variants',
    shortName: 'Cyrillic',
    scriptFamily: 'Alphabetic (Slavic & Central Asian)',
    description:
      'Master all 33 Russian Cyrillic letters, false-friend lookalikes, and key Street View regional letters from Ukraine, Serbia, North Macedonia, Kazakhstan & Mongolia.',
    chars: CYRILLIC_CHARS,
    realWords: CYRILLIC_REAL_WORDS,
    generatePseudoWord: generateCyrillicPseudoWord,
  },
  greek: {
    id: 'greek',
    title: 'Greek Alphabet & Digraphs',
    shortName: 'Greek',
    scriptFamily: 'Alphabetic (Hellenic)',
    description:
      'Learn all 24 Modern Greek letters, false friends (Β→v, Η→i, Ρ→r), and essential vowel/consonant digraphs like ΜΠ, ΝΤ, ΓΚ, and ΟΥ.',
    chars: GREEK_CHARS,
    realWords: GREEK_REAL_WORDS,
    generatePseudoWord: generateGreekPseudoWord,
  },
  thai: {
    id: 'thai',
    title: 'Thai Script: Consonants, Vowels & Syllables',
    shortName: 'Thai',
    scriptFamily: 'Abugida (Southeast Asian)',
    description:
      'Build fluency with core Thai consonants and vowel signs — including leading vowels (เ แ โ ไ ใ) written before the consonant.',
    chars: THAI_CHARS,
    realWords: THAI_REAL_WORDS,
    generatePseudoWord: generateThaiPseudoWord,
  },
  devanagari: {
    id: 'devanagari',
    title: 'Devanagari: Hindi / Marathi / Nepali',
    shortName: 'Devanagari',
    scriptFamily: 'Abugida (Indic / Brahmic)',
    description:
      'Read the hanging-bar script of northern India and Nepal: independent vowels, matra vowel signs, and core consonants.',
    chars: DEVANAGARI_CHARS,
    realWords: DEVANAGARI_REAL_WORDS,
    generatePseudoWord: generateDevanagariPseudoWord,
  },
  bengali: {
    id: 'bengali',
    title: 'Bengali Script: Bangladesh & West Bengal',
    shortName: 'Bengali',
    scriptFamily: 'Abugida (Eastern Indic)',
    description:
      'Practice the angular top-bar script of Bangladesh and West Bengal, including vowels, kar signs, and core consonants.',
    chars: BENGALI_CHARS,
    realWords: BENGALI_REAL_WORDS,
    generatePseudoWord: generateBengaliPseudoWord,
  },
  tamil: {
    id: 'tamil',
    title: 'Tamil Script: Tamil Nadu & Sri Lanka',
    shortName: 'Tamil',
    scriptFamily: 'Abugida (Southern Dravidian)',
    description:
      'Learn the looped, compact script of Tamil Nadu and northern Sri Lanka with all 18 consonants and vowel signs.',
    chars: TAMIL_CHARS,
    realWords: TAMIL_REAL_WORDS,
    generatePseudoWord: generateTamilPseudoWord,
  },
  sinhala: {
    id: 'sinhala',
    title: 'Sinhala Script: Sri Lanka',
    shortName: 'Sinhala',
    scriptFamily: 'Abugida (Insular Indic)',
    description:
      'Master the rounded, curvy Sinhala script of Sri Lanka: core consonants, independent vowels, and pilla vowel marks.',
    chars: SINHALA_CHARS,
    realWords: SINHALA_REAL_WORDS,
    generatePseudoWord: generateSinhalaPseudoWord,
  },
};
