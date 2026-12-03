import lookup from 'country-code-lookup';

import { countries } from '@/constants/country';

interface CountryRecord {
  readonly name: string;
  readonly code: string;
  readonly iso?: boolean;
  readonly region?: boolean;
  readonly displayValue?: string;
  readonly regions?: readonly string[];
}

/**
 * A country or multi-country region from {@link countries}.
 * `country` lists the places a person can live in to match it.
 */
interface RegionMatch {
  readonly name: string;
  readonly code: string;
  readonly displayValue: string;
  readonly region: string;
  readonly country: readonly string[];
  readonly regions: readonly string[];
}

function asCountry(entry: (typeof countries)[number]): CountryRecord {
  return entry as CountryRecord;
}

function normalizeRegionValue(value: string | null | undefined): string {
  return (value || '').trim().toLowerCase();
}

/**
 * Turns a region name into a URL slug.
 */
export function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function countryRecords(): readonly CountryRecord[] {
  return countries.map(asCountry);
}

function isEligibleCountry(country: CountryRecord): boolean {
  return country.iso === true || country.region === true;
}

function matchesCountry(country: CountryRecord, normalized: string): boolean {
  return (
    normalizeRegionValue(country.name) === normalized ||
    normalizeRegionValue(country.displayValue) === normalized ||
    normalizeRegionValue(country.code) === normalized ||
    generateSlug(country.name) === normalized
  );
}

function findCountryEntry(value: string): CountryRecord | undefined {
  const normalized = normalizeRegionValue(value);
  if (!normalized) return undefined;
  return countryRecords().find((country) => matchesCountry(country, normalized));
}

function toRegionMatch(entry: CountryRecord): RegionMatch {
  const members =
    entry.region === true && entry.regions ? [...entry.regions] : [entry.name];
  return {
    name: entry.name,
    code: entry.code,
    displayValue: entry.displayValue || entry.name,
    region: entry.name,
    country: members,
    regions: entry.region === true && entry.regions ? [...entry.regions] : [],
  };
}

/**
 * Resolves a listing region, country name, display value, code, or slug
 * against the static country list.
 */
export const getCombinedRegion = (
  region: string,
): RegionMatch | undefined => {
  const entry = findCountryEntry(region);
  if (!entry) return undefined;
  return toRegionMatch(entry);
};

/**
 * Multi-country regions in the static list that contain this place.
 */
export const getParentRegions = (
  region: Pick<RegionMatch, 'name'> | undefined,
): string[] => {
  const name = normalizeRegionValue(region?.name);
  if (!name) return [];
  return countryRecords()
    .filter(
      (entry) =>
        entry.region === true &&
        entry.regions?.some(
          (member) => normalizeRegionValue(member) === name,
        ),
    )
    .map((entry) => entry.name);
};

export const filterRegionCountry = (
  region: RegionMatch | undefined,
  country: string,
): RegionMatch | undefined => {
  if (!region) return undefined;
  return {
    ...region,
    country: region.country.filter(
      (entry) => normalizeRegionValue(entry) === normalizeRegionValue(country),
    ),
  };
};

export const getRegionTooltipLabel = (region: string | undefined): string => {
  const normalizedRegion = region?.trim() || '';
  let isoCountry: string | undefined;
  if (/^[a-zA-Z]{2,3}$/.test(normalizedRegion)) {
    try {
      isoCountry = lookup.byIso(normalizedRegion)?.country;
    } catch {
      isoCountry = undefined;
    }
  }

  const regionObject = getCombinedRegion(normalizedRegion);
  const country =
    regionObject?.displayValue ||
    regionObject?.name ||
    isoCountry ||
    normalizedRegion ||
    'your region';

  switch (normalizeRegionValue(region)) {
    case 'global':
      return 'This listing is open to everyone in the world!';
    case 'balkan':
      return `You need to be a resident of one of the Balkan countries to be able to participate in this listing`;
    default:
      return `You need to be a resident of ${country} to participate in this listing`;
  }
};

export function userRegionEligibilty({
  region,
  userLocation,
}: {
  readonly region: string | undefined;
  readonly userLocation: string | undefined;
}): boolean {
  if (normalizeRegionValue(region) === 'global') {
    return true;
  }

  const regionObject = region ? getCombinedRegion(region) : undefined;
  const normalizedUserLocation = normalizeRegionValue(userLocation);

  return !!(
    userLocation &&
    (normalizeRegionValue(region) === normalizedUserLocation ||
      normalizeRegionValue(regionObject?.region) === normalizedUserLocation ||
      normalizeRegionValue(regionObject?.name) === normalizedUserLocation ||
      normalizeRegionValue(regionObject?.displayValue) ===
        normalizedUserLocation ||
      regionObject?.country.some(
        (country) => normalizeRegionValue(country) === normalizedUserLocation,
      ) ||
      regionObject?.regions.some(
        (regionName) =>
          normalizeRegionValue(regionName) === normalizedUserLocation,
      ))
  );
}

export function getRegionSlug(regionName: string): string {
  const normalizedRegion = regionName.trim().toLowerCase();
  if (!normalizedRegion) {
    return '';
  }

  if (getAllRegionSlugs().includes(normalizedRegion)) {
    return normalizedRegion;
  }

  const country = findCountryEntry(regionName);
  if (country) {
    return generateSlug(country.name);
  }

  return generateSlug(regionName);
}

export function findCountryBySlug(slug: string): CountryRecord | null {
  const normalizedSlug = slug.toLowerCase();
  return (
    countryRecords()
      .filter(isEligibleCountry)
      .find((country) => generateSlug(country.name) === normalizedSlug) || null
  );
}

export function getAllRegionSlugs(): readonly string[] {
  return countryRecords()
    .filter(isEligibleCountry)
    .map((country) => generateSlug(country.name));
}

/**
 * Listing `region` values that belong on a country or multi-country region page.
 * Unknown input keeps the previous title-case fallback plus Global.
 */
export function getRegionsForListingFilter(regionInput: string): string[] {
  const entry = findCountryEntry(regionInput);
  if (!entry) {
    const titled =
      regionInput.charAt(0).toUpperCase() + regionInput.slice(1);
    return Array.from(new Set([titled, 'Global']));
  }

  if (entry.region === true && entry.regions) {
    return Array.from(new Set([entry.name, ...entry.regions, 'Global']));
  }

  const parents = getParentRegions({ name: entry.name });
  return Array.from(new Set([entry.name, 'Global', ...parents]));
}
