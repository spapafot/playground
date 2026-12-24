import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { freshData } from '../../../api/fresh-data';
import { LoadingState } from '../../../components/LoadingState';
import { useNotifications } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { ResourcePage } from '../components/ResourcePage';
import { eventbridgePaths } from '../eventbridge-paths';
import { buildScheduleInput, scheduleToFormValues } from './schedule-form-model';
import { useSchedule, useUpdateSchedule } from './scheduler-queries';
import type { ScheduleDetail } from './scheduler-types';
import { ScheduleWizard } from './ScheduleWizard';

function EditScheduleForm({ schedule }: { schedule: ScheduleDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateSchedule = useUpdateSchedule(schedule);
  // The query refreshes meanwhile, and a save sends the difference from what the form opened with
  const [{ roleArn }] = useState(schedule.target);
  const [initialValues] = useState(() => scheduleToFormValues(schedule));
  const openDetails = () => navigate(eventbridgePaths.schedule(schedule.groupName, schedule.name));

  return (
    <ScheduleWizard
      mode="edit"
      initialValues={initialValues}
      onCancel={openDetails}
      onSave={async (_schedule, input) => {
        const loaded = buildScheduleInput(initialValues, roleArn);
        if (isSameValue(input, loaded)) {
          openDetails();
          return;
        }
        await updateSchedule.mutateAsync({ input, loaded });
        notify({ type: 'success', content: `Schedule ${schedule.name} was saved.` });
        openDetails();
      }}
    />
  );
}

export function EditSchedulePage() {
  const { group = '', name = '' } = useParams();
  const query = useSchedule({ groupName: group, name });

  const schedule = freshData(query);

  // The wizard brings its own headings
  if (schedule) return <EditScheduleForm schedule={schedule} />;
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
