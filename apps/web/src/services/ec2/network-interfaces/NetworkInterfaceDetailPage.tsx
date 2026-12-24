import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsTable } from '../../../components/TagsTable';
import { DetailTabs } from '../../vpc/components/DetailTabs';
import { FlowLogsTab } from '../../vpc/flow-logs/FlowLogsTab';
import { ManageTagsModal } from '../components/ManageTagsModal';
import { ec2Paths } from '../ec2-paths';
import { NetworkInterfaceActions } from './NetworkInterfaceActions';
import { NetworkInterfaceDetailsContainer } from './NetworkInterfaceDetailsContainer';
import { useNetworkInterface } from './network-interfaces-queries';

export function NetworkInterfaceDetailPage() {
  const { networkInterfaceId = '' } = useParams();
  const navigate = useNavigate();
  const { data, error, isPending, refetch } = useNetworkInterface(networkInterfaceId);
  const [isManagingTags, setIsManagingTags] = useState(false);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Network interface" />}
          actions={
            <NetworkInterfaceActions
              selected={data ? [data] : []}
              onDeleted={() => navigate(ec2Paths.networkInterfaces)}
            />
          }
        >
          {networkInterfaceId}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {isNotFound(error) ? (
          <NotFoundState
            title="Network interface not found"
            message={`The network interface ${networkInterfaceId} does not exist in this Region.`}
            backHref={ec2Paths.networkInterfaces}
            backText="Back to Network interfaces"
          />
        ) : (
          error && (
            <ResourceErrorAlert
              error={error}
              resourceLabel="network interface"
              onRetry={() => void refetch()}
            />
          )
        )}
        {isPending && <LoadingState text="Loading network interface" />}
        {data && <NetworkInterfaceDetailsContainer networkInterface={data} />}
        {data && (
          <DetailTabs
            ariaLabel="Network interface details tabs"
            tabs={[
              {
                id: 'flow-logs',
                label: 'Flow logs',
                content: <FlowLogsTab resourceId={data.networkInterfaceId} />,
              },
              {
                id: 'tags',
                label: 'Tags',
                content: (
                  <TagsTable
                    tags={Object.fromEntries(data.tags.map((tag) => [tag.key, tag.value]))}
                    actions={<Button onClick={() => setIsManagingTags(true)}>Manage tags</Button>}
                  />
                ),
              },
            ]}
          />
        )}
      </SpaceBetween>
      {isManagingTags && data && (
        <ManageTagsModal
          resourceId={data.networkInterfaceId}
          tags={data.tags}
          invalidates={['network-interfaces']}
          onDismiss={() => setIsManagingTags(false)}
        />
      )}
    </ContentLayout>
  );
}
