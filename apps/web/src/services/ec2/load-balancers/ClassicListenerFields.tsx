import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CertificateFields } from './CertificateFields';
import {
  CLASSIC_PROTOCOLS,
  instanceProtocolsFor,
  withProtocol,
  type ClassicListenerDraft,
  type ClassicListenerErrors,
} from './classic-listener-draft';
import { isSecureProtocol } from './listener-protocols';

interface ClassicListenerFieldsProps {
  idPrefix: string;
  draft: ClassicListenerDraft;
  errors: ClassicListenerErrors;
  onChange: (draft: ClassicListenerDraft) => void;
}

/** One listener of a Classic Load Balancer, in the create form and in "Add listener". */
export function ClassicListenerFields({
  idPrefix,
  draft,
  errors,
  onChange,
}: ClassicListenerFieldsProps) {
  const protocolField = (
    label: string,
    controlId: string,
    protocols: readonly string[],
    protocol: string,
    onProtocolChange: (protocol: string) => void,
  ) => (
    <FormField label={label} controlId={controlId}>
      <Select
        controlId={controlId}
        options={protocols.map((value) => ({ value, label: value }))}
        selectedOption={{ value: protocol, label: protocol }}
        onChange={({ detail }) => onProtocolChange(detail.selectedOption.value ?? protocol)}
      />
    </FormField>
  );
  const portField = (label: string, field: 'port' | 'instancePort') => (
    <FormField
      label={label}
      controlId={`${idPrefix}-${field}`}
      constraintText="1-65535"
      errorText={errors[field]}
    >
      <Input
        controlId={`${idPrefix}-${field}`}
        type="number"
        inputMode="numeric"
        value={draft[field]}
        onChange={({ detail }) => onChange({ ...draft, [field]: detail.value })}
      />
    </FormField>
  );

  return (
    <SpaceBetween size="l">
      <SpaceBetween direction="horizontal" size="m">
        {protocolField(
          'Listener protocol',
          `${idPrefix}-protocol`,
          CLASSIC_PROTOCOLS,
          draft.protocol,
          (protocol) => onChange(withProtocol(draft, protocol)),
        )}
        {portField('Listener port', 'port')}
        {protocolField(
          'Instance protocol',
          `${idPrefix}-instance-protocol`,
          instanceProtocolsFor(draft.protocol),
          draft.instanceProtocol,
          (instanceProtocol) => onChange({ ...draft, instanceProtocol }),
        )}
        {portField('Instance port', 'instancePort')}
      </SpaceBetween>
      {isSecureProtocol(draft.protocol) && (
        <CertificateFields
          idPrefix={idPrefix}
          description="The certificate that the load balancer shows to clients."
          draft={draft.certificate}
          errors={errors.certificate ?? {}}
          onChange={(certificate) => onChange({ ...draft, certificate })}
        />
      )}
    </SpaceBetween>
  );
}
