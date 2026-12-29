import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import type { ReactElement, ReactNode } from 'react';

import { InfoLink } from '../../../../components/InfoLink';
import type { RoutingPolicy } from '../../route53-types';
import { AliasFields } from './AliasFields';
import {
  EvaluateTargetHealthField,
  RecordIdField,
  RecordNameField,
  RecordTypeField,
  TtlField,
  ValueTextarea,
} from './BasicFields';
import type { RecordFieldProps, ZoneRecords } from './field-props';
import { HealthCheckField } from './HealthCheckField';
import { policyFields } from './PolicyFields';
import { POLICY_OPTIONS } from './policy-options';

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

interface RecordFieldsProps extends RecordFieldProps, ZoneRecords {
  /** Side by side on the create page, below each other in the side panel. */
  columns: 1 | 2;
  /** The NS and SOA records of the zone keep their name, type and routing. */
  hasFixedIdentity?: boolean;
  /** Only a new record can be protected here. A protected one can't be edited. */
  hasProtection?: boolean;
  /** What a change of the TTL means for other records. */
  ttlDescription?: ReactNode;
}

/** The fields of one record, for the create page and for the edit panel. */
export function RecordFields({
  columns,
  hasFixedIdentity = false,
  hasProtection = false,
  ttlDescription,
  zone,
  records,
  ...props
}: RecordFieldsProps) {
  const { values, errors, onChange } = props;
  const { isAlias, policy } = values;
  const hasPolicy = policy !== 'simple';
  const cells: ReactElement[] = [];
  if (!isAlias) cells.push(<TtlField key="ttl" {...props} description={ttlDescription} />);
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

  return (
    <SpaceBetween size="l">
      <ColumnLayout columns={columns}>
        <RecordNameField
          {...props}
          zoneName={columns === 1 ? `.${zone.name}` : zone.name}
          disabled={hasFixedIdentity}
        />
        <RecordTypeField {...props} disabled={hasFixedIdentity} />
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
          <ValueTextarea {...props} />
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
