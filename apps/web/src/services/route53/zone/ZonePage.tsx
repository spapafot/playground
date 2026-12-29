import Badge from '@cloudscape-design/components/badge';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsTab } from '../components/TagsTab';
import { ZoneNotFound } from '../components/ZoneNotFound';
import { ChangeTierModal } from '../hosted-zones/ChangeTierModal';
import { DeleteHostedZoneModal } from '../hosted-zones/DeleteHostedZoneModal';
import { RecordsTab } from '../records/RecordsTab';
import { tierLabel, zoneTypeLabel } from '../route53-format';
import { route53Paths } from '../route53-paths';
import { useHostedZone, useTags } from '../route53-queries';
import type { HostedZoneDetail } from '../route53-types';
import {
  readZoneTab,
  ZONE_TAB_PARAM,
  ZONE_TAB_TITLES,
  type ZoneTabId,
  zoneTabsFor,
} from './zone-tabs';
import { ZoneDetails } from './ZoneDetails';

const PRIVATE_TEST_REASON = 'Route 53 cannot test the records of a private hosted zone.';

function tabContent(tab: ZoneTabId, zone: HostedZoneDetail) {
  switch (tab) {
    case 'records':
      return <RecordsTab zone={zone} />;
    case 'tags':
      return <TagsTab resourceType="hostedzone" resourceId={zone.id} />;
  }
}

function useTabLabel(zone: HostedZoneDetail): (tab: ZoneTabId) => string {
  const { data: tags } = useTags('hostedzone', zone.id);
  return (tab) => {
    const title = ZONE_TAB_TITLES[tab];
    if (tab === 'records') return `${title} (${zone.recordCount})`;
    if (tab === 'tags' && tags) return `${title} (${Object.keys(tags).length})`;
    return title;
  };
}

function ZoneContent({ zone }: { zone: HostedZoneDetail }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [dialog, setDialog] = useState<'delete' | 'upgrade' | null>(null);
  // The zone goes away before the dialog does
  const [dialogZone, setDialogZone] = useState(zone);
  const tabLabel = useTabLabel(zone);
  const activeTab = readZoneTab(searchParams, zone);

  function openDialog(kind: 'delete' | 'upgrade'): void {
    setDialogZone(zone);
    setDialog(kind);
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={
            <SpaceBetween direction="horizontal" size="xs" alignItems="center">
              <Badge>{tierLabel(zone.tier)}</Badge>
              <Badge>{zoneTypeLabel(zone)}</Badge>
              <InfoLink topic="Hosted zone details" />
            </SpaceBetween>
          }
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              {zone.tier === 'STANDARD' && (
                <Button onClick={() => openDialog('upgrade')}>Upgrade to advanced</Button>
              )}
              <Button onClick={() => openDialog('delete')}>Delete zone</Button>
              <Button
                disabled={zone.isPrivate}
                disabledReason={zone.isPrivate ? PRIVATE_TEST_REASON : undefined}
                onClick={() => navigate(route53Paths.testRecord(zone.id))}
              >
                Test record
              </Button>
            </SpaceBetween>
          }
        >
          {zone.name}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <ZoneDetails zone={zone} />
        <Tabs
          activeTabId={activeTab}
          onChange={({ detail }) =>
            setSearchParams({ [ZONE_TAB_PARAM]: detail.activeTabId }, { replace: true })
          }
          tabs={zoneTabsFor(zone).map((tab) => ({
            id: tab,
            label: tabLabel(tab),
            // Only the open tab: each one reads its own data
            content: tab === activeTab ? tabContent(tab, zone) : undefined,
          }))}
        />
      </SpaceBetween>
      {dialog === 'delete' && (
        <DeleteHostedZoneModal
          zone={dialogZone}
          onDismiss={() => setDialog(null)}
          onDeleted={() => navigate(route53Paths.hostedZones)}
        />
      )}
      {dialog === 'upgrade' && (
        <ChangeTierModal zone={dialogZone} tier="ADVANCED" onDismiss={() => setDialog(null)} />
      )}
    </ContentLayout>
  );
}

export function ZonePage() {
  const { zoneId = '' } = useParams();
  const { data: zone, error, refetch } = useHostedZone(zoneId);

  if (isNotFound(error)) return <ZoneNotFound zoneId={zoneId} />;
  if (error && !zone) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="hosted zone"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!zone) return <LoadingState text="Loading hosted zone" />;
  return <ZoneContent zone={zone} />;
}
