import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs, { type TabsProps } from '@cloudscape-design/components/tabs';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { DeleteResourceTab } from '../../components/DeleteResourceTab';
import { Ipv6NetworkingContainer } from '../../components/Ipv6NetworkingContainer';
import { ResourceStateIndicator } from '../../components/ResourceStateIndicator';
import { ResourceTagsTab } from '../../components/ResourceTagsTab';
import { lightsailPaths, TAB_SEARCH_PARAM } from '../../lightsail-paths';
import { lightsailQueryKeys, useDistributionPlans } from '../../lightsail-queries';
import { toWebAddress } from '../../web-addresses/web-address-rules';
import { formatCacheBehavior } from '../distribution-cache-model';
import { formatDistributionPlan, formatOriginType } from '../networking-format';
import {
  useDeleteDistribution,
  useDistribution,
  useSetDistributionIpAddressType,
} from '../networking-queries';
import type { DistributionSummary } from '../networking-types';
import { wafOutsidePlan } from '../waf-rule-groups';
import { CachingTab } from './CachingTab';
import { ChangePlanTab } from './ChangePlanTab';
import { DomainsTab } from './DomainsTab';
import { GeneralTab } from './GeneralTab';
import { OriginTab } from './OriginTab';
import { SecurityTab } from './SecurityTab';
import { LightsailNotFound } from '../../components/LightsailNotFound';

const TAB_IDS = [
  'general',
  'origin',
  'caching',
  'domains',
  'networking',
  'security',
  'plan',
  'tags',
  'delete',
] as const;
type DistributionTabId = (typeof TAB_IDS)[number];
const DEFAULT_TAB: DistributionTabId = 'general';

function readTab(searchParams: URLSearchParams): DistributionTabId {
  const tab = searchParams.get(TAB_SEARCH_PARAM);
  return TAB_IDS.find((id) => id === tab) ?? DEFAULT_TAB;
}

function DistributionSummaryContainer({ distribution }: { distribution: DistributionSummary }) {
  const plans = useDistributionPlans();
  const plan = plans.data?.find((candidate) => candidate.bundleId === distribution.bundleId);
  const origin = distribution.origin;
  return (
    <Container>
      <KeyValuePairs
        columns={4}
        items={[
          {
            label: 'Status',
            value: (
              <ResourceStateIndicator
                state={distribution.isEnabled ? distribution.status : 'Disabled'}
              />
            ),
          },
          { label: 'Default domain', value: distribution.domainName ?? EMPTY_VALUE },
          {
            label: 'Lightsail web address',
            value: distribution.webAddress
              ? toWebAddress(distribution.webAddress.name)
              : EMPTY_VALUE,
          },
          {
            label: 'Origin',
            value: origin
              ? `${origin.name} (${formatOriginType(origin.resourceType)})`
              : EMPTY_VALUE,
          },
          {
            label: 'Default behavior',
            value: formatCacheBehavior(distribution.defaultCacheBehavior?.behavior),
          },
          { label: 'Plan', value: formatDistributionPlan(plan, distribution.bundleId) },
        ]}
      />
    </Container>
  );
}

/** Deleting is one of them, as a distribution has to be disabled first. */
const TABS_WITH_REFUSED_CHANGES: readonly string[] = ['general', 'origin', 'caching', 'delete'];

/** After a change of the plan outside of this page. The Security tab names what has to go off. */
function RefusedChangesAlert({ distribution }: { distribution: DistributionSummary }) {
  if (!wafOutsidePlan(distribution.waf, distribution.bundleId)) return null;
  return (
    <Alert type="warning" header="More of WAF is on than the plan includes">
      Lightsail refuses changes on the General, Origin and Caching tabs until you turn it off on the{' '}
      <RouterLink href={lightsailPaths.distribution(distribution.name, 'security')}>
        Security tab
      </RouterLink>
      .
    </Alert>
  );
}

/**
 * The distribution page (built without a capture): a summary, then the General, Origin,
 * Caching, Domains, Networking, Security, Change plan, Tags and Delete tabs in ?tab=.
 */
export function DistributionPage() {
  const { name = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const deleteDistribution = useDeleteDistribution();
  const setIpAddressType = useSetDistributionIpAddressType();
  // Paused once the delete starts, so the invalidation does not refetch the deleted resource
  const distribution = useDistribution(
    name,
    deleteDistribution.isIdle || deleteDistribution.isError,
  );
  const { notify } = useNotifications();
  const reportError = useReportError();
  const activeTab = readTab(searchParams);

  if (isNotFound(distribution.error)) {
    return (
      <LightsailNotFound
        title="Distribution not found"
        message={`The distribution ${name} does not exist. It may have been deleted.`}
        backHref={lightsailPaths.networking}
        backText="View networking"
      />
    );
  }

  function confirmDelete(): void {
    deleteDistribution.mutate(name, {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleted the distribution ${name}.` });
        navigate(lightsailPaths.networking);
      },
      onError: (error) => reportError(error, `Failed to delete ${name}`),
    });
  }

  function renderContent(data: DistributionSummary) {
    const tabs: TabsProps.Tab[] = [
      { id: 'general', label: 'General', content: <GeneralTab distribution={data} /> },
      { id: 'origin', label: 'Origin', content: <OriginTab distribution={data} /> },
      { id: 'caching', label: 'Caching', content: <CachingTab distribution={data} /> },
      { id: 'domains', label: 'Domains', content: <DomainsTab distribution={data} /> },
      {
        id: 'networking',
        label: 'Networking',
        content: (
          <Ipv6NetworkingContainer
            resourceType="distribution"
            resourceName={data.name}
            ipAddressType={data.ipAddressType}
            setIpAddressType={setIpAddressType}
          />
        ),
      },
      { id: 'security', label: 'Security', content: <SecurityTab distribution={data} /> },
      { id: 'plan', label: 'Change plan', content: <ChangePlanTab distribution={data} /> },
      {
        id: 'tags',
        label: 'Tags',
        content: (
          <ResourceTagsTab
            resourceName={data.name}
            tags={data.tags}
            invalidates={[lightsailQueryKeys.distributions]}
          />
        ),
      },
      {
        id: 'delete',
        label: 'Delete',
        content: (
          <DeleteResourceTab
            resourceType="distribution"
            resourceName={data.name}
            description="Deleting the distribution stops it serving your content. Its origin and any attached certificate are kept."
            blockedReason={
              data.webAddress
                ? `Detach the web address ${toWebAddress(data.webAddress.name)} before you delete the distribution.`
                : null
            }
            isDeleting={deleteDistribution.isPending}
            onDelete={confirmDelete}
          />
        ),
      },
    ];
    return (
      <SpaceBetween size="l">
        <DistributionSummaryContainer distribution={data} />
        {TABS_WITH_REFUSED_CHANGES.includes(activeTab) && (
          <RefusedChangesAlert distribution={data} />
        )}
        <Tabs
          activeTabId={activeTab}
          onChange={({ detail }) =>
            navigate(lightsailPaths.distribution(name, detail.activeTabId), { replace: true })
          }
          tabs={tabs}
        />
      </SpaceBetween>
    );
  }

  const data = distribution.data;
  return (
    <ContentLayout
      header={
        <Header variant="h1" description={data?.domainName ?? undefined}>
          {name}
        </Header>
      }
    >
      {distribution.error ? (
        <ResourceErrorAlert
          error={distribution.error}
          resourceLabel="the distribution"
          onRetry={() => void distribution.refetch()}
        />
      ) : data ? (
        renderContent(data)
      ) : (
        <LoadingState text="Loading distribution" />
      )}
    </ContentLayout>
  );
}
