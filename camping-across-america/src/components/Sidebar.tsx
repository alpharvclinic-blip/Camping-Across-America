import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { Category, SearchFilter } from '../types';
import {
  filterLabel,
  getSuggestions,
  type SearchIndex,
  type SearchSuggestion,
} from '../lib/search';
import CategoryPin from './CategoryPin';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  categories: Category[];
  activeCategories: Set<string>;
  onToggleCategory: (categoryId: string) => void;
  onToggleAll: () => void;
  query: string;
  onQueryChange: (value: string) => void;
  searchIndex: SearchIndex;
  filter: SearchFilter;
  searchMatchCount: number;
  onSelectSuggestion: (suggestion: SearchSuggestion) => void;
  onSubmitText: (query: string) => void;
  onClearSearch: () => void;
  totalPlaces: number;
  canInstall: boolean;
  onInstall: () => void;
}

const CityIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 21s6.2-5.1 6.2-10.2a6.2 6.2 0 1 0-12.4 0C5.8 15.9 12 21 12 21Z" />
    <circle cx="12" cy="10.7" r="2.2" />
  </svg>
);

const StateIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 6.6 9.2 4l5.6 2.4L20 4v13.4L14.8 20l-5.6-2.4L4 20V6.6Z" />
    <path d="M9.2 4v13.6M14.8 6.4V20" />
  </svg>
);

const SearchIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="11" cy="11" r="6.6" />
    <path d="m16 16 4.2 4.2" />
  </svg>
);

const CloseIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="m6 6 12 12M18 6 6 18" />
  </svg>
);

const DownloadIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 4v10.5M7.8 10.7 12 14.9l4.2-4.2M5 19.5h14" />
  </svg>
);

export default function Sidebar({
  isOpen,
  onClose,
  categories,
  activeCategories,
  onToggleCategory,
  onToggleAll,
  query,
  onQueryChange,
  searchIndex,
  filter,
  searchMatchCount,
  onSelectSuggestion,
  onSubmitText,
  onClearSearch,
  totalPlaces,
  canInstall,
  onInstall,
}: SidebarProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [focused, setFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const suggestions = useMemo(() => getSuggestions(searchIndex, query, 7), [searchIndex, query]);
  const trimmedQuery = query.trim();
  const showDropdown = focused && trimmedQuery.length > 0;
  const allActive = activeCategories.size === categories.length;
  const activeLabel = filterLabel(filter);
  const hasQueryOrFilter = trimmedQuery.length > 0 || filter.type !== 'all';

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) {
      setFocused(false);
    }
  }, [isOpen]);

  const selectSuggestion = (suggestion: SearchSuggestion) => {
    onSelectSuggestion(suggestion);
    setFocused(false);
    inputRef.current?.blur();
  };

  const submitQuery = () => {
    if (suggestions.length > 0 && suggestions[activeIndex]) {
      selectSuggestion(suggestions[activeIndex]);
      return;
    }
    if (trimmedQuery) {
      onSubmitText(trimmedQuery);
      setFocused(false);
      inputRef.current?.blur();
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      if (suggestions.length === 0) return;
      event.preventDefault();
      setFocused(true);
      setActiveIndex((index) => (index + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp') {
      if (suggestions.length === 0) return;
      event.preventDefault();
      setFocused(true);
      setActiveIndex((index) => (index - 1 + suggestions.length) % suggestions.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      submitQuery();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      if (showDropdown) {
        setFocused(false);
      } else if (hasQueryOrFilter) {
        onClearSearch();
      }
    } else if (event.key === 'Tab') {
      setFocused(false);
    }
  };

  const handleClear = () => {
    onClearSearch();
    setFocused(false);
    inputRef.current?.focus();
  };

  const applyHint = (value: string) => {
    onQueryChange(value);
    setFocused(true);
    inputRef.current?.focus();
  };

  return (
    <aside className={`sidebar ${isOpen ? 'is-open' : ''}`} aria-label="Camping Across America navigation">
      <div className="brand-panel">
        <div className="brand-row">
          <img
            className="brand-logo"
            src="/icons/icon-192.png"
            alt="Camping Across America logo"
            width={64}
            height={64}
          />
          <div className="brand-copy">
            <p className="brand-kicker">Campgrounds &amp; overnight stops</p>
            <h1 className="brand-title">
              <span>Camping</span>
              <span className="brand-title__accent">Across America</span>
            </h1>
          </div>
          <button type="button" className="sidebar-close" onClick={onClose} aria-label="Close search and categories">
            <CloseIcon />
          </button>
        </div>
        <p className="brand-sub">Camp, park, and rest along the open road.</p>
      </div>

      <div className="search-zone">
        <form
          className="search-form"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            submitQuery();
          }}
        >
          <div className={`search-box ${showDropdown ? 'is-focused' : ''}`}>
            <span className="search-box__icon">
              <SearchIcon />
            </span>
            <label className="sr-only" htmlFor="place-search">
              Search by city and state
            </label>
            <input
              ref={inputRef}
              id="place-search"
              className="search-box__input"
              type="text"
              value={query}
              placeholder="Search city or state…"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              role="combobox"
              aria-expanded={showDropdown}
              aria-controls="search-suggestions"
              aria-autocomplete="list"
              aria-activedescendant={
                showDropdown && suggestions[activeIndex]
                  ? `suggestion-${activeIndex}`
                  : undefined
              }
              onChange={(event) => {
                onQueryChange(event.target.value);
                setFocused(true);
              }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onKeyDown={handleKeyDown}
            />
            {query ? (
              <button type="button" className="search-box__clear" onClick={handleClear} aria-label="Clear search">
                <CloseIcon />
              </button>
            ) : null}
          </div>

          {showDropdown ? (
            <div
              id="search-suggestions"
              className="suggestions"
              role="listbox"
              aria-label="City and state suggestions"
              onMouseDown={(event) => event.preventDefault()}
            >
              {suggestions.length > 0 ? (
                suggestions.map((suggestion, index) => (
                  <button
                    type="button"
                    key={`${suggestion.kind}-${suggestion.key}`}
                    id={`suggestion-${index}`}
                    role="option"
                    aria-selected={index === activeIndex}
                    className={`suggestion ${index === activeIndex ? 'is-active' : ''}`}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => selectSuggestion(suggestion)}
                  >
                    <span className={`suggestion__icon suggestion__icon--${suggestion.kind}`}>
                      {suggestion.kind === 'state' ? <StateIcon /> : <CityIcon />}
                    </span>
                    <span className="suggestion__copy">
                      <span className="suggestion__label">{suggestion.label}</span>
                      <span className="suggestion__meta">
                        {suggestion.kind === 'state' ? 'State / region' : 'City'}
                      </span>
                    </span>
                    <span className="suggestion__count">
                      {suggestion.count.toLocaleString()} {suggestion.count === 1 ? 'place' : 'places'}
                    </span>
                  </button>
                ))
              ) : (
                <div className="suggestions__empty">
                  <p>No city or state matches “{trimmedQuery}”.</p>
                  <span>Try a city name or a state name.</span>
                </div>
              )}
              {suggestions.length > 0 ? (
                <div className="suggestions__hint">
                  <span><kbd>↑</kbd><kbd>↓</kbd> to browse</span>
                  <span><kbd>Enter</kbd> to open</span>
                </div>
              ) : null}
            </div>
          ) : null}
        </form>

        {filter.type !== 'all' ? (
          <div className="search-summary" aria-live="polite">
            <span className="search-summary__text">
              {searchMatchCount === 0 ? (
                <>No city or state matches <strong>{activeLabel}</strong></>
              ) : (
                <>Zoomed to <strong>{activeLabel}</strong> · zoom out for more</>
              )}
            </span>
            <button type="button" className="search-summary__clear" onClick={handleClear}>
              Clear
            </button>
          </div>
        ) : (
          <p className="search-hint">
            Search by city and state — try <button type="button" onClick={() => applyHint('Austin, TX')}>Austin, TX</button> or{' '}
            <button type="button" onClick={() => applyHint('Florida')}>Florida</button>.
          </p>
        )}
      </div>

      <div className="category-header">
        <div>
          <h2>Categories</h2>
          <p>
            {activeCategories.size} of {categories.length} layers visible
          </p>
        </div>
        <button type="button" className="category-header__action" onClick={onToggleAll}>
          {allActive ? 'Hide all' : 'Show all'}
        </button>
      </div>

      <div className="category-scroll">
        <div className="category-list" role="group" aria-label="Map categories">
          {categories.map((category) => {
            const isOn = activeCategories.has(category.id);
            return (
              <button
                type="button"
                key={category.id}
                role="switch"
                aria-checked={isOn}
                aria-label={`${category.name}, ${category.count.toLocaleString()} places`}
                title={category.description}
                className={`category-row ${isOn ? '' : 'is-off'}`}
                onClick={() => onToggleCategory(category.id)}
              >
                <span className="category-row__pin">
                  <CategoryPin color={category.color} muted={!isOn} size={24} />
                </span>
                <span className="category-row__copy">
                  <span className="category-row__name">{category.name}</span>
                  <span className="category-row__count">{category.count.toLocaleString()} places</span>
                </span>
                <span className="toggle" aria-hidden="true">
                  <span className="toggle__thumb" />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <footer className="sidebar-footer">
        {canInstall ? (
          <button type="button" className="install-button" onClick={onInstall}>
            <DownloadIcon />
            Install Camping Across America
          </button>
        ) : null}
        <div className="sidebar-footer__meta">
          <span>
            {totalPlaces.toLocaleString()} places · {categories.length} categories
          </span>
          <span>Source map: Google My Maps</span>
        </div>
      </footer>
    </aside>
  );
}
