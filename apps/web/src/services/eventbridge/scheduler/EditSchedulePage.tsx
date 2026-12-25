import { useNavigate, useParams } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { LoadingState } from '../../../components/LoadingState';
import { useNotifications } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { ResourcePage } from '../components/ResourcePage';
import { eventbridgePaths } from '../eventbridge-paths';
import {
  buildScheduleEdit,
  describeSchedule,
  reapplyScheduleEdits,
  scheduleToFormValues,
} from './schedule-form-model';
import { schedulerKeys, useSchedule, useUpdateSchedule } from './scheduler-queries';
import type { ScheduleDetail } from './scheduler-types';
import { ScheduleWizard } from './ScheduleWizard';

function EditScheduleForm({ schedule }: { schedule: ScheduleDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateSchedule = useUpdateSchedule(schedule);
  const { state, opened, values, change, hasChanged, replaced, reloadAfter } = useEditForm(
    schedulerKeys.schedule(schedule),
    schedule,
    scheduleToFormValues,
    { reapply: reapplyScheduleEdits, describe: describeSchedule },
  );
  const openDetails = () => navigate(eventbridgePaths.schedule(schedule.groupName, schedule.name));

  return (
    <ScheduleWizard
      mode="edit"
      values={values}
      onChange={change}
      opened={opened}
      notice={hasChanged && <ChangedFieldsAlert setting="The schedule" replaced={replaced} />}
      onCancel={openDetails}
      onSave={async (_schedule, input) => {
        const edit = buildScheduleEdit(input, opened, state);
        if (isSameValue(edit.input, edit.loaded)) {
          openDetails();
          return;
        }
        try {
          await updateSchedule.mutateAsync(edit);
        } catch (error) {
          reloadAfter(error as ApiError);
          throw error;
        }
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
