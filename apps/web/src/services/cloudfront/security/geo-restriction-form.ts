import { type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import {
  COUNTRY_OPTIONS as WAF_COUNTRY_OPTIONS,
  type CountryOption,
  toCountryOption,
} from '../../waf/rules/countries';
import type { GeoRestriction } from '../cloudfront-types';

/** Kosovo: AWS WAF knows it, and CloudFront refuses it. */
const UNKNOWN_TO_CLOUDFRONT = 'XK';

export const COUNTRY_OPTIONS: readonly CountryOption[] = WAF_COUNTRY_OPTIONS.filter(
  ({ value }) => value !== UNKNOWN_TO_CLOUDFRONT,
);

export const RESTRICTION_LABELS: Readonly<Record<GeoRestriction['type'], string>> = {
  none: 'No restrictions',
  whitelist: 'Allow list',
  blacklist: 'Block list',
};

export interface GeoRestrictionErrors {
  countries?: string;
}

export function countryNames(countries: readonly string[]): string {
  return countries.map((code) => toCountryOption(code).label).join(', ');
}

export function toGeoValues(settings: GeoRestriction | undefined): GeoRestriction {
  return settings ?? { type: 'none', countries: [] };
}

/** The countries of a list that was just turned off are no longer sent. */
export function fromGeoValues({ type, countries }: GeoRestriction): GeoRestriction {
  return { type, countries: type === 'none' ? [] : countries };
}

export function validateGeoRestriction({ type, countries }: GeoRestriction): GeoRestrictionErrors {
  return type !== 'none' && countries.length === 0
    ? { countries: 'Choose at least one country.' }
    : {};
}

export function reapplyGeoRestriction(
  opened: GeoRestriction,
  current: GeoRestriction,
  reopened: GeoRestriction,
): GeoRestriction {
  return reapplyFields(opened, current, reopened, [['type', 'countries']]);
}

export function describeGeoRestriction({ type, countries }: GeoRestriction): FieldTexts {
  return {
    'Restriction type': RESTRICTION_LABELS[type],
    Countries: type === 'none' ? '' : countryNames(countries),
  };
}
