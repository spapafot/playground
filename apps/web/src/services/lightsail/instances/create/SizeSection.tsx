import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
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
import { SIZE_SORT_OPTIONS, type SizeOption, type SizeSortId } from './create-instance-model';

const PLAN_TITLE = 'Choose your instance plan';

interface SizeSectionProps {
  options: readonly SizeOption[];
  sortBy: SizeSortId;
  onSortChange: (sortBy: SizeSortId) => void;
  bundleId: string | null;
  onBundleChange: (bundleId: string) => void;
}

/** The size tile's facts, as the console lists them without its plan and network type. */
function sizeFacts(bundle: InstanceBundle): string {
  return [
    `${formatMemory(bundle.ramSizeInGb)} Memory`,
    `${formatVcpus(bundle.cpuCount)} Processing`,
    `${formatStorage(bundle.diskSizeInGb)} SSD Storage`,
    `${formatTransfer(bundle.transferPerMonthInGb)} Transfer`,
  ].join(' · ');
}

/**
 * "Choose your instance plan" with only "Select a size": every emulator bundle is general
 * purpose and dual-stack, so the plan type and network type choices are left out.
 */
export function SizeSection({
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
          outbound data transfer in excess of your plan&apos;s data transfer allowance is subject to
          overage charges.
        </Box>
      </SpaceBetween>
    </Container>
  );
}
