import Alert from '@cloudscape-design/components/alert';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { cloudwatchPaths } from '../cloudwatch-paths';
import { useAlarm } from './alarms-queries';
import type { AlarmSummary } from './alarms-types';
import { CompositeAlarmForm } from './composite/CompositeAlarmForm';
import { AlarmWizard } from './create-alarm/CreateAlarmPage';

/** Edit opens the alarm's form: the composite alarm form, or Create alarm for the others. */
export function EditAlarmPage() {
  const { alarm: alarmName = '' } = useParams();
  const alarm = useAlarm(alarmName);
  const openedWith = freshData(alarm);

  if (openedWith) {
    return (
      <OpenedForm openedWith={openedWith}>
        {(opened) => <EditAlarmForm alarm={opened} />}
      </OpenedForm>
    );
  }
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
  return <LoadingState text="Loading alarm" />;
}

function EditAlarmForm({ alarm }: { alarm: AlarmSummary }) {
  // Metric math the wizard can't show, such as a band over an expression, would be replaced
  if (alarm.type === 'MetricAlarm' && alarm.metricName === null && !alarm.insightsQuery) {
    return (
      <Alert type="info" header="Playground can't edit this alarm">
        This alarm watches metric math that the wizard can&apos;t show. Edit it with the AWS CLI or
        an SDK.{' '}
        <RouterLink href={cloudwatchPaths.alarm(alarm.name)}>Back to {alarm.name}</RouterLink>
      </Alert>
    );
  }
  return alarm.type === 'CompositeAlarm' ? (
    <CompositeAlarmForm alarm={alarm} />
  ) : (
    <AlarmWizard alarm={alarm} />
  );
}
