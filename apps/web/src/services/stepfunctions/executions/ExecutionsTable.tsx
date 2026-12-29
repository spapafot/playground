import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMemo, useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { ExecutionStatusIndicator } from '../ExecutionStatusIndicator';
import { PropertyFilterTable } from '../PropertyFilterTable';
import {
  EXECUTION_STATUSES,
  executionStatusView,
  formatElapsed,
  formatLocalTime,
  millisecondsBetween,
} from '../stepfunctions-format';
import { stepFunctionsPaths } from '../stepfunctions-paths';
import { isRedrivable, isRunning, useExecutions } from '../stepfunctions-queries';
import type { ExecutionSummary } from '../stepfunctions-types';
import { RedriveExecutionsModal } from './RedriveExecutionsModal';
import { StartExecutionModal, type StartExecutionTarget } from './StartExecutionModal';
import { StopExecutionsModal } from './StopExecutionsModal';

const ALL_STATUSES: SelectProps.Option = { value: '', label: 'All' };
const STATUS_OPTIONS: SelectProps.Option[] = [
  ALL_STATUSES,
  ...Object.entries(EXECUTION_STATUSES).map(([value, { label }]) => ({ value, label })),
];

/** An execution with the texts of its columns, which the filter looks through. */
interface ExecutionRow extends ExecutionSummary {
  stateMachineName: string;
  statusText: string;
  startText: string;
  endText: string;
  durationMs: number | null;
  durationText: string;
  versionText: string;
  aliasText: string;
}

function toRow(stateMachineName: string, execution: ExecutionSummary): ExecutionRow {
  const durationMs = millisecondsBetween(execution.startedAt, execution.stoppedAt);
  return {
    ...execution,
    stateMachineName,
    statusText: executionStatusView(execution.status).label,
    startText: formatLocalTime(execution.startedAt),
    endText: formatLocalTime(execution.stoppedAt),
    durationMs,
    durationText: formatElapsed(durationMs),
    versionText: execution.version ?? EMPTY_VALUE,
    aliasText: execution.alias ?? EMPTY_VALUE,
  };
}

const COLUMNS = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ stateMachineName, name }: ExecutionRow) => (
      <RouterLink href={stepFunctionsPaths.execution(stateMachineName, name)}>{name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
    filter: { key: 'name', label: 'Name' },
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ status }: ExecutionRow) => <ExecutionStatusIndicator status={status} />,
    sortingField: 'statusText',
    filter: { key: 'statusText', label: 'Status' },
  },
  {
    id: 'startedAt',
    header: 'Start Time (local)',
    cell: ({ startText }: ExecutionRow) => startText,
    sortingField: 'startedAt',
    filter: { key: 'startText', label: 'Start Time' },
  },
  {
    id: 'stoppedAt',
    header: 'End Time (local)',
    cell: ({ endText }: ExecutionRow) => endText,
    sortingField: 'stoppedAt',
    filter: { key: 'endText', label: 'End Time' },
  },
  {
    id: 'duration',
    header: (
      <>
        Duration <InfoLink topic="Duration" />
      </>
    ),
    cell: ({ durationText }: ExecutionRow) => durationText,
    sortingField: 'durationMs',
  },
  {
    id: 'version',
    header: 'Version',
    cell: ({ versionText }: ExecutionRow) => versionText,
    filter: { key: 'versionText', label: 'Version' },
  },
  {
    id: 'alias',
    header: 'Alias',
    cell: ({ aliasText }: ExecutionRow) => aliasText,
    filter: { key: 'aliasText', label: 'Alias' },
  },
] as const;

type OpenDialog =
  { kind: 'start' } | { kind: 'stop' | 'redrive'; executionNames: readonly string[] };

/** The executions of a Standard state machine, or only those of one version or alias. */
export function ExecutionsTable({ target }: { target: StartExecutionTarget }) {
  const { stateMachineName, qualifier } = target;
  const followLink = useFollowLink();
  const [status, setStatus] = useState(ALL_STATUSES);
  const executions = useExecutions(stateMachineName, {
    status: status.value || undefined,
    qualifier: qualifier?.value,
  });
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const rows = useMemo(
    () =>
      executions.data?.pages.flatMap((page) =>
        page.executions.map((execution) => toRow(stateMachineName, execution)),
      ),
    [executions.data, stateMachineName],
  );
  const closeDialog = () => setDialog(null);
  const startButton = (variant?: 'primary') => (
    <Button variant={variant} onClick={() => setDialog({ kind: 'start' })}>
      Start execution
    </Button>
  );

  function renderActions(selected: ExecutionRow[]) {
    const [first] = selected;
    const executionNames = selected.map(({ name }) => name);
    const canStop = selected.length > 0 && selected.every(isRunning);
    const canRedrive = selected.length > 0 && selected.every(isRedrivable);
    return (
      <SpaceBetween direction="horizontal" size="xs">
        <Button
          disabled={selected.length !== 1}
          href={first && stepFunctionsPaths.execution(stateMachineName, first.name)}
          onFollow={followLink}
        >
          View details
        </Button>
        <Button disabled={!canStop} onClick={() => setDialog({ kind: 'stop', executionNames })}>
          Stop execution
        </Button>
        <Button
          disabled={!canRedrive}
          onClick={() => setDialog({ kind: 'redrive', executionNames })}
        >
          Redrive
        </Button>
        {startButton('primary')}
      </SpaceBetween>
    );
  }

  return (
    <>
      <PropertyFilterTable<ExecutionRow>
        title="Executions"
        query={executions}
        rows={rows}
        columns={COLUMNS}
        getKey={({ name }) => name}
        selectionType="multi"
        newestFirstBy="startedAt"
        emptyTitle="No executions"
        emptyDescription={
          status.value ? 'No execution has this status.' : 'There are no executions to show.'
        }
        emptyAction={startButton()}
        renderActions={renderActions}
        filters={
          <Select
            ariaLabel="Execution status"
            options={STATUS_OPTIONS}
            selectedOption={status}
            onChange={({ detail }) => setStatus(detail.selectedOption)}
          />
        }
        footer={
          executions.hasNextPage && (
            <Box textAlign="center">
              <SpaceBetween direction="horizontal" size="s" alignItems="center">
                <span>These are the newest {rows?.length} executions.</span>
                <Button
                  loading={executions.isFetchingNextPage}
                  onClick={() => void executions.fetchNextPage()}
                >
                  Load older executions
                </Button>
              </SpaceBetween>
            </Box>
          )
        }
      />
      {dialog?.kind === 'start' && <StartExecutionModal target={target} onDismiss={closeDialog} />}
      {dialog?.kind === 'stop' && (
        <StopExecutionsModal
          stateMachineName={stateMachineName}
          executionNames={dialog.executionNames}
          onDismiss={closeDialog}
        />
      )}
      {dialog?.kind === 'redrive' && (
        <RedriveExecutionsModal
          stateMachineName={stateMachineName}
          executionNames={dialog.executionNames}
          onDismiss={closeDialog}
        />
      )}
    </>
  );
}
