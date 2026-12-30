import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { useAccessControls } from '../cloudfront-queries';
import { CreateAccessControlModal } from '../origin-access/CreateAccessControlModal';
import { ACCESS_LABELS, accessFor, type ControlType, type OriginAccess } from './origin-form';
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

function accessControlHint(controlType: ControlType): string {
  return controlType === 's3'
    ? 'After the save, the page of the distribution has the policy that the bucket needs.'
    : '';
}

/** For a bucket and a function URL: how CloudFront gets access. */
export function OriginAccessField({
  values,
  errors,
  onChange,
  controlType,
  hasIdentity,
}: OriginFieldsProps & {
  /** What CloudFront can sign the requests to the domain with. */
  controlType: ControlType;
  /** The origin has an origin access identity, which the form can only keep. */
  hasIdentity: boolean;
}) {
  const controls = useAccessControls();
  const [isCreating, setIsCreating] = useState(false);
  const options = (controls.data ?? [])
    .filter((control) => control.originType === controlType)
    .map(({ id, name, description }) => ({ value: id, label: name, description }));
  const access = accessFor(controlType, values);
  const selected = values.accessControlIds[controlType];

  function selectControl(id: string | null): void {
    onChange({ access, accessControlIds: { ...values.accessControlIds, [controlType]: id } });
  }

  return (
    <>
      <SpaceBetween size="l">
        <FormField label="Origin access" info={<InfoLink topic="Origin access" />}>
          <RadioGroup
            value={access}
            items={[
              {
                value: 'public',
                label: ACCESS_LABELS.public,
                description: PUBLIC_DESCRIPTIONS[controlType],
              },
              {
                value: 'control',
                label: ACCESS_LABELS.control,
                description: CONTROL_DESCRIPTIONS[controlType],
              },
              ...(hasIdentity
                ? [
                    {
                      value: 'identity',
                      label: ACCESS_LABELS.identity,
                      description:
                        'Use a CloudFront origin access identity (OAI) to access the S3 bucket.',
                    },
                  ]
                : []),
            ]}
            onChange={({ detail }) => onChange({ access: detail.value as OriginAccess })}
          />
        </FormField>
        {access === 'control' && (
          <FormField
            label="Origin access control"
            description="Select an existing origin access control (recommended) or create a new control."
            constraintText={accessControlHint(controlType)}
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
                onChange={({ detail }) => selectControl(detail.selectedOption.value ?? null)}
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
            type: controlType,
            suggestedName: values.domainName.trim().slice(0, MAX_NAME_LENGTH),
          }}
          onDismiss={() => setIsCreating(false)}
          onCreated={selectControl}
        />
      )}
    </>
  );
}
