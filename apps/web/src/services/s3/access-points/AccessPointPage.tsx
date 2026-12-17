import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { s3Paths } from '../s3-paths';
import { PolicySection } from '../shared/PolicySection';
import { PublicAccessBlockFields } from '../shared/PublicAccessBlockFields';
import { ResourceGuard } from '../shared/ResourceGuard';
import { ResourceTagsSection } from '../shared/ResourceTagsSection';
import { useTabParam } from '../shared/use-tab-param';
import { accessPointPaths } from './access-points-paths';
import {
  useAccessPoint,
  useDeleteAccessPointPolicy,
  useSetAccessPointTags,
} from './access-points-queries';
import type { AccessPointDetail } from './access-points-types';
import { DeleteAccessPointModal } from './DeleteAccessPointModal';

const TAB_IDS = ['properties', 'permissions'] as const;
const POLICY_DESCRIPTION =
  'The access point policy, written in JSON, provides access to the objects stored in the bucket ' +
  "from this access point. Access point policies don't apply to objects owned by other accounts.";
const BLOCK_PUBLIC_ACCESS_DESCRIPTION =
  "These settings apply to this access point only. They can't be changed after the access point " +
  'is created.';

function PropertiesTab({ accessPoint }: { accessPoint: AccessPointDetail }) {
  const setTags = useSetAccessPointTags(accessPoint.name);

  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Access Point overview</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            {
              label: 'Data source name',
              value: (
                <RouterLink href={s3Paths.bucket(accessPoint.bucket)}>
                  {accessPoint.bucket}
                </RouterLink>
              ),
            },
            {
              label: 'Data source owner account ID',
              value: accessPoint.bucketAccountId ?? EMPTY_VALUE,
            },
            {
              label: 'Network origin',
              value:
                accessPoint.networkOrigin === 'VPC' ? 'Virtual private cloud (VPC)' : 'Internet',
            },
            ...(accessPoint.vpcId ? [{ label: 'VPC ID', value: accessPoint.vpcId }] : []),
            { label: 'Creation date', value: formatDateTime(accessPoint.creationDate) },
            {
              label: 'Access Point ARN',
              value: <CopyableValue label="Access Point ARN" value={accessPoint.arn} />,
            },
            {
              label: 'Access Point alias',
              value: accessPoint.alias ? (
                <CopyableValue label="Access Point alias" value={accessPoint.alias} />
              ) : (
                EMPTY_VALUE
              ),
            },
          ]}
        />
      </Container>
      <ResourceTagsSection resourceType="access point" tags={accessPoint.tags} mutation={setTags} />
    </SpaceBetween>
  );
}

function PermissionsTab({ accessPoint }: { accessPoint: AccessPointDetail }) {
  const deletePolicy = useDeleteAccessPointPolicy(accessPoint.name);

  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Permissions overview</Header>}>
        <KeyValuePairs
          items={[
            {
              label: 'Access',
              value: accessPoint.isPolicyPublic ? (
                <StatusIndicator type="warning">Public</StatusIndicator>
              ) : (
                'Access point policy is not public'
              ),
            },
          ]}
        />
      </Container>
      <Container
        header={
          <Header variant="h2" description={BLOCK_PUBLIC_ACCESS_DESCRIPTION}>
            Block Public Access settings for this Access Point
          </Header>
        }
      >
        <PublicAccessBlockFields value={accessPoint.publicAccessBlock} />
      </Container>
      <PolicySection
        title="Access point policy"
        description={POLICY_DESCRIPTION}
        policy={accessPoint.policy}
        editPath={accessPointPaths.editPolicy(accessPoint.name)}
        deleteMutation={deletePolicy}
      />
    </SpaceBetween>
  );
}

export function AccessPointPage() {
  const { accessPoint: name = '' } = useParams();
  const navigate = useNavigate();
  const query = useAccessPoint(name);
  const { activeTabId, openTab } = useTabParam(TAB_IDS);
  const [isDeleting, setIsDeleting] = useState(false);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <Button disabled={!query.data} onClick={() => setIsDeleting(true)}>
              Delete
            </Button>
          }
        >
          {name}
        </Header>
      }
    >
      <ResourceGuard
        resourceType="access point"
        resourceName={name}
        query={query}
        listPath={accessPointPaths.list}
        listText="View all access points"
      >
        {(accessPoint) => (
          <Tabs
            ariaLabel="Access point sections"
            activeTabId={activeTabId}
            onChange={({ detail }) => openTab(detail.activeTabId)}
            tabs={[
              {
                id: 'properties',
                label: 'Properties',
                content: <PropertiesTab accessPoint={accessPoint} />,
              },
              {
                id: 'permissions',
                label: 'Permissions',
                content: <PermissionsTab accessPoint={accessPoint} />,
              },
            ]}
          />
        )}
      </ResourceGuard>
      {isDeleting && (
        <DeleteAccessPointModal
          name={name}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(accessPointPaths.list)}
        />
      )}
    </ContentLayout>
  );
}
