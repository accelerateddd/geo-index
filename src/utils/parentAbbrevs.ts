const STORAGE_KEY = 'geo_index_parent_abbrevs_v1';

const KNOWN_STANDARD_ABBREVS: Record<string, string> = {
  // US States & DC
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA',
  colorado: 'CO', connecticut: 'CT', delaware: 'DE', florida: 'FL', georgia: 'GA',
  hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA',
  kansas: 'KS', kentucky: 'KY', louisiana: 'LA', maine: 'ME', maryland: 'MD',
  massachusetts: 'MA', michigan: 'MI', minnesota: 'MN', mississippi: 'MS', missouri: 'MO',
  montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ',
  'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH',
  oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC',
  'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT',
  virginia: 'VA', washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY',
  'district of columbia': 'DC',
  // Australian States & Territories
  'new south wales': 'NSW', victoria: 'VIC', queensland: 'QLD', 'western australia': 'WA',
  'south australia': 'SA', tasmania: 'TAS', 'australian capital territory': 'ACT', 'northern territory': 'NT',
  // Canadian Provinces & Territories
  alberta: 'AB', 'british columbia': 'BC', manitoba: 'MB', 'new brunswick': 'NB',
  'newfoundland and labrador': 'NL', 'nova scotia': 'NS', ontario: 'ON', 'prince edward island': 'PE',
  quebec: 'QC', saskatchewan: 'SK', 'northwest territories': 'NT', nunavut: 'NU', yukon: 'YT',
  // Brazilian States
  acre: 'AC', alagoas: 'AL', amapa: 'AP', amazonas: 'AM', bahia: 'BA', ceara: 'CE',
  'distrito federal': 'DF', 'espirito santo': 'ES', goias: 'GO', maranhao: 'MA',
  'mato grosso': 'MT', 'mato grosso do sul': 'MS', 'minas gerais': 'MG', para: 'PA',
  paraiba: 'PB', parana: 'PR', pernambuco: 'PE', piaui: 'PI', 'rio de janeiro': 'RJ',
  'rio grande do norte': 'RN', 'rio grande do sul': 'RS', rondonia: 'RO', roraima: 'RR',
  'santa catarina': 'SC', 'sao paulo': 'SP', sergipe: 'SE', tocantins: 'TO',
};

function normKey(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function loadCustomParentAbbrevs(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveCustomParentAbbrevs(map: Record<string, string>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

/**
 * Generates clean, collision-free 2-letter (or 3-letter fallback) abbreviations for a set of parent regions,
 * preferring known standard postal/ISO codes and user custom overrides.
 */
export function buildParentAbbrevMap(
  parentRegions: string[],
  customOverrides: Record<string, string> = {}
): Record<string, string> {
  const unique = Array.from(new Set(parentRegions.filter(Boolean))).sort();
  const result: Record<string, string> = {};
  const used = new Set<string>();

  // Pass 1: apply custom overrides first
  for (const reg of unique) {
    const custom = customOverrides[reg]?.trim();
    if (custom) {
      result[reg] = custom;
      used.add(custom.toUpperCase());
    }
  }

  // Pass 2: apply known standard codes
  for (const reg of unique) {
    if (result[reg]) continue;
    const known = KNOWN_STANDARD_ABBREVS[normKey(reg)];
    if (known && !used.has(known.toUpperCase())) {
      result[reg] = known;
      used.add(known.toUpperCase());
    }
  }

  // Pass 3: smart auto-generation for remaining regions
  for (const reg of unique) {
    if (result[reg]) continue;
    const cleaned = normKey(reg);
    const words = cleaned
      .split(' ')
      .filter((w) => w && !['of', 'de', 'del', 'la', 'las', 'los', 'y', 'e', 'region', 'province', 'state'].includes(w));
    const lettersOnly = (words.length > 0 ? words.join('') : cleaned.replace(/\s+/g, '')).toUpperCase();

    const candidates: string[] = [];
    if (words.length >= 2) {
      candidates.push((words[0][0] + words[1][0]).toUpperCase());
      if (words.length >= 3) {
        candidates.push((words[0][0] + words[1][0] + words[2][0]).toUpperCase());
      }
      candidates.push((words[0][0] + words[words.length - 1][0]).toUpperCase());
    }
    if (lettersOnly.length >= 2) {
      candidates.push(lettersOnly.slice(0, 2));
      for (let i = 2; i < Math.min(lettersOnly.length, 8); i++) {
        candidates.push(lettersOnly[0] + lettersOnly[i]);
      }
      if (lettersOnly.length >= 3) {
        candidates.push(lettersOnly.slice(0, 3));
      }
    }

    let picked = candidates.find((c) => c.length >= 2 && !used.has(c));
    if (!picked) {
      picked = (lettersOnly.slice(0, 2) || reg.slice(0, 2).toUpperCase());
      let n = 2;
      while (used.has(picked)) {
        picked = `${lettersOnly[0] || 'R'}${n++}`;
      }
    }
    result[reg] = picked;
    used.add(picked.toUpperCase());
  }

  return result;
}
