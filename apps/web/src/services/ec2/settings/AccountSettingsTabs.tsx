import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { formatStateLabel, formatValue } from '../ec2-format';
import { settingsApi } from './settings-api';
import { creditLabel } from './settings-format';
import { useCreditSpecifications, useSerialConsoleAccess, useZones } from './settings-queries';
import type { CpuCredits, CreditSpecificationSummary } from './settings-types';
import { SettingsModal } from './SettingsModal';
import { useEditedValue } from '../shared/use-edited-value';

const CREDIT_OPTIONS = [
  { value: 'standard', label: 'Standard' },
  { value: 'unlimited', label: 'Unlimited' },
];

/** "opt-in-not-required" reads "Opt-in not required". */
function optInLabel(value: string | null): string {
  return value ? formatStateLabel(value.replace(/-/g, ' ')).replace('Opt in', 'Opt-in') : '-';
}

export function ZonesTab() {
  const zones = useZones();
  if (zones.error) {
    return (
      <ResourceErrorAlert
        error={zones.error}
        resourceLabel="zones"
        onRetry={() => void zones.refetch()}
      />
    );
  }
  return (
    <Table
      items={zones.data ?? []}
      trackBy="zoneName"
      loading={zones.isPending}
      loadingText="Loading zones"
      header={
        <Header
          counter={zones.data ? `(${zones.data.length})` : undefined}
          info={<InfoLink topic="Zones" />}
          description="The Availability Zones of this Region."
        >
          Zones
        </Header>
      }
      empty={<EmptyState title="No zones" description="The emulator reports no zones." />}
      columnDefinitions={[
        { id: 'zoneName', header: 'Zone name', cell: (zone) => zone.zoneName, isRowHeader: true },
        { id: 'zoneId', header: 'Zone ID', cell: (zone) => formatValue(zone.zoneId) },
        { id: 'zoneType', header: 'Zone type', cell: (zone) => formatValue(zone.zoneType) },
        { id: 'groupName', header: 'Zone group', cell: (zone) => formatValue(zone.groupName) },
        {
          id: 'networkBorderGroup',
          header: 'Network border group',
          cell: (zone) => formatValue(zone.networkBorderGroup),
        },
        {
          id: 'optInStatus',
          header: 'Opt-in status',
          cell: (zone) => optInLabel(zone.optInStatus),
        },
      ]}
    />
  );
}

function ManageSerialConsoleModal({
  allowed,
  onDismiss,
}: {
  allowed: boolean;
  onDismiss: () => void;
}) {
  const { value: checked, setValue: setChecked, isChanged } = useEditedValue(allowed);
  return (
    <SettingsModal
      header="Manage EC2 Serial Console access"
      sectionName="EC2 Serial Console access"
      value={checked}
      update={settingsApi.setSerialConsoleAccess}
      isSaveDisabled={!isChanged}
      onDismiss={onDismiss}
    >
      <FormField
        label="EC2 Serial Console access"
        description="Allow the serial console of the instances in this account to be reached."
      >
        <Checkbox checked={checked} onChange={({ detail }) => setChecked(detail.checked)}>
          Allow
        </Checkbox>
      </FormField>
    </SettingsModal>
  );
}

export function SerialConsoleTab() {
  const access = useSerialConsoleAccess();
  const [isManaging, setIsManaging] = useState(false);
  if (access.isPending) return <LoadingState text="Loading settings" />;
  if (access.error) {
    return (
      <ResourceErrorAlert
        error={access.error}
        resourceLabel="settings"
        onRetry={() => void access.refetch()}
      />
    );
  }
  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="EC2 Serial Console access" />}
            description="Allow or prevent access to the EC2 Serial Console of all instances in this account and Region."
            actions={
              <Button
                ariaLabel="Manage EC2 Serial Console access"
                onClick={() => setIsManaging(true)}
              >
                Manage
              </Button>
            }
          >
            EC2 Serial Console access
          </Header>
        }
      >
        <KeyValuePairs
          items={[
            { label: 'EC2 Serial Console access', value: access.data ? 'Allowed' : 'Prevented' },
          ]}
        />
      </Container>
      {isManaging && (
        <ManageSerialConsoleModal allowed={access.data} onDismiss={() => setIsManaging(false)} />
      )}
    </>
  );
}

interface CreditSpecificationChange {
  instanceFamily: string;
  before: string | null;
  after: string;
}

/** One call for each changed family. A refused one puts the families before it back. */
async function saveCreditSpecifications(
  changes: readonly CreditSpecificationChange[],
): Promise<void> {
  const saved: CreditSpecificationChange[] = [];
  try {
    for (const change of changes) {
      await settingsApi.setCreditSpecification(change.instanceFamily, change.after as CpuCredits);
      saved.push(change);
    }
  } catch (error) {
    for (const { instanceFamily, before } of saved.reverse()) {
      if (!before) continue;
      await settingsApi
        .setCreditSpecification(instanceFamily, before as CpuCredits)
        .catch(() => undefined);
    }
    throw error;
  }
}

function ManageCreditSpecificationsModal({
  specifications,
  onDismiss,
}: {
  specifications: readonly CreditSpecificationSummary[];
  onDismiss: () => void;
}) {
  const [loaded] = useState(specifications);
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(loaded.map((item) => [item.instanceFamily, item.cpuCredits ?? ''])),
  );
  const changed = loaded.filter((item) => draft[item.instanceFamily] !== item.cpuCredits);

  return (
    <SettingsModal
      header="Manage default credit specification"
      sectionName="the default credit specification"
      value={changed.map((item) => ({
        instanceFamily: item.instanceFamily,
        before: item.cpuCredits,
        after: draft[item.instanceFamily] ?? '',
      }))}
      update={saveCreditSpecifications}
      isSaveDisabled={changed.length === 0}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        {loaded.map((item) => {
          const controlId = `credit-${item.instanceFamily}`;
          return (
            <FormField key={item.instanceFamily} label={item.instanceFamily} controlId={controlId}>
              <Select
                controlId={controlId}
                options={CREDIT_OPTIONS}
                selectedOption={
                  CREDIT_OPTIONS.find((option) => option.value === draft[item.instanceFamily]) ??
                  null
                }
                onChange={({ detail }) =>
                  setDraft({ ...draft, [item.instanceFamily]: detail.selectedOption.value ?? '' })
                }
              />
            </FormField>
          );
        })}
      </SpaceBetween>
    </SettingsModal>
  );
}

export function CreditSpecificationTab() {
  const specifications = useCreditSpecifications();
  const [isManaging, setIsManaging] = useState(false);
  if (specifications.error) {
    return (
      <ResourceErrorAlert
        error={specifications.error}
        resourceLabel="settings"
        onRetry={() => void specifications.refetch()}
      />
    );
  }
  return (
    <>
      <Table
        items={specifications.data ?? []}
        trackBy="instanceFamily"
        loading={specifications.isPending}
        loadingText="Loading credit specifications"
        header={
          <Header
            info={<InfoLink topic="Default credit specification" />}
            description="The credit option for CPU usage that new burstable performance instances of each family get."
            actions={
              <Button
                disabled={!specifications.data}
                ariaLabel="Manage default credit specification"
                onClick={() => setIsManaging(true)}
              >
                Manage
              </Button>
            }
          >
            Default credit specification
          </Header>
        }
        columnDefinitions={[
          {
            id: 'instanceFamily',
            header: 'Instance family',
            cell: (item) => item.instanceFamily,
            isRowHeader: true,
          },
          {
            id: 'cpuCredits',
            header: 'Default credit specification',
            cell: (item) => creditLabel(item.cpuCredits),
          },
        ]}
      />
      {isManaging && specifications.data && (
        <ManageCreditSpecificationsModal
          specifications={specifications.data}
          onDismiss={() => setIsManaging(false)}
        />
      )}
    </>
  );
}
