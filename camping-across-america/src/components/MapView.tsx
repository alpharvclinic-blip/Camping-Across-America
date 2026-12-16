import { useEffect, useRef, useState } from 'react';
import maplibregl, { type GeoJSONSource } from 'maplibre-gl';
import type { FeatureCollection, Point } from 'geojson';
import type { Category, FitRequest, Place } from '../types';
import { shortState } from '../lib/search';
import { createPinSprite } from '../lib/pins';

const MAP_STYLE_URL = 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json';
const SOURCE_ID = 'places';
const PIN_LAYER = 'places-pins';

export const CONTINENTAL_BOUNDS: [[number, number], [number, number]] = [
  [-126.5, 23.2],
  [-65.2, 49.8],
];

interface MapViewProps {
  places: Place[];
  categories: Category[];
  fitRequest: FitRequest;
  hasActiveFilter: boolean;
  onResetView: () => void;
}

function viewportPadding(hasActiveFilter: boolean): { top: number; right: number; bottom: number; left: number } {
  const mobile = window.innerWidth <= 900;
  if (mobile) {
    return {
      top: hasActiveFilter ? 140 : 92,
      right: 26,
      bottom: 52,
      left: 26,
    };
  }
  return {
    top: hasActiveFilter ? 82 : 42,
    right: 46,
    bottom: 42,
    left: 46,
  };
}

function toFeatureCollection(places: Place[]): FeatureCollection<Point> {
  return {
    type: 'FeatureCollection',
    features: places.map((place) => ({
      type: 'Feature',
      properties: {
        id: place.id,
        category: place.category,
      },
      geometry: {
        type: 'Point',
        coordinates: [place.lng, place.lat],
      },
    })),
  };
}

function appendText<K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement,
  tag: K,
  className: string,
  text: string,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  parent.appendChild(el);
  return el;
}

function buildPopupElement(place: Place, category: Category | undefined): HTMLElement {
  const card = document.createElement('article');
  card.className = 'place-popup';

  const kicker = document.createElement('div');
  kicker.className = 'place-popup__kicker';
  const dot = document.createElement('span');
  dot.className = 'place-popup__dot';
  dot.style.backgroundColor = category?.color ?? '#173F35';
  kicker.appendChild(dot);
  const kickerText = document.createElement('span');
  kickerText.textContent = category?.name ?? place.category;
  kicker.appendChild(kickerText);
  card.appendChild(kicker);

  appendText(card, 'h3', 'place-popup__title', place.name);

  const locationParts = [place.city, shortState(place)].filter(Boolean);
  const locationLine = locationParts.join(', ');
  const location = appendText(card, 'p', 'place-popup__location', locationLine);
  if (place.zip) {
    const zip = document.createElement('span');
    zip.className = 'place-popup__zip';
    zip.textContent = ` ${place.zip}`;
    location.appendChild(zip);
  }

  if (place.address) {
    appendText(card, 'p', 'place-popup__address', place.address);
  }

  if (place.phone) {
    const phone = document.createElement('a');
    phone.className = 'place-popup__phone';
    phone.href = `tel:${place.phone.replace(/[^\d+]/g, '')}`;
    phone.textContent = place.phone;
    card.appendChild(phone);
  }

  if (place.details && place.details.length > 0) {
    const list = document.createElement('dl');
    list.className = 'place-popup__details';
    for (const [label, value] of place.details) {
      const row = document.createElement('div');
      row.className = 'place-popup__detail-row';
      appendText(row, 'dt', '', label);
      appendText(row, 'dd', '', value);
      list.appendChild(row);
    }
    card.appendChild(list);
  }

  const actions = document.createElement('div');
  actions.className = 'place-popup__actions';

  const mapsLink = document.createElement('a');
  mapsLink.className = 'place-popup__button place-popup__button--primary';
  mapsLink.href = `https://www.google.com/maps/search/?api=1&query=${place.lat}%2C${place.lng}`;
  mapsLink.target = '_blank';
  mapsLink.rel = 'noopener noreferrer';
  mapsLink.textContent = 'Open in Google Maps';
  actions.appendChild(mapsLink);

  const copyButton = document.createElement('button');
  copyButton.className = 'place-popup__button place-popup__button--ghost';
  copyButton.type = 'button';
  copyButton.textContent = 'Copy pin';
  const coordinates = `${place.lat.toFixed(5)}, ${place.lng.toFixed(5)}`;
  copyButton.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(coordinates);
      copyButton.textContent = 'Copied';
      window.setTimeout(() => {
        copyButton.textContent = 'Copy pin';
      }, 1500);
    } catch {
      copyButton.textContent = coordinates;
    }
  });
  actions.appendChild(copyButton);
  card.appendChild(actions);

  return card;
}

export default function MapView({
  places,
  categories,
  fitRequest,
  hasActiveFilter,
  onResetView,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const placesByIdRef = useRef<Map<string, Place>>(new Map());
  const categoriesByIdRef = useRef<Map<string, Category>>(new Map());
  const latestPlacesRef = useRef(places);
  const hasActiveFilterRef = useRef(hasActiveFilter);
  const mapReadyRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [mapError, setMapError] = useState(false);

  latestPlacesRef.current = places;
  hasActiveFilterRef.current = hasActiveFilter;
  categoriesByIdRef.current = new Map(categories.map((category) => [category.id, category]));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    setMapError(false);
    mapReadyRef.current = false;

    const map = new maplibregl.Map({
      container,
      style: MAP_STYLE_URL,
      center: [-98.4, 39.3],
      zoom: 3.7,
      minZoom: 2,
      maxZoom: 17.5,
      attributionControl: false,
      fadeDuration: 120,
    });
    mapRef.current = map;

    map.addControl(new maplibregl.NavigationControl({ showCompass: true, visualizePitch: false }), 'top-right');
    map.addControl(
      new maplibregl.AttributionControl({ compact: window.innerWidth <= 900 }),
      'bottom-right',
    );

    const popup = new maplibregl.Popup({
      closeButton: true,
      closeOnClick: true,
      maxWidth: '328px',
      offset: [0, -42],
      className: 'camp-popup',
    });
    popupRef.current = popup;

    const loadTimeout = window.setTimeout(() => {
      if (!cancelled && !mapReadyRef.current) {
        setMapError(true);
      }
    }, 18000);

    const handlePinClick = (event: maplibregl.MapMouseEvent & { features?: maplibregl.MapGeoJSONFeature[] }) => {
      const feature = event.features?.[0];
      const id = feature?.properties?.id as string | undefined;
      if (!id) return;
      const place = placesByIdRef.current.get(id);
      if (!place) return;
      popup
        .setLngLat([place.lng, place.lat])
        .setDOMContent(buildPopupElement(place, categoriesByIdRef.current.get(place.category)))
        .addTo(map);
    };

    const showPointer = () => {
      map.getCanvas().style.cursor = 'pointer';
    };
    const hidePointer = () => {
      map.getCanvas().style.cursor = '';
    };

    map.on('load', () => {
      if (cancelled) return;
      window.clearTimeout(loadTimeout);
      mapReadyRef.current = true;

      for (const category of categories) {
        const sprite = createPinSprite(category.id, category.color);
        if (!map.hasImage(`pin-${category.id}`)) {
          map.addImage(`pin-${category.id}`, sprite.data, { pixelRatio: sprite.pixelRatio });
        }
      }

      map.addSource(SOURCE_ID, {
        type: 'geojson',
        data: toFeatureCollection(latestPlacesRef.current),
      });

      map.addLayer({
        id: PIN_LAYER,
        type: 'symbol',
        source: SOURCE_ID,
        layout: {
          'icon-image': ['concat', 'pin-', ['get', 'category']],
          'icon-size': [
            'interpolate',
            ['linear'],
            ['zoom'],
            3,
            0.78,
            6,
            0.88,
            10,
            1,
            14,
            1.08,
          ],
          'icon-anchor': 'bottom',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      } as maplibregl.LayerSpecification);

      map.on('click', PIN_LAYER, handlePinClick);
      map.on('mouseenter', PIN_LAYER, showPointer);
      map.on('mouseleave', PIN_LAYER, hidePointer);

      map.fitBounds(CONTINENTAL_BOUNDS, {
        padding: viewportPadding(hasActiveFilterRef.current),
        duration: 0,
      });

      setReady(true);
    });

    map.on('error', (event) => {
      // Ignore individual tile hiccups after the map is already usable.
      if (!cancelled && !mapReadyRef.current) {
        console.warn('Map error before style loaded:', event.error);
      }
    });

    return () => {
      cancelled = true;
      window.clearTimeout(loadTimeout);
      popup.remove();
      popupRef.current = null;
      map.remove();
      mapRef.current = null;
      mapReadyRef.current = false;
    };
    // The map is created once. Data and fit changes are handled by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    placesByIdRef.current = new Map(places.map((place) => [place.id, place]));
    if (!ready) return;
    const map = mapRef.current;
    if (!map) return;
    const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;
    if (!source) return;
    source.setData(toFeatureCollection(places));

    if (popupRef.current?.isOpen()) {
      // Keep the popup only if its pin is still part of the visible set.
      const popupLngLat = popupRef.current.getLngLat();
      const stillVisible = places.some(
        (place) => Math.abs(place.lat - popupLngLat.lat) < 1e-6 && Math.abs(place.lng - popupLngLat.lng) < 1e-6,
      );
      if (!stillVisible) popupRef.current.remove();
    }
  }, [places, ready]);

  useEffect(() => {
    if (!ready || !fitRequest.bounds) return;
    const map = mapRef.current;
    if (!map) return;
    const [southWest, northEast] = fitRequest.bounds;
    map.fitBounds(
      [
        [southWest[0], southWest[1]],
        [northEast[0], northEast[1]],
      ],
      {
        // Use the current chip state for padding only. The map must not re-fit
        // when the search text changes; it moves only on a new fit request.
        padding: viewportPadding(hasActiveFilterRef.current),
        maxZoom: 12.5,
        duration: 780,
      },
    );
  }, [fitRequest, ready]);

  return (
    <div className="map-shell">
      <div ref={containerRef} className="map-canvas" aria-label="Interactive map of Camping Across America" />

      <button type="button" className="map-reset-button" onClick={onResetView}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 8.5V5.2A1.2 1.2 0 0 1 5.2 4h3.3M19.8 8.5V5.2A1.2 1.2 0 0 0 18.6 4h-3.3M4 15.5v3.3A1.2 1.2 0 0 0 5.2 20h3.3M19.8 15.5v3.3a1.2 1.2 0 0 1-1.2 1.2h-3.3" />
          <circle cx="12" cy="12" r="3.1" />
        </svg>
        Reset view
      </button>

      <div className={`map-loading ${ready ? 'is-hidden' : ''}`} aria-live="polite">
        <div className="map-loading__card">
          <img src="/icons/icon-192.png" alt="" width="58" height="58" />
          <p className="map-loading__eyebrow">Camping Across America</p>
          <p className="map-loading__title">Unrolling the map…</p>
          <div className="map-loading__bar" aria-hidden="true">
            <span />
          </div>
        </div>
      </div>

      {mapError && !ready ? (
        <div className="map-error" role="alert">
          <strong>The map didn’t load.</strong>
          <span>Check your internet connection, then try again.</span>
          <button type="button" onClick={() => window.location.reload()}>
            Try again
          </button>
        </div>
      ) : null}
    </div>
  );
}
