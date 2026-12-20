import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Toggle from '@cloudscape-design/components/toggle';

import type { IpAddressType } from './api-settings-api';
import type { ApiSettingsErrors, ApiSettingsValues } from './api-settings-form-model';

interface ApiSettingsFieldsProps {
  values: ApiSettingsValues;
  errors: Partial<ApiSettingsErrors>;
  onChange: (changes: Partial<ApiSettingsValues>) => void;
}

/** The settings HTTP and REST APIs share: name, description, IP address type, default endpoint. */
export function ApiSettingsFields({ values, errors, onChange }: ApiSettingsFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="API name" errorText={errors.name}>
        <Input
          value={values.name}
          ariaLabel="API name"
          onChange={({ detail }) => onChange({ name: detail.value })}
        />
      </FormField>
      <FormField
        label={
          <>
            Description - <i>optional</i>
          </>
        }
        errorText={errors.description}
      >
        <Textarea
          value={values.description}
          ariaLabel="Description"
          onChange={({ detail }) => onChange({ description: detail.value })}
        />
      </FormField>
      <FormField label="IP address type">
        <RadioGroup
          value={values.ipAddressType}
          ariaLabel="IP address type"
          items={[
            { value: 'ipv4', label: 'IPv4', description: 'Clients call the API over IPv4.' },
            {
              value: 'dualstack',
              label: 'Dualstack',
              description: 'Clients call the API over IPv4 or IPv6.',
            },
          ]}
          onChange={({ detail }) => onChange({ ipAddressType: detail.value as IpAddressType })}
        />
      </FormField>
      <FormField
        label="Default endpoint"
        description="With the default endpoint off, calls to the API's invoke URLs are refused."
      >
        <Toggle
          checked={values.defaultEndpointActive}
          onChange={({ detail }) => onChange({ defaultEndpointActive: detail.checked })}
        >
          Active
        </Toggle>
      </FormField>
    </SpaceBetween>
  );
}
