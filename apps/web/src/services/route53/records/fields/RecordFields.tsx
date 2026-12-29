import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Toggle from '@cloudscape-design/components/toggle';
import type { ReactElement } from 'react';

import { InfoLink } from '../../../../components/InfoLink';
import type { RecordType, RoutingPolicy } from '../../route53-types';
import { endpointsFor } from '../alias-endpoints';
import { RECORD_TYPE_DESCRIPTIONS, recordTypeLabel } from '../record-types';
import { valuePlaceholder } from '../record-values';
import { AliasFields } from './AliasFields';
import type { RecordFieldProps, ZoneRecords } from './field-props';
import { HealthCheckField } from './HealthCheckField';
import { policyFields } from './PolicyFields';
import { POLICY_OPTIONS } from './policy-options';
import './record-fields.css';

const TTL_BUTTONS = [
  { text: '1m', label: 'Set the TTL to 1 minute', seconds: 60 },
  { text: '1h', label: 'Set the TTL to 1 hour', seconds: 3600 },
  { text: '1d', label: 'Set the TTL to 1 day', seconds: 86_400 },
];
const TYPE_OPTIONS = RECORD_TYPE_DESCRIPTIONS.map(([type]) => ({
  value: type,
  label: recordTypeLabel(type),
}));
const VALUE_ROWS = 4;

function TtlField({ values, errors, onChange }: RecordFieldProps) {
  return (
    <FormField
      label="TTL (seconds)"
      info={<InfoLink topic="TTL (seconds)" />}
      constraintText="Recommended values: 60 to 172800 (two days)"
      errorText={errors.ttl}
      stretch
    >
      <div className="pg-r53-field-row">
        <Input
          type="number"
          inputMode="numeric"
          value={values.ttl}
          onChange={({ detail }) => onChange({ ttl: detail.value })}
        />
        <SpaceBetween direction="horizontal" size="xs">
          {TTL_BUTTONS.map(({ text, label, seconds }) => (
            <Button
              key={text}
              formAction="none"
              ariaLabel={label}
              onClick={() => onChange({ ttl: String(seconds) })}
            >
              {text}
            </Button>
          ))}
        </SpaceBetween>
      </div>
    </FormField>
  );
}

function RoutingPolicyField({ values, onChange }: RecordFieldProps) {
  // An alias can't have the policy, as its own field says
  const options = POLICY_OPTIONS.map((option) =>
    option.value === 'multivalue' && values.isAlias
      ? { ...option, disabled: true, disabledReason: 'An alias record cannot have this policy.' }
      : option,
  );
  return (
    <FormField label="Routing policy" info={<InfoLink topic="Routing policy" />} stretch>
      <Select
        options={options}
        selectedOption={options.find((option) => option.value === values.policy) ?? null}
        onChange={({ detail }) =>
          onChange({ policy: detail.selectedOption.value as RoutingPolicy })
        }
      />
    </FormField>
  );
}

function RecordIdField({ values, errors, onChange }: RecordFieldProps) {
  return (
    <FormField
      label="Record ID"
      info={<InfoLink topic="Record ID" />}
      errorText={errors.recordId}
      stretch
    >
      <Input
        value={values.recordId}
        placeholder="US West load balancer"
        onChange={({ detail }) => onChange({ recordId: detail.value })}
      />
    </FormField>
  );
}

function EvaluateTargetHealthField({ values, onChange }: RecordFieldProps) {
  return (
    <FormField label="Evaluate target health">
      <Toggle
        checked={values.evaluateTargetHealth}
        onChange={({ detail }) => onChange({ evaluateTargetHealth: detail.checked })}
      >
        {values.evaluateTargetHealth ? 'Yes' : 'No'}
      </Toggle>
    </FormField>
  );
}

interface RecordFieldsProps extends RecordFieldProps, ZoneRecords {
  /** Side by side on the create page, below each other in the side panel. */
  columns: 1 | 2;
  /** The NS and SOA records of the zone keep their name, type and routing. */
  hasFixedIdentity?: boolean;
  /** Only a new record can be protected here. A protected one can't be edited. */
  hasProtection?: boolean;
}

/** The fields of one record, for the create page and for the edit panel. */
export function RecordFields({
  columns,
  hasFixedIdentity = false,
  hasProtection = false,
  zone,
  records,
  ...props
}: RecordFieldsProps) {
  const { values, errors, onChange } = props;
  const { isAlias, policy, type } = values;
  const hasPolicy = policy !== 'simple';
  const cells: ReactElement[] = [];
  if (!isAlias) cells.push(<TtlField key="ttl" {...props} />);
  if (!hasFixedIdentity) cells.push(<RoutingPolicyField key="policy" {...props} />);
  if (isAlias) cells.push(<EvaluateTargetHealthField key="evaluate-target-health" {...props} />);
  cells.push(...policyFields(props));
  if (hasPolicy) {
    cells.push(
      <HealthCheckField
        key="health-check"
        value={values.healthCheckId}
        isRecommended={policy === 'az-affinity'}
        onChange={(healthCheckId) => onChange({ healthCheckId })}
      />,
      <RecordIdField key="record-id" {...props} />,
    );
  }

  function changeType(newType: RecordType): void {
    const keepsEndpoint = endpointsFor(newType).some(
      (endpoint) => endpoint !== 'record' && endpoint === values.aliasEndpoint,
    );
    onChange({
      type: newType,
      // A record of another type is another target, and most types have only that kind
      ...(!keepsEndpoint && { aliasEndpoint: null, aliasTarget: null }),
    });
  }

  return (
    <SpaceBetween size="l">
      <ColumnLayout columns={columns}>
        <FormField
          label="Record name"
          info={<InfoLink topic="Record name" />}
          constraintText="Keep blank to create a record for the root domain."
          errorText={errors.subdomain}
          stretch
        >
          <div className="pg-r53-field-row pg-r53-field-row-halves">
            <Input
              value={values.subdomain}
              placeholder="subdomain"
              spellcheck={false}
              disabled={hasFixedIdentity}
              onChange={({ detail }) => onChange({ subdomain: detail.value })}
            />
            <Box padding={{ top: 'xxs' }}>
              {columns === 1 ? '.' : ''}
              {zone.name}
            </Box>
          </div>
        </FormField>
        <FormField label="Record type" info={<InfoLink topic="Record type" />} stretch>
          <Select
            filteringType="auto"
            disabled={hasFixedIdentity}
            options={TYPE_OPTIONS}
            selectedOption={{ value: type, label: recordTypeLabel(type) }}
            onChange={({ detail }) => changeType(detail.selectedOption.value as RecordType)}
          />
        </FormField>
      </ColumnLayout>
      {!hasFixedIdentity && (
        <Toggle
          checked={isAlias}
          disabled={policy === 'multivalue'}
          description={
            policy === 'multivalue'
              ? "You can't use an alias record with multivalue routing policy."
              : undefined
          }
          onChange={({ detail }) => onChange({ isAlias: detail.checked })}
        >
          Alias
        </Toggle>
      )}
      {isAlias ? (
        <AliasFields {...props} zone={zone} records={records} />
      ) : (
        <FormField
          label="Value"
          info={<InfoLink topic="Value" />}
          constraintText="Enter multiple values on separate lines."
          errorText={errors.valueText}
          stretch
        >
          <Textarea
            value={values.valueText}
            rows={VALUE_ROWS}
            placeholder={valuePlaceholder(type)}
            spellcheck={false}
            onChange={({ detail }) => onChange({ valueText: detail.value })}
          />
        </FormField>
      )}
      <ColumnLayout columns={columns}>{cells}</ColumnLayout>
      {hasProtection && (
        <FormField label="Record protection" info={<InfoLink topic="Record protection" />}>
          <Checkbox
            checked={values.isProtected}
            description="Prevent the record from being modified or deleted. The record protection must be removed to make changes to the record."
            onChange={({ detail }) => onChange({ isProtected: detail.checked })}
          >
            Enable record protection
          </Checkbox>
        </FormField>
      )}
    </SpaceBetween>
  );
}
