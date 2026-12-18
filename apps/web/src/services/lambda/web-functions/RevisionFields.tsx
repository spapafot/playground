import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { S3LocationField } from '../../../components/S3LocationField';
import { EnvironmentEditor } from '../components/EnvironmentEditor';
import { useNetworkConnectors } from '../network-connectors/network-connectors-api';
import { WEB_RUNTIME_OPTIONS } from './web-format';
import type { RevisionDraft, RevisionErrors } from './web-function-form';

const NO_CONNECTOR: SelectProps.Option = { value: '', label: 'None' };

interface RevisionFieldsProps {
  value: RevisionDraft;
  errors: RevisionErrors;
  onChange: (changes: Partial<RevisionDraft>) => void;
}

/** The code and runtime of a revision. */
export function CodeFields({ value, errors, onChange }: RevisionFieldsProps) {
  const runtime =
    WEB_RUNTIME_OPTIONS.find((option) => option.value === value.runtime) ?? WEB_RUNTIME_OPTIONS[0];
  return (
    <SpaceBetween size="l">
      <FormField
        label="Code location"
        description="A .zip file in Amazon S3 with a web server that listens on the PORT environment variable."
        errorText={errors.s3Uri}
      >
        <S3LocationField
          serviceId="lambda"
          value={value.s3Uri}
          ariaLabel="Code location"
          placeholder="s3://bucket/app.zip"
          invalid={errors.s3Uri !== undefined}
          onChange={(s3Uri) => onChange({ s3Uri })}
        />
      </FormField>
      <FormField
        label="Runtime"
        description="Only Node.js runtimes serve requests in the emulator."
      >
        <Select
          ariaLabel="Runtime"
          selectedOption={runtime ?? null}
          options={WEB_RUNTIME_OPTIONS}
          onChange={({ detail }) => onChange({ runtime: detail.selectedOption.value ?? '' })}
        />
      </FormField>
    </SpaceBetween>
  );
}

/** Description, timeout, environment variables and the network connector of a revision. */
export function ServiceFields({ value, errors, onChange }: RevisionFieldsProps) {
  const connectors = useNetworkConnectors('WebFunction');
  const connectorOptions: SelectProps.Option[] = [
    NO_CONNECTOR,
    // Web Functions take a connector version; a new revision gets the latest one
    ...(connectors.data ?? [])
      .filter((connector) => connector.state === 'ACTIVE' && connector.latestVersion !== null)
      .map((connector) => ({
        value: `${connector.arn}:${connector.latestVersion}`,
        label: connector.name,
        description: `${connector.id}, version ${connector.latestVersion}`,
      })),
  ];
  // The latest revision may use an older connector version, which stays until changed
  if (
    value.networkConnectorArn &&
    !connectorOptions.some((option) => option.value === value.networkConnectorArn)
  ) {
    connectorOptions.push({ value: value.networkConnectorArn, label: value.networkConnectorArn });
  }
  return (
    <SpaceBetween size="l">
      <FormField label="Description - optional">
        <Input
          value={value.description}
          ariaLabel="Description"
          onChange={({ detail }) => onChange({ description: detail.value })}
        />
      </FormField>
      <FormField
        label="Timeout"
        description="The longest a request may take, in seconds."
        errorText={errors.timeoutSeconds}
      >
        <Input
          type="number"
          inputMode="numeric"
          value={value.timeoutSeconds}
          ariaLabel="Timeout"
          onChange={({ detail }) => onChange({ timeoutSeconds: detail.value })}
        />
      </FormField>
      <FormField label="Environment variables" errorText={errors.environment}>
        <EnvironmentEditor
          rows={value.environment}
          onChange={(environment) => onChange({ environment })}
        />
      </FormField>
      <FormField
        label="Network connector - optional"
        description="Sends the outbound traffic through your VPC."
      >
        <Select
          ariaLabel="Network connector"
          statusType={connectors.isPending ? 'loading' : 'finished'}
          selectedOption={
            connectorOptions.find((option) => option.value === value.networkConnectorArn) ??
            NO_CONNECTOR
          }
          options={connectorOptions}
          onChange={({ detail }) =>
            onChange({ networkConnectorArn: detail.selectedOption.value ?? '' })
          }
        />
      </FormField>
    </SpaceBetween>
  );
}
