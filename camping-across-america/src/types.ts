export interface Category {
  id: string;
  name: string;
  color: string;
  description: string;
  sourceLayers: string[];
  count: number;
}

export interface Place {
  id: string;
  category: string;
  name: string;
  address: string;
  city: string;
  state: string;
  stateCode: string;
  zip: string;
  phone: string;
  lat: number;
  lng: number;
  stateSearch?: string;
  details?: [string, string][];
}

export interface MapData {
  meta: {
    appName: string;
    sourceMap: string;
    sourceUrl: string;
    totalPlaces: number;
    categoryCount: number;
    totalSourceRows: number;
    nonPlaceHeaderRows: number;
  };
  categories: Category[];
  places: Place[];
}

export type SearchFilter =
  | { type: 'all' }
  | {
      type: 'city';
      key: string;
      city: string;
      stateCode: string;
      label: string;
    }
  | { type: 'state'; key: string; label: string }
  | { type: 'text'; query: string; tokens: string[]; label: string };

export interface FitRequest {
  bounds: [[number, number], [number, number]] | null;
  nonce: number;
}
