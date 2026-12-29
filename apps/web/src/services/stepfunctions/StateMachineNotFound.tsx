import { NotFoundState } from '../../components/NotFoundState';
import { stepFunctionsPaths } from './stepfunctions-paths';

export function StateMachineNotFound({ name }: { name: string }) {
  return (
    <NotFoundState
      title="State machine not found"
      message={`The state machine ${name} does not exist or was deleted.`}
      backHref={stepFunctionsPaths.stateMachines}
      backText="Back to state machines"
    />
  );
}
