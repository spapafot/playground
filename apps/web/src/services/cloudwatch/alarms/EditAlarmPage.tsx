import Alert from '@cloudscape-design/components/alert';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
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
  // Metric math the wizard can't show, such as a band over an expression, would be replaced
  const { data } = alarm;
  if (data.type === 'MetricAlarm' && data.metricName === null && !data.insightsQuery) {
    return (
      <Alert type="info" header="Playground can't edit this alarm">
        This alarm watches metric math that the wizard can&apos;t show. Edit it with the AWS CLI or
        an SDK. <RouterLink href={cloudwatchPaths.alarm(alarmName)}>Back to {alarmName}</RouterLink>
      </Alert>
    );
  }
  // The form keeps its own copy of the settings, so the alarm's refreshes don't reset an edit
  return alarm.data.type === 'CompositeAlarm' ? (
    <CompositeAlarmForm alarm={alarm.data} />
  ) : (
    <AlarmWizard alarm={alarm.data} />
  );
}
