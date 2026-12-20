import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { DeleteResourceModal } from '../../../../components/DeleteResourceModal';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink, useFollowLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { lambdaPaths } from '../../../lambda/lambda-paths';
import type { EventSourceMapping } from '../../../lambda/lambda-types';
import {
  useAllEventSourceMappings,
  useDeleteEventSourceMapping,
} from '../../../lambda/triggers/triggers-api';
import { dynamodbPaths } from '../../dynamodb-paths';
import type { TableDetail } from '../../dynamodb-types';

function functionNameOf(mapping: EventSourceMapping): string {
  return mapping.functionArn?.split(':')[6] ?? EMPTY_VALUE;
}

function MappingStateIndicator({ state }: { state: string | null }) {
  if (state === 'Enabled') {
    return <StatusIndicator type="success">Enabled</StatusIndicator>;
  }
  if (state === 'Disabled') {
    return <StatusIndicator type="stopped">Disabled</StatusIndicator>;
  }
  return <StatusIndicator type="in-progress">{state ?? 'Unknown'}</StatusIndicator>;
}

/**
 * Turning the stream off and on again starts a new stream. A mapping on the old one stays, but
 * gets no new records, so it is labelled rather than shown as a live trigger.
 */
function MappingState({
  mapping,
  latestStreamArn,
}: {
  mapping: EventSourceMapping;
  latestStreamArn: string | null;
}) {
  if (mapping.eventSourceArn === latestStreamArn) {
    return <MappingStateIndicator state={mapping.state} />;
  }
  return (
    <SpaceBetween size="xxs">
      <MappingStateIndicator state={mapping.state} />
      <StatusIndicator type="warning">Reads an earlier stream</StatusIndicator>
    </SpaceBetween>
  );
}

/**
 * Built without a capture: the Lambda event source mappings that read the table's streams,
 * the current one and any earlier one still mapped.
 */
export function TriggersContainer({ table }: { table: TableDetail }) {
  const followLink = useFollowLink();
  const mappings = useAllEventSourceMappings();
  const deletion = useDeleteEventSourceMapping();
  const [selectedUuid, setSelectedUuid] = useState<string | null>(null);
  const [mappingToDelete, setMappingToDelete] = useState<EventSourceMapping | null>(null);
  const streamPrefix = `${table.arn}/stream/`;
  const triggers = (mappings.data ?? []).filter((mapping) =>
    mapping.eventSourceArn?.startsWith(streamPrefix),
  );
  const selected = triggers.filter((mapping) => mapping.uuid === selectedUuid);

  return (
    <>
      <Table
        variant="container"
        items={triggers}
        trackBy="uuid"
        loading={mappings.isPending}
        loadingText="Loading triggers"
        selectionType="single"
        selectedItems={selected}
        onSelectionChange={({ detail }) => setSelectedUuid(detail.selectedItems[0]?.uuid ?? null)}
        ariaLabels={{
          tableLabel: 'Triggers',
          selectionGroupLabel: 'Triggers',
          itemSelectionLabel: (_, mapping) => functionNameOf(mapping),
        }}
        header={
          <Header
            variant="h2"
            counter={`(${triggers.length})`}
            info={<InfoLink topic="Triggers" />}
            description={
              table.stream.enabled
                ? "A trigger runs a Lambda function on the stream's records. The function's execution role needs permission to read the stream."
                : 'Turn on the DynamoDB stream to create a trigger.'
            }
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={selected.length === 0}
                  onClick={() => setMappingToDelete(selected[0] ?? null)}
                >
                  Delete
                </Button>
                <Button
                  disabled={!table.stream.enabled}
                  href={dynamodbPaths.createTrigger(table.name)}
                  onFollow={followLink}
                >
                  Create trigger
                </Button>
              </SpaceBetween>
            }
          >
            Triggers
          </Header>
        }
        columnDefinitions={[
          {
            id: 'function',
            header: 'Function name',
            cell: (mapping) => {
              const name = functionNameOf(mapping);
              return name === EMPTY_VALUE ? (
                name
              ) : (
                <RouterLink href={lambdaPaths.function(name)}>{name}</RouterLink>
              );
            },
            isRowHeader: true,
          },
          {
            id: 'state',
            header: 'State',
            cell: (mapping) => (
              <MappingState mapping={mapping} latestStreamArn={table.stream.arn} />
            ),
          },
          {
            id: 'batchSize',
            header: 'Batch size',
            cell: (mapping) => mapping.batchSize ?? EMPTY_VALUE,
          },
          {
            id: 'result',
            header: 'Last processing result',
            cell: (mapping) => mapping.lastProcessingResult ?? EMPTY_VALUE,
          },
        ]}
        empty={
          mappings.error ? (
            <ResourceErrorAlert
              error={mappings.error}
              resourceLabel="triggers"
              onRetry={() => void mappings.refetch()}
            />
          ) : (
            <Box textAlign="center" color="inherit">
              <b>No triggers</b>
              <Box variant="p" color="inherit">
                No Lambda function reads this table&apos;s stream.
              </Box>
            </Box>
          )
        }
      />
      {mappingToDelete && (
        <DeleteResourceModal
          resourceType="trigger"
          name={functionNameOf(mappingToDelete)}
          deletion={deletion}
          variables={mappingToDelete.uuid}
          onDismiss={() => setMappingToDelete(null)}
          onDeleted={() => setSelectedUuid(null)}
        >
          The function stops receiving the stream&apos;s records.
        </DeleteResourceModal>
      )}
    </>
  );
}
