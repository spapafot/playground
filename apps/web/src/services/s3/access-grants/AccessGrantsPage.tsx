import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DEFAULT_REGION } from '../../../config';
import { formatDateTime, formatRegion } from '../../../utils/format';
import { PolicySection } from '../shared/PolicySection';
import { ResourceTagsSection } from '../shared/ResourceTagsSection';
import { useTabParam } from '../shared/use-tab-param';
import { ACCESS_GRANTS_TAB_IDS, accessGrantsPaths } from './access-grants-paths';
import {
  useAccessGrantsInstance,
  useDeleteAccessGrantsPolicy,
  useSetAccessGrantsTags,
} from './access-grants-queries';
import type { AccessGrantsInstance } from './access-grants-types';
import { CreateInstanceModal, DeleteInstanceModal } from './AccessGrantsModals';
import { GrantsTab } from './GrantsTab';
import { LocationsTab } from './LocationsTab';

function PropertiesTab({ instance }: { instance: AccessGrantsInstance }) {
  const setTags = useSetAccessGrantsTags();

  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Instance overview</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'AWS Region', value: formatRegion(DEFAULT_REGION) },
            {
              label: 'Amazon Resource Name (ARN)',
              value: <CopyableValue label="Instance ARN" value={instance.arn} />,
            },
            { label: 'Creation date', value: formatDateTime(instance.creationDate) },
          ]}
        />
      </Container>
      <ResourceTagsSection
        resourceType="S3 Access Grants instance"
        tags={instance.tags}
        mutation={setTags}
      />
    </SpaceBetween>
  );
}

function PermissionsTab({ instance }: { instance: AccessGrantsInstance }) {
  const deletePolicy = useDeleteAccessGrantsPolicy();

  return (
    <PolicySection
      title="Resource policy"
      description="The resource policy, written in JSON, shares the S3 Access Grants instance with other accounts."
      policy={instance.policy}
      editPath={accessGrantsPaths.editPolicy}
      deleteMutation={deletePolicy}
    />
  );
}

function InstanceTabs({ instance }: { instance: AccessGrantsInstance }) {
  const { activeTabId, openTab } = useTabParam(ACCESS_GRANTS_TAB_IDS);

  return (
    <Tabs
      ariaLabel="S3 Access Grants sections"
      activeTabId={activeTabId}
      onChange={({ detail }) => openTab(detail.activeTabId)}
      tabs={[
        { id: 'grants', label: 'Grants', content: <GrantsTab /> },
        { id: 'locations', label: 'Locations', content: <LocationsTab /> },
        {
          id: 'properties',
          label: 'Properties',
          content: <PropertiesTab instance={instance} />,
        },
        {
          id: 'permissions',
          label: 'Permissions',
          content: <PermissionsTab instance={instance} />,
        },
      ]}
    />
  );
}

export function AccessGrantsPage() {
  const { data: instance, error, refetch } = useAccessGrantsInstance();
  const [openModal, setOpenModal] = useState<'create' | 'delete' | null>(null);
  const closeModal = () => setOpenModal(null);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="S3 Access Grants gives IAM principals and users or groups of a corporate directory access to buckets and prefixes."
          actions={
            instance && <Button onClick={() => setOpenModal('delete')}>Delete instance</Button>
          }
        >
          S3 Access Grants
        </Header>
      }
    >
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="S3 Access Grants instance"
          onRetry={() => void refetch()}
        />
      )}
      {!error && instance === undefined && (
        <LoadingState text="Loading S3 Access Grants instance" />
      )}
      {instance === null && (
        <Container>
          <EmptyState
            title="No S3 Access Grants instance"
            description="Create an instance, register a location and create grants to its data."
            action={
              <Button variant="primary" onClick={() => setOpenModal('create')}>
                Create S3 Access Grants instance
              </Button>
            }
          />
        </Container>
      )}
      {instance && <InstanceTabs instance={instance} />}
      {openModal === 'create' && <CreateInstanceModal onDismiss={closeModal} />}
      {openModal === 'delete' && <DeleteInstanceModal onDismiss={closeModal} />}
    </ContentLayout>
  );
}
