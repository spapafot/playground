import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsTable } from '../../../components/TagsTable';
import { isMissingResource } from '../components/missing-resource';
import { VPC_SEARCH_PARAMS, type VpcDetailTab, vpcPaths } from '../vpc-paths';
import { useVpcActions } from './use-vpc-actions';
import { VpcDetailsContainer } from './VpcDetailsContainer';
import { VpcResourceMapContainer } from './VpcResourceMapContainer';
import { useVpc } from './vpcs-queries';
import type { VpcDetail } from './vpcs-types';

const DEFAULT_TAB: VpcDetailTab = 'resource-map';
const TABS: readonly VpcDetailTab[] = ['resource-map', 'tags'];

function tabFrom(value: string | null): VpcDetailTab {
  return TABS.find((tab) => tab === value) ?? DEFAULT_TAB;
}

function toTagMap(vpc: VpcDetail): Record<string, string> {
  return Object.fromEntries(vpc.tags.map((tag) => [tag.key, tag.value]));
}

export function VpcDetailPage() {
  const { vpcId = '' } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = tabFrom(searchParams.get(VPC_SEARCH_PARAMS.tab));
  const vpc = useVpc(vpcId);
  const actions = useVpcActions({
    vpc: vpc.data,
    includeCreate: false,
    onDeleted: () => navigate(vpcPaths.vpcs),
  });

  function selectTab(tab: string): void {
    const next = new URLSearchParams(searchParams);
    if (tab === DEFAULT_TAB) next.delete(VPC_SEARCH_PARAMS.tab);
    else next.set(VPC_SEARCH_PARAMS.tab, tab);
    setSearchParams(next, { replace: true });
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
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
          {vpcId}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {isMissingResource(vpc.error) ? (
          <NotFoundState
            title="VPC not found"
            message={`The VPC ${vpcId} does not exist in this Region.`}
            backHref={vpcPaths.vpcs}
            backText="Back to Your VPCs"
          />
        ) : (
          vpc.error && (
            <ResourceErrorAlert
              error={vpc.error}
              resourceLabel="VPC"
              onRetry={() => void vpc.refetch()}
            />
          )
        )}
        {vpc.isPending && <LoadingState text="Loading VPC" />}
        {vpc.data && (
          <SpaceBetween size="l">
            <VpcDetailsContainer vpc={vpc.data} />
            <Tabs
              activeTabId={activeTab}
              onChange={({ detail }) => selectTab(detail.activeTabId)}
              tabs={[
                {
                  id: 'resource-map',
                  label: 'Resource map',
                  content: <VpcResourceMapContainer vpc={vpc.data} />,
                },
                {
                  id: 'tags',
                  label: 'Tags',
                  content: (
                    <TagsTable
                      tags={toTagMap(vpc.data)}
                      actions={<Button onClick={actions.openManageTags}>Manage tags</Button>}
                    />
                  ),
                },
              ]}
            />
          </SpaceBetween>
        )}
      </SpaceBetween>
      {actions.modal}
    </ContentLayout>
  );
}
