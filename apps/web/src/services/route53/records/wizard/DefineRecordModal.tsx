import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { FormModal } from '../../../../components/FormModal';
import { InfoLink } from '../../../../components/InfoLink';
import type { DnsRecord, HostedZone } from '../../route53-types';
import { type AliasEndpoint, endpointsFor } from '../alias-endpoints';
import {
  aliasNote,
  AliasTargetSelects,
  chooseAliasEndpoint,
  toEndpointOption,
} from '../fields/AliasFields';
import {
  EvaluateTargetHealthField,
  RecordIdField,
  RecordNameField,
  RecordTypeField,
  TtlField,
  ValueTextarea,
} from '../fields/BasicFields';
import type { RecordFieldProps, ZoneRecords } from '../fields/field-props';
import { HealthCheckField } from '../fields/HealthCheckField';
import { policyFields } from '../fields/PolicyFields';
import { validateDraft } from '../record-drafts';
import type { RecordFormValues } from '../record-form';
import { valuePlaceholder } from '../record-values';
import { WIZARD_POLICIES } from './wizard-policies';

const VALUE_OPTION: SelectProps.Option = {
  value: 'value',
  label: 'IP address or another value depending on the record type',
};

/** The wizard asks in one field what the quick form asks with "Alias", "Value" and the target. */
function RouteTrafficField({
  values,
  errors,
  onChange,
  zone,
  records,
}: RecordFieldProps & ZoneRecords) {
  const { isAlias, aliasEndpoint, policy, type } = values;
  // Route 53 has no alias records with the multivalue answer policy
  const endpoints: AliasEndpoint[] = policy === 'multivalue' ? [] : endpointsFor(type);

  function chooseEndpoint(option: SelectProps.Option): void {
    if (option.value === VALUE_OPTION.value) {
      onChange({ isAlias: false, aliasEndpoint: null, aliasTarget: null });
    } else if (option.value !== aliasEndpoint) {
      onChange({
        isAlias: true,
        ...chooseAliasEndpoint(option.value as AliasEndpoint),
      });
    }
  }

  return (
    <FormField
      label="Value/Route traffic to"
      info={<InfoLink topic="Value/Route traffic to" />}
      description="The option that you choose determines how Route 53 responds to DNS queries. For most options, you specify where you want to route internet traffic."
      constraintText={
        isAlias ? aliasNote(aliasEndpoint) : 'Enter multiple values on separate lines.'
      }
      errorText={errors.valueText ?? errors.aliasEndpoint ?? errors.aliasTarget}
      stretch
    >
      <SpaceBetween size="xs">
        <Select
          placeholder="Choose endpoint"
          options={[VALUE_OPTION, ...endpoints.map(toEndpointOption)]}
          selectedOption={isAlias ? aliasEndpoint && toEndpointOption(aliasEndpoint) : VALUE_OPTION}
          onChange={({ detail }) => chooseEndpoint(detail.selectedOption)}
        />
        {isAlias ? (
          <AliasTargetSelects values={values} zone={zone} records={records} onChange={onChange} />
        ) : (
          <ValueTextarea values={values} onChange={onChange} />
        )}
      </SpaceBetween>
    </FormField>
  );
}

interface DefineRecordModalProps {
  zone: HostedZone;
  records: readonly DnsRecord[];
  initialValues: RecordFormValues;
  /** The other new records of the list. */
  others: readonly RecordFormValues[];
  onDefine: (values: RecordFormValues) => void;
  onDismiss: () => void;
}

/** One record of the wizard. It goes into the list, and Route 53 gets it with the others. */
export function DefineRecordModal({
  zone,
  records,
  initialValues,
  others,
  onDefine,
  onDismiss,
}: DefineRecordModalProps) {
  const [values, setValues] = useState(initialValues);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateDraft(values, others, zone);
  const { policy } = values;
  const title = `Define ${WIZARD_POLICIES[policy].adjective} record`;
  const fields: RecordFieldProps = {
    values,
    errors: hasSubmitted ? errors : {},
    onChange: (changes) => setValues((current) => ({ ...current, ...changes })),
  };

  function define(): void {
    setHasSubmitted(true);
    if (Object.keys(errors).length === 0) onDefine(values);
  }

  return (
    <FormModal
      header={title}
      saveLabel={title}
      saving={false}
      onSave={define}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <RecordNameField
          {...fields}
          zoneName={zone.name}
          description={
            <>
              To route traffic to a subdomain, enter the subdomain name. For example, to route
              traffic to blog.example.com, enter <i>blog</i>. If you leave this field blank, the
              default record name is the name of the domain.
            </>
          }
        />
        <RecordTypeField
          {...fields}
          description="The DNS type of the record determines the format of the value that Route 53 returns in response to DNS queries."
          constraintText={`For example: ${valuePlaceholder(values.type)}`}
        />
        <RouteTrafficField {...fields} zone={zone} records={records} />
        {values.isAlias ? (
          <EvaluateTargetHealthField {...fields} />
        ) : (
          <TtlField
            {...fields}
            description={
              'The amount of time, in seconds, that DNS resolvers and web browsers cache the settings in this record. ("TTL" means "time to live.")'
            }
          />
        )}
        {policyFields(fields)}
        {policy !== 'simple' && (
          <HealthCheckField
            value={values.healthCheckId}
            isRecommended={policy === 'az-affinity'}
            onChange={(healthCheckId) => fields.onChange({ healthCheckId })}
          />
        )}
        {policy !== 'simple' && <RecordIdField {...fields} />}
      </SpaceBetween>
    </FormModal>
  );
}
