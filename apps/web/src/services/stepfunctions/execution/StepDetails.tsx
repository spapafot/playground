import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';

import { JsonBlock } from '../../../components/JsonBlock';
import { EMPTY_VALUE } from '../../../config';
import { FormattedJson } from '../FormattedJson';
import { formatExactTime } from '../stepfunctions-format';
import type { ExecutionEvent } from '../stepfunctions-types';
import { ResourceLink } from './ResourceLink';
import { stateDefinition } from './state-definition';
import type { StateRun } from './state-runs';
import type { StepRow } from './step-rows';
import { StepStatus } from './StepStatus';
import { useEventDetails } from './use-event-details';

const COLUMNS = 2;

function DataText({ label, text }: { label: string; text: string | null }) {
  return (
    <SpaceBetween size="xs">
      <Box variant="h4">{label}</Box>
      {text === null ? <Box>{EMPTY_VALUE}</Box> : <FormattedJson label={label} text={text} />}
    </SpaceBetween>
  );
}

function StepError({ error, cause }: Pick<StateRun, 'error' | 'cause'>) {
  return (
    <Alert type="error" header={error ?? 'Error'}>
      {cause}
    </Alert>
  );
}

function Variables({ variables }: Pick<StateRun, 'variables'>) {
  const entries = Object.entries(variables ?? {});
  if (entries.length === 0) return <Box>This step assigned no variables.</Box>;
  return (
    <SpaceBetween size="m">
      {entries.map(([name, value]) => (
        <DataText
          key={name}
          label={name}
          text={typeof value === 'string' ? value : JSON.stringify(value)}
        />
      ))}
    </SpaceBetween>
  );
}

const EVENT_COLUMNS: TableProps.ColumnDefinition<ExecutionEvent>[] = [
  { id: 'id', header: 'ID', cell: ({ id }) => id, verticalAlign: 'top', isRowHeader: true },
  { id: 'type', header: 'Type', cell: ({ type }) => type, verticalAlign: 'top' },
  {
    id: 'time',
    header: 'Time',
    cell: ({ timestamp }) => formatExactTime(timestamp),
    verticalAlign: 'top',
  },
];

function StepEvents({ events }: Pick<StateRun, 'events'>) {
  const table = useEventDetails(events, EVENT_COLUMNS, (event) => event);
  return (
    <div className="sfn-events">
      <Table {...table} wrapLines ariaLabels={{ tableLabel: 'Events of the step' }} />
    </div>
  );
}

interface StepDetailsProps {
  /** Nothing until the user chooses a step. */
  row: StepRow | undefined;
  /** The definition that the execution runs, or undefined until it is loaded. */
  definition: string | undefined;
}

/** The panel next to the table of the states. */
export function StepDetails({ row, definition }: StepDetailsProps) {
  if (!row) {
    return (
      <SpaceBetween size="m">
        <Header variant="h2">Step details</Header>
        <Box>Choose a step to view its details.</Box>
      </SpaceBetween>
    );
  }
  const { run } = row;
  const ownDefinition = definition === undefined ? null : stateDefinition(definition, run.name);
  return (
    <SpaceBetween size="m">
      <Header variant="h2">{run.name}</Header>
      {run.error !== null && <StepError error={run.error} cause={run.cause} />}
      <Tabs
        ariaLabel="Step details"
        tabs={[
          {
            id: 'data',
            label: 'Input/Output',
            content: (
              <ColumnLayout columns={COLUMNS} minColumnWidth={240}>
                <DataText label="State input" text={run.input} />
                <DataText label="State output" text={run.output} />
              </ColumnLayout>
            ),
          },
          {
            id: 'variables',
            label: 'Variables',
            content: <Variables variables={run.variables} />,
          },
          {
            id: 'details',
            label: 'Details',
            content: (
              <KeyValuePairs
                columns={COLUMNS}
                items={[
                  { label: 'Status', value: <StepStatus status={run.status} /> },
                  { label: 'Type', value: run.type },
                  { label: 'Started After', value: row.startedAfterText },
                  { label: 'Duration', value: row.durationText },
                  ...(row.resource
                    ? [{ label: 'Resource', value: <ResourceLink resource={row.resource} /> }]
                    : []),
                ]}
              />
            ),
          },
          {
            id: 'definition',
            label: 'Definition',
            content:
              ownDefinition === null ? (
                EMPTY_VALUE
              ) : (
                <JsonBlock text={ownDefinition} label="Step definition" showCopyButton />
              ),
          },
          { id: 'events', label: 'Events', content: <StepEvents events={run.events} /> },
        ]}
      />
    </SpaceBetween>
  );
}
