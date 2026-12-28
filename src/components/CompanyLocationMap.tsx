import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Crosshair,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
} from 'lucide-react';
import type {Company} from '../types';

const INDIA_CENTER = {lat: 21.1458, lng: 79.0882};
const GMP_ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];
const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';

export interface ResolvedPlace {
  key: string;
  query: string;
  displayName: string;
  formattedAddress: string;
  location: {lat: number; lng: number};
  googleMapsURI: string | null;
  rating: number | null;
  matchedExactCompany: boolean;
}

// Session-only in-memory cache to avoid redundant Place.searchByText calls while browsing
const placeSessionCache: Record<string, ResolvedPlace | null> = {};

function isQuotaError(err: unknown): boolean {
  const text = err instanceof Error ? err.message : String(err);
  const status = (err as {status?: number; code?: string})?.status;
  const code = (err as {code?: string})?.code;
  return (
    status === 429 ||
    code === 'RESOURCE_EXHAUSTED' ||
    code === 'OVER_QUERY_LIMIT' ||
    /429|RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|QuotaExceeded/i.test(text)
  );
}

function buildDirectionsUrl(
  destinationQueryOrCoords: string,
  originCoords: {lat: number; lng: number} | null,
): string {
  const params = new URLSearchParams({api: '1', destination: destinationQueryOrCoords});
  if (originCoords) {
    params.set('origin', `${originCoords.lat},${originCoords.lng}`);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

function buildMapsSearchUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

type PlacesLibraryInstance = NonNullable<ReturnType<typeof useMapsLibrary<'places'>>>;

async function resolveIndianPlace(
  placesLib: PlacesLibraryInstance,
  cacheKey: string,
  primaryQuery: string,
  fallbackCityQuery: string,
): Promise<ResolvedPlace | null> {
  if (Object.prototype.hasOwnProperty.call(placeSessionCache, cacheKey)) {
    return placeSessionCache[cacheKey];
  }

  const runSearch = async (textQuery: string) => {
    const {places} = await placesLib.Place.searchByText({
      textQuery,
      fields: ['displayName', 'formattedAddress', 'location', 'googleMapsURI', 'rating'],
      language: 'en',
      region: 'IN',
      maxResultCount: 1,
    });
    return places && places.length > 0 ? places[0] : null;
  };

  try {
    let place = await runSearch(primaryQuery);
    let matchedExactCompany = true;

    if (!place?.location && fallbackCityQuery && fallbackCityQuery !== primaryQuery) {
      place = await runSearch(fallbackCityQuery);
      matchedExactCompany = false;
    }

    if (!place?.location) {
      placeSessionCache[cacheKey] = null;
      return null;
    }

    const lat = place.location.lat();
    const lng = place.location.lng();
    const resolved: ResolvedPlace = {
      key: cacheKey,
      query: primaryQuery,
      displayName: place.displayName || fallbackCityQuery,
      formattedAddress: place.formattedAddress || fallbackCityQuery,
      location: {lat, lng},
      googleMapsURI: place.googleMapsURI ?? null,
      rating: typeof place.rating === 'number' ? place.rating : null,
      matchedExactCompany,
    };
    placeSessionCache[cacheKey] = resolved;
    return resolved;
  } catch (err) {
    if (isQuotaError(err)) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
    throw err;
  }
}

function useLiveUserLocation() {
  const [coords, setCoords] = useState<{lat: number; lng: number} | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');

  const requestLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError('Live GPS location is not supported in this browser.');
      return;
    }
    setLocating(true);
    setLocationError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({lat: pos.coords.latitude, lng: pos.coords.longitude});
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationError('Location permission denied. Allow location in browser settings to measure distance and routes.');
        } else {
          setLocationError('Could not detect your current GPS position right now.');
        }
      },
      {enableHighAccuracy: true, timeout: 10000, maximumAge: 60000},
    );
  }, []);

  return {coords, locating, locationError, requestLocation};
}

function FitMapToPoints({
  pointsKey,
  points,
  defaultZoom = 12,
}: {
  pointsKey: string;
  points: Array<{lat: number; lng: number}>;
  defaultZoom?: number;
}) {
  const map = useMap();
  const coreLib = useMapsLibrary('core');
  const lastFittedRef = useRef('');

  useEffect(() => {
    if (!map || !coreLib || points.length === 0) return;
    if (lastFittedRef.current === pointsKey) return;
    lastFittedRef.current = pointsKey;

    if (points.length === 1) {
      map.panTo(points[0]);
      map.setZoom(defaultZoom);
      return;
    }

    const bounds = new coreLib.LatLngBounds();
    for (const pt of points) {
      bounds.extend(pt);
    }
    map.fitBounds(bounds, {top: 48, right: 48, bottom: 48, left: 48});
  }, [map, coreLib, pointsKey, points, defaultZoom]);

  return null;
}

/* -------------------------------------------------------------------------- */
/* Multi-company interactive India map (Companies Directory page)             */
/* -------------------------------------------------------------------------- */

interface IndiaCompaniesMapProps {
  companies: Company[];
  onSelectCompany: (slug: string) => void;
}

export function IndiaCompaniesMap({
  companies,
  onSelectCompany,
}: IndiaCompaniesMapProps) {
  const placesLib = useMapsLibrary('places');
  const {coords: userCoords, locating, locationError, requestLocation} = useLiveUserLocation();

  const [resolvedBySlug, setResolvedBySlug] = useState<Record<string, ResolvedPlace>>({});
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const [selectedCity, setSelectedCity] = useState<string>('All');
  const fetchedKeyRef = useRef('');

  const companiesKey = useMemo(
    () => companies.map((c) => `${c.slug}:${c.hq}`).join('|'),
    [companies],
  );

  const cityFilters = useMemo(() => {
    const cities = new Set<string>();
    for (const c of companies) {
      const firstPart = c.hq.split(',')[0]?.trim();
      if (firstPart) cities.add(firstPart);
    }
    return ['All', ...Array.from(cities)];
  }, [companies]);

  useEffect(() => {
    if (!placesLib || !MAPS_API_KEY || companies.length === 0) return;
    if (fetchedKeyRef.current === companiesKey) return;
    fetchedKeyRef.current = companiesKey;

    let cancelled = false;
    setLoading(true);
    setLoadError('');

    const loadAll = async () => {
      const next: Record<string, ResolvedPlace> = {};
      let anyError = false;

      for (const comp of companies) {
        if (cancelled) return;
        const primary = `${comp.name}, ${comp.hq}, India`;
        const fallback = `${comp.hq}, India`;
        try {
          const found = await resolveIndianPlace(placesLib, `company:${comp.slug}:${comp.hq}`, primary, fallback);
          if (found) {
            next[comp.slug] = found;
          }
        } catch {
          anyError = true;
          break;
        }
      }

      if (cancelled) return;
      setResolvedBySlug((prev) => ({...prev, ...next}));
      if (anyError && Object.keys(next).length === 0) {
        setLoadError('Unable to load live Google Maps locations right now. Check your network or API quota.');
      }
      setLoading(false);
    };

    void loadAll();
    return () => {
      cancelled = true;
    };
  }, [placesLib, companiesKey, companies]);

  const visibleCompanies = useMemo(() => {
    if (selectedCity === 'All') return companies;
    return companies.filter((c) => {
      const hay = `${c.hq} ${c.offices.join(' ')}`.toLowerCase();
      return hay.includes(selectedCity.toLowerCase());
    });
  }, [companies, selectedCity]);

  const visibleMarkers = useMemo(
    () =>
      visibleCompanies
        .map((company) => ({
          company,
          place: resolvedBySlug[company.slug],
        }))
        .filter((item): item is {company: Company; place: ResolvedPlace} => Boolean(item.place)),
    [visibleCompanies, resolvedBySlug],
  );

  const fitPoints = useMemo(() => {
    const pts = visibleMarkers.map((m) => m.place.location);
    if (userCoords) pts.push(userCoords);
    return pts;
  }, [visibleMarkers, userCoords]);

  const fitPointsKey = useMemo(
    () =>
      `${selectedCity}|${userCoords ? `${userCoords.lat.toFixed(3)},${userCoords.lng.toFixed(3)}` : 'no-user'}|${visibleMarkers.map((m) => m.company.slug).join(',')}`,
    [selectedCity, userCoords, visibleMarkers],
  );

  const activeItem = activeSlug
    ? visibleMarkers.find((m) => m.company.slug === activeSlug) ?? null
    : null;

  if (!MAPS_API_KEY) {
    return (
      <div className="rounded-3xl border border-[#e6e2dc] bg-white p-6 text-sm text-[#5a5e68]">
        Google Maps API key is not configured yet. Set <code>VITE_GOOGLE_MAPS_API_KEY</code> to view live office locations across India.
      </div>
    );
  }

  return (
    <section className="overflow-hidden rounded-3xl border border-[#e6e2dc] bg-white">
      <div className="flex flex-col gap-3 border-b border-[#f0ece6] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-medium text-[#1f2024]">
            Live Company Map — India
          </h2>
          <p className="text-xs text-[#5a5e68]">
            Exact locations resolved live via Google Maps. Tap any pin for address and directions.
          </p>
        </div>

        <button
          type="button"
          onClick={requestLocation}
          disabled={locating}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 self-start rounded-full border border-[#d6dbe6] bg-[#e9eef7] px-3.5 text-xs font-medium text-[#2f3b56] transition-colors hover:bg-[#dce4f3] disabled:opacity-60 sm:self-auto"
        >
          {locating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Crosshair className="h-3.5 w-3.5" />
          )}
          {userCoords ? 'Live Location Active' : 'Use My Live Location'}
        </button>
      </div>

      {/* City filter row */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#f0ece6] bg-[#fbf9f7] px-5 py-2.5">
        {cityFilters.map((city) => (
          <button
            key={city}
            type="button"
            onClick={() => {
              setSelectedCity(city);
              setActiveSlug(null);
            }}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              selectedCity === city
                ? 'bg-[#2f3b56] text-[#fbf9f7]'
                : 'border border-[#e6e2dc] bg-white text-[#5a5e68] hover:text-[#1f2024]'
            }`}
          >
            {city === 'All' ? 'All India' : city}
          </button>
        ))}
        {loading && (
          <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-[#5a5e68]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Locating companies...
          </span>
        )}
      </div>

      {(locationError || loadError) && (
        <div className="border-b border-[#e6e2dc] bg-[#f6e9e6] px-5 py-2.5 text-xs text-[#7b2e26]">
          {locationError || loadError}
        </div>
      )}

      {/* Explicit pixel height prevents CF2 collapse */}
      <div className="relative h-[400px] w-full">
        <GoogleMap
          defaultCenter={INDIA_CENTER}
          defaultZoom={5}
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={GMP_ATTRIBUTION_IDS}
          gestureHandling="cooperative"
          mapTypeControl={false}
          streetViewControl={false}
          className="h-full w-full"
        >
          <FitMapToPoints pointsKey={fitPointsKey} points={fitPoints} defaultZoom={11} />

          {userCoords && (
            <AdvancedMarker position={userCoords} title="Your live location">
              <Pin background="#2563eb" borderColor="#ffffff" glyphColor="#ffffff" />
            </AdvancedMarker>
          )}

          {visibleMarkers.map(({company, place}) => (
            <AdvancedMarker
              key={company.slug}
              position={place.location}
              title={`${company.name} — ${company.hq}`}
              onClick={() => setActiveSlug(company.slug)}
            >
              <Pin
                background="#2f3b56"
                borderColor="#ffffff"
                glyphColor="#fbf9f7"
              />
            </AdvancedMarker>
          ))}

          {activeItem && (
            <InfoWindow
              position={activeItem.place.location}
              onCloseClick={() => setActiveSlug(null)}
            >
              <div className="max-w-[240px] space-y-2 p-1 text-[#1f2024]">
                <div>
                  <p className="font-display text-base font-medium leading-tight">
                    {activeItem.company.name}
                  </p>
                  <p className="mt-0.5 text-xs text-[#5a5e68]">
                    {activeItem.company.industry} · {activeItem.company.hq}
                  </p>
                </div>
                <p className="text-xs leading-relaxed text-[#464a54]">
                  {activeItem.place.formattedAddress}
                </p>
                {activeItem.place.rating !== null && (
                  <p className="text-xs font-medium text-[#2f3b56]">
                    Google Maps rating: {activeItem.place.rating.toFixed(1)} / 5
                  </p>
                )}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onSelectCompany(activeItem.company.slug)}
                    className="rounded-full bg-[#2f3b56] px-3 py-1 text-xs font-medium text-[#fbf9f7] hover:bg-[#222b40]"
                  >
                    View Company
                  </button>
                  <a
                    href={buildDirectionsUrl(
                      `${activeItem.place.location.lat},${activeItem.place.location.lng}`,
                      userCoords,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-full border border-[#d6dbe6] bg-[#e9eef7] px-3 py-1 text-xs font-medium text-[#2f3b56] hover:bg-[#dce4f3]"
                  >
                    <Navigation className="h-3 w-3" />
                    Directions
                  </a>
                  <a
                    href={
                      activeItem.place.googleMapsURI ||
                      buildMapsSearchUrl(`${activeItem.company.name} ${activeItem.company.hq} India`)
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-full border border-[#e6e2dc] bg-white px-2.5 py-1 text-xs font-medium text-[#464a54] hover:bg-[#f4f1ec]"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Maps
                  </a>
                </div>
              </div>
            </InfoWindow>
          )}
        </GoogleMap>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Single Company / Job Exact Office Location Map (Company, Drawer, Apply)    */
/* -------------------------------------------------------------------------- */

interface OfficeLocationMapProps {
  companyName: string;
  locationLabel: string;
  officeOptions?: string[];
  workMode?: string;
  heightClass?: string;
  compact?: boolean;
}

export function OfficeLocationMap({
  companyName,
  locationLabel,
  officeOptions,
  workMode,
  heightClass = 'h-[240px]',
  compact = false,
}: OfficeLocationMapProps) {
  const placesLib = useMapsLibrary('places');
  const {coords: userCoords, locating, locationError, requestLocation} = useLiveUserLocation();

  const selectableOffices = useMemo(() => {
    const cleanedLabel = locationLabel.trim();
    const isSpecificLabel =
      cleanedLabel.length > 0 &&
      !/^remote/i.test(cleanedLabel) &&
      !/^anywhere/i.test(cleanedLabel) &&
      !/^india$/i.test(cleanedLabel);

    const cleanedOptions = (officeOptions ?? [])
      .map((o) => o.trim())
      .filter((o) => o.length > 0 && !/^remote/i.test(o) && !/^hybrid/i.test(o));

    const ordered: string[] = [];
    if (isSpecificLabel) ordered.push(cleanedLabel);
    for (const office of cleanedOptions) {
      const lower = office.toLowerCase();
      const alreadyPresent = ordered.some(
        (existing) =>
          existing.toLowerCase() === lower ||
          existing.toLowerCase().includes(lower) ||
          lower.includes(existing.toLowerCase()),
      );
      if (!alreadyPresent) ordered.push(office);
    }

    if (ordered.length > 0) return ordered;
    return [cleanedLabel || 'India'];
  }, [officeOptions, locationLabel]);

  const [selectedOffice, setSelectedOffice] = useState(selectableOffices[0] ?? locationLabel);
  const [resolved, setResolved] = useState<ResolvedPlace | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const lastKeyRef = useRef('');

  useEffect(() => {
    setSelectedOffice(selectableOffices[0] ?? locationLabel);
  }, [companyName, locationLabel, selectableOffices]);

  const lookupKey = `${companyName.trim().toLowerCase()}::${selectedOffice.trim().toLowerCase()}`;

  useEffect(() => {
    if (!placesLib || !MAPS_API_KEY || !selectedOffice.trim()) return;
    if (lastKeyRef.current === lookupKey && Object.prototype.hasOwnProperty.call(placeSessionCache, lookupKey)) {
      setResolved(placeSessionCache[lookupKey]);
      return;
    }
    lastKeyRef.current = lookupKey;

    let cancelled = false;
    setLoading(true);
    setErrorMsg('');

    const officeWithIndia = /india/i.test(selectedOffice)
      ? selectedOffice
      : `${selectedOffice}, India`;
    const primary = `${companyName}, ${officeWithIndia}`;

    resolveIndianPlace(placesLib, lookupKey, primary, officeWithIndia)
      .then((place) => {
        if (cancelled) return;
        setResolved(place);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setErrorMsg('Unable to load exact location from Google Maps right now.');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, lookupKey, companyName, selectedOffice]);

  const mapPoints = useMemo(() => {
    const pts: Array<{lat: number; lng: number}> = [];
    if (resolved?.location) pts.push(resolved.location);
    if (userCoords) pts.push(userCoords);
    return pts;
  }, [resolved, userCoords]);

  const mapPointsKey = useMemo(
    () =>
      `${lookupKey}|${resolved ? `${resolved.location.lat.toFixed(4)},${resolved.location.lng.toFixed(4)}` : 'none'}|${userCoords ? `${userCoords.lat.toFixed(3)},${userCoords.lng.toFixed(3)}` : 'no-user'}`,
    [lookupKey, resolved, userCoords],
  );

  const destinationForDirections = resolved
    ? `${resolved.location.lat},${resolved.location.lng}`
    : `${companyName}, ${selectedOffice}, India`;
  const externalMapUrl =
    resolved?.googleMapsURI || buildMapsSearchUrl(`${companyName}, ${selectedOffice}, India`);

  return (
    <div className="overflow-hidden rounded-2xl border border-[#e6e2dc] bg-white">
      <div className={`flex flex-col gap-2.5 border-b border-[#f0ece6] ${compact ? 'px-4 py-3' : 'px-5 py-4'} sm:flex-row sm:items-start sm:justify-between`}>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#2f3b56]">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span>
              Exact Office Location{workMode ? ` · ${workMode}` : ''}
            </span>
          </div>
          <p className="mt-1 text-sm font-medium text-[#1f2024]">
            {loading
              ? `Locating ${companyName} in ${selectedOffice}...`
              : resolved?.formattedAddress || `${selectedOffice}, India`}
          </p>
          {resolved && !resolved.matchedExactCompany && (
            <p className="mt-0.5 text-[11px] text-[#787d87]">
              Showing Google Maps city hub for {selectedOffice}
            </p>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={requestLocation}
            disabled={locating}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-[#d6dbe6] bg-[#e9eef7] px-2.5 text-[11px] font-medium text-[#2f3b56] hover:bg-[#dce4f3] disabled:opacity-60"
          >
            {locating ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Crosshair className="h-3 w-3" />
            )}
            {userCoords ? 'GPS On' : 'My Location'}
          </button>
          <a
            href={buildDirectionsUrl(destinationForDirections, userCoords)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1 rounded-full bg-[#2f3b56] px-3 text-[11px] font-medium text-[#fbf9f7] hover:bg-[#222b40]"
          >
            <Navigation className="h-3 w-3" />
            Directions
          </a>
          <a
            href={externalMapUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open location in Google Maps"
            className="inline-flex h-8 items-center gap-1 rounded-full border border-[#e6e2dc] bg-white px-2.5 text-[11px] font-medium text-[#464a54] hover:bg-[#f4f1ec]"
          >
            <ExternalLink className="h-3 w-3" />
            Maps
          </a>
        </div>
      </div>

      {selectableOffices.length > 1 && (
        <div className="flex flex-wrap gap-1.5 border-b border-[#f0ece6] bg-[#fbf9f7] px-4 py-2">
          {selectableOffices.map((office) => (
            <button
              key={office}
              type="button"
              onClick={() => setSelectedOffice(office)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                selectedOffice === office
                  ? 'bg-[#2f3b56] text-[#fbf9f7]'
                  : 'border border-[#e6e2dc] bg-white text-[#5a5e68] hover:text-[#1f2024]'
              }`}
            >
              {office}
            </button>
          ))}
        </div>
      )}

      {(errorMsg || locationError) && (
        <p className="border-b border-[#e6e2dc] bg-[#f6e9e6] px-4 py-2 text-xs text-[#7b2e26]">
          {errorMsg || locationError}
        </p>
      )}

      {MAPS_API_KEY ? (
        <div className={`relative w-full ${heightClass}`}>
          <GoogleMap
            defaultCenter={resolved?.location ?? INDIA_CENTER}
            defaultZoom={resolved ? 13 : 5}
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={GMP_ATTRIBUTION_IDS}
            gestureHandling="cooperative"
            mapTypeControl={false}
            streetViewControl={false}
            className="h-full w-full"
          >
            <FitMapToPoints pointsKey={mapPointsKey} points={mapPoints} defaultZoom={13} />

            {resolved && (
              <AdvancedMarker
                position={resolved.location}
                title={`${companyName} — ${resolved.formattedAddress}`}
              >
                <Pin background="#2f3b56" borderColor="#ffffff" glyphColor="#fbf9f7" />
              </AdvancedMarker>
            )}

            {userCoords && (
              <AdvancedMarker position={userCoords} title="Your live location">
                <Pin background="#2563eb" borderColor="#ffffff" glyphColor="#ffffff" />
              </AdvancedMarker>
            )}
          </GoogleMap>
        </div>
      ) : (
        <div className="px-4 py-5 text-xs text-[#5a5e68]">
          Set <code>VITE_GOOGLE_MAPS_API_KEY</code> to display the embedded live Google Map.
        </div>
      )}
    </div>
  );
}
