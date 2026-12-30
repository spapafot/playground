import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { FieldGroup } from '../components/FieldGroup';
import { ValueSelect } from '../components/ValueSelect';
import type { Scope } from '../waf-types';
import { AddressHeaderFields } from './AddressSourceFields';
import { NEW_COMBINED } from './combined-draft';
import { CombinedFields } from './CombinedFields';
import {
  type Aggregation,
  type CustomKeyDraft,
  type CustomKeyKind,
  hasKeyFallback,
  hasKeyName,
  hasKeyTransformations,
  hasRateErrors,
  NEW_CUSTOM_KEY,
  type RateDraft,
  type RateErrors,
  usesAddressHeader,
} from './rate-draft';
import { RuleConfigurationSection } from './RuleConfigurationSection';
import { FALLBACK_OPTIONS } from './statement-options';
import { TransformationFields } from './TransformationFields';

const MAX_CUSTOM_KEYS = 5;

const WINDOW_OPTIONS = [
  { value: '60', label: '1 minute' },
  { value: '120', label: '2 minutes' },
  { value: '300', label: '5 minutes' },
  { value: '600', label: '10 minutes' },
];

const AGGREGATION_ITEMS: { value: Aggregation; label: string; description: string }[] = [
  {
    value: 'IP',
    label: 'Source IP address',
    description: 'Origin server IP address (most reliable, direct request source).',
  },
  {
    value: 'FORWARDED_IP',
    label: 'IP address in header',
    description: 'Header IP address (may be inconsistent or modified).',
  },
  {
    value: 'CUSTOM_KEYS',
    label: 'Custom keys',
    description:
      "Create an aggregation key using one or more component types, selected from a list. You can combine an IP address option with other components, and you can create keys that don't use an IP address.",
  },
  {
    value: 'CONSTANT',
    label: 'Count all',
    description: "Count and rate limit all requests that match the rule's scope-down statement.",
  },
];

const CUSTOM_KEY_OPTIONS: { value: CustomKeyKind; label: string }[] = [
  { value: 'IP', label: 'Source IP address' },
  { value: 'ForwardedIP', label: 'IP address in header' },
  { value: 'Header', label: 'Header' },
  { value: 'Cookie', label: 'Cookie' },
  { value: 'QueryArgument', label: 'Query argument' },
  { value: 'QueryString', label: 'Query string' },
  { value: 'UriPath', label: 'URI path' },
  { value: 'HTTPMethod', label: 'HTTP method' },
  { value: 'LabelNamespace', label: 'Label namespace' },
  { value: 'JA3Fingerprint', label: 'JA3 fingerprint' },
  { value: 'JA4Fingerprint', label: 'JA4 fingerprint' },
  { value: 'ASN', label: 'ASN' },
];

interface CustomKeyFieldsProps {
  draft: CustomKeyDraft;
  position: number;
  nameError: string | undefined;
  onChange: (draft: CustomKeyDraft) => void;
  onRemove: () => void;
}

function CustomKeyFields({ draft, position, nameError, onChange, onRemove }: CustomKeyFieldsProps) {
  const { kind, name, fallback, transformations } = draft;
  return (
    <Container
      footer={
        <Button formAction="none" ariaLabel={`Remove key ${position}`} onClick={onRemove}>
          Remove
        </Button>
      }
    >
      <SpaceBetween size="m">
        <ValueSelect
          label={`Request aggregation key ${position}`}
          value={kind}
          options={CUSTOM_KEY_OPTIONS}
          onChange={(value) => onChange({ ...draft, kind: value as CustomKeyKind })}
        />
        {hasKeyName(kind) && (
          <FormField
            label={kind === 'LabelNamespace' ? 'Namespace' : 'Name'}
            constraintText={kind === 'LabelNamespace' ? 'It ends with a colon.' : undefined}
            errorText={nameError}
          >
            <Input
              value={name}
              onChange={({ detail }) => onChange({ ...draft, name: detail.value })}
            />
          </FormField>
        )}
        {hasKeyFallback(kind) && (
          <ValueSelect
            label="Fallback behavior"
            value={fallback}
            options={FALLBACK_OPTIONS}
            onChange={(value) => onChange({ ...draft, fallback: value })}
          />
        )}
        {hasKeyTransformations(kind) && (
          <TransformationFields
            transformations={transformations}
            onChange={(changed) => onChange({ ...draft, transformations: changed })}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}

interface RateFieldsProps {
  draft: RateDraft;
  errors: RateErrors | undefined;
  scope: Scope;
  onChange: (changes: Partial<RateDraft>) => void;
}

function CustomKeysField({ draft, errors, onChange }: Omit<RateFieldsProps, 'scope'>) {
  const { customKeys } = draft;
  return (
    <FieldGroup label="Request aggregation keys" errorText={errors?.customKeys}>
      <SpaceBetween size="s">
        {customKeys.map((key, index) => (
          <CustomKeyFields
            // The keys have no identity but their position
            key={index}
            draft={key}
            position={index + 1}
            nameError={errors?.customKeyNames[index]}
            onChange={(changed) =>
              onChange({
                customKeys: customKeys.map((current, other) =>
                  other === index ? changed : current,
                ),
              })
            }
            onRemove={() =>
              onChange({ customKeys: customKeys.filter((_key, other) => other !== index) })
            }
          />
        ))}
        <Button
          formAction="none"
          disabled={customKeys.length >= MAX_CUSTOM_KEYS}
          onClick={() => onChange({ customKeys: [...customKeys, NEW_CUSTOM_KEY] })}
        >
          Add a request aggregation key
        </Button>
      </SpaceBetween>
    </FieldGroup>
  );
}

/** What a rate-based rule counts, and how many requests are too many. */
export function RateFields({ draft, errors, scope, onChange }: RateFieldsProps) {
  const { scopeDown } = draft;
  const hasConfigurationError =
    errors !== undefined && hasRateErrors({ ...errors, limit: undefined });
  return (
    <Container>
      <SpaceBetween size="m">
        <Box variant="h3">Statement</Box>
        <FormField
          label="Rate limit"
          constraintText="Rate limit must be between 10 and 2,000,000,000."
          errorText={errors?.limit}
        >
          <Input
            type="number"
            value={draft.limit}
            onChange={({ detail }) => onChange({ limit: detail.value })}
          />
        </FormField>
        <ValueSelect
          label="Evaluation window"
          constraintText="The default time span is 5 minutes."
          value={draft.evaluationWindow}
          options={WINDOW_OPTIONS}
          onChange={(evaluationWindow) => onChange({ evaluationWindow })}
        />
        <RuleConfigurationSection hasError={hasConfigurationError}>
          <FormField label="Request aggregation">
            <RadioGroup
              value={draft.aggregation}
              items={AGGREGATION_ITEMS}
              onChange={({ detail }) => onChange({ aggregation: detail.value as Aggregation })}
            />
          </FormField>
          {draft.aggregation === 'CUSTOM_KEYS' && (
            <CustomKeysField draft={draft} errors={errors} onChange={onChange} />
          )}
          {usesAddressHeader(draft) && (
            <AddressHeaderFields
              header={draft.addressHeader}
              fallback={draft.addressFallback}
              error={errors?.addressHeader}
              onChange={({ header, fallback }) =>
                onChange({
                  ...(header !== undefined && { addressHeader: header }),
                  ...(fallback !== undefined && { addressFallback: fallback }),
                })
              }
            />
          )}
          <FormField
            label="Scope of inspection and rate limiting"
            errorText={errors?.missingScopeDown}
          >
            <RadioGroup
              value={scopeDown ? 'statement' : 'all'}
              items={[
                { value: 'all', label: 'Consider all requests' },
                {
                  value: 'statement',
                  label: 'Only consider requests that match the criteria in a rule statement',
                },
              ]}
              onChange={({ detail }) =>
                onChange({ scopeDown: detail.value === 'all' ? null : NEW_COMBINED })
              }
            />
          </FormField>
          {scopeDown && (
            <CombinedFields
              draft={scopeDown}
              errors={errors?.scopeDown}
              scope={scope}
              onChange={(changed) => onChange({ scopeDown: changed })}
            />
          )}
        </RuleConfigurationSection>
      </SpaceBetween>
    </Container>
  );
}
