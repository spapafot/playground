import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { cloudwatchPaths } from '../cloudwatch-paths';
import { useAlarm } from './alarms-queries';
import { CompositeAlarmForm } from './composite/CompositeAlarmForm';
import { AlarmWizard } from './create-alarm/CreateAlarmPage';

/** Edit opens the alarm's form: the composite alarm form, or Create alarm for the others. */
export function EditAlarmPage() {
  const { alarm: alarmName = '' } = useParams();
  const alarm = useAlarm(alarmName);

  if (alarm.error && isNotFound(alarm.error)) {
    return (
      <NotFoundState
        title="Alarm not found"
        message={`The alarm ${alarmName} does not exist.`}
        backHref={cloudwatchPaths.alarms}
        backText="View all alarms"
      />
    );
  }
  if (alarm.error) {
    return (
      <ResourceErrorAlert
        error={alarm.error}
        resourceLabel="alarm"
        onRetry={() => void alarm.refetch()}
      />
    );
  }
  if (!alarm.data) {
    return <LoadingState text="Loading alarm" />;
  }
  // The form keeps its own copy of the settings, so the alarm's refreshes don't reset an edit
  return alarm.data.type === 'CompositeAlarm' ? (
    <CompositeAlarmForm alarm={alarm.data} />
  ) : (
    <AlarmWizard alarm={alarm.data} />
  );
}
