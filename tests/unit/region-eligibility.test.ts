import { describe, expect, it } from 'vitest';

import { getLocationCooldown } from '@/features/listings/utils/locationCooldown';
import {
  getRegionsForListingFilter,
  userRegionEligibilty,
} from '@/features/listings/utils/region';

describe('static region eligibility', () => {
  it('accepts a resident of a country on a country listing', () => {
    expect(
      userRegionEligibilty({
        region: 'Germany',
        userLocation: 'Germany',
      }),
    ).toBe(true);
  });

  it('rejects a resident from outside a country listing', () => {
    expect(
      userRegionEligibilty({
        region: 'Germany',
        userLocation: 'France',
      }),
    ).toBe(false);
  });

  it('accepts a member country on a multi-country region listing', () => {
    expect(
      userRegionEligibilty({
        region: 'European Union',
        userLocation: 'Germany',
      }),
    ).toBe(true);
    expect(
      userRegionEligibilty({
        region: 'EU',
        userLocation: 'Germany',
      }),
    ).toBe(true);
  });

  it('rejects a country outside a multi-country region', () => {
    expect(
      userRegionEligibilty({
        region: 'European Union',
        userLocation: 'United States',
      }),
    ).toBe(false);
  });

  it('keeps global listings open', () => {
    expect(
      userRegionEligibilty({
        region: 'Global',
        userLocation: 'Sierra Leone',
      }),
    ).toBe(true);
  });

  it('filters a country page to that country, Global, and parent regions', () => {
    expect(getRegionsForListingFilter('Germany')).toEqual(
      expect.arrayContaining(['Germany', 'Global', 'European Union']),
    );
    expect(getRegionsForListingFilter('germany')).toEqual(
      getRegionsForListingFilter('Germany'),
    );
  });

  it('filters a multi-country page to the region, its countries, and Global', () => {
    const regions = getRegionsForListingFilter('european-union');
    expect(regions).toEqual(
      expect.arrayContaining([
        'European Union',
        'Germany',
        'France',
        'Global',
      ]),
    );
    expect(regions).not.toContain('United States');
  });

  it('starts a location cooldown only when the new location matches the listing', () => {
    const recent = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    expect(
      getLocationCooldown({
        locationUpdatedAt: recent,
        listingRegion: 'Germany',
        userLocation: 'France',
      }).inCooldown,
    ).toBe(false);
    expect(
      getLocationCooldown({
        locationUpdatedAt: recent,
        listingRegion: 'European Union',
        userLocation: 'Germany',
      }).inCooldown,
    ).toBe(true);
  });
});
