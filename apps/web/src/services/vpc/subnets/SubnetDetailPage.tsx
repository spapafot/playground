import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsTable } from '../../../components/TagsTable';
import { VpcManageTagsModal } from '../components/VpcManageTagsModal';
import { isMissingResource } from '../components/missing-resource';
import { vpcPaths } from '../vpc-paths';
import { useSubnetActions } from './SubnetActions';
import { SubnetDetailsContainer } from './SubnetDetailsContainer';
import { useVpcSubnet } from './subnets-queries';
import type { SubnetSummary } from './subnet-types';

function TagsTab({ subnet }: { subnet: SubnetSummary }) {
  const [isManaging, setIsManaging] = useState(false);
  return (
    <>
      <TagsTable
        tags={Object.fromEntries(subnet.tags.map((tag) => [tag.key, tag.value]))}
        actions={<Button onClick={() => setIsManaging(true)}>Manage tags</Button>}
      />
      {isManaging && (
        <VpcManageTagsModal
          resourceId={subnet.subnetId}
          tags={subnet.tags}
          invalidates={['subnets', 'route-tables', 'vpcs']}
          onDismiss={() => setIsManaging(false)}
        />
      )}
    </>
  );
}

/**
 * Subnet details: the Details container and the Tags tab. The captured Flow logs, Route table,
 * Network ACL, CIDR reservations, Sharing and Related resources tabs are not built.
 */
export function SubnetDetailPage() {
  const { subnetId = '' } = useParams();
  const navigate = useNavigate();
  const { data, error, isPending, refetch } = useVpcSubnet(subnetId);
  const actions = useSubnetActions({
    subnets: data ? [data] : [],
    onDeleted: () => navigate(vpcPaths.subnets),
  });

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <ButtonDropdown
              disabled={!data}
              items={actions.items}
              onItemClick={({ detail }) => actions.onItemClick(detail.id)}
            >
              Actions
            </ButtonDropdown>
          }
        >
          {subnetId}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {isMissingResource(error) ? (
          <NotFoundState
            title="Subnet not found"
            message={`The subnet ${subnetId} does not exist in this Region.`}
            backHref={vpcPaths.subnets}
            backText="Back to Subnets"
          />
        ) : (
          error && (
            <ResourceErrorAlert
              error={error}
              resourceLabel="subnet"
              onRetry={() => void refetch()}
            />
          )
        )}
        {isPending && <LoadingState text="Loading subnet" />}
        {data && <SubnetDetailsContainer subnet={data} />}
        {data && (
          <Tabs
            ariaLabel="Subnet details tabs"
            tabs={[{ id: 'tags', label: 'Tags', content: <TagsTab subnet={data} /> }]}
          />
        )}
      </SpaceBetween>
      {actions.modals}
    </ContentLayout>
  );
}
