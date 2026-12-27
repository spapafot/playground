import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../../components/InfoLink';
import {
  formatMemory,
  formatPrice,
  formatStorage,
  formatTransfer,
  formatVcpus,
} from '../../lightsail-format';
import type { InstanceBundle } from '../../lightsail-types';
import {
  type InstancePlanType,
  SIZE_SORT_OPTIONS,
  type SizeOption,
  type SizeSortId,
} from './create-instance-model';
import {
  NETWORK_TYPES,
  networkTypeLabel,
  type NetworkTypeId,
  networkTypeOf,
  type offeredPlanTypes,
  planTypeLabel,
  type PlanTypeId,
  planTypeOf,
} from './instance-plan-types';

const PLAN_TITLE = 'Choose your instance plan';
const PLAN_TYPE_TITLE = 'Select a plan type';
const NETWORK_TYPE_TITLE = 'Select a network type';

interface SizeSectionProps {
  planTypes: ReturnType<typeof offeredPlanTypes>;
  plan: InstancePlanType;
  onPlanChange: (changes: Partial<InstancePlanType>) => void;
  /** Why "IPv6-only" can't be chosen, or null when it can. */
  ipv6OnlyProblem: string | null;
  options: readonly SizeOption[];
  sortBy: SizeSortId;
  onSortChange: (sortBy: SizeSortId) => void;
  bundleId: string | null;
  onBundleChange: (bundleId: string) => void;
}

/** The size tile's facts, in the order of the console. */
function sizeFacts(bundle: InstanceBundle): string {
  return [
    planTypeLabel(planTypeOf(bundle)),
    networkTypeLabel(networkTypeOf(bundle)),
    `${formatMemory(bundle.ramSizeInGb)} Memory`,
    `${formatVcpus(bundle.cpuCount)} Processing`,
    `${formatStorage(bundle.diskSizeInGb)} SSD Storage`,
    `${formatTransfer(bundle.transferPerMonthInGb)} Transfer`,
  ].join(' · ');
}

/** "Choose your instance plan": the plan type, the network type and the size. */
export function SizeSection({
  planTypes,
  plan,
  onPlanChange,
  ipv6OnlyProblem,
  options,
  sortBy,
  onSortChange,
  bundleId,
  onBundleChange,
}: SizeSectionProps) {
  const sortOptions = SIZE_SORT_OPTIONS.map((option) => ({
    value: option.value,
    label: option.label,
  }));

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Instance plans include the instance's network type and a size which determines what bundled compute resources the instance will have."
          info={<InfoLink topic={PLAN_TITLE} />}
        >
          {PLAN_TITLE}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <SpaceBetween size="s">
          <Header variant="h3" info={<InfoLink topic={PLAN_TYPE_TITLE} />}>
            {PLAN_TYPE_TITLE}
          </Header>
          <Tiles
            ariaLabel={PLAN_TYPE_TITLE}
            value={plan.planType}
            onChange={({ detail }) => onPlanChange({ planType: detail.value as PlanTypeId })}
            items={planTypes.map(({ id, label, description }) => ({
              value: id,
              label,
              description,
            }))}
          />
        </SpaceBetween>
        <SpaceBetween size="s">
          <Header variant="h3" info={<InfoLink topic={NETWORK_TYPE_TITLE} />}>
            {NETWORK_TYPE_TITLE}
          </Header>
          <RadioGroup
            ariaLabel={NETWORK_TYPE_TITLE}
            value={plan.networkType}
            onChange={({ detail }) => onPlanChange({ networkType: detail.value as NetworkTypeId })}
            items={NETWORK_TYPES.map(({ id, label, description }) => ({
              value: id,
              label,
              description,
              disabled: id === 'ipv6' && ipv6OnlyProblem !== null,
            }))}
          />
          {ipv6OnlyProblem && <StatusIndicator type="warning">{ipv6OnlyProblem}</StatusIndicator>}
        </SpaceBetween>
        <SpaceBetween size="m">
          <Box variant="h3">Select a size</Box>
          <FormField label="Sort by">
            <Select
              selectedOption={sortOptions.find((option) => option.value === sortBy) ?? null}
              onChange={({ detail }) => onSortChange(detail.selectedOption.value as SizeSortId)}
              options={sortOptions}
              ariaLabel="Sort by"
            />
          </FormField>
          <Tiles
            ariaLabel="Select a size"
            value={bundleId}
            onChange={({ detail }) => onBundleChange(detail.value)}
            columns={4}
            items={options.map(({ bundle, unavailableReason }) => ({
              value: bundle.bundleId,
              disabled: unavailableReason !== null,
              label: (
                <SpaceBetween size="xxxs">
                  <Box fontSize="heading-l" fontWeight="bold">
                    {formatPrice(bundle.price)}
                  </Box>
                  <Box variant="small">USD per month</Box>
                </SpaceBetween>
              ),
              description: unavailableReason ?? sizeFacts(bundle),
            }))}
          />
          <Box variant="p" color="text-body-secondary">
            Both inbound and outbound data transfer count towards your data transfer allowance. Only
            outbound data transfer in excess of your plan&apos;s data transfer allowance is subject
            to overage charges.
          </Box>
        </SpaceBetween>
      </SpaceBetween>
    </Container>
  );
}
