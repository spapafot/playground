import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';

import { EMPTY_VALUE } from '../../../config';
import { parseWholeNumber } from '../../../utils/duration';
import { CAPACITY_MODE_LABELS } from '../kinesis-format';
import type { CapacityMode } from '../kinesis-types';
import { SHARD_READ_MIB, SHARD_WRITE_MIB, SHARD_WRITE_RECORDS } from './shard-estimate';
import { ShardEstimatorModal } from './ShardEstimatorModal';
import type { ShardRange } from './stream-rules';
import './number-field.css';

interface CapacityModeFieldProps {
  value: CapacityMode;
  onChange: (mode: CapacityMode) => void;
}

export function CapacityModeField({ value, onChange }: CapacityModeFieldProps) {
  return (
    <FormField label="Capacity mode" stretch>
      <Tiles
        value={value}
        items={[
          {
            value: 'ON_DEMAND',
            label: CAPACITY_MODE_LABELS.ON_DEMAND,
            description:
              "Use this mode when your data stream's throughput requirements are unpredictable and variable. With on-demand mode, your data stream's capacity scales automatically.",
          },
          {
            value: 'PROVISIONED',
            label: CAPACITY_MODE_LABELS.PROVISIONED,
            description:
              "Use provisioned mode when you can reliably estimate throughput requirements of your data stream. With provisioned mode, your data stream's capacity is fixed.",
          },
        ]}
        onChange={({ detail }) =>
          onChange(detail.value === 'PROVISIONED' ? 'PROVISIONED' : 'ON_DEMAND')
        }
      />
    </FormField>
  );
}

interface OnDemandNoteProps {
  /** The open shards of a stream that exists. */
  shards?: number;
}

/** The tile above says that the capacity scales, which only AWS does. */
export function OnDemandNote({ shards }: OnDemandNoteProps) {
  return (
    <Alert type="info">
      The emulator does not scale an on-demand stream.{' '}
      {shards === undefined
        ? 'A new one has 4 shards.'
        : `This one keeps its ${shards} ${shards === 1 ? 'shard' : 'shards'}.`}
    </Alert>
  );
}

function describeLimits({ min, max, quota }: ShardRange): string {
  const parts = [
    `Minimum: ${min}`,
    ...(max === undefined ? [] : [`Maximum available: ${max}`]),
    ...(quota === undefined ? [] : [`Account quota limit: ${quota}`]),
  ];
  return `${parts.join(', ')}.`;
}

function countText(count: number): string {
  return count.toLocaleString('en-US');
}

interface CapacityTotalsProps {
  /** Null while the field for them is not valid. */
  shards: number | null;
  description?: string;
}

/** What the shards take and give together, in the console's words. */
export function CapacityTotals({
  shards,
  description = 'Shard capacity is determined by the number of provisioned shards. Each shard ingests up to 1 MiB/second and 1,000 records/second and emits up to 2 MiB/second. If writes and reads exceed capacity, the application will receive throttles.',
}: CapacityTotalsProps) {
  const write =
    shards === null
      ? EMPTY_VALUE
      : `${countText(shards * SHARD_WRITE_MIB)} MiB/second and ${countText(shards * SHARD_WRITE_RECORDS)} records/second`;
  const read = shards === null ? EMPTY_VALUE : `${countText(shards * SHARD_READ_MIB)} MiB/second`;
  return (
    <SpaceBetween size="m">
      <div>
        <Box variant="awsui-key-label">Total data stream capacity</Box>
        <Box variant="small" color="text-body-secondary">
          {description}
        </Box>
      </div>
      <KeyValuePairs
        columns={2}
        items={[
          { type: 'group', title: 'Write capacity', items: [{ label: 'Maximum', value: write }] },
          { type: 'group', title: 'Read capacity', items: [{ label: 'Maximum', value: read }] },
        ]}
      />
    </SpaceBetween>
  );
}

interface ShardCountFieldProps {
  value: string;
  range: ShardRange;
  errorText?: string;
  /** The edit page words both a bit differently. */
  description?: string;
  totalsDescription?: string;
  onChange: (value: string) => void;
}

export function ShardCountField({
  value,
  range,
  errorText,
  description = 'The total capacity of a stream is the sum of the capacities of its shards. Enter number of provisioned shards to see total data stream capacity.',
  totalsDescription,
  onChange,
}: ShardCountFieldProps) {
  const [isEstimating, setIsEstimating] = useState(false);
  return (
    <SpaceBetween size="l">
      <FormField
        label="Provisioned shards"
        description={description}
        constraintText={describeLimits(range)}
        errorText={errorText}
        stretch
      >
        <SpaceBetween direction="horizontal" size="s">
          <div className="kinesis-number-field">
            <Input
              type="number"
              inputMode="numeric"
              value={value}
              placeholder="Enter value"
              ariaRequired
              onChange={({ detail }) => onChange(detail.value)}
            />
          </div>
          <Button formAction="none" onClick={() => setIsEstimating(true)}>
            Shard estimator
          </Button>
        </SpaceBetween>
      </FormField>
      <CapacityTotals shards={parseWholeNumber(value)} description={totalsDescription} />
      {isEstimating && (
        <ShardEstimatorModal
          onUse={(shards) => {
            onChange(String(shards));
            setIsEstimating(false);
          }}
          onDismiss={() => setIsEstimating(false)}
        />
      )}
    </SpaceBetween>
  );
}
