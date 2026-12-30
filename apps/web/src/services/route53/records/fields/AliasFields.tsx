import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import { DEFAULT_REGION } from '../../../../config';
import { lookupStatusProps } from '../../../ec2/components/network-select-status';
import { regionName } from '../../../secretsmanager/replica-regions';
import { useAliasTargets } from '../../route53-queries';
import type { AliasTargetKind } from '../../route53-types';
import {
  ALIAS_ENDPOINTS,
  aliasableRecords,
  type AliasEndpoint,
  endpointsFor,
} from '../alias-endpoints';
import type { RecordFormValues } from '../record-form';
import { toFullName } from '../record-names';
import type { RecordFieldProps, ZoneRecords } from './field-props';

type Target = NonNullable<RecordFormValues['aliasTarget']>;

const STORED_OPTION: SelectProps.Option = { value: 'stored', label: 'Alias to another target' };
const S3_NOTE =
  'The record needs the name of the bucket. In the emulator the endpoint answers with its name ' +
  'and not with an address.';

const CLOUDFRONT_NOTE =
  'A distribution answers only for its alternate domain names, so the name of the record has to be ' +
  'one of them.';
const GLOBAL_NOTE =
  'An alias to a CloudFront distribution and another record in the same hosted zone are global ' +
  'and available only in US East (N. Virginia).';

/** Route 53 can't evaluate the health of a distribution, so the choice of one turns that off. */
export function chooseAliasEndpoint(aliasEndpoint: AliasEndpoint): Partial<RecordFormValues> {
  return {
    aliasEndpoint,
    aliasTarget: null,
    ...(aliasEndpoint === 'cloudfront-distribution' && { evaluateTargetHealth: false }),
  };
}

export function toEndpointOption(endpoint: AliasEndpoint): SelectProps.Option {
  return endpoint === 'stored'
    ? STORED_OPTION
    : { value: endpoint, label: ALIAS_ENDPOINTS[endpoint].label };
}

/** Both parts of a target, because two kinds of load balancers can have the same DNS name. */
function toTargetValue({ hostedZoneId, dnsName }: Target): string {
  return JSON.stringify([hostedZoneId, dnsName]);
}

function readTargetValue(value: string): Target {
  const [hostedZoneId, dnsName] = JSON.parse(value) as [string, string];
  return { hostedZoneId, dnsName };
}

interface TargetSelectProps {
  target: Target | null;
  placeholder: string;
  options: SelectProps.Option[];
  onChange: (target: Target) => void;
  status?: ReturnType<typeof lookupStatusProps>;
}

function TargetSelect({ target, placeholder, options, onChange, status }: TargetSelectProps) {
  const value = target && toTargetValue(target);
  const listed = options.find((option) => option.value === value);
  return (
    <Select
      ariaLabel={placeholder}
      placeholder={placeholder}
      filteringType="auto"
      empty="No resources found"
      options={options}
      // A stored target that is not in the list, or not any more, is still what the record has
      selectedOption={listed ?? (target && value ? { value, label: target.dnsName } : null)}
      onChange={({ detail }) => onChange(readTargetValue(detail.selectedOption.value ?? ''))}
      {...status}
    />
  );
}

interface ListedTargetSelectProps extends Pick<TargetSelectProps, 'target' | 'onChange'> {
  kind: AliasTargetKind;
}

function ListedTargetSelect({ kind, target, onChange }: ListedTargetSelectProps) {
  const lookup = useAliasTargets(kind);
  const options = (lookup.data ?? []).map((option) => ({
    value: toTargetValue(option),
    label: option.dnsName,
    description: option.resourceName ?? undefined,
  }));
  return (
    <TargetSelect
      target={target}
      placeholder={ALIAS_ENDPOINTS[kind].placeholder}
      options={options}
      onChange={onChange}
      status={lookupStatusProps(lookup, 'Loading resources')}
    />
  );
}

function RecordTargetSelect({
  values,
  zone,
  records,
  onChange,
}: Pick<RecordFieldProps, 'values'> & ZoneRecords & Pick<TargetSelectProps, 'onChange'>) {
  const name = toFullName(values.subdomain, zone);
  const options = aliasableRecords(records, { type: values.type, name }).map((dnsName) => ({
    value: toTargetValue({ hostedZoneId: zone.id, dnsName }),
    label: dnsName,
  }));
  return (
    <TargetSelect
      target={values.aliasTarget}
      placeholder={ALIAS_ENDPOINTS.record.placeholder}
      options={options}
      onChange={onChange}
    />
  );
}

function hasRegion(endpoint: AliasEndpoint | null): endpoint is AliasTargetKind {
  return endpoint !== null && endpoint !== 'record' && endpoint !== 'stored';
}

/** What a target of this kind needs, besides what its fields say. */
export function aliasNote(endpoint: AliasEndpoint | null): string | undefined {
  if (endpoint === 's3-website') return S3_NOTE;
  return endpoint === 'cloudfront-distribution' ? CLOUDFRONT_NOTE : undefined;
}

/** The Region and the resource of the chosen kind of target. */
export function AliasTargetSelects({
  values,
  onChange,
  zone,
  records,
}: Pick<RecordFieldProps, 'values' | 'onChange'> & ZoneRecords) {
  const { aliasEndpoint: endpoint, aliasTarget: target } = values;
  const region = { value: DEFAULT_REGION, label: regionName(DEFAULT_REGION) };
  const isDistribution = endpoint === 'cloudfront-distribution';
  if (endpoint === null) return null;

  return (
    <SpaceBetween size="xs">
      {hasRegion(endpoint) && (
        <FormField constraintText={isDistribution ? GLOBAL_NOTE : undefined} stretch>
          <Select
            ariaLabel="Choose Region"
            options={[region]}
            selectedOption={region}
            disabled={isDistribution}
            onChange={() => undefined}
          />
        </FormField>
      )}
      {hasRegion(endpoint) && (
        <ListedTargetSelect
          key={endpoint}
          kind={endpoint}
          target={target}
          onChange={(aliasTarget) => onChange({ aliasTarget })}
        />
      )}
      {endpoint === 'record' && (
        <RecordTargetSelect
          values={values}
          zone={zone}
          records={records}
          onChange={(aliasTarget) => onChange({ aliasTarget })}
        />
      )}
      {endpoint === 'stored' && target && (
        <TargetSelect
          target={target}
          placeholder="Choose endpoint"
          options={[{ value: toTargetValue(target), label: target.dnsName }]}
          onChange={(aliasTarget) => onChange({ aliasTarget })}
        />
      )}
    </SpaceBetween>
  );
}

/** "Route traffic to": what kind of target, its Region, and the resource. */
export function AliasFields({
  values,
  errors,
  onChange,
  zone,
  records,
}: RecordFieldProps & ZoneRecords) {
  const { aliasEndpoint: endpoint } = values;
  const endpoints: AliasEndpoint[] = endpointsFor(values.type);
  if (endpoint === 'stored') endpoints.push('stored');

  return (
    <FormField
      label="Route traffic to"
      info={<InfoLink topic="Route traffic to" />}
      constraintText={aliasNote(endpoint)}
      errorText={errors.aliasEndpoint ?? errors.aliasTarget}
      stretch
    >
      <SpaceBetween size="xs">
        <Select
          placeholder="Choose endpoint"
          options={endpoints.map(toEndpointOption)}
          selectedOption={endpoint && toEndpointOption(endpoint)}
          onChange={({ detail }) => {
            const chosen = detail.selectedOption.value as AliasEndpoint;
            if (chosen !== endpoint) onChange(chooseAliasEndpoint(chosen));
          }}
        />
        <AliasTargetSelects values={values} zone={zone} records={records} onChange={onChange} />
      </SpaceBetween>
    </FormField>
  );
}
