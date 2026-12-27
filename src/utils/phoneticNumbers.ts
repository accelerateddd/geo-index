export interface PhoneticNumberConfig {
  mode: 'off' | 'consonant-first' | 'vowel-first';
  vowels: Record<string, string>;
  consonants: Record<string, string>;
}

export const DEFAULT_PHONETIC_VOWELS: Record<string, string> = {
  '0': 'aa',
  '1': 'a',
  '2': 'ee',
  '3': 'e',
  '4': 'ii',
  '5': 'i',
  '6': 'oo',
  '7': 'o',
  '8': 'uu',
  '9': 'u',
};

export const DEFAULT_PHONETIC_CONSONANTS: Record<string, string> = {
  '0': 'm',
  '1': 't',
  '2': 'p',
  '3': 's',
  '4': 'd',
  '5': 'f',
  '6': 'g',
  '7': 'k',
  '8': 'l',
  '9': 'n',
};

const STORAGE_KEY = 'geo_index_phonetic_number_config_v1';

export function loadPhoneticNumberConfig(): PhoneticNumberConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const mergedConsonants: Record<string, string> = {
        ...DEFAULT_PHONETIC_CONSONANTS,
        ...(parsed.consonants || {}),
      };
      // Migrate untouched legacy default (0 -> r) to the new default (0 -> m)
      const isLegacyDefault =
        mergedConsonants['0'] === 'r' &&
        mergedConsonants['1'] === 't' &&
        mergedConsonants['2'] === 'p' &&
        mergedConsonants['3'] === 's' &&
        mergedConsonants['4'] === 'd' &&
        mergedConsonants['5'] === 'f' &&
        mergedConsonants['6'] === 'g' &&
        mergedConsonants['7'] === 'k' &&
        mergedConsonants['8'] === 'l' &&
        mergedConsonants['9'] === 'n';
      if (isLegacyDefault) {
        mergedConsonants['0'] = 'm';
      }
      return {
        mode:
          parsed.mode === 'consonant-first' || parsed.mode === 'vowel-first'
            ? parsed.mode
            : 'off',
        vowels: { ...DEFAULT_PHONETIC_VOWELS, ...(parsed.vowels || {}) },
        consonants: mergedConsonants,
      };
    }
  } catch {
    // ignore
  }
  return {
    mode: 'off',
    vowels: { ...DEFAULT_PHONETIC_VOWELS },
    consonants: { ...DEFAULT_PHONETIC_CONSONANTS },
  };
}

export function savePhoneticNumberConfig(cfg: PhoneticNumberConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

/** Converts a digit sequence (e.g. "314") to a phonetic word alternating C-V-C... or V-C-V... */
export function convertDigitRunToPhonetic(
  digits: string,
  cfg: PhoneticNumberConfig
): string {
  if (cfg.mode === 'off' || !digits) return digits;
  let useConsonant = cfg.mode === 'consonant-first';
  let out = '';
  for (let i = 0; i < digits.length; i++) {
    const d = digits[i];
    const mapped = useConsonant ? cfg.consonants[d] : cfg.vowels[d];
    out += mapped !== undefined ? mapped : d;
    useConsonant = !useConsonant;
  }
  return out;
}

/** Replaces any digit sequences inside a label with their phonetic equivalents when mode !== 'off' */
export function applyPhoneticNumberMapping(
  text: string,
  cfg: PhoneticNumberConfig
): string {
  if (cfg.mode === 'off' || !text || !/\d/.test(text)) return text;
  return text.replace(/\d+/g, (run) => convertDigitRunToPhonetic(run, cfg));
}

export interface TypoDiffSegment {
  text: string;
  isWrong: boolean;
}

function normalizeForTypoCompare(str: string, altNordic: boolean = false): string {
  return str
    .toLowerCase()
    .replace(/æ/g, 'ae')
    .replace(/œ/g, 'oe')
    .replace(/ø/g, altNordic ? 'oe' : 'o')
    .replace(/å/g, altNordic ? 'aa' : 'a')
    .replace(/ß/g, 'ss')
    .replace(/ð/g, 'd')
    .replace(/þ/g, 'th')
    .replace(/ł/g, 'l')
    .replace(/đ/g, 'd')
    .replace(/['’`´ʻʼ\-]/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes each character of `typed` into its acceptable Latin ASCII equivalent while tracking
 * which original index in `typed` produced each normalized character, so acceptable substitutes
 * (e.g. `ae` for `æ`, `o`/`oe` for `ø`, `a` for `á`/`å`) are NEVER highlighted as typos!
 */
function buildTypedNormMap(typed: string): { norm: string; origIndices: number[] } {
  let norm = '';
  const origIndices: number[] = [];
  for (let idx = 0; idx < typed.length; idx++) {
    const ch = typed[idx];
    const mapped = ch
      .toLowerCase()
      .replace(/æ/g, 'ae')
      .replace(/œ/g, 'oe')
      .replace(/ø/g, 'o')
      .replace(/ß/g, 'ss')
      .replace(/ð/g, 'd')
      .replace(/þ/g, 'th')
      .replace(/ł/g, 'l')
      .replace(/đ/g, 'd')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    for (let k = 0; k < mapped.length; k++) {
      norm += mapped[k];
      origIndices.push(idx);
    }
  }
  return { norm, origIndices };
}

function alignNormStrings(
  al: string,
  bl: string
): { dist: number; wrongNormFlags: boolean[] } {
  const m = al.length;
  const n = bl.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = al[i - 1] === bl[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (
        i > 1 &&
        j > 1 &&
        al[i - 1] === bl[j - 2] &&
        al[i - 2] === bl[j - 1]
      ) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }

  const wrongNormFlags = new Array<boolean>(m).fill(false);
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    if (
      i > 1 &&
      j > 1 &&
      al[i - 1] === bl[j - 2] &&
      al[i - 2] === bl[j - 1] &&
      dp[i][j] === dp[i - 2][j - 2] + 1
    ) {
      wrongNormFlags[i - 1] = true;
      wrongNormFlags[i - 2] = true;
      i -= 2;
      j -= 2;
    } else if (i > 0 && j > 0 && al[i - 1] === bl[j - 1] && dp[i][j] === dp[i - 1][j - 1]) {
      wrongNormFlags[i - 1] = false;
      i--;
      j--;
    } else if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + 1) {
      wrongNormFlags[i - 1] = true;
      i--;
      j--;
    } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      wrongNormFlags[i - 1] = true;
      i--;
    } else {
      j--;
    }
  }
  return { dist: dp[m][n], wrongNormFlags };
}

/**
 * Computes character-level Levenshtein alignment between the user's typed text and the expected answer,
 * ignoring acceptable diacritic/ligature substitutes (e.g. `ae` for `æ`, `o`/`oe` for `ø`, `aa`/`a` for `å`).
 * Marks only genuinely wrong or extra characters in `typed` as `isWrong: true`.
 */
export function computeTypoDiffSegments(
  typed: string,
  expected: string
): TypoDiffSegment[] | null {
  const a = typed.trim();
  const b = expected.trim();
  if (!a || !b) return null;

  const { norm: al, origIndices } = buildTypedNormMap(a);
  const bl1 = normalizeForTypoCompare(b, false);
  const bl2 = normalizeForTypoCompare(b, true);
  if (bl1.length < 3) return null;

  const res1 = alignNormStrings(al, bl1);
  const best =
    bl2 !== bl1
      ? (() => {
          const res2 = alignNormStrings(al, bl2);
          return res2.dist < res1.dist ? { ...res2, targetLen: bl2.length } : { ...res1, targetLen: bl1.length };
        })()
      : { ...res1, targetLen: bl1.length };

  if (best.dist === 0 || best.dist > Math.max(2, Math.floor(best.targetLen * 0.45))) {
    return null;
  }

  const wrongFlags = new Array<boolean>(a.length).fill(false);
  for (let ni = 0; ni < best.wrongNormFlags.length; ni++) {
    if (best.wrongNormFlags[ni]) {
      wrongFlags[origIndices[ni]] = true;
    }
  }

  // Group consecutive characters with the same flag
  const segments: TypoDiffSegment[] = [];
  let curText = '';
  let curWrong = wrongFlags[0] ?? false;
  for (let k = 0; k < a.length; k++) {
    if (wrongFlags[k] !== curWrong && curText) {
      segments.push({ text: curText, isWrong: curWrong });
      curText = '';
    }
    curText += a[k];
    curWrong = wrongFlags[k];
  }
  if (curText) segments.push({ text: curText, isWrong: curWrong });

  return segments.some((s) => s.isWrong) ? segments : null;
}
