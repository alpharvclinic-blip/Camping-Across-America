import type { Place, SearchFilter } from '../types';

const STATE_CODE_BY_NAME: Record<string, string> = {
  alabama: 'AL',
  alaska: 'AK',
  arizona: 'AZ',
  arkansas: 'AR',
  california: 'CA',
  colorado: 'CO',
  connecticut: 'CT',
  delaware: 'DE',
  'district of columbia': 'DC',
  florida: 'FL',
  georgia: 'GA',
  hawaii: 'HI',
  idaho: 'ID',
  illinois: 'IL',
  indiana: 'IN',
  iowa: 'IA',
  kansas: 'KS',
  kentucky: 'KY',
  louisiana: 'LA',
  maine: 'ME',
  maryland: 'MD',
  massachusetts: 'MA',
  michigan: 'MI',
  minnesota: 'MN',
  mississippi: 'MS',
  missouri: 'MO',
  montana: 'MT',
  nebraska: 'NE',
  nevada: 'NV',
  'new hampshire': 'NH',
  'new jersey': 'NJ',
  'new mexico': 'NM',
  'new york': 'NY',
  'north carolina': 'NC',
  'north dakota': 'ND',
  ohio: 'OH',
  oklahoma: 'OK',
  oregon: 'OR',
  pennsylvania: 'PA',
  'rhode island': 'RI',
  'south carolina': 'SC',
  'south dakota': 'SD',
  tennessee: 'TN',
  texas: 'TX',
  utah: 'UT',
  vermont: 'VT',
  virginia: 'VA',
  washington: 'WA',
  'west virginia': 'WV',
  wisconsin: 'WI',
  wyoming: 'WY',
  'american samoa': 'AS',
  guam: 'GU',
  'northern mariana islands': 'MP',
  'puerto rico': 'PR',
  'u.s. virgin islands': 'VI',
  'us virgin islands': 'VI',
  alberta: 'AB',
  'british columbia': 'BC',
  manitoba: 'MB',
  'new brunswick': 'NB',
  'newfoundland and labrador': 'NL',
  'nova scotia': 'NS',
  'northwest territories': 'NT',
  nunavut: 'NU',
  ontario: 'ON',
  'prince edward island': 'PE',
  quebec: 'QC',
  saskatchewan: 'SK',
  'yukon territory': 'YT',
};

export function normalizeText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[.'’‘ʻ`]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function queryTokens(query: string): string[] {
  const normalized = normalizeText(query);
  return normalized ? normalized.split(' ') : [];
}

export function shortState(place: Pick<Place, 'state' | 'stateCode'>): string {
  return place.stateCode || place.state.split(',')[0]?.trim() || '';
}

export function stateKeys(place: Pick<Place, 'state' | 'stateCode'>): string[] {
  const names = place.state
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (names.length <= 1) {
    return [place.stateCode || normalizeText(names[0] || '')].filter(Boolean);
  }
  return Array.from(
    new Set(
      names.map((name) => STATE_CODE_BY_NAME[name.toLowerCase()] || normalizeText(name)),
    ),
  );
}

export function cityKey(place: Pick<Place, 'city' | 'state' | 'stateCode'>): string {
  return `${normalizeText(place.city)}|${shortState(place)}`;
}

export function placeSearchText(place: Place): string {
  return normalizeText(
    `${place.city} ${place.state} ${place.stateCode} ${place.stateSearch ?? ''}`,
  );
}

export interface CitySuggestion {
  kind: 'city';
  key: string;
  label: string;
  city: string;
  stateCode: string;
  stateName: string;
  count: number;
  searchText: string;
  sortText: string;
}

export interface StateSuggestion {
  kind: 'state';
  key: string;
  label: string;
  code: string;
  count: number;
  searchText: string;
}

export type SearchSuggestion = CitySuggestion | StateSuggestion;

export interface SearchIndex {
  cities: CitySuggestion[];
  states: StateSuggestion[];
}

export function buildSearchIndex(places: Place[]): SearchIndex {
  const cityMap = new Map<string, CitySuggestion>();
  const stateMap = new Map<string, StateSuggestion>();

  for (const place of places) {
    const cityNorm = normalizeText(place.city);
    if (cityNorm) {
      const key = cityKey(place);
      const existing = cityMap.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        const stateShort = shortState(place);
        const stateName = place.state.split(',')[0]?.trim() || stateShort;
        const label = `${place.city}, ${stateShort}`;
        cityMap.set(key, {
          kind: 'city',
          key,
          label,
          city: place.city,
          stateCode: place.stateCode,
          stateName,
          count: 1,
          searchText: normalizeText(
            `${place.city} ${place.state} ${place.stateCode} ${place.stateSearch ?? ''}`,
          ),
          sortText: normalizeText(`${place.city} ${stateShort}`),
        });
      }
    }

    const keys = stateKeys(place);
    const stateNames = place.state
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    keys.forEach((key, index) => {
      const existing = stateMap.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        const label = stateNames[index] || key;
        stateMap.set(key, {
          kind: 'state',
          key,
          label,
          code: place.stateCode === key ? place.stateCode : key,
          count: 1,
          searchText: normalizeText(`${label} ${key}`),
        });
      }
    });
  }

  return {
    cities: Array.from(cityMap.values()),
    states: Array.from(stateMap.values()),
  };
}

function scoreText(text: string, normalizedQuery: string, tokens: string[]): number {
  if (!normalizedQuery || tokens.length === 0) return -1;
  for (const token of tokens) {
    if (!text.includes(token)) return -1;
  }
  if (text === normalizedQuery) return 120;
  if (text.startsWith(`${normalizedQuery} `)) return 90;
  if (text.startsWith(normalizedQuery)) return 70;
  if (text.includes(` ${normalizedQuery}`)) return 45;
  return 20;
}

export function getSuggestions(
  index: SearchIndex,
  query: string,
  limit = 7,
): SearchSuggestion[] {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) return [];
  const tokens = normalizedQuery.split(' ');

  const results: { item: SearchSuggestion; score: number }[] = [];

  for (const state of index.states) {
    const score = scoreText(state.searchText, normalizedQuery, tokens);
    if (score >= 0) {
      // Exact state names and postal codes should stay ahead of city matches.
      const exactCode = state.code.toLowerCase() === normalizedQuery;
      const exactName = normalizeText(state.label) === normalizedQuery;
      const startsWithQuery =
        state.searchText === normalizedQuery || state.searchText.startsWith(`${normalizedQuery} `);
      const boost = exactCode || exactName ? 55 : startsWithQuery ? 20 : 0;
      results.push({ item: state, score: score + boost });
    }
  }

  for (const city of index.cities) {
    const score = scoreText(city.searchText, normalizedQuery, tokens);
    if (score >= 0) {
      const startsWithQuery = city.sortText.startsWith(normalizedQuery);
      results.push({
        item: city,
        score: score + (startsWithQuery ? 12 : 0) + Math.min(6, Math.log10(city.count + 1) * 3),
      });
    }
  }

  results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.item.count !== a.item.count) return b.item.count - a.item.count;
    return a.item.label.localeCompare(b.item.label);
  });

  return results.slice(0, limit).map((entry) => entry.item);
}

export function suggestionToFilter(suggestion: SearchSuggestion): SearchFilter {
  if (suggestion.kind === 'state') {
    return {
      type: 'state',
      key: suggestion.key,
      label: suggestion.label,
    };
  }
  return {
    type: 'city',
    key: suggestion.key,
    city: suggestion.city,
    stateCode: suggestion.stateCode,
    label: suggestion.label,
  };
}

export function textFilter(query: string): SearchFilter {
  const normalized = normalizeText(query);
  return {
    type: 'text',
    query,
    tokens: normalized ? normalized.split(' ') : [],
    label: query.trim(),
  };
}

export function placeMatchesFilter(place: Place, filter: SearchFilter): boolean {
  if (filter.type === 'all') return true;
  if (filter.type === 'city') {
    return cityKey(place) === filter.key;
  }
  if (filter.type === 'state') {
    return stateKeys(place).includes(filter.key);
  }
  if (filter.tokens.length === 0) return true;
  const text = placeSearchText(place);
  return filter.tokens.every((token) => text.includes(token));
}

export function filterPlaces(
  places: Place[],
  activeCategories: Set<string>,
  filter: SearchFilter,
): Place[] {
  return places.filter(
    (place) => activeCategories.has(place.category) && placeMatchesFilter(place, filter),
  );
}

export function boundsForPlaces(places: Place[]): [[number, number], [number, number]] | null {
  if (places.length === 0) return null;
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  // Clamp far-flung territories only when computing broad search bounds;
  // exact search results (e.g. Alaska) still get their true bounds.
  for (const place of places) {
    if (place.lng < west) west = place.lng;
    if (place.lng > east) east = place.lng;
    if (place.lat < south) south = place.lat;
    if (place.lat > north) north = place.lat;
  }
  return [
    [west, south],
    [east, north],
  ];
}

export function filterLabel(filter: SearchFilter): string | null {
  if (filter.type === 'all') return null;
  if (filter.type === 'city') return filter.label;
  if (filter.type === 'state') return filter.label;
  return `“${filter.label}”`;
}
