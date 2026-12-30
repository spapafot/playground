import Badge from '@cloudscape-design/components/badge';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useCallback, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { FormModal } from '../../../components/FormModal';
import { InfoLink } from '../../../components/InfoLink';
import { LoadedZone } from '../components/LoadedZone';
import { TagsTab } from '../components/TagsTab';
import { DnssecTab } from '../dnssec/DnssecTab';
import { ChangeTierModal } from '../hosted-zones/ChangeTierModal';
import { DeleteHostedZoneModal } from '../hosted-zones/DeleteHostedZoneModal';
import { RecordProtectionsTab } from '../protections/RecordProtectionsTab';
import { RecordsTab } from '../records/RecordsTab';
import { tierLabel, zoneTypeLabel } from '../route53-format';
import { route53Paths } from '../route53-paths';
import { useTags } from '../route53-queries';
import type { HostedZoneDetail } from '../route53-types';
import { AcceleratedRecoveryTab } from './AcceleratedRecoveryTab';
import { ChangeHistoryTab } from './ChangeHistoryTab';
import { GuardrailsTab } from './GuardrailsTab';
import {
  readZoneTab,
  ZONE_TAB_PARAM,
  ZONE_TAB_TITLES,
  type ZoneTabId,
  zoneTabsFor,
} from './zone-tabs';
import { ZoneDetails } from './ZoneDetails';
import './zone-page.css';

const PRIVATE_TEST_REASON = 'Route 53 cannot test the records of a private hosted zone.';

interface TabActions {
  onUpgrade: () => void;
  onEditTouched: (isTouched: boolean) => void;
}

function tabContent(tab: ZoneTabId, zone: HostedZoneDetail, actions: TabActions) {
  const { onUpgrade, onEditTouched } = actions;
  switch (tab) {
    case 'records':
      return <RecordsTab zone={zone} onEditTouched={onEditTouched} />;
    case 'recovery':
      return <AcceleratedRecoveryTab zone={zone} />;
    case 'dnssec':
      return <DnssecTab zone={zone} />;
    case 'guardrails':
      return <GuardrailsTab zone={zone} onUpgrade={onUpgrade} />;
    case 'history':
      return <ChangeHistoryTab zone={zone} onUpgrade={onUpgrade} />;
    case 'protections':
      return <RecordProtectionsTab zone={zone} />;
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
  const hasUnsavedRecord = useRef(false);
  const [tabAfterLeaving, setTabAfterLeaving] = useState<string | null>(null);
  const onEditTouched = useCallback((isTouched: boolean) => {
    hasUnsavedRecord.current = isTouched;
  }, []);

  function openDialog(kind: 'delete' | 'upgrade'): void {
    setDialogZone(zone);
    setDialog(kind);
  }

  function openTab(tab: string): void {
    hasUnsavedRecord.current = false;
    setTabAfterLeaving(null);
    setSearchParams({ [ZONE_TAB_PARAM]: tab }, { replace: true });
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={
            <span className="pg-r53-zone-badges">
              <Badge>{tierLabel(zone.tier)}</Badge>
              <Badge>{zoneTypeLabel(zone)}</Badge>
              <InfoLink topic="Hosted zone details" />
            </span>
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
            hasUnsavedRecord.current
              ? setTabAfterLeaving(detail.activeTabId)
              : openTab(detail.activeTabId)
          }
          tabs={zoneTabsFor(zone).map((tab) => ({
            id: tab,
            label: tabLabel(tab),
            // Only the open tab: each one reads its own data
            content:
              tab === activeTab
                ? tabContent(tab, zone, { onUpgrade: () => openDialog('upgrade'), onEditTouched })
                : undefined,
          }))}
        />
      </SpaceBetween>
      {tabAfterLeaving !== null && (
        <FormModal
          header="Leave the record without saving?"
          saveLabel="Leave"
          saving={false}
          onSave={() => openTab(tabAfterLeaving)}
          onDismiss={() => setTabAfterLeaving(null)}
        >
          The changes to the record that you are editing are not saved. They are lost when you open
          another tab.
        </FormModal>
      )}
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
  return <LoadedZone>{(zone) => <ZoneContent zone={zone} />}</LoadedZone>;
}
