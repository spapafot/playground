import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMutation } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';

import { type ApiError, isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useFollowLink } from '../../../components/RouterLink';
import { useReportError } from '../../../shell/notifications';
import { RedriveExecutionsModal } from '../executions/RedriveExecutionsModal';
import { StartExecutionModal } from '../executions/StartExecutionModal';
import { StopExecutionsModal } from '../executions/StopExecutionsModal';
import { stepFunctionsPaths } from '../stepfunctions-paths';
import {
  isRedrivable,
  isRunning,
  useExecution,
  useExecutionStateMachine,
} from '../stepfunctions-queries';
import type { ExecutionDetail } from '../stepfunctions-types';
import { ExecutionFailure } from './ExecutionFailure';
import { ExecutionHistory } from './ExecutionHistory';
import { ExecutionSummary } from './ExecutionSummary';
import { exportExecution } from './export-execution';
import { isContainer, type StateRun } from './state-runs';
import { toStepRow } from './step-rows';
import { useExecutionHistory } from './use-execution-history';

const NOT_REDRIVABLE = 'NOT_REDRIVABLE';
/** What Step Functions says about an execution that ended without an error of its own. */
const FALLBACK_ERRORS: Record<string, string> = {
  FAILED: 'The execution failed',
  TIMED_OUT: 'States.Timeout',
};

type Dialog = 'start' | 'stop' | 'redrive';

interface ExecutionActionsProps {
  stateMachineName: string;
  execution: ExecutionDetail;
  canRedrive: boolean;
  onOpen: (dialog: Dialog) => void;
}

function ExecutionActions({
  stateMachineName,
  execution,
  canRedrive,
  onOpen,
}: ExecutionActionsProps) {
  const followLink = useFollowLink();
  const reportError = useReportError();
  const exporting = useMutation<void, ApiError>({
    mutationFn: () => exportExecution(stateMachineName, execution),
    onError: (error) => reportError(error, 'Failed to export the execution'),
  });

  return (
    <SpaceBetween direction="horizontal" size="xs">
      <Button href={stepFunctionsPaths.editStateMachine(stateMachineName)} onFollow={followLink}>
        Edit state machine
      </Button>
      <Button onClick={() => onOpen('start')}>New execution</Button>
      <ButtonDropdown
        loading={exporting.isPending}
        items={[
          { id: 'stop', text: 'Stop execution', disabled: !isRunning(execution) },
          {
            id: 'redrive',
            text: 'Redrive',
            disabled: !canRedrive,
            disabledReason: execution.redriveStatusReason ?? undefined,
          },
          { id: 'export', text: 'Export' },
        ]}
        onItemClick={({ detail }) => {
          if (detail.id === 'export') exporting.mutate();
          else if (detail.id === 'stop' || detail.id === 'redrive') onOpen(detail.id);
        }}
      >
        Actions
      </ButtonDropdown>
    </SpaceBetween>
  );
}

/**
 * The state that an execution failed at: the innermost one, not the Parallel or Map around it. An
 * execution that was stopped or timed out has none, only failures that it had dealt with.
 */
function failedStep(
  { status: executionStatus }: ExecutionDetail,
  runs: readonly StateRun[],
): StateRun | undefined {
  if (executionStatus !== 'FAILED') return undefined;
  const failed = runs.filter(({ status }) => status === 'FAILED').reverse();
  return failed.find((run) => !isContainer(run)) ?? failed[0];
}

interface LoadedExecutionProps {
  stateMachineName: string;
  execution: ExecutionDetail;
}

function LoadedExecution({ stateMachineName, execution }: LoadedExecutionProps) {
  const stateMachine = useExecutionStateMachine(stateMachineName, execution.name);
  const history = useExecutionHistory(stateMachineName, execution.name, isRunning(execution));
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const { events, runs, runByEventId, hasMore } = history;
  const lastTime = execution.stoppedAt ?? events.at(-1)?.timestamp ?? null;
  const rows = useMemo(
    () => runs.map((run) => toStepRow(run, execution.startedAt, lastTime)),
    [runs, execution.startedAt, lastTime],
  );
  const canRedrive = isRedrivable(execution) && execution.redriveStatus !== NOT_REDRIVABLE;
  const error = execution.error ?? FALLBACK_ERRORS[execution.status];
  const step = hasMore ? undefined : failedStep(execution, runs);
  const closeDialog = () => setDialog(null);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <ExecutionActions
              stateMachineName={stateMachineName}
              execution={execution}
              canRedrive={canRedrive}
              onOpen={setDialog}
            />
          }
        >
          Execution: <CopyableValue label="execution name" value={execution.name} />
        </Header>
      }
    >
      <SpaceBetween size="l">
        <ExecutionSummary
          stateMachineName={stateMachineName}
          execution={execution}
          stateMachine={stateMachine}
          transitionCount={history.transitionCount}
        />
        {error !== undefined && !isRunning(execution) && (
          <ExecutionFailure
            error={error}
            cause={execution.cause}
            stepName={step?.name}
            onViewStep={() => setSelectedId(step?.id ?? null)}
            canRedrive={canRedrive}
            onRedrive={() => setDialog('redrive')}
            onStartNew={() => setDialog('start')}
          />
        )}
        <ExecutionHistory
          history={history}
          rows={rows}
          runByEventId={runByEventId}
          start={execution.startedAt}
          definition={stateMachine.data?.definition}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
      </SpaceBetween>
      {dialog === 'start' && (
        <StartExecutionModal
          target={{ stateMachineName, isExpress: false, input: execution.input ?? undefined }}
          onDismiss={closeDialog}
        />
      )}
      {dialog === 'stop' && (
        <StopExecutionsModal
          stateMachineName={stateMachineName}
          executionNames={[execution.name]}
          onDismiss={closeDialog}
        />
      )}
      {dialog === 'redrive' && (
        <RedriveExecutionsModal
          stateMachineName={stateMachineName}
          executionNames={[execution.name]}
          onDismiss={closeDialog}
        />
      )}
    </ContentLayout>
  );
}

/** The page of one execution of a Standard state machine, with the "Table view" of its states. */
export function ExecutionPage() {
  const { stateMachineName = '', executionName = '' } = useParams();
  const { data: execution, error, refetch } = useExecution(stateMachineName, executionName);
  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Execution not found"
        message={`The state machine ${stateMachineName} has no execution ${executionName}.`}
        backHref={stepFunctionsPaths.stateMachine(stateMachineName)}
        backText="Back to the state machine"
      />
    );
  }
  const errorAlert = error && (
    <ResourceErrorAlert error={error} resourceLabel="execution" onRetry={() => void refetch()} />
  );
  if (!execution) return errorAlert || <LoadingState text="Loading execution" />;
  return (
    <SpaceBetween size="l">
      {errorAlert}
      <LoadedExecution stateMachineName={stateMachineName} execution={execution} />
    </SpaceBetween>
  );
}
