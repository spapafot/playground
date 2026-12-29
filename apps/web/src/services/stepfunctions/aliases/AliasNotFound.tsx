import { NotFoundState } from '../../../components/NotFoundState';
import { STATE_MACHINE_TABS, stepFunctionsPaths } from '../stepfunctions-paths';

interface AliasNotFoundProps {
  stateMachineName: string;
  aliasName: string;
}

export function AliasNotFound({ stateMachineName, aliasName }: AliasNotFoundProps) {
  return (
    <NotFoundState
      title="Alias not found"
      message={`The state machine ${stateMachineName} has no alias ${aliasName}.`}
      backHref={stepFunctionsPaths.stateMachine(stateMachineName, STATE_MACHINE_TABS.aliases)}
      backText="Back to aliases"
    />
  );
}
