import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { useAccessControls } from '../cloudfront-queries';
import { CreateAccessControlModal } from '../origin-access/CreateAccessControlModal';
import { domainKindOf, type OriginAccess } from './origin-form';
import type { OriginFieldsProps } from './OriginFields';

const MAX_NAME_LENGTH = 64;

const PUBLIC_DESCRIPTIONS = {
  s3: 'Bucket must allow public access.',
  lambda: 'The authorization type of the function URL must be NONE.',
};
const CONTROL_DESCRIPTIONS = {
  s3: 'Bucket can restrict access to only CloudFront.',
  lambda:
    'CloudFront signs the requests, so the function URL can have the authorization type AWS_IAM.',
};

function accessControlHint(originType: 's3' | 'lambda'): string {
  return originType === 's3'
    ? 'After the save, the page of the distribution has the policy that the bucket needs.'
    : '';
}

/** For a bucket and a function URL: how CloudFront gets access. */
export function OriginAccessField({
  values,
  errors,
  onChange,
  hasIdentity,
}: OriginFieldsProps & {
  /** The origin has an origin access identity, which the form can only keep. */
  hasIdentity: boolean;
}) {
  const controls = useAccessControls();
  const [isCreating, setIsCreating] = useState(false);
  const originType = domainKindOf(values.domainName) === 'function-url' ? 'lambda' : 's3';
  const options = (controls.data ?? [])
    .filter((control) => control.originType === originType)
    .map(({ id, name, description }) => ({ value: id, label: name, description }));
  const selected = values.originAccessControlId;

  return (
    <>
      <SpaceBetween size="l">
        <FormField label="Origin access" info={<InfoLink topic="Origin access" />}>
          <RadioGroup
            value={values.access}
            items={[
              { value: 'public', label: 'Public', description: PUBLIC_DESCRIPTIONS[originType] },
              {
                value: 'control',
                label: 'Origin access control settings (recommended)',
                description: CONTROL_DESCRIPTIONS[originType],
              },
              ...(hasIdentity
                ? [
                    {
                      value: 'identity',
                      label: 'Legacy access identities',
                      description:
                        'Use a CloudFront origin access identity (OAI) to access the S3 bucket.',
                    },
                  ]
                : []),
            ]}
            onChange={({ detail }) => onChange({ access: detail.value as OriginAccess })}
          />
        </FormField>
        {values.access === 'control' && (
          <FormField
            label="Origin access control"
            description="Select an existing origin access control (recommended) or create a new control."
            constraintText={accessControlHint(originType)}
            errorText={errors.originAccessControlId}
            stretch
          >
            <SpaceBetween size="xs">
              <Select
                selectedOption={
                  options.find((option) => option.value === selected) ??
                  (selected ? { value: selected } : null)
                }
                options={options}
                placeholder="Select an origin access control"
                ariaLabel="Origin access control"
                filteringType="auto"
                statusType={
                  controls.isPending ? 'loading' : controls.isError ? 'error' : 'finished'
                }
                loadingText="Loading origin access controls"
                errorText="The origin access controls could not be loaded."
                recoveryText="Retry"
                onLoadItems={() => controls.isError && void controls.refetch()}
                empty="No origin access controls"
                onChange={({ detail }) =>
                  onChange({ originAccessControlId: detail.selectedOption.value ?? null })
                }
              />
              <Button formAction="none" onClick={() => setIsCreating(true)}>
                Create new OAC
              </Button>
            </SpaceBetween>
          </FormField>
        )}
      </SpaceBetween>
      {isCreating && (
        <CreateAccessControlModal
          origin={{
            type: originType,
            suggestedName: values.domainName.trim().slice(0, MAX_NAME_LENGTH),
          }}
          onDismiss={() => setIsCreating(false)}
          onCreated={(id) => onChange({ originAccessControlId: id })}
        />
      )}
    </>
  );
}
