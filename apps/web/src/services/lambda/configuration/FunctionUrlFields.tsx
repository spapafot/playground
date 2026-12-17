import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import type { FunctionUrlAuthType, FunctionUrlInput, FunctionUrlInvokeMode } from '../lambda-types';

const AUTH_TYPES = [
  {
    value: 'AWS_IAM',
    label: 'AWS_IAM',
    description: 'Only authenticated IAM users and roles can make requests to your function URL.',
  },
  {
    value: 'NONE',
    label: 'NONE',
    description:
      "Lambda won't perform IAM authentication on requests to your function URL. The URL endpoint will be public unless you implement your own authorization logic in your function.",
  },
];

const INVOKE_MODES = [
  {
    value: 'BUFFERED',
    label: 'BUFFERED (default)',
    description: 'Invoke your function using the Invoke API. Payloads are limited to 6 MB.',
  },
  {
    value: 'RESPONSE_STREAM',
    label: 'RESPONSE_STREAM',
    description: 'Stream your function results as they become available.',
  },
];

interface FunctionUrlFieldsProps {
  value: Required<FunctionUrlInput>;
  onChange: (value: Required<FunctionUrlInput>) => void;
}

/** Auth type and invoke mode, for Configure Function URL and Create function. */
export function FunctionUrlFields({ value, onChange }: FunctionUrlFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="Auth type" description="Choose the auth type for your function URL.">
        <RadioGroup
          value={value.authType}
          items={AUTH_TYPES}
          ariaLabel="Auth type"
          onChange={({ detail }) =>
            onChange({ ...value, authType: detail.value as FunctionUrlAuthType })
          }
        />
      </FormField>
      <ExpandableSection headerText="Additional settings">
        <FormField label="Invoke mode" info={<InfoLink topic="Invoke mode" />}>
          <RadioGroup
            value={value.invokeMode}
            items={INVOKE_MODES}
            ariaLabel="Invoke mode"
            onChange={({ detail }) =>
              onChange({ ...value, invokeMode: detail.value as FunctionUrlInvokeMode })
            }
          />
        </FormField>
      </ExpandableSection>
    </SpaceBetween>
  );
}
