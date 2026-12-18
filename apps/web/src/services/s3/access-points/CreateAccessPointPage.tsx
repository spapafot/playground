import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { JsonEditor } from '../../../components/JsonEditor';
import { useNotifications } from '../../../shell/notifications';
import { getJsonErrorText } from '../../../utils/json';
import { s3Paths } from '../s3-paths';
import { BucketSelect } from '../shared/BucketSelect';
import { CreateTagsSection } from '../shared/CreateTagsSection';
import { blockAllPublicAccess, PublicAccessBlockFields } from '../shared/PublicAccessBlockFields';
import { useTagDrafts } from '../shared/use-tag-drafts';
import { accessPointNameError, vpcIdError } from './access-point-validation';
import { accessPointPaths, BUCKET_PARAM } from './access-points-paths';
import { useCreateAccessPoint } from './access-points-queries';
import type { NetworkOrigin } from './access-points-types';

export function CreateAccessPointPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const createAccessPoint = useCreateAccessPoint();
  const [name, setName] = useState('');
  const presetBucket = searchParams.get(BUCKET_PARAM);
  const [bucket, setBucket] = useState(presetBucket ?? '');
  // Opened from a bucket's Access Points tab, the form goes back there
  const returnPath = presetBucket
    ? s3Paths.bucketTab(presetBucket, 'access-points')
    : accessPointPaths.list;
  const [networkOrigin, setNetworkOrigin] = useState<NetworkOrigin>('Internet');
  const [vpcId, setVpcId] = useState('');
  const [publicAccessBlock, setPublicAccessBlock] = useState(() => blockAllPublicAccess(true));
  const [policy, setPolicy] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const tagDrafts = useTagDrafts(isSubmitted);

  const errors = {
    name: accessPointNameError(name),
    bucket: bucket ? undefined : 'Choose a bucket.',
    vpcId: networkOrigin === 'VPC' ? vpcIdError(vpcId) : undefined,
    policy: getJsonErrorText(policy),
  };
  const hasErrors = Object.values(errors).some(Boolean) || tagDrafts.hasErrors;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (hasErrors) return;
    createAccessPoint.mutate(
      {
        name,
        bucket,
        publicAccessBlock,
        ...(networkOrigin === 'VPC' ? { vpcId } : {}),
        ...(policy.trim() ? { policy } : {}),
        ...tagDrafts.optionalTagMap(),
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully created access point "${name}"` });
          navigate(returnPath);
        },
      },
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="Amazon S3 Access Points simplify managing data access at scale for shared datasets in S3."
        >
          Create access point
        </Header>
      }
    >
      <form onSubmit={submit}>
        <Form
          errorText={createAccessPoint.error?.message}
          actions={
            <FormActions
              submitLabel="Create access point"
              isSubmitting={createAccessPoint.isPending}
              onCancel={() => navigate(returnPath)}
            />
          }
        >
          <SpaceBetween size="l">
            <Container header={<Header variant="h2">Properties</Header>}>
              <SpaceBetween size="l">
                <FormField
                  label="Access Point name"
                  description="Access Point names must be unique within the account for this Region."
                  errorText={isSubmitted ? errors.name : undefined}
                >
                  <Input
                    value={name}
                    placeholder="my-access-point"
                    onChange={({ detail }) => setName(detail.value)}
                  />
                </FormField>
                <FormField
                  label="Data source"
                  description="The bucket that this access point gives access to."
                  errorText={isSubmitted ? errors.bucket : undefined}
                >
                  <BucketSelect value={bucket} onChange={setBucket} ariaLabel="Data source" />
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
                  description="These settings apply to this access point only. You can't change them after the access point is created."
                >
                  Block Public Access settings for this Access Point
                </Header>
              }
            >
              <PublicAccessBlockFields value={publicAccessBlock} onChange={setPublicAccessBlock} />
            </Container>
            <Container
              header={
                <Header
                  variant="h2"
                  description="The access point policy, written in JSON, provides access to the objects stored in the bucket from this access point."
                >
                  Access Point policy - <i>optional</i>
                </Header>
              }
            >
              <JsonEditor
                value={policy}
                onChange={setPolicy}
                ariaLabel="Access point policy"
                errorText={errors.policy}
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
