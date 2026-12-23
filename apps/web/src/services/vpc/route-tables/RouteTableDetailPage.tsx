import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsTable } from '../../../components/TagsTable';
import { VpcManageTagsModal } from '../components/VpcManageTagsModal';
import { isMissingResource } from '../components/missing-resource';
import { VPC_SEARCH_PARAMS, vpcPaths, type RouteTableDetailTab } from '../vpc-paths';
import { EdgeAssociationsTab } from './EdgeAssociationsTab';
import { useRouteTableActions } from './RouteTableActions';
import { RouteTableDetailsContainer } from './RouteTableDetailsContainer';
import type { RouteTableDetail } from './route-table-types';
import { useRouteTable } from './route-tables-queries';
import { RoutePropagationTab } from './RoutePropagationTab';
import { RoutesTable } from './RoutesTable';
import { SubnetAssociationsTab } from './SubnetAssociationsTab';

const TAB_IDS: readonly RouteTableDetailTab[] = [
  'routes',
  'subnet-associations',
  'edge-associations',
  'route-propagation',
  'tags',
];
const DEFAULT_TAB: RouteTableDetailTab = 'routes';

function readTab(searchParams: URLSearchParams): RouteTableDetailTab {
  const tab = searchParams.get(VPC_SEARCH_PARAMS.tab);
  return TAB_IDS.find((id) => id === tab) ?? DEFAULT_TAB;
}

function TagsTab({ routeTable }: { routeTable: RouteTableDetail }) {
  const [isManaging, setIsManaging] = useState(false);
  return (
    <>
      <TagsTable
        tags={Object.fromEntries(routeTable.tags.map((tag) => [tag.key, tag.value]))}
        actions={<Button onClick={() => setIsManaging(true)}>Manage tags</Button>}
      />
      {isManaging && (
        <VpcManageTagsModal
          resourceId={routeTable.routeTableId}
          tags={routeTable.tags}
          invalidates={['route-tables', 'subnets', 'vpcs']}
          onDismiss={() => setIsManaging(false)}
        />
      )}
    </>
  );
}

/**
 * Route table details: Details, then the Routes, Subnet associations, Edge associations, Route
 * propagation and Tags tabs (the captured Related resources tab is not built).
 */
export function RouteTableDetailPage() {
  const { routeTableId = '' } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const activeTab = readTab(searchParams);
  const { data, error, isPending, refetch } = useRouteTable(routeTableId);
  const actions = useRouteTableActions({
    routeTable: data,
    onDeleted: () => navigate(vpcPaths.routeTables),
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
          {routeTableId}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {isMissingResource(error) ? (
          <NotFoundState
            title="Route table not found"
            message={`The route table ${routeTableId} does not exist in this Region.`}
            backHref={vpcPaths.routeTables}
            backText="Back to Route tables"
          />
        ) : (
          error && (
            <ResourceErrorAlert
              error={error}
              resourceLabel="route table"
              onRetry={() => void refetch()}
            />
          )
        )}
        {isPending && <LoadingState text="Loading route table" />}
        {data && <RouteTableDetailsContainer routeTable={data} />}
        {data && (
          <Tabs
            ariaLabel="Route table details tabs"
            activeTabId={activeTab}
            onChange={({ detail }) =>
              navigate(
                vpcPaths.routeTable(routeTableId, detail.activeTabId as RouteTableDetailTab),
                {
                  replace: true,
                },
              )
            }
            tabs={[
              { id: 'routes', label: 'Routes', content: <RoutesTable routeTable={data} /> },
              {
                id: 'subnet-associations',
                label: 'Subnet associations',
                content: <SubnetAssociationsTab routeTable={data} />,
              },
              {
                id: 'edge-associations',
                label: 'Edge associations',
                content: <EdgeAssociationsTab routeTable={data} />,
              },
              {
                id: 'route-propagation',
                label: 'Route propagation',
                content: <RoutePropagationTab routeTable={data} />,
              },
              { id: 'tags', label: 'Tags', content: <TagsTab routeTable={data} /> },
            ]}
          />
        )}
      </SpaceBetween>
      {actions.modals}
    </ContentLayout>
  );
}
