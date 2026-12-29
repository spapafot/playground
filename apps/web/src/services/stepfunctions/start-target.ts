import type { StartExecutionTarget } from './executions/StartExecutionModal';
import type { StateMachineDetail } from './stepfunctions-types';

/** What the "Start execution" dialog has to know of a state machine. */
export function startTargetOf({
  name,
  type,
  logging,
}: Pick<StateMachineDetail, 'name' | 'type' | 'logging'>): StartExecutionTarget {
  return {
    stateMachineName: name,
    isExpress: type === 'EXPRESS',
    logGroupName: logging.level === 'OFF' ? null : logging.logGroupName,
  };
}
