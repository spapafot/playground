import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { InfoLink } from '../../../components/InfoLink';
import { VIEWER_PROTOCOL_LABELS } from '../cloudfront-format';
import {
  type BehaviorErrors,
  type BehaviorValues,
  CACHE_MODE_LABELS,
  METHOD_SETS,
  OBJECT_CACHING_LABELS,
} from './behavior-form';
import { PolicySelect } from './PolicySelect';

const POLICIES = 'policies';
const LEGACY = 'legacy';
const ORIGIN_TTLS = 'origin';
const CUSTOM_TTLS = 'custom';

export interface BehaviorFieldsProps {
  values: BehaviorValues;
  errors: BehaviorErrors;
  onChange: (changes: Partial<BehaviorValues>) => void;
}

function methodsKey(methods: readonly string[]): string {
  return methods.join(', ');
}

/** Which protocols and methods viewers can use. */
export function ViewerFields({ values, onChange }: BehaviorFieldsProps) {
  const { allowedMethods } = values;
  return (
    <SpaceBetween size="l">
      <FormField label="Viewer protocol policy" info={<InfoLink topic="Viewer protocol policy" />}>
        <RadioGroup
          value={values.viewerProtocolPolicy}
          items={Object.entries(VIEWER_PROTOCOL_LABELS).map(([value, label]) => ({ value, label }))}
          onChange={({ detail }) => onChange({ viewerProtocolPolicy: detail.value })}
        />
      </FormField>
      <FormField label="Allowed HTTP methods">
        <RadioGroup
          value={methodsKey(allowedMethods)}
          items={METHOD_SETS.map((methods) => ({
            value: methodsKey(methods),
            label: methodsKey(methods),
          }))}
          onChange={({ detail }) =>
            onChange({
              allowedMethods: METHOD_SETS.find((methods) => methodsKey(methods) === detail.value),
            })
          }
        />
      </FormField>
      {allowedMethods.includes('OPTIONS') && (
        <FormField
          label="Cache HTTP methods"
          description="GET and HEAD methods are cached by default."
        >
          <Checkbox
            checked={values.cachesOptions}
            onChange={({ detail }) => onChange({ cachesOptions: detail.checked })}
          >
            OPTIONS
          </Checkbox>
        </FormField>
      )}
    </SpaceBetween>
  );
}

export function CachePolicyFields({ values, errors, onChange }: BehaviorFieldsProps) {
  return (
    <SpaceBetween size="l">
      <PolicySelect
        kind="cachePolicies"
        label="Cache policy"
        description="Choose an existing cache policy."
        placeholder="Select cache policy"
        policyId={values.cachePolicyId}
        error={errors.cachePolicyId}
        onChange={(cachePolicyId) => onChange({ cachePolicyId })}
      />
      <PolicySelect
        kind="originRequestPolicies"
        label="Origin request policy"
        isOptional
        description="Choose an existing origin request policy."
        placeholder="Select origin policy"
        policyId={values.originRequestPolicyId}
        onChange={(originRequestPolicyId) => onChange({ originRequestPolicyId })}
      />
    </SpaceBetween>
  );
}

export function ResponseHeadersPolicyField({ values, onChange }: BehaviorFieldsProps) {
  return (
    <PolicySelect
      kind="responseHeadersPolicies"
      label="Response headers policy"
      isOptional
      description="Choose an existing response headers policy."
      placeholder="Select response headers"
      policyId={values.responseHeadersPolicyId}
      onChange={(responseHeadersPolicyId) => onChange({ responseHeadersPolicyId })}
    />
  );
}

const CACHE_KEY_PARTS = [
  {
    field: 'headers',
    namesField: 'headerNames',
    label: 'Headers',
    noun: 'headers',
    namesLabel: 'Header names',
    placeholder: 'Accept-Language',
  },
  {
    field: 'queryStrings',
    namesField: 'queryStringNames',
    label: 'Query strings',
    noun: 'query strings',
    namesLabel: 'Query string names',
    placeholder: 'page',
  },
  {
    field: 'cookies',
    namesField: 'cookieNames',
    label: 'Cookies',
    noun: 'cookies',
    namesLabel: 'Cookie names',
    placeholder: 'theme',
  },
] as const;

const TTL_FIELDS = [
  { field: 'minTtl', label: 'Minimum TTL' },
  { field: 'maxTtl', label: 'Maximum TTL' },
  { field: 'defaultTtl', label: 'Default TTL' },
] as const;

function LegacyCacheFields({ values, errors, onChange }: BehaviorFieldsProps) {
  return (
    <SpaceBetween size="l">
      {CACHE_KEY_PARTS.map(({ field, namesField, label, noun, namesLabel, placeholder }) => {
        const options = [
          { value: 'none', label: 'None' },
          { value: 'some', label: `Include the following ${noun}` },
          { value: 'all', label: 'All' },
        ];
        return (
          <SpaceBetween key={field} size="xs">
            <FormField
              label={label}
              description={`Choose which ${noun} to include in the cache key.`}
            >
              <Select
                selectedOption={options.find(({ value }) => value === values[field]) ?? null}
                options={options}
                onChange={({ detail }) => onChange({ [field]: detail.selectedOption.value })}
              />
            </FormField>
            {values[field] === 'some' && (
              <FormField
                label={namesLabel}
                description="Enter one in each line."
                errorText={errors[namesField]}
              >
                <Textarea
                  value={values[namesField]}
                  rows={3}
                  placeholder={placeholder}
                  onChange={({ detail }) => onChange({ [namesField]: detail.value })}
                />
              </FormField>
            )}
          </SpaceBetween>
        );
      })}
      <FormField label="Object caching" info={<InfoLink topic="Object caching" />}>
        <RadioGroup
          value={values.usesOriginTtls ? ORIGIN_TTLS : CUSTOM_TTLS}
          items={[
            { value: ORIGIN_TTLS, label: OBJECT_CACHING_LABELS.origin },
            { value: CUSTOM_TTLS, label: OBJECT_CACHING_LABELS.custom },
          ]}
          onChange={({ detail }) => onChange({ usesOriginTtls: detail.value === ORIGIN_TTLS })}
        />
      </FormField>
      {!values.usesOriginTtls &&
        TTL_FIELDS.map(({ field, label }) => (
          <FormField key={field} label={label} description="In seconds." errorText={errors[field]}>
            <Input
              value={values[field]}
              inputMode="numeric"
              onChange={({ detail }) => onChange({ [field]: detail.value })}
            />
          </FormField>
        ))}
    </SpaceBetween>
  );
}

export function CacheKeyFields(props: BehaviorFieldsProps) {
  const { values, onChange } = props;
  return (
    <SpaceBetween size="l">
      <RadioGroup
        ariaLabel="Cache key and origin requests"
        value={values.usesPolicies ? POLICIES : LEGACY}
        items={[
          { value: POLICIES, label: CACHE_MODE_LABELS.policies },
          { value: LEGACY, label: CACHE_MODE_LABELS.legacy },
        ]}
        onChange={({ detail }) => onChange({ usesPolicies: detail.value === POLICIES })}
      />
      {values.usesPolicies ? <CachePolicyFields {...props} /> : <LegacyCacheFields {...props} />}
    </SpaceBetween>
  );
}
