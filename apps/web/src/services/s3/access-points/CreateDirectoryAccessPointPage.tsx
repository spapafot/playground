import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications } from '../../../shell/notifications';
import { useDirectoryBuckets } from '../directory-buckets/directory-buckets-queries';
import { CreateTagsSection } from '../shared/CreateTagsSection';
import { blockAllPublicAccess } from '../shared/PublicAccessBlockFields';
import { useTagDrafts } from '../shared/use-tag-drafts';
import { AccessPointScopeFields } from './AccessPointScopeFields';
import { OPEN_SCOPE_DRAFT, scopeDraftError, toScope } from './access-point-scope-form';
import { accessPointNameError, vpcIdError } from './access-point-validation';
import { BUCKET_PARAM, directoryAccessPointPaths } from './access-points-paths';
import { useCreateAccessPoint } from './access-points-queries';
import type { NetworkOrigin } from './access-points-types';

/** S3 names an access point of a directory bucket "<base name>--<zone ID>--xa-s3". */
function directoryAccessPointName(baseName: string, availabilityZoneId: string): string {
  return `${baseName}--${availabilityZoneId}--xa-s3`;
}

export function CreateDirectoryAccessPointPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const buckets = useDirectoryBuckets();
  const createAccessPoint = useCreateAccessPoint();
  const [bucketName, setBucketName] = useState(searchParams.get(BUCKET_PARAM) ?? '');
  const [baseName, setBaseName] = useState('');
  const [networkOrigin, setNetworkOrigin] = useState<NetworkOrigin>('Internet');
  const [vpcId, setVpcId] = useState('');
  const [scope, setScope] = useState(OPEN_SCOPE_DRAFT);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const tagDrafts = useTagDrafts(isSubmitted);

  const bucket = buckets.data?.find((candidate) => candidate.name === bucketName);
  const zoneId = bucket?.availabilityZoneId ?? '';
  const name = zoneId ? directoryAccessPointName(baseName, zoneId) : baseName;
  const errors = {
    bucket: bucket ? undefined : 'Choose a directory bucket.',
    name: baseName ? accessPointNameError(name) : 'Enter a base name.',
    vpcId: networkOrigin === 'VPC' ? vpcIdError(vpcId) : undefined,
    scope: scopeDraftError(scope),
  };
  const hasErrors = Object.values(errors).some(Boolean) || tagDrafts.hasErrors;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (hasErrors) return;
    createAccessPoint.mutate(
      {
        name,
        bucket: bucketName,
        // Directory buckets always block public access
        publicAccessBlock: blockAllPublicAccess(true),
        scope: toScope(scope),
        ...(networkOrigin === 'VPC' ? { vpcId } : {}),
        ...tagDrafts.optionalTagMap(),
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully created access point "${name}"` });
          navigate(directoryAccessPointPaths.list);
        },
      },
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="An access point is associated with exactly one directory bucket, in the same zone."
        >
          Create access point for directory bucket
        </Header>
      }
    >
      <form onSubmit={submit}>
        <Form
          errorText={createAccessPoint.error?.message}
          actions={
            <FormActions
              submitLabel="Create access point for directory bucket"
              isSubmitting={createAccessPoint.isPending}
              onCancel={() => navigate(directoryAccessPointPaths.list)}
            />
          }
        >
          <SpaceBetween size="l">
            <Container header={<Header variant="h2">Properties</Header>}>
              <SpaceBetween size="l">
                <FormField
                  label="Directory bucket"
                  description="The directory bucket in this account that the access point gives access to."
                  errorText={isSubmitted ? errors.bucket : undefined}
                >
                  <Select
                    selectedOption={bucketName ? { value: bucketName, label: bucketName } : null}
                    options={(buckets.data ?? []).map((candidate) => ({
                      value: candidate.name,
                      label: candidate.name,
                    }))}
                    onChange={({ detail }) => setBucketName(detail.selectedOption.value ?? '')}
                    placeholder="Choose a directory bucket"
                    ariaLabel="Directory bucket"
                    statusType={buckets.isPending ? 'loading' : 'finished'}
                    loadingText="Loading directory buckets"
                    empty="No directory buckets"
                    filteringType="auto"
                  />
                </FormField>
                <FormField
                  label="Access point name"
                  description={
                    zoneId
                      ? `Full access point name: ${name}`
                      : 'S3 adds the zone ID of the bucket and "--xa-s3" to the base name.'
                  }
                  errorText={isSubmitted ? errors.name : undefined}
                >
                  <Input
                    value={baseName}
                    ariaLabel="Base name"
                    placeholder="my-access-point"
                    onChange={({ detail }) => setBaseName(detail.value)}
                  />
                </FormField>
                <FormField label="Network origin">
                  <RadioGroup
                    value={networkOrigin}
                    onChange={({ detail }) => setNetworkOrigin(detail.value as NetworkOrigin)}
                    items={[
                      {
                        value: 'VPC',
                        label: 'Virtual private cloud (VPC)',
                        description:
                          'No internet access. Requests are made over a specified VPC only.',
                      },
                      { value: 'Internet', label: 'Internet' },
                    ]}
                  />
                </FormField>
                {networkOrigin === 'VPC' && (
                  <FormField
                    label="VPC ID"
                    description="The emulator does not check that the VPC exists."
                    errorText={isSubmitted ? errors.vpcId : undefined}
                  >
                    <Input
                      value={vpcId}
                      placeholder="vpc-1234567890abcdef0"
                      onChange={({ detail }) => setVpcId(detail.value)}
                    />
                  </FormField>
                )}
              </SpaceBetween>
            </Container>
            <Container
              header={
                <Header
                  variant="h2"
                  description="Restrict access through the access point to specific prefixes or API operations."
                >
                  Access point scope
                </Header>
              }
            >
              <AccessPointScopeFields
                value={scope}
                onChange={setScope}
                errorText={isSubmitted ? errors.scope : undefined}
              />
            </Container>
            <CreateTagsSection
              resourceLabel="access points"
              tags={tagDrafts.tags}
              keyErrors={tagDrafts.shownErrors}
              onChange={tagDrafts.setTags}
            />
          </SpaceBetween>
        </Form>
      </form>
    </ContentLayout>
  );
}
