import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate, useParams } from 'react-router-dom';

import { DetailTabs } from '../components/DetailTabs';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { TagsTab } from '../components/TagsTab';
import { FlowLogsTab } from '../flow-logs/FlowLogsTab';
import { vpcPaths } from '../vpc-paths';
import { useVpcActions } from './use-vpc-actions';
import { VpcCidrsTab } from './VpcCidrsTab';
import { VpcDetailsContainer } from './VpcDetailsContainer';
import { VpcResourceMapContainer } from './VpcResourceMapContainer';
import { useVpc } from './vpcs-queries';

export function VpcDetailPage() {
  const { vpcId = '' } = useParams();
  const navigate = useNavigate();
  const vpc = useVpc(vpcId);
  const actions = useVpcActions({
    vpc: vpc.data,
    includeCreate: false,
    onDeleted: () => navigate(vpcPaths.vpcs),
  });

  return (
    <>
      <ResourceDetailLayout
        id={vpcId}
        resourceType="VPC"
        query={vpc}
        listHref={vpcPaths.vpcs}
        listTitle="Your VPCs"
        actions={
          <ButtonDropdown
            disabled={!vpc.data}
            items={actions.items}
            expandableGroups
            onItemClick={({ detail }) => actions.onItemClick(detail.id)}
          >
            Actions
          </ButtonDropdown>
        }
      >
        {(loaded) => (
          <SpaceBetween size="l">
            <VpcDetailsContainer vpc={loaded} />
            <DetailTabs
              ariaLabel="VPC details tabs"
              tabs={[
                {
                  id: 'resource-map',
                  label: 'Resource map',
                  content: <VpcResourceMapContainer vpc={loaded} />,
                },
                { id: 'cidrs', label: 'CIDRs', content: <VpcCidrsTab vpc={loaded} /> },
                {
                  id: 'flow-logs',
                  label: 'Flow logs',
                  content: <FlowLogsTab resourceId={loaded.vpcId} />,
                },
                {
                  id: 'tags',
                  label: 'Tags',
                  content: (
                    <TagsTab
                      resourceId={loaded.vpcId}
                      tags={loaded.tags}
                      invalidates={['vpcs', 'subnets']}
                    />
                  ),
                },
              ]}
            />
          </SpaceBetween>
        )}
      </ResourceDetailLayout>
      {actions.modal}
    </>
  );
}
