import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import type { InstanceTypeSummary } from '../shared/ec2-shared-types';
import { initialCpuCounts, type CpuCountDraft } from './launch-advanced';

const DEFAULT = 'default';
const SPECIFY = 'specify';
const COLUMNS = 2;

function CountSelect({
  label,
  controlId,
  value,
  counts,
  onChange,
}: {
  label: string;
  controlId: string;
  value: number;
  counts: readonly number[];
  onChange: (value: number) => void;
}) {
  const options = counts.map((count) => ({ value: String(count), label: String(count) }));
  return (
    <FormField label={label} controlId={controlId}>
      <Select
        controlId={controlId}
        options={options}
        selectedOption={{ value: String(value), label: String(value) }}
        onChange={({ detail }) => onChange(Number(detail.selectedOption.value))}
      />
    </FormField>
  );
}

interface CpuOptionsFieldsProps {
  instanceType: InstanceTypeSummary | undefined;
  counts: CpuCountDraft | null;
  onChange: (counts: CpuCountDraft | null) => void;
  /** Why "Specify CPU options" is off. */
  unsupportedText?: string;
  /** Why "Use default CPU options" is off. */
  noDefaultText?: string;
}

/** "CPU options": the default vCPUs, or fewer cores or threads than the type has. */
export function CpuOptionsFields({
  instanceType,
  counts,
  onChange,
  unsupportedText = 'Select an instance type that supports configuring CPUs.',
  noDefaultText,
}: CpuOptionsFieldsProps) {
  const total = instanceType?.vcpus ?? null;
  const canSpecify = Boolean(instanceType?.launchSupport.validCores.length);
  return (
    <SpaceBetween size="s">
      <FormField
        label="CPU options"
        info={<InfoLink topic="CPU options" />}
        description="Configure CPUs for your instance to optimize performance and save on licensing costs."
        constraintText={canSpecify || counts ? undefined : unsupportedText}
        stretch
      >
        <RadioGroup
          ariaLabel="CPU options"
          value={counts ? SPECIFY : DEFAULT}
          items={[
            {
              value: DEFAULT,
              label: 'Use default CPU options',
              description: noDefaultText,
              disabled: noDefaultText !== undefined,
            },
            { value: SPECIFY, label: 'Specify CPU options', disabled: !canSpecify && !counts },
          ]}
          onChange={({ detail }) =>
            onChange(
              detail.value === SPECIFY && instanceType ? initialCpuCounts(instanceType) : null,
            )
          }
        />
      </FormField>
      {counts && (
        <ColumnLayout columns={COLUMNS}>
          <CountSelect
            label="Core count"
            controlId="launch-cpu-cores"
            value={counts.coreCount}
            counts={instanceType?.launchSupport.validCores ?? []}
            onChange={(coreCount) => onChange({ ...counts, coreCount })}
          />
          <CountSelect
            label="Threads per core"
            controlId="launch-cpu-threads"
            value={counts.threadsPerCore}
            counts={instanceType?.launchSupport.validThreadsPerCore ?? []}
            onChange={(threadsPerCore) => onChange({ ...counts, threadsPerCore })}
          />
        </ColumnLayout>
      )}
      <KeyValuePairs
        columns={COLUMNS}
        items={[
          {
            label: counts ? 'Active vCPUs' : 'Default active vCPUs',
            value: <Box>{(counts ? counts.coreCount * counts.threadsPerCore : total) ?? '-'}</Box>,
          },
          { label: 'Total vCPUs', value: <Box>{total ?? '-'}</Box> },
        ]}
      />
    </SpaceBetween>
  );
}
