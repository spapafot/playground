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
import { useInternetGatewayActions } from './InternetGatewayActions';
import { InternetGatewayDetailsContainer } from './InternetGatewayDetailsContainer';
import type { InternetGatewaySummary } from './internet-gateways-api';
import { useInternetGateway } from './internet-gateways-queries';

function TagsTab({ internetGateway }: { internetGateway: InternetGatewaySummary }) {
  const [isManaging, setIsManaging] = useState(false);
  return (
    <>
      <TagsTable
        tags={Object.fromEntries(internetGateway.tags.map((tag) => [tag.key, tag.value]))}
        actions={<Button onClick={() => setIsManaging(true)}>Manage tags</Button>}
      />
      {isManaging && (
        <VpcManageTagsModal
          resourceId={internetGateway.internetGatewayId}
          tags={internetGateway.tags}
          invalidates={['internet-gateways', 'vpcs']}
          onDismiss={() => setIsManaging(false)}
        />
      )}
    </>
  );
}

export function InternetGatewayDetailPage() {
  const { internetGatewayId = '' } = useParams();
  const navigate = useNavigate();
  const { data, error, isPending, refetch } = useInternetGateway(internetGatewayId);
  const actions = useInternetGatewayActions({
    internetGateway: data,
    onDeleted: () => navigate(vpcPaths.internetGateways),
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
          {internetGatewayId}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {isMissingResource(error) ? (
          <NotFoundState
            title="Internet gateway not found"
            message={`The internet gateway ${internetGatewayId} does not exist in this Region.`}
            backHref={vpcPaths.internetGateways}
            backText="Back to Internet gateways"
          />
        ) : (
          error && (
            <ResourceErrorAlert
              error={error}
              resourceLabel="internet gateway"
              onRetry={() => void refetch()}
            />
          )
        )}
        {isPending && <LoadingState text="Loading internet gateway" />}
        {data && <InternetGatewayDetailsContainer internetGateway={data} />}
        {data && (
          <Tabs
            ariaLabel="Internet gateway details tabs"
            tabs={[{ id: 'tags', label: 'Tags', content: <TagsTab internetGateway={data} /> }]}
          />
        )}
      </SpaceBetween>
      {actions.modals}
    </ContentLayout>
  );
}
