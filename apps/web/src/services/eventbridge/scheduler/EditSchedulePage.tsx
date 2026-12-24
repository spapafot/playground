import { useNavigate, useParams } from 'react-router-dom';

import { LoadingState } from '../../../components/LoadingState';
import { useNotifications } from '../../../shell/notifications';
import { ResourcePage } from '../components/ResourcePage';
import { eventbridgePaths } from '../eventbridge-paths';
import { scheduleToFormValues } from './schedule-form-model';
import { useSchedule, useUpdateSchedule } from './scheduler-queries';
import type { ScheduleDetail } from './scheduler-types';
import { ScheduleWizard } from './ScheduleWizard';

function EditScheduleForm({ schedule }: { schedule: ScheduleDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateSchedule = useUpdateSchedule(schedule);
  const openDetails = () => navigate(eventbridgePaths.schedule(schedule.groupName, schedule.name));

  return (
    <ScheduleWizard
      mode="edit"
      initialValues={scheduleToFormValues(schedule)}
      onCancel={openDetails}
      onSave={async (_schedule, input) => {
        await updateSchedule.mutateAsync(input);
        notify({ type: 'success', content: `Schedule ${schedule.name} was saved.` });
        openDetails();
      }}
    />
  );
}

export function EditSchedulePage() {
  const { group = '', name = '' } = useParams();
  const query = useSchedule({ groupName: group, name });

  // The wizard brings its own headings
  if (query.data) return <EditScheduleForm schedule={query.data} />;
  return (
    <ResourcePage
      resourceType="schedule"
      name={name}
      query={query}
      backHref={eventbridgePaths.schedules}
      backText="Schedules"
    >
      {() => <LoadingState text="Loading schedule" />}
    </ResourcePage>
  );
}
