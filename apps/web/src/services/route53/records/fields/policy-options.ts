import type { SelectProps } from '@cloudscape-design/components/select';

import type {
  AwsLocations,
  AzAffinityLocationType,
  CidrCollection,
  GeoLocation,
  RoutingPolicy,
} from '../../route53-types';
import { regionName } from '../../../secretsmanager/replica-regions';
import type { GeoproximityLocationType, RecordFormValues } from '../record-form';

/** In the order of the console. */
export const POLICY_OPTIONS: { value: RoutingPolicy; label: string }[] = [
  { value: 'simple', label: 'Simple routing' },
  { value: 'weighted', label: 'Weighted' },
  { value: 'geolocation', label: 'Geolocation' },
  { value: 'latency', label: 'Latency' },
  { value: 'failover', label: 'Failover' },
  { value: 'multivalue', label: 'Multivalue answer' },
  { value: 'ip-based', label: 'IP-based' },
  { value: 'geoproximity', label: 'Geoproximity' },
  { value: 'az-affinity', label: 'AZ affinity' },
];

export const GEOPROXIMITY_TYPES: { value: GeoproximityLocationType; label: string }[] = [
  { value: 'region', label: 'AWS Region' },
  { value: 'local-zone', label: 'AWS Local Zone Group' },
  { value: 'coordinates', label: 'Coordinates' },
];

export const AZ_LOCATION_TYPES: { value: AzAffinityLocationType; label: string }[] = [
  { value: 'Global', label: 'Global' },
  { value: 'Partition', label: 'Partition' },
  { value: 'Region', label: 'Region' },
  { value: 'AvailabilityZoneGroup', label: 'Availability Zone group' },
  { value: 'AvailabilityZone', label: 'Availability Zone' },
];

/** The name that Route 53 has for the location that catches all others. */
export const DEFAULT_LOCATION = '*';
const PARTITION = 'aws';

type Geolocation = NonNullable<RecordFormValues['geolocation']>;
type CidrChoice = NonNullable<RecordFormValues['cidrLocation']>;

/**
 * The options and the chosen one. A stored value that is not in the list, for example a CIDR
 * location that was deleted, is an option too, so that the form shows it.
 */
export function withStored(
  options: readonly SelectProps.Option[],
  value: string | null,
  label: string = value ?? '',
): { options: SelectProps.Option[]; selectedOption: SelectProps.Option | null } {
  if (value === null) return { options: [...options], selectedOption: null };
  const listed = options.find((option) => option.value === value);
  if (listed) return { options: [...options], selectedOption: listed };
  const stored = { value, label };
  return { options: [stored, ...options], selectedOption: stored };
}

export function regionOptions(locations: AwsLocations | undefined): SelectProps.Option[] {
  return (locations?.regions ?? []).map((region) => ({
    value: region,
    label: regionName(region),
    description: region,
  }));
}

export function geolocationValue(location: Geolocation): string {
  return JSON.stringify([location.continentCode, location.countryCode, location.subdivisionCode]);
}

export function readGeolocation(value: string): Geolocation {
  const [continentCode, countryCode, subdivisionCode] = JSON.parse(value) as (string | null)[];
  return {
    continentCode: continentCode ?? null,
    countryCode: countryCode ?? null,
    subdivisionCode: subdivisionCode ?? null,
  };
}

/** The default first, then the continents and the countries with their subdivisions, by name. */
export function geolocationOptions(locations: readonly GeoLocation[]): SelectProps.Option[] {
  const toOption = (location: GeoLocation) => ({
    value: geolocationValue(location),
    label: location.name,
    description: location.continentCode ? 'Continent' : undefined,
  });
  const rankOf = ({ countryCode, continentCode }: GeoLocation) =>
    countryCode === DEFAULT_LOCATION ? 0 : continentCode ? 1 : 2;
  return [...locations]
    .sort(
      (left, right) => rankOf(left) - rankOf(right) || left.name.localeCompare(right.name, 'en'),
    )
    .map(toOption);
}

export function cidrLocationValue({ collectionId, locationName }: CidrChoice): string {
  return JSON.stringify([collectionId, locationName]);
}

export function readCidrLocation(value: string): CidrChoice {
  const [collectionId = '', locationName = ''] = JSON.parse(value) as string[];
  return { collectionId, locationName };
}

/** One group for each collection. Every collection has a default location. */
export function cidrLocationOptions(
  collections: readonly CidrCollection[],
): SelectProps.OptionGroup[] {
  return collections.map(({ id, name, locations }) => ({
    label: name,
    options: [
      {
        value: cidrLocationValue({ collectionId: id, locationName: DEFAULT_LOCATION }),
        label: 'Default',
      },
      ...locations.map((location) => ({
        value: cidrLocationValue({ collectionId: id, locationName: location.name }),
        label: location.name,
        description: location.cidrBlocks.join(', '),
      })),
    ],
  }));
}

export function azLocationOptions(
  type: AzAffinityLocationType,
  locations: AwsLocations | undefined,
): SelectProps.Option[] {
  switch (type) {
    case 'Global':
      return [];
    case 'Partition':
      return [{ value: PARTITION, label: PARTITION }];
    case 'Region':
      return regionOptions(locations);
    case 'AvailabilityZoneGroup':
      return [...new Set(locations?.availabilityZones.map((zone) => zone.groupName))].map(
        (groupName) => ({ value: groupName, label: groupName }),
      );
    case 'AvailabilityZone':
      return (locations?.availabilityZones ?? []).map(({ zoneId, groupName }) => ({
        value: zoneId,
        label: zoneId,
        description: groupName,
      }));
  }
}
