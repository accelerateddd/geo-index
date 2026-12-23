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

/**
 * Computes character-level Levenshtein alignment between the user's typed text and the expected answer.
 * Marks substituted or extra (inserted) characters in `typed` as `isWrong: true` so they can be bolded.
 * Returns null if the typed string is completely different from the expected answer (edit distance > 45%).
 */
export function computeTypoDiffSegments(
  typed: string,
  expected: string
): TypoDiffSegment[] | null {
  const a = typed.trim();
  const b = expected.trim();
  if (!a || !b) return null;

  const al = a.toLowerCase();
  const bl = b.toLowerCase();
  const m = al.length;
  const n = bl.length;

  // Avoid noisy bolding on very short or totally unrelated guesses
  if (n < 3) return null;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = al[i - 1] === bl[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1, // deletion from typed (extra char in typed)
        dp[i][j - 1] + 1, // insertion into typed (missing char in typed)
        dp[i - 1][j - 1] + cost // match or substitution
      );
      // Damerau transposition (swapped adjacent chars)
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

  const dist = dp[m][n];
  if (dist === 0 || dist > Math.max(2, Math.floor(n * 0.45))) {
    return null;
  }

  // Backtrack to tag each character of `a` as wrong or matching
  const wrongFlags = new Array<boolean>(m).fill(false);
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
      wrongFlags[i - 1] = true;
      wrongFlags[i - 2] = true;
      i -= 2;
      j -= 2;
    } else if (i > 0 && j > 0 && al[i - 1] === bl[j - 1] && dp[i][j] === dp[i - 1][j - 1]) {
      wrongFlags[i - 1] = false;
      i--;
      j--;
    } else if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + 1) {
      wrongFlags[i - 1] = true;
      i--;
      j--;
    } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      wrongFlags[i - 1] = true;
      i--;
    } else {
      j--;
    }
  }

  // Group consecutive characters with the same flag
  const segments: TypoDiffSegment[] = [];
  let curText = '';
  let curWrong = wrongFlags[0] ?? false;
  for (let k = 0; k < m; k++) {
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
