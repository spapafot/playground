import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ManageTagsModal } from '../components/ManageTagsModal';
import { ec2Paths } from '../ec2-paths';
import { DeleteSecurityGroupsModal } from './DeleteSecurityGroupsModal';
import { SecurityGroupOverview } from './SecurityGroupDetails';
import { copySecurityGroupPath, staleRulesPath } from './security-group-paths';
import { useSecurityGroup } from './security-groups-queries';

type DetailModal = 'tags' | 'delete' | null;

export function SecurityGroupDetailPage() {
  const { groupId = '' } = useParams();
  const navigate = useNavigate();
  const { data: group, error, isPending, refetch } = useSecurityGroup(groupId);
  const [modal, setModal] = useState<DetailModal>(null);

  function onAction(id: string): void {
    if (id === 'edit-inbound') navigate(ec2Paths.editInboundRules(groupId));
    if (id === 'edit-outbound') navigate(ec2Paths.editOutboundRules(groupId));
    if (id === 'copy') navigate(copySecurityGroupPath(groupId));
    if (id === 'stale') navigate(staleRulesPath(group?.vpcId));
    if (id === 'tags' || id === 'delete') setModal(id);
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <ButtonDropdown
              disabled={!group}
              items={[
                { id: 'edit-inbound', text: 'Edit inbound rules' },
                { id: 'edit-outbound', text: 'Edit outbound rules' },
                { id: 'tags', text: 'Manage tags' },
                { id: 'stale', text: 'Manage stale rules' },
                { id: 'copy', text: 'Copy to new security group' },
                { id: 'delete', text: 'Delete security groups' },
              ]}
              onItemClick={({ detail }) => onAction(detail.id)}
            >
              Actions
            </ButtonDropdown>
          }
        >
          {group ? `${group.groupId} - ${group.groupName}` : groupId}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {isNotFound(error) ? (
          <NotFoundState
            title="Security group not found"
            message={`The security group ${groupId} does not exist in this Region.`}
            backHref={ec2Paths.securityGroups}
            backText="Back to Security Groups"
          />
        ) : (
          error && (
            <ResourceErrorAlert
              error={error}
              resourceLabel="security group"
              onRetry={() => void refetch()}
            />
          )
        )}
        {isPending && <LoadingState text="Loading security group" />}
        {group && <SecurityGroupOverview group={group} onRefresh={() => void refetch()} />}
      </SpaceBetween>
      {modal === 'tags' && group && (
        <ManageTagsModal
          resourceId={group.groupId}
          tags={group.tags}
          invalidates={['security-groups']}
          onDismiss={() => setModal(null)}
        />
      )}
      {modal === 'delete' && group && (
        <DeleteSecurityGroupsModal
          groups={[group]}
          onDismiss={() => setModal(null)}
          onDeleted={() => navigate(ec2Paths.securityGroups)}
        />
      )}
    </ContentLayout>
  );
}
