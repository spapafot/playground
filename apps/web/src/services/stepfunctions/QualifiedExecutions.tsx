import { LoadingState } from '../../components/LoadingState';
import { ResourceErrorAlert } from '../../components/ResourceErrorAlert';
import { ExecutionsTable } from './executions/ExecutionsTable';
import { ExpressExecutions } from './executions/ExpressExecutions';
import type { StartExecutionTarget } from './executions/StartExecutionModal';
import { startTargetOf } from './start-target';
import { useStateMachine } from './stepfunctions-queries';

interface QualifiedExecutionsProps {
  stateMachineName: string;
  qualifier: NonNullable<StartExecutionTarget['qualifier']>;
}

/** The executions of one version or alias, whose type is that of its state machine. */
export function QualifiedExecutions({ stateMachineName, qualifier }: QualifiedExecutionsProps) {
  const { data: stateMachine, error, refetch } = useStateMachine(stateMachineName);
  if (!stateMachine) {
    return error ? (
      <ResourceErrorAlert
        error={error}
        resourceLabel="state machine"
        onRetry={() => void refetch()}
      />
    ) : (
      <LoadingState text="Loading executions" />
    );
  }
  const target = { ...startTargetOf(stateMachine), qualifier };
  return target.isExpress ? (
    <ExpressExecutions target={target} />
  ) : (
    <ExecutionsTable target={target} />
  );
}
