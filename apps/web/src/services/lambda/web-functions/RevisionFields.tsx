import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { S3LocationField } from '../../../components/S3LocationField';
import { useNetworkConnectors } from '../network-connectors/network-connectors-api';
import { WEB_RUNTIME_OPTIONS } from './web-format';
import type { EnvironmentRow, RevisionDraft, RevisionErrors } from './web-function-form';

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
  const connectors = useNetworkConnectors();
  const connectorOptions: SelectProps.Option[] = [
    NO_CONNECTOR,
    ...(connectors.data ?? []).map((connector) => ({
      value: connector.arn,
      label: connector.name,
      description: connector.id,
    })),
  ];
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
        <AttributeEditor<EnvironmentRow>
          items={value.environment}
          addButtonText="Add environment variable"
          removeButtonText="Remove"
          empty="No environment variables."
          onAddButtonClick={() =>
            onChange({ environment: [...value.environment, { key: '', value: '' }] })
          }
          onRemoveButtonClick={({ detail }) =>
            onChange({
              environment: value.environment.filter((_row, index) => index !== detail.itemIndex),
            })
          }
          definition={[
            {
              label: 'Key',
              control: (row, index) => (
                <Input
                  value={row.key}
                  ariaLabel={`Key ${index + 1}`}
                  onChange={({ detail }) =>
                    onChange({
                      environment: value.environment.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, key: detail.value } : item,
                      ),
                    })
                  }
                />
              ),
            },
            {
              label: 'Value',
              control: (row, index) => (
                <Input
                  value={row.value}
                  ariaLabel={`Value ${index + 1}`}
                  onChange={({ detail }) =>
                    onChange({
                      environment: value.environment.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, value: detail.value } : item,
                      ),
                    })
                  }
                />
              ),
            },
          ]}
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
