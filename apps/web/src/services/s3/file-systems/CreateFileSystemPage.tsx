import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { bucketUri } from '../../../components/s3-location';
import { S3LocationField } from '../../../components/S3LocationField';
import { serviceRoleError, suggestRoleName } from '../../../components/service-role';
import { ServiceRoleField } from '../../../components/ServiceRoleField';
import { useNotifications } from '../../../shell/notifications';
import { VpcSelect } from '../../ec2/components/VpcSelect';
import { useSubnets } from '../../ec2/shared/network-queries';
import { CreateTagsSection } from '../shared/CreateTagsSection';
import { NAME_TAG_KEY, nameTagOf, withNameTag } from './file-system-name-tag';
import { oneSubnetPerZone, parseSourceUri } from './file-system-text';
import { BUCKET_PARAM, fileSystemPaths } from './file-systems-paths';
import { FILES_ROLE_SERVICE_ID, useCreateFileSystem } from './file-systems-queries';
import { useTagDrafts } from '../shared/use-tag-drafts';

const FILES_PRINCIPAL = 'elasticfilesystem.amazonaws.com';
const ROLE_NAME_PREFIX = 'S3FilesRole';

function useSubnetIdsOfVpc(vpcId: string | null) {
  const subnets = useSubnets();
  const subnetsOfVpc = (subnets.data ?? []).filter((subnet) => subnet.vpcId === vpcId);
  return {
    subnetIds: oneSubnetPerZone(subnetsOfVpc).map(({ subnetId }) => subnetId),
    isPending: subnets.isPending,
  };
}

export function CreateFileSystemPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const createFileSystem = useCreateFileSystem();
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [name, setName] = useState('');
  const [sourceUri, setSourceUri] = useState(() => {
    const bucketName = searchParams.get(BUCKET_PARAM);
    return bucketName ? bucketUri(bucketName) : '';
  });
  const [vpcId, setVpcId] = useState<string | null>(null);
  const [role, setRole] = useState<Parameters<typeof serviceRoleError>[0]>({
    mode: 'new',
    roleName: defaultRoleName,
  });
  const [isSubmitted, setIsSubmitted] = useState(false);
  const tagDrafts = useTagDrafts(isSubmitted, nameTagOf(name));
  const { subnetIds, isPending: isLoadingSubnets } = useSubnetIdsOfVpc(vpcId);
  const source = parseSourceUri(sourceUri);
  const errors = {
    source: source ? undefined : 'Enter an S3 URI, such as s3://bucket/prefix/.',
    vpc: vpcId ? undefined : 'Choose a VPC.',
    role: serviceRoleError(role),
  };
  const shown = isSubmitted ? errors : undefined;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (!source || errors.vpc || errors.role || tagDrafts.hasErrors || isLoadingSubnets) return;
    createFileSystem.mutate(
      {
        bucketName: source.bucketName,
        ...(source.prefix ? { prefix: source.prefix } : {}),
        role,
        subnetIds,
        ...withNameTag(name, tagDrafts.optionalTagMap().tags),
      },
      {
        onSuccess: ({ fileSystem, warnings }) => {
          notify({
            type: 'success',
            content: `Successfully created file system "${fileSystem.id}"`,
          });
          if (warnings.length > 0) {
            notify({
              type: 'warning',
              header: 'Some access points or mount targets were not created',
              content: warnings.join(' '),
            });
          }
          navigate(fileSystemPaths.detail(fileSystem.id));
        },
      },
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="A file system shows the objects of a bucket or prefix as files. Changes are written back to the bucket."
        >
          Create file system
        </Header>
      }
    >
      <form onSubmit={submit}>
        <Form
          errorText={createFileSystem.error?.message}
          actions={
            <FormActions
              submitLabel="Create file system"
              isSubmitting={createFileSystem.isPending}
              onCancel={() => navigate(fileSystemPaths.list)}
            />
          }
        >
          <SpaceBetween size="l">
            <Container header={<Header variant="h2">General configuration</Header>}>
              <SpaceBetween size="l">
                <FormField
                  label="S3 bucket or prefix"
                  description="The objects to show as files."
                  constraintText="The bucket must have Bucket Versioning enabled."
                  errorText={shown?.source}
                  stretch
                >
                  <S3LocationField
                    serviceId="s3"
                    value={sourceUri}
                    onChange={setSourceUri}
                    ariaLabel="S3 bucket or prefix"
                  />
                </FormField>
                <FormField
                  label={
                    <span>
                      File system name - <i>optional</i>
                    </span>
                  }
                  constraintText={`Saved as the tag "${NAME_TAG_KEY}".`}
                >
                  <Input value={name} onChange={({ detail }) => setName(detail.value)} />
                </FormField>
              </SpaceBetween>
            </Container>
            <Container
              header={
                <Header
                  variant="h2"
                  description="The network that your compute resources connect to the file system from."
                >
                  Network
                </Header>
              }
            >
              <FormField
                label="Virtual Private Cloud (VPC)"
                constraintText={
                  vpcId && !isLoadingSubnets
                    ? `Creates ${subnetIds.length} mount target${subnetIds.length === 1 ? '' : 's'}, one in each Availability Zone with a subnet.`
                    : undefined
                }
                errorText={shown?.vpc}
              >
                <VpcSelect selectedVpcId={vpcId} onChange={setVpcId} selectDefault />
              </FormField>
            </Container>
            <Container
              header={
                <Header
                  variant="h2"
                  description="S3 Files assumes this role to keep the file system and the bucket in step. A new role has no permission policy, because the emulator does not check one."
                >
                  IAM role
                </Header>
              }
            >
              <ServiceRoleField
                value={role}
                onChange={setRole}
                defaultRoleName={defaultRoleName}
                errorText={shown?.role}
                serviceId={FILES_ROLE_SERVICE_ID}
                servicePrincipal={FILES_PRINCIPAL}
              />
            </Container>
            <CreateTagsSection
              resourceLabel="file systems"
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
