import { useCallback, useEffect, useMemo, useState } from 'react';
import mapDataJson from './data/places.json';
import type { FitRequest, MapData, SearchFilter } from './types';
import {
  boundsForPlaces,
  buildSearchIndex,
  filterLabel,
  placeMatchesFilter,
  suggestionToFilter,
  textFilter,
  type SearchSuggestion,
} from './lib/search';
import Sidebar from './components/Sidebar';
import MapView, { CONTINENTAL_BOUNDS } from './components/MapView';

const data = mapDataJson as unknown as MapData;
const ALL_CATEGORY_IDS = data.categories.map((category) => category.id);

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const SearchGlyph = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="11" cy="11" r="6.6" />
    <path d="m16 16 4.2 4.2" />
  </svg>
);

const CloseGlyph = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="m6 6 12 12M18 6 6 18" />
  </svg>
);

const MenuGlyph = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 7h16M4 12h16M4 17h10" />
  </svg>
);

const TentGlyph = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <path d="M24 7 6 39h11l7-13 7 13h11L24 7Z" />
    <path d="m24 26-5 9.5h10L24 26Z" />
  </svg>
);

export default function App() {
  const [activeCategories, setActiveCategories] = useState<Set<string>>(
    () => new Set(ALL_CATEGORY_IDS),
  );
  const [filter, setFilter] = useState<SearchFilter>({ type: 'all' });
  const [query, setQuery] = useState('');
  const [fitRequest, setFitRequest] = useState<FitRequest>({ bounds: null, nonce: 0 });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const searchIndex = useMemo(() => buildSearchIndex(data.places), []);

  const activePlaces = useMemo(
    () => data.places.filter((place) => activeCategories.has(place.category)),
    [activeCategories],
  );

  const searchMatchCount = useMemo(() => {
    if (filter.type === 'all') return data.places.length;
    return data.places.reduce(
      (count, place) => count + (placeMatchesFilter(place, filter) ? 1 : 0),
      0,
    );
  }, [filter]);

  const requestFit = useCallback((bounds: [[number, number], [number, number]] | null) => {
    if (!bounds) return;
    setFitRequest((previous) => ({ bounds, nonce: previous.nonce + 1 }));
  }, []);

  const fitToSearch = useCallback(
    (nextFilter: SearchFilter) => {
      const matching = data.places.filter((place) => placeMatchesFilter(place, nextFilter));
      requestFit(boundsForPlaces(matching));
    },
    [requestFit],
  );

  const closeSidebarOnMobile = useCallback(() => {
    if (window.innerWidth <= 900) setSidebarOpen(false);
  }, []);

  const handleToggleCategory = useCallback((categoryId: string) => {
    setActiveCategories((previous) => {
      const next = new Set(previous);
      if (next.has(categoryId)) next.delete(categoryId);
      else next.add(categoryId);
      return next;
    });
  }, []);

  const handleToggleAll = useCallback(() => {
    setActiveCategories((previous) =>
      previous.size === ALL_CATEGORY_IDS.length ? new Set() : new Set(ALL_CATEGORY_IDS),
    );
  }, []);

  const handleQueryChange = useCallback((value: string) => {
    setQuery(value);
    setFilter((previous) => (previous.type === 'all' ? previous : { type: 'all' }));
  }, []);

  const clearSearch = useCallback(() => {
    setQuery('');
    setFilter({ type: 'all' });
    requestFit(CONTINENTAL_BOUNDS);
  }, [requestFit]);

  const handleSelectSuggestion = useCallback(
    (suggestion: SearchSuggestion) => {
      const nextFilter = suggestionToFilter(suggestion);
      setFilter(nextFilter);
      setQuery(suggestion.label);
      fitToSearch(nextFilter);
      closeSidebarOnMobile();
    },
    [closeSidebarOnMobile, fitToSearch],
  );

  const handleSubmitText = useCallback(
    (value: string) => {
      const nextFilter = textFilter(value);
      setFilter(nextFilter);
      setQuery(value);
      fitToSearch(nextFilter);
      closeSidebarOnMobile();
    },
    [closeSidebarOnMobile, fitToSearch],
  );

  const handleResetView = useCallback(() => {
    setQuery('');
    setFilter({ type: 'all' });
    requestFit(CONTINENTAL_BOUNDS);
  }, [requestFit]);

  const resetEverything = useCallback(() => {
    setActiveCategories(new Set(ALL_CATEGORY_IDS));
    setQuery('');
    setFilter({ type: 'all' });
    requestFit(CONTINENTAL_BOUNDS);
  }, [requestFit]);

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const handleInstall = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') setInstallPrompt(null);
  }, [installPrompt]);

  const activeFilterLabel = filterLabel(filter);
  const emptyMessage =
    'Every category is switched off. Turn a category back on to see its places.';

  return (
    <div className="app-shell">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        categories={data.categories}
        activeCategories={activeCategories}
        onToggleCategory={handleToggleCategory}
        onToggleAll={handleToggleAll}
        query={query}
        onQueryChange={handleQueryChange}
        searchIndex={searchIndex}
        filter={filter}
        searchMatchCount={searchMatchCount}
        onSelectSuggestion={handleSelectSuggestion}
        onSubmitText={handleSubmitText}
        onClearSearch={clearSearch}
        totalPlaces={data.meta.totalPlaces}
        canInstall={Boolean(installPrompt)}
        onInstall={handleInstall}
      />

      {sidebarOpen ? (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close search and categories"
          onClick={() => setSidebarOpen(false)}
        />
      ) : null}

      <main className="map-stage">
        <MapView
          places={activePlaces}
          categories={data.categories}
          fitRequest={fitRequest}
          hasActiveFilter={filter.type !== 'all'}
          onResetView={handleResetView}
        />

        <header className="mobile-topbar">
          <img src="/icons/icon-192.png" alt="" width="38" height="38" />
          <div className="mobile-topbar__title">
            <span>Camping</span>
            <em>Across America</em>
          </div>
          <button
            type="button"
            className="mobile-menu-button"
            aria-label="Open search and categories"
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen(true)}
          >
            <MenuGlyph />
          </button>
        </header>

        {activeFilterLabel ? (
          <div className="map-filter-chip" role="status">
            <span className="map-filter-chip__icon">
              <SearchGlyph />
            </span>
            <span className="map-filter-chip__copy">
              <strong>{activeFilterLabel}</strong>
              <span>
                {activePlaces.length.toLocaleString()} {activePlaces.length === 1 ? 'place' : 'places'} on map
              </span>
            </span>
            <button type="button" onClick={clearSearch} aria-label="Clear search">
              <CloseGlyph />
            </button>
          </div>
        ) : null}

        {activePlaces.length === 0 ? (
          <div className="empty-state" role="status">
            <div className="empty-state__icon">
              <TentGlyph />
            </div>
            <p className="empty-state__eyebrow">Trail closed</p>
            <h2>No places to show</h2>
            <p>{emptyMessage}</p>
            <button type="button" onClick={resetEverything}>
              Reset filters
            </button>
          </div>
        ) : null}
      </main>
    </div>
  );
}
