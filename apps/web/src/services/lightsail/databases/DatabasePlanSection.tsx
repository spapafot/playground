import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import {
  formatMemory,
  formatPrice,
  formatStorage,
  formatTransfer,
  formatVcpus,
} from '../lightsail-format';
import type { DatabaseBundle } from '../lightsail-types';
import { isPlanTooSmall } from './create-database-form';
import {
  counterpartPlan,
  PLAN_SORT_OPTIONS,
  sortedPlans,
  type PlanSortField,
} from './databases-format';
import type { DatabaseSnapshotSummary } from './databases-types';

const TITLE = 'Choose your database plan';
const STANDARD_TAB = 'standard';
const HIGH_AVAILABILITY_TAB = 'high-availability';

const TAB_DESCRIPTIONS = {
  [STANDARD_TAB]:
    'Standard plan databases are created in one Availability Zone only, with no redundancy',
  // Not captured (convention)
  [HIGH_AVAILABILITY_TAB]:
    'High availability plan databases are created with a standby database in a separate Availability Zone.',
};

interface DatabasePlanSectionProps {
  bundles: readonly DatabaseBundle[];
  bundleId: string | null;
  onChange: (bundleId: string | null) => void;
  /** Creating from a snapshot rules out plans smaller than the snapshot's database. */
  snapshot: DatabaseSnapshotSummary | null;
  errorText?: string;
}

function PlanDetails({ bundle, isTooSmall }: { bundle: DatabaseBundle; isTooSmall: boolean }) {
  return (
    <SpaceBetween size="xxxs">
      <Box variant="small">per month</Box>
      <Box>{`${formatMemory(bundle.ramSizeInGb)} Memory`}</Box>
      <Box>{`${formatVcpus(bundle.cpuCount)} Processing`}</Box>
      <Box>{`${formatStorage(bundle.diskSizeInGb)} SSD Storage`}</Box>
      <Box>{`${formatTransfer(bundle.transferPerMonthInGb)} Transfer`}</Box>
      {isTooSmall && (
        <Box variant="small" color="text-status-inactive">
          Not available for this snapshot
        </Box>
      )}
    </SpaceBetween>
  );
}

/** Standard and High Availability tabs of plan tiles, with the console's "Sort by" order. */
export function DatabasePlanSection({
  bundles,
  bundleId,
  onChange,
  snapshot,
  errorText,
}: DatabasePlanSectionProps) {
  const [sortBy, setSortBy] = useState<PlanSortField>('price');
  const selected = bundles.find((bundle) => bundle.bundleId === bundleId);
  const activeTab = selected?.isHighAvailability ? HIGH_AVAILABILITY_TAB : STANDARD_TAB;

  function renderTab(tabId: typeof STANDARD_TAB | typeof HIGH_AVAILABILITY_TAB) {
    const plans = sortedPlans(bundles, tabId === HIGH_AVAILABILITY_TAB, sortBy);
    return (
      <SpaceBetween size="m">
        <Box variant="p">{TAB_DESCRIPTIONS[tabId]}</Box>
        <FormField label="Sort by:">
          <Select
            selectedOption={PLAN_SORT_OPTIONS.find((option) => option.value === sortBy) ?? null}
            onChange={({ detail }) =>
              setSortBy((detail.selectedOption.value as PlanSortField | undefined) ?? 'price')
            }
            options={PLAN_SORT_OPTIONS}
          />
        </FormField>
        <FormField errorText={errorText} stretch>
          <Tiles
            ariaLabel="Database plan"
            value={bundleId}
            onChange={({ detail }) => onChange(detail.value)}
            columns={4}
            items={plans.map((bundle) => {
              const isTooSmall = isPlanTooSmall(bundle, snapshot);
              return {
                value: bundle.bundleId,
                label: `${formatPrice(bundle.price)} USD`,
                description: <PlanDetails bundle={bundle} isTooSmall={isTooSmall} />,
                disabled: isTooSmall,
              };
            })}
          />
        </FormField>
        <Box variant="p">
          If you need to import more than 10 GB of data, we recommend choosing a larger database
          plan.
        </Box>
      </SpaceBetween>
    );
  }

  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic={TITLE} />}>
          {TITLE}
        </Header>
      }
    >
      <Tabs
        activeTabId={activeTab}
        onChange={({ detail }) =>
          onChange(
            counterpartPlan(bundles, bundleId ?? '', detail.activeTabId === HIGH_AVAILABILITY_TAB),
          )
        }
        tabs={[
          { id: STANDARD_TAB, label: 'Standard', content: renderTab(STANDARD_TAB) },
          {
            id: HIGH_AVAILABILITY_TAB,
            label: 'High Availability',
            content: renderTab(HIGH_AVAILABILITY_TAB),
          },
        ]}
      />
    </Container>
  );
}
