import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import type { ReactElement } from 'react';

import { InfoLink } from '../../../../components/InfoLink';
import { lookupStatusProps } from '../../../ec2/components/network-select-status';
import { useAwsLocations, useCidrCollections, useGeoLocations } from '../../route53-queries';
import type { AzAffinityLocationType } from '../../route53-types';
import type { GeoproximityLocationType } from '../record-form';
import type { RecordFieldProps } from './field-props';
import {
  AZ_LOCATION_TYPES,
  azLocationOptions,
  cidrLocationOptions,
  cidrLocationValue,
  DEFAULT_LOCATION,
  GEOPROXIMITY_TYPES,
  geolocationOptions,
  geolocationValue,
  readCidrLocation,
  readGeolocation,
  regionOptions,
  withStored,
} from './policy-options';

const BIAS_URL =
  'https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-geoproximity.html';
const FAILOVER_OPTIONS = [
  { value: 'PRIMARY', label: 'Primary' },
  { value: 'SECONDARY', label: 'Secondary' },
];

function WeightField({ values, errors, onChange }: RecordFieldProps) {
  return (
    <FormField
      label="Weight"
      description="The weight of each record that has the same name and type determines the proportion of DNS queries that Route 53 will respond to using that record."
      constraintText="The weight can be a number between 0 and 255. If you specify 0, Route 53 stops responding to DNS queries using this record."
      errorText={errors.weight}
      stretch
    >
      <Input
        type="number"
        inputMode="numeric"
        value={values.weight}
        placeholder="200"
        onChange={({ detail }) => onChange({ weight: detail.value })}
      />
    </FormField>
  );
}

function GeolocationField({ values, errors, onChange }: RecordFieldProps) {
  const lookup = useGeoLocations();
  const { geolocation } = values;
  const label = [geolocation?.continentCode, geolocation?.countryCode, geolocation?.subdivisionCode]
    .filter(Boolean)
    .join(' - ');
  return (
    <FormField
      label="Location"
      description="Choose a location that DNS queries originate from. Queries from that location are routed to the resource that you specify in this record. Choose Default to route queries from locations that you don't create records for."
      constraintText="The emulator knows the location of only a few IP addresses, such as 8.8.8.8 (United States). Every other client gets the default record."
      errorText={errors.geolocation}
      stretch
    >
      <Select
        placeholder="Choose location"
        filteringType="auto"
        virtualScroll
        {...withStored(
          geolocationOptions(lookup.data ?? []),
          geolocation && geolocationValue(geolocation),
          label,
        )}
        onChange={({ detail }) =>
          onChange({ geolocation: readGeolocation(detail.selectedOption.value ?? '[]') })
        }
        {...lookupStatusProps(lookup, 'Loading locations')}
      />
    </FormField>
  );
}

interface RegionSelectProps {
  value: string | null;
  onChange: (region: string | null) => void;
}

function RegionSelect({ value, onChange }: RegionSelectProps) {
  const lookup = useAwsLocations();
  return (
    <Select
      placeholder="Choose region"
      filteringType="auto"
      {...withStored(regionOptions(lookup.data), value)}
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? null)}
      {...lookupStatusProps(lookup, 'Loading Regions')}
    />
  );
}

function LatencyField({ values, errors, onChange }: RecordFieldProps) {
  return (
    <FormField
      label="Region"
      description="The Amazon EC2 region where the resource that you specified in this record resides. You can only create one latency record for each Amazon EC2 region. You aren't required to create latency records for all Amazon EC2 regions."
      constraintText="The emulator stores the Region, but does not choose the answer by the latency to the client."
      errorText={errors.latencyRegion}
      stretch
    >
      <RegionSelect
        value={values.latencyRegion}
        onChange={(latencyRegion) => onChange({ latencyRegion })}
      />
    </FormField>
  );
}

function FailoverField({ values, errors, onChange }: RecordFieldProps) {
  return (
    <FormField
      label="Failover record type"
      description="Choose Primary to route traffic to the specified resource by default or Secondary to route traffic to the specified resource when the primary resource is unavailable. You can create only one failover record of each type."
      errorText={errors.failoverRole}
      stretch
    >
      <Select
        placeholder="Choose type"
        options={FAILOVER_OPTIONS}
        selectedOption={
          FAILOVER_OPTIONS.find((option) => option.value === values.failoverRole) ?? null
        }
        onChange={({ detail }) =>
          onChange({ failoverRole: detail.selectedOption.value as 'PRIMARY' | 'SECONDARY' })
        }
      />
    </FormField>
  );
}

function CidrLocationField({ values, errors, onChange }: RecordFieldProps) {
  const lookup = useCidrCollections();
  const { cidrLocation } = values;
  const groups = cidrLocationOptions(lookup.data ?? []);
  const value = cidrLocation && cidrLocationValue(cidrLocation);
  const listed = groups.flatMap((group) => group.options).find((option) => option.value === value);
  const label =
    cidrLocation?.locationName === DEFAULT_LOCATION ? 'Default' : cidrLocation?.locationName;
  const selected = listed ?? (value ? { value, label } : null);
  const options: SelectProps.Options = listed || !selected ? groups : [selected, ...groups];
  return (
    <FormField
      label="IP-based"
      description="Locations that hold IP address ranges in CIDR notation."
      errorText={errors.cidrLocation}
      stretch
    >
      <Select
        placeholder="Choose CIDR location"
        filteringType="auto"
        empty="No CIDR collections. Create one under IP-based routing."
        options={options}
        selectedOption={selected}
        onChange={({ detail }) =>
          onChange({ cidrLocation: readCidrLocation(detail.selectedOption.value ?? '[]') })
        }
        {...lookupStatusProps(lookup, 'Loading CIDR collections')}
      />
    </FormField>
  );
}

function LocalZoneField({ values, errors, onChange }: RecordFieldProps) {
  const lookup = useAwsLocations();
  const options = (lookup.data?.localZoneGroups ?? []).map((group) => ({
    value: group,
    label: group,
  }));
  return (
    <FormField label="Local Zone Group" errorText={errors.localZoneGroup} stretch>
      <Select
        placeholder="Choose Local Zone Group"
        filteringType="auto"
        {...withStored(options, values.localZoneGroup)}
        onChange={({ detail }) => onChange({ localZoneGroup: detail.selectedOption.value ?? null })}
        {...lookupStatusProps(lookup, 'Loading Local Zone groups')}
      />
    </FormField>
  );
}

function GeoproximityTypeField({ values, onChange }: RecordFieldProps) {
  return (
    <FormField
      label="Endpoint location type"
      constraintText="The emulator stores the location, but does not choose the answer by the distance to the client."
      stretch
    >
      <Select
        options={GEOPROXIMITY_TYPES}
        selectedOption={
          GEOPROXIMITY_TYPES.find((option) => option.value === values.geoproximityType) ?? null
        }
        onChange={({ detail }) =>
          onChange({ geoproximityType: detail.selectedOption.value as GeoproximityLocationType })
        }
      />
    </FormField>
  );
}

function CoordinatesFields({ values, errors, onChange }: RecordFieldProps) {
  return (
    <ColumnLayout columns={2}>
      <FormField label="Longitude" errorText={errors.longitude} stretch>
        <Input
          inputMode="decimal"
          value={values.longitude}
          placeholder="-123.18"
          onChange={({ detail }) => onChange({ longitude: detail.value })}
        />
      </FormField>
      <FormField label="Latitude" errorText={errors.latitude} stretch>
        <Input
          inputMode="decimal"
          value={values.latitude}
          placeholder="49.20"
          onChange={({ detail }) => onChange({ latitude: detail.value })}
        />
      </FormField>
    </ColumnLayout>
  );
}

function GeoproximityLocationField(props: RecordFieldProps) {
  const { values, errors, onChange } = props;
  switch (values.geoproximityType) {
    case 'region':
      return (
        <FormField label="AWS Region" errorText={errors.geoproximityRegion} stretch>
          <RegionSelect
            value={values.geoproximityRegion}
            onChange={(geoproximityRegion) => onChange({ geoproximityRegion })}
          />
        </FormField>
      );
    case 'local-zone':
      return <LocalZoneField {...props} />;
    case 'coordinates':
      return <CoordinatesFields {...props} />;
  }
}

function BiasField({ values, errors, onChange }: RecordFieldProps) {
  return (
    <FormField
      label="Bias"
      description={
        <>
          Bias is used to expand or shrink the size of the geographic area from which Route 53
          routes traffic to a resource. A positive bias will expand whereas a negative bias will
          shrink.{' '}
          <Link external fontSize="body-s" href={BIAS_URL}>
            Learn more about how bias affects geoproximity routing.
          </Link>
        </>
      }
      constraintText="Bias must be within the range of -99 and 99."
      errorText={errors.bias}
      stretch
    >
      <Input
        type="number"
        value={values.bias}
        placeholder="0"
        onChange={({ detail }) => onChange({ bias: detail.value })}
      />
    </FormField>
  );
}

function AzLocationTypeField({ values, onChange }: RecordFieldProps) {
  const { azLocationType: type } = values;
  return (
    <FormField
      label="Location type"
      info={<InfoLink topic="Location type" />}
      description="Choose the level in the AWS location hierarchy this record answers for. Route 53 resolves from the most specific level and falls back to less specific levels."
      constraintText={
        type === 'Global'
          ? 'This record applies globally as the fallback for queries without Availability Zone information.'
          : 'The emulator stores the location, but does not choose the answer by it.'
      }
      stretch
    >
      <Select
        options={AZ_LOCATION_TYPES}
        selectedOption={AZ_LOCATION_TYPES.find((option) => option.value === type) ?? null}
        onChange={({ detail }) =>
          onChange({
            azLocationType: detail.selectedOption.value as AzAffinityLocationType,
            azLocationId: null,
          })
        }
      />
    </FormField>
  );
}

function AzLocationField({ values, errors, onChange }: RecordFieldProps) {
  const lookup = useAwsLocations();
  return (
    <FormField label="Location" errorText={errors.azLocationId} stretch>
      <Select
        placeholder="Choose location"
        filteringType="auto"
        {...withStored(azLocationOptions(values.azLocationType, lookup.data), values.azLocationId)}
        onChange={({ detail }) => onChange({ azLocationId: detail.selectedOption.value ?? null })}
        {...lookupStatusProps(lookup, 'Loading locations')}
      />
    </FormField>
  );
}

/** The fields of the chosen routing policy, each with a key for the grid that holds them. */
export function policyFields(props: RecordFieldProps): ReactElement[] {
  switch (props.values.policy) {
    case 'simple':
    case 'multivalue':
      return [];
    case 'weighted':
      return [<WeightField key="weight" {...props} />];
    case 'geolocation':
      return [<GeolocationField key="geolocation" {...props} />];
    case 'latency':
      return [<LatencyField key="latency" {...props} />];
    case 'failover':
      return [<FailoverField key="failover" {...props} />];
    case 'ip-based':
      return [<CidrLocationField key="cidr-location" {...props} />];
    case 'geoproximity':
      return [
        <GeoproximityTypeField key="geoproximity-type" {...props} />,
        <GeoproximityLocationField key="geoproximity-location" {...props} />,
        <BiasField key="bias" {...props} />,
      ];
    case 'az-affinity': {
      const typeField = <AzLocationTypeField key="az-location-type" {...props} />;
      return props.values.azLocationType === 'Global'
        ? [typeField]
        : [typeField, <AzLocationField key="az-location" {...props} />];
    }
  }
}
