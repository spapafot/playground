import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { JsonEditor } from '../../../components/JsonEditor';
import type { WebsiteProtocol } from '../s3-types';
import type { HostingType, WebsiteDraft, WebsiteErrors } from './website-draft';

const EDITOR_HEIGHT_PX = 240;
const NO_PROTOCOL = 'none';
const RULES_LABEL = 'Redirection rules - optional';

interface WebsiteFieldsProps {
  value: WebsiteDraft;
  onChange: (value: WebsiteDraft) => void;
  errors: WebsiteErrors;
}

function HostFields({ value, onChange, errors }: WebsiteFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Index document"
        description="Specify the home or default page of the website."
        errorText={errors.indexDocument}
      >
        <Input
          value={value.indexDocument}
          placeholder="index.html"
          onChange={({ detail }) => onChange({ ...value, indexDocument: detail.value })}
        />
      </FormField>
      <FormField
        label="Error document - optional"
        description="This is returned when an error occurs."
      >
        <Input
          value={value.errorDocument}
          placeholder="error.html"
          onChange={({ detail }) => onChange({ ...value, errorDocument: detail.value })}
        />
      </FormField>
      <FormField
        label={RULES_LABEL}
        description={
          'Redirection rules, written in JSON, automatically redirect webpage requests for ' +
          'specific content.'
        }
        stretch
      >
        <JsonEditor
          value={value.redirectionRules}
          onChange={(redirectionRules) => onChange({ ...value, redirectionRules })}
          ariaLabel={RULES_LABEL}
          height={EDITOR_HEIGHT_PX}
          errorText={errors.redirectionRules}
        />
      </FormField>
    </SpaceBetween>
  );
}

function RedirectFields({ value, onChange, errors }: WebsiteFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Host name"
        description="Target bucket website address or personal domain."
        errorText={errors.hostName}
      >
        <Input
          value={value.hostName}
          placeholder="example.com"
          onChange={({ detail }) => onChange({ ...value, hostName: detail.value })}
        />
      </FormField>
      <FormField label="Protocol - optional">
        <RadioGroup
          value={value.protocol ?? NO_PROTOCOL}
          items={[
            { value: NO_PROTOCOL, label: 'none' },
            { value: 'http', label: 'http' },
            { value: 'https', label: 'https' },
          ]}
          onChange={({ detail }) =>
            onChange({
              ...value,
              protocol: detail.value === NO_PROTOCOL ? null : (detail.value as WebsiteProtocol),
            })
          }
        />
      </FormField>
    </SpaceBetween>
  );
}

/** The hosting type and the fields it needs. */
export function WebsiteFields(props: WebsiteFieldsProps) {
  const { value, onChange } = props;
  return (
    <SpaceBetween size="l">
      <FormField label="Hosting type">
        <RadioGroup
          value={value.hostingType}
          items={[
            {
              value: 'host',
              label: 'Host a static website',
              description: 'Use the bucket endpoint as the web address.',
            },
            {
              value: 'redirect',
              label: 'Redirect requests for an object',
              description: 'Redirect requests to another bucket or domain.',
            },
          ]}
          onChange={({ detail }) =>
            onChange({ ...value, hostingType: detail.value as HostingType })
          }
        />
      </FormField>
      {value.hostingType === 'host' ? <HostFields {...props} /> : <RedirectFields {...props} />}
    </SpaceBetween>
  );
}
