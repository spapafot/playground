import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate, useParams } from 'react-router-dom';

import { DetailTabs } from '../components/DetailTabs';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { TagsTab } from '../components/TagsTab';
import { FlowLogsTab } from '../flow-logs/FlowLogsTab';
import { vpcPaths } from '../vpc-paths';
import { CidrReservationsTab } from './CidrReservationsTab';
import { useSubnetActions } from './SubnetActions';
import { SubnetDetailsContainer } from './SubnetDetailsContainer';
import { SubnetNetworkAclTab, SubnetRouteTableTab } from './SubnetNetworkTabs';
import { useVpcSubnet } from './subnets-queries';

/** Subnet details: the Details container and the captured tabs that have a Playground area. */
export function SubnetDetailPage() {
  const { subnetId = '' } = useParams();
  const navigate = useNavigate();
  const subnet = useVpcSubnet(subnetId);
  const actions = useSubnetActions({
    subnets: subnet.data ? [subnet.data] : [],
    onDeleted: () => navigate(vpcPaths.subnets),
  });

  return (
    <>
      <ResourceDetailLayout
        id={subnetId}
        resourceType="subnet"
        query={subnet}
        listHref={vpcPaths.subnets}
        listTitle="Subnets"
        actions={
          <ButtonDropdown
            disabled={!subnet.data}
            items={actions.items}
            onItemClick={({ detail }) => actions.onItemClick(detail.id)}
          >
            Actions
          </ButtonDropdown>
        }
      >
        {(loaded) => (
          <SpaceBetween size="l">
            <SubnetDetailsContainer subnet={loaded} />
            <DetailTabs
              ariaLabel="Subnet details tabs"
              tabs={[
                {
                  id: 'flow-logs',
                  label: 'Flow logs',
                  content: <FlowLogsTab resourceId={loaded.subnetId} />,
                },
                {
                  id: 'route-table',
                  label: 'Route table',
                  content: <SubnetRouteTableTab subnet={loaded} />,
                },
                {
                  id: 'network-acl',
                  label: 'Network ACL',
                  content: <SubnetNetworkAclTab subnet={loaded} />,
                },
                {
                  id: 'cidr-reservations',
                  label: 'CIDR reservations',
                  content: <CidrReservationsTab subnetId={loaded.subnetId} />,
                },
                {
                  id: 'tags',
                  label: 'Tags',
                  content: (
                    <TagsTab
                      resourceId={loaded.subnetId}
                      tags={loaded.tags}
                      invalidates={['subnets', 'route-tables', 'vpcs']}
                    />
                  ),
                },
              ]}
            />
          </SpaceBetween>
        )}
      </ResourceDetailLayout>
      {actions.modals}
    </>
  );
}
