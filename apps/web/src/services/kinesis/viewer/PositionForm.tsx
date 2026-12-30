import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { FormEvent } from 'react';

import { DateTimeField } from '../../../components/DateTimeField';
import { InfoLink } from '../../../components/InfoLink';
import { useShards } from '../kinesis-queries';
import type { DataStream, StartingPosition } from '../kinesis-types';
import { needsSequenceNumber, POSITION_LABELS, type PositionDraft } from './starting-position';

const POSITION_OPTIONS = Object.entries(POSITION_LABELS).map(([value, label]) => ({
  value,
  label,
}));

interface PositionFormProps {
  stream: DataStream;
  draft: PositionDraft;
  errorText: string | undefined;
  isReading: boolean;
  onChange: (draft: PositionDraft) => void;
  onSubmit: () => void;
}

export function PositionForm({
  stream,
  draft,
  errorText,
  isReading,
  onChange,
  onSubmit,
}: PositionFormProps) {
  const shards = useShards(stream);
  const hasShard = draft.shardId !== '';

  function submit(event: FormEvent): void {
    event.preventDefault();
    onSubmit();
  }

  return (
    <form onSubmit={submit}>
      <SpaceBetween size="m">
        <Grid
          gridDefinition={[
            { colspan: { default: 12, xs: 5 } },
            { colspan: { default: 12, xs: 4 } },
            { colspan: { default: 12, xs: 3 } },
          ]}
        >
          <FormField label="Shard" stretch>
            <Select
              selectedOption={hasShard ? { value: draft.shardId, label: draft.shardId } : null}
              options={(shards.data ?? []).map((shard) => ({
                value: shard.id,
                label: shard.id,
                ...(shard.isClosed && { description: 'Closed' }),
              }))}
              placeholder="Choose a shard"
              filteringType="auto"
              filteringPlaceholder="Find a shard"
              empty="No shards"
              statusType={shards.isPending ? 'loading' : shards.isError ? 'error' : 'finished'}
              loadingText="Loading shards"
              errorText={`Shards couldn't be loaded. ${shards.error?.message ?? ''}`}
              recoveryText="Retry"
              onLoadItems={() => {
                if (shards.isError) void shards.refetch();
              }}
              onChange={({ detail }) =>
                onChange({ ...draft, shardId: detail.selectedOption.value ?? '' })
              }
            />
          </FormField>
          <FormField
            label="Starting position"
            info={<InfoLink topic="Starting position" />}
            stretch
          >
            <Select
              selectedOption={{ value: draft.position, label: POSITION_LABELS[draft.position] }}
              options={POSITION_OPTIONS}
              disabled={!hasShard}
              onChange={({ detail }) =>
                onChange({ ...draft, position: detail.selectedOption.value as StartingPosition })
              }
            />
          </FormField>
          {/* As high as the label of the fields next to it */}
          <FormField label={<span aria-hidden="true">&nbsp;</span>}>
            <Button loading={isReading} disabled={!hasShard}>
              Get records
            </Button>
          </FormField>
        </Grid>
        {needsSequenceNumber(draft.position) && (
          <FormField label="Sequence number" errorText={errorText}>
            <Input
              value={draft.sequenceNumber}
              placeholder="Enter a sequence number"
              onChange={({ detail }) => onChange({ ...draft, sequenceNumber: detail.value })}
            />
          </FormField>
        )}
        {draft.position === 'AT_TIMESTAMP' && (
          <DateTimeField
            label="Timestamp"
            constraintText="In your local time zone. Reading starts with the first record that arrived then or later."
            value={draft.timestamp}
            errorText={errorText}
            onChange={(timestamp) => onChange({ ...draft, timestamp })}
          />
        )}
      </SpaceBetween>
    </form>
  );
}
