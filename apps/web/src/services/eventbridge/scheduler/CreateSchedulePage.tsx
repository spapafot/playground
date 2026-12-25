import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { useNotifications } from '../../../shell/notifications';
import { eventbridgePaths, GROUP_QUERY_PARAMETER } from '../eventbridge-paths';
import { createScheduleFormValues } from './schedule-form-model';
import { useCreateSchedule } from './scheduler-queries';
import { ScheduleWizard } from './ScheduleWizard';

export function CreateSchedulePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const createSchedule = useCreateSchedule();
  const [values, setValues] = useState(() =>
    createScheduleFormValues(searchParams.get(GROUP_QUERY_PARAMETER) ?? undefined),
  );

  return (
    <ScheduleWizard
      mode="create"
      values={values}
      onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
      onCancel={() => navigate(eventbridgePaths.schedules)}
      onSave={async (schedule, input) => {
        await createSchedule.mutateAsync({ ...schedule, ...input });
        notify({ type: 'success', content: `Schedule ${schedule.name} was created successfully.` });
        navigate(eventbridgePaths.schedule(schedule.groupName, schedule.name));
      }}
    />
  );
}
