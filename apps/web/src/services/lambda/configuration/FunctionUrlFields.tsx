import Checkbox from '@cloudscape-design/components/checkbox';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import type { FunctionUrlAuthType, FunctionUrlInput, FunctionUrlInvokeMode } from '../lambda-types';
import { CorsFields } from './CorsFields';
import { type CorsErrors, DEFAULT_CORS } from './function-url-cors';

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
  /** Create function only turns CORS on; its settings are edited once the URL exists. */
  hasCorsSettings?: boolean;
  corsErrors?: CorsErrors;
}

/** Auth type, invoke mode and CORS, for Configure Function URL and Create function. */
export function FunctionUrlFields({
  value,
  onChange,
  hasCorsSettings = true,
  corsErrors = {},
}: FunctionUrlFieldsProps) {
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
        <SpaceBetween size="l">
          <Checkbox
            checked={value.cors !== null}
            description={
              hasCorsSettings
                ? 'Use CORS to allow access to your function URL from any domain. You can also use CORS to control access for specific HTTP headers and methods in requests to your function URL.'
                : 'By default, all origins and methods are allowed. You can change the CORS settings after the function is created.'
            }
            onChange={({ detail }) =>
              onChange({ ...value, cors: detail.checked ? DEFAULT_CORS : null })
            }
          >
            Configure cross-origin resource sharing (CORS)
          </Checkbox>
          {hasCorsSettings && value.cors && (
            <CorsFields
              value={value.cors}
              errors={corsErrors}
              onChange={(cors) => onChange({ ...value, cors })}
            />
          )}
        </SpaceBetween>
      </ExpandableSection>
    </SpaceBetween>
  );
}
