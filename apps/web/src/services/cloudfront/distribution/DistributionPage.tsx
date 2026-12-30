import Badge from '@cloudscape-design/components/badge';
import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Tabs from '@cloudscape-design/components/tabs';
import { useCallback, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { FormModal } from '../../../components/FormModal';
import { InfoLink } from '../../../components/InfoLink';
import { useLeavePageGuard } from '../../../shell/use-leave-page-guard';
import {
  type BehaviorOrder,
  BehaviorsTab,
  type BehaviorsTabProps,
} from '../behaviors/BehaviorsTab';
import { lastModifiedLabel } from '../cloudfront-format';
import { cloudFrontPaths, type DistributionTab } from '../cloudfront-paths';
import type { DistributionDetail } from '../cloudfront-types';
import { ErrorPagesTab } from '../error-pages/ErrorPagesTab';
import { InvalidationsTab } from '../invalidations/InvalidationsTab';
import { DistributionActions } from '../list/DistributionActions';
import { LoggingTab } from '../logging/LoggingTab';
import { OriginsTab } from '../origins/OriginsTab';
import { SecurityTab } from '../security/SecurityTab';
import { GeneralTab } from '../settings/GeneralTab';
import { LoadedDistribution } from './LoadedDistribution';
import { TagsTab } from './TagsTab';

const TAB_PARAM = 'tab';
const TAB_TITLES: Readonly<Record<DistributionTab, string>> = {
  general: 'General',
  security: 'Security',
  origins: 'Origins',
  behaviors: 'Behaviors',
  errors: 'Error pages',
  invalidations: 'Invalidations',
  logging: 'Logging',
  tags: 'Tags',
};
const TABS = Object.keys(TAB_TITLES) as DistributionTab[];

function tabContent(tab: DistributionTab, props: BehaviorsTabProps) {
  const { distribution } = props;
  switch (tab) {
    case 'general':
      return <GeneralTab distribution={distribution} />;
    case 'security':
      return <SecurityTab distribution={distribution} />;
    case 'origins':
      return <OriginsTab distribution={distribution} />;
    case 'behaviors':
      return <BehaviorsTab {...props} />;
    case 'errors':
      return <ErrorPagesTab distribution={distribution} />;
    case 'invalidations':
      return <InvalidationsTab distributionId={distribution.id} />;
    case 'logging':
      return <LoggingTab distribution={distribution} />;
    case 'tags':
      return <TagsTab distribution={distribution} />;
  }
}

function Details({ distribution }: { distribution: DistributionDetail }) {
  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <KeyValuePairs
        columns={4}
        items={[
          {
            label: 'Distribution domain name',
            info: <InfoLink topic="Distribution domain name" />,
            value: (
              <>
                <CopyableValue label="Distribution domain name" value={distribution.domainName} />
                <Box variant="small" color="text-body-secondary" display="block">
                  Paste it into the address bar of your browser.
                </Box>
              </>
            ),
          },
          { label: 'ARN', value: <CopyableValue label="ARN" value={distribution.arn} /> },
          {
            label: 'Status',
            value: (
              <StatusIndicator type={distribution.isEnabled ? 'success' : 'stopped'}>
                {distribution.isEnabled ? 'Enabled' : 'Disabled'}
              </StatusIndicator>
            ),
          },
          { label: 'Last modified', value: lastModifiedLabel(distribution) },
        ]}
      />
    </Container>
  );
}

function DistributionContent({ distribution }: { distribution: DistributionDetail }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get(TAB_PARAM);
  const activeTab = TABS.find((tab) => tab === requestedTab) ?? 'general';
  const [order, setOrder] = useState<BehaviorOrder | null>(null);
  /** What the user wanted to do while the new order of the behaviors wasn't saved. */
  const [heldAction, setHeldAction] = useState<(() => void) | null>(null);

  const holdLink = useCallback(
    (href: string) => setHeldAction(() => () => navigate(href)),
    [navigate],
  );
  useLeavePageGuard(order !== null, holdLink);

  /** The question goes with the order: once that is saved, a page can be left. */
  function changeOrder(newOrder: BehaviorOrder | null): void {
    setOrder(newOrder);
    if (!newOrder) setHeldAction(null);
  }

  function leave(action: () => void): void {
    if (order) setHeldAction(() => action);
    else action();
  }

  function leaveUnsaved(): void {
    changeOrder(null);
    heldAction?.();
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<Badge>Standard</Badge>}
          actions={
            <DistributionActions
              distribution={distribution}
              onDeleted={() => navigate(cloudFrontPaths.distributions)}
            />
          }
        >
          {distribution.name ?? distribution.id}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Details distribution={distribution} />
        <Tabs
          activeTabId={activeTab}
          onChange={({ detail }) =>
            leave(() => setSearchParams({ [TAB_PARAM]: detail.activeTabId }, { replace: true }))
          }
          tabs={TABS.map((tab) => ({
            id: tab,
            label: TAB_TITLES[tab],
            // Only the open tab: some read data of their own
            content:
              tab === activeTab
                ? tabContent(tab, { distribution, order, onOrderChange: changeOrder, leave })
                : undefined,
          }))}
        />
      </SpaceBetween>
      {heldAction && (
        <FormModal
          header="Leave without saving the new order?"
          saveLabel="Leave"
          saving={false}
          onSave={leaveUnsaved}
          onDismiss={() => setHeldAction(null)}
        >
          The new order of the behaviors is not saved. It is lost when you leave.
        </FormModal>
      )}
    </ContentLayout>
  );
}

export function DistributionPage() {
  return (
    <LoadedDistribution>
      {(distribution) => <DistributionContent distribution={distribution} />}
    </LoadedDistribution>
  );
}
