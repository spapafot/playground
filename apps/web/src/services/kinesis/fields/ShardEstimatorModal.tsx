import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { EMPTY_VALUE } from '../../../config';
import {
  DEFAULT_ESTIMATE,
  estimateShards,
  MAX_AVERAGE_SIZE_KIB,
  type ShardEstimateDraft,
} from './shard-estimate';
import './number-field.css';

interface ShardEstimatorModalProps {
  onUse: (shards: number) => void;
  onDismiss: () => void;
}

export function ShardEstimatorModal({ onUse, onDismiss }: ShardEstimatorModalProps) {
  const [draft, setDraft] = useState(DEFAULT_ESTIMATE);
  const { errors, totalSizeKib, shards } = estimateShards(draft);

  function numberField(
    field: keyof ShardEstimateDraft,
    label: string,
    hints: { description?: string; constraintText?: string } = {},
  ) {
    return (
      <FormField label={label} {...hints} errorText={errors[field]}>
        <div className="kinesis-number-field">
          <Input
            type="number"
            inputMode="numeric"
            value={draft[field]}
            placeholder="Enter value"
            onChange={({ detail }) => setDraft({ ...draft, [field]: detail.value })}
          />
        </div>
      </FormField>
    );
  }

  return (
    <Modal
      visible
      size="large"
      header={
        <Header
          variant="h2"
          description="Use the shard estimator to generate the recommended optimal number of shards for your stream based on your usage."
        >
          Shard estimator
        </Header>
      }
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" formAction="none" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              formAction="none"
              disabled={shards === undefined}
              onClick={() => shards !== undefined && onUse(shards)}
            >
              Use this shard count
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <ColumnLayout columns={2} variant="text-grid">
        <SpaceBetween size="l">
          <Header variant="h3">Data stream specifications</Header>
          <Box variant="h4">Writing to the stream</Box>
          {numberField('recordsPerSecond', 'Maximum number of records written per second')}
          {numberField('averageSizeKib', 'Average record size (in KiB)', {
            constraintText: `Minimum: 1 KiB, maximum: ${MAX_AVERAGE_SIZE_KIB} KiB.`,
          })}
          <KeyValuePairs
            items={[
              {
                label: 'Total record size',
                value:
                  totalSizeKib === undefined
                    ? EMPTY_VALUE
                    : `${totalSizeKib.toLocaleString('en-US')} KiB`,
              },
            ]}
          />
          <Box variant="h4">Reading from the stream</Box>
          {numberField('consumers', 'Total number of consumers', {
            description:
              'The number of applications consuming data concurrently and independently from the data stream.',
          })}
        </SpaceBetween>
        <SpaceBetween size="l">
          <Header variant="h3">Recommendations</Header>
          <KeyValuePairs
            items={[
              {
                label: 'Number of provisioned shards required for your data stream (estimated)',
                value: (
                  <Box variant="span" fontSize="heading-l">
                    {shards?.toLocaleString('en-US') ?? EMPTY_VALUE}
                  </Box>
                ),
              },
            ]}
          />
        </SpaceBetween>
      </ColumnLayout>
    </Modal>
  );
}
