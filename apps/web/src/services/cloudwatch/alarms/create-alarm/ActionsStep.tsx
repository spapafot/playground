import {
  LOG_ALARM_ACTION_KINDS,
  METRIC_ALARM_ACTION_KINDS,
  type AlarmActionDraft,
  type KeptAction,
} from '../actions/alarm-actions-model';
import { AlarmActionsEditor } from '../actions/AlarmActionsEditor';

interface ActionsStepProps {
  actions: AlarmActionDraft[];
  keptActions: KeptAction[];
  errors: Array<string | null>;
  watchesInstance: boolean;
  /** Log alarms take notifications, Lambda functions and OpsItems only. */
  isLogAlarm: boolean;
  onChange: (actions: AlarmActionDraft[]) => void;
}

/**
 * Step 2 of Create alarm (built without a capture): notifications, Lambda, Auto Scaling, EC2
 * and Systems Manager actions, each with the alarm state that runs it.
 */
export function ActionsStep({
  actions,
  keptActions,
  errors,
  watchesInstance,
  isLogAlarm,
  onChange,
}: ActionsStepProps) {
  return (
    <AlarmActionsEditor
      drafts={actions}
      kinds={isLogAlarm ? LOG_ALARM_ACTION_KINDS : METRIC_ALARM_ACTION_KINDS}
      errors={errors}
      watchesInstance={watchesInstance}
      keptActions={keptActions}
      onChange={onChange}
    />
  );
}
