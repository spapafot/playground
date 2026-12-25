import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import type { KeyValuePairsProps } from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { EmptyState } from '../../../components/EmptyState';
import { JsonBlock } from '../../../components/JsonBlock';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { DetailPairs } from '../components/DetailPairs';
import { ManagedTags } from '../components/ManagedTags';
import { LOG_LEVEL_LABELS } from '../components/logging-draft';
import { ResourceLink } from '../components/ResourceLink';
import { ResourcePage } from '../components/ResourcePage';
import { prettyPrintJson, TARGET_KIND_LABELS } from '../eventbridge-format';
import { eventbridgePaths } from '../eventbridge-paths';
import { PIPE_SOURCE_LABELS, STARTING_POSITION_LABELS } from './pipe-labels';
import { pipeToggle } from './pipe-state';
import { enrichmentKind } from './pipe-target-model';
import type { PipeDetail, PipeStreamSettings } from './pipe-types';
import { PipeStatus } from './PipeStatus';
import { useDeletePipe, usePipe, useSetPipeTags } from './pipes-queries';
import { usePipeToggle } from './use-pipe-toggle';

const NO_LIMIT = -1;

function detailItems(pipe: PipeDetail): KeyValuePairsProps.Item[] {
  return [
    { label: 'Pipe name', value: pipe.name },
    { label: 'Status', value: <PipeStatus state={pipe.state} /> },
    { label: 'Pipe ARN', value: <CopyableValue label="Pipe ARN" value={pipe.arn} /> },
    { label: 'Description', value: pipe.description ?? EMPTY_VALUE },
    { label: 'Execution role', value: <ResourceLink arn={pipe.roleArn} /> },
    { label: 'Status reason', value: pipe.stateReason ?? EMPTY_VALUE },
    { label: 'Created', value: formatDateTime(pipe.createdAt) },
    { label: 'Last modified', value: formatDateTime(pipe.modifiedAt) },
  ];
}

function formatLimit(limit: number, unit: string): string {
  return limit === NO_LIMIT ? 'No limit' : `${limit}${unit}`;
}

function streamItems(stream: PipeStreamSettings): KeyValuePairsProps.Item[] {
  return [
    { label: 'Starting position', value: STARTING_POSITION_LABELS[stream.startingPosition] },
    ...(stream.startingAt ? [{ label: 'Start at', value: formatDateTime(stream.startingAt) }] : []),
    {
      label: 'Maximum age of record',
      value: formatLimit(stream.maximumRecordAgeInSeconds, ' seconds'),
    },
    { label: 'Retry attempts', value: formatLimit(stream.maximumRetryAttempts, '') },
    { label: 'Concurrent batches per shard', value: stream.parallelizationFactor },
    { label: 'Split batch on error', value: stream.splitsFailedBatches ? 'On' : 'Off' },
    { label: 'Dead-letter queue', value: <ResourceLink arn={stream.deadLetterQueueArn} /> },
  ];
}

function sourceItems({ source, sourceArn, sourceKind }: PipeDetail): KeyValuePairsProps.Item[] {
  return [
    { label: 'Source type', value: PIPE_SOURCE_LABELS[sourceKind] },
    { label: 'Source', value: <ResourceLink arn={sourceArn} /> },
    { label: 'Batch size', value: source.batchSize ?? EMPTY_VALUE },
    { label: 'Batch window', value: `${source.batchingWindowInSeconds} seconds` },
    ...(source.stream ? streamItems(source.stream) : []),
  ];
}

function inputTemplateItem(inputTemplate: string | null): KeyValuePairsProps.Item {
  return {
    label: 'Input template',
    value: inputTemplate ? (
      <JsonBlock label="Input template" text={inputTemplate} showCopyButton />
    ) : (
      EMPTY_VALUE
    ),
  };
}

function enrichmentItems({
  enrichmentArn,
  enrichmentInputTemplate,
}: PipeDetail): KeyValuePairsProps.Item[] {
  if (!enrichmentArn) return [{ label: 'Enrichment service', value: 'None' }];
  return [
    { label: 'Enrichment service', value: TARGET_KIND_LABELS[enrichmentKind(enrichmentArn)] },
    { label: 'Enrichment', value: <ResourceLink arn={enrichmentArn} /> },
    inputTemplateItem(enrichmentInputTemplate),
  ];
}

function targetItems({ target, targetArn, targetKind }: PipeDetail): KeyValuePairsProps.Item[] {
  const isInvoked = targetKind === 'lambda' || targetKind === 'states';
  const optional: Array<[string, string | null]> = [
    ['Message group ID', target.sqsMessageGroupId],
    ['Message deduplication ID', target.sqsMessageDeduplicationId],
    ['Partition key', target.kinesisPartitionKey],
    ['Detail type', target.event.detailType],
    ['Source', target.event.source],
  ];
  return [
    { label: 'Target type', value: TARGET_KIND_LABELS[targetKind] },
    { label: 'Target', value: <ResourceLink arn={targetArn} /> },
    ...(isInvoked
      ? [
          {
            label: 'Invocation type',
            value: target.waitsForResponse ? 'REQUEST_RESPONSE' : 'FIRE_AND_FORGET',
          },
        ]
      : []),
    ...optional.flatMap(([label, value]) => (value ? [{ label, value }] : [])),
    inputTemplateItem(target.inputTemplate),
  ];
}

function settingsItems({ logging, kmsKeyArn }: PipeDetail): KeyValuePairsProps.Item[] {
  const logGroupName = logging?.logGroupName;
  return [
    { label: 'Log level', value: LOG_LEVEL_LABELS[logging?.level ?? 'OFF'] },
    {
      label: 'CloudWatch log group',
      value: logGroupName ? (
        <RouterLink href={cloudwatchPaths.logGroup(logGroupName)}>{logGroupName}</RouterLink>
      ) : (
        EMPTY_VALUE
      ),
    },
    { label: 'Execution data in logs', value: logging?.includesExecutionData ? 'On' : 'Off' },
    { label: 'AWS KMS key', value: kmsKeyArn ?? 'AWS owned key' },
  ];
}

function FilteringTab({ filters }: { filters: string[] }) {
  return (
    <Container header={<Header variant="h2">Event patterns</Header>}>
      {filters.length === 0 ? (
        <EmptyState title="No filters" description="Every record of the source enters the pipe." />
      ) : (
        <SpaceBetween size="l">
          {filters.map((filter, index) => (
            <div key={index}>
              <Box variant="awsui-key-label">Event pattern {index + 1}</Box>
              <JsonBlock
                label={`Event pattern ${index + 1}`}
                text={prettyPrintJson(filter)}
                showCopyButton
              />
            </div>
          ))}
        </SpaceBetween>
      )}
    </Container>
  );
}

function PipeTabs({ pipe }: { pipe: PipeDetail }) {
  const setTags = useSetPipeTags(pipe.name);
  return (
    <Tabs
      ariaLabel="Pipe settings"
      tabs={[
        {
          id: 'source',
          label: 'Source',
          content: <DetailPairs title="Source" items={sourceItems(pipe)} />,
        },
        {
          id: 'filtering',
          label: 'Filtering',
          content: <FilteringTab filters={pipe.filters} />,
        },
        {
          id: 'enrichment',
          label: 'Enrichment',
          content: <DetailPairs title="Enrichment" items={enrichmentItems(pipe)} />,
        },
        {
          id: 'target',
          label: 'Target',
          content: <DetailPairs title="Target" items={targetItems(pipe)} />,
        },
        {
          id: 'settings',
          label: 'Settings',
          content: <DetailPairs title="Settings" items={settingsItems(pipe)} />,
        },
        {
          id: 'tags',
          label: 'Tags',
          content: (
            <ManagedTags resourceLabel={`pipe ${pipe.name}`} tags={pipe.tags} saving={setTags} />
          ),
        },
      ]}
    />
  );
}

/** Built without a capture. */
export function PipePage() {
  const { name = '' } = useParams();
  const navigate = useNavigate();
  const query = usePipe(name);
  const deletion = useDeletePipe();
  const { toggle, isPending } = usePipeToggle();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  return (
    <>
      <ResourcePage
        resourceType="pipe"
        name={name}
        query={query}
        backHref={eventbridgePaths.pipes}
        backText="Pipes"
        renderActions={(pipe) => {
          const { label, disabledReason } = pipeToggle(pipe.state);
          return (
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={disabledReason !== undefined}
                disabledReason={disabledReason}
                loading={isPending}
                onClick={() => toggle(pipe)}
              >
                {label}
              </Button>
              <Button onClick={() => navigate(eventbridgePaths.editPipe(name))}>Edit</Button>
              <Button onClick={() => setIsDeleteOpen(true)}>Delete</Button>
            </SpaceBetween>
          );
        }}
      >
        {(pipe) => (
          <SpaceBetween size="l">
            <DetailPairs title="Pipe detail" items={detailItems(pipe)} />
            <PipeTabs pipe={pipe} />
          </SpaceBetween>
        )}
      </ResourcePage>
      {isDeleteOpen && (
        <DeleteResourceModal
          resourceType="pipe"
          name={name}
          deletion={deletion}
          variables={name}
          onDismiss={() => setIsDeleteOpen(false)}
          onDeleted={() => navigate(eventbridgePaths.pipes)}
        />
      )}
    </>
  );
}
